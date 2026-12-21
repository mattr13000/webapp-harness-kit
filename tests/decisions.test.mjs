// Check the offline decision forms: stored questions, the form page, pasted answers and worktree sharing.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import vm from 'node:vm';

import { GIT_IDENTITY, git, install, read, runNode, temporaryDirectory, write } from './helpers.mjs';

function project(t) {
  const root = temporaryDirectory(t);
  install(root, 'generic', { apply: true });
  git(root, 'init', '-q', '-b', 'dev');
  const run = (args, options) => runNode(root, '.harness/run.mjs', args, options);
  const questions = (name, value) => {
    const file = path.join(temporaryDirectory(t), `${name}.json`);
    write(file, JSON.stringify(value));
    return file;
  };
  const decisions = path.join(root, '.git/harness/decisions');
  return { root, run, questions, decisions };
}

const SEARCH = {
  title: 'Search page',
  questions: [
    { id: 'layout', question: 'List or grid? <b>', options: [
      { id: 'list', label: 'List', impact: 'Denser' }, { id: 'grid', label: 'Grid', impact: 'More visual' }],
    recommended: 'list' },
    { id: 'filters', question: 'Filters?', options: [{ id: 'side', label: 'Sidebar' }, { id: 'top', label: 'Top bar' }],
      recommended: 'top' },
    { id: 'sort', question: 'Default sort?', options: [{ id: 'new', label: 'Newest' }, { id: 'name', label: 'Name' }] },
  ],
};

test('a decision goes from questions to a form to recorded answers', (t) => {
  const { root, run, questions, decisions } = project(t);
  assert.match(run(['decide', 'form', 'search', '--from', questions('search', SEARCH)]), /Form written to/);
  const html = read(path.join(decisions, 'search.html'));
  assert.ok(html.includes('List or grid? \\u003cb>'));
  assert.ok(!html.includes('__DATA__'));
  assert.match(run(['decide', 'list']), /search\s+0\/3 answered\s+Search page/);

  const answers = path.join(temporaryDirectory(t), 'answers.txt');
  write(answers, 'Here you go:\nDECISIONS search\nlayout = grid | we have images | really\nfilters = later\nsort = ?\n');
  const recorded = run(['decide', 'record', 'search', answers]);
  assert.match(recorded, /Recorded 2 changed answer/);
  assert.match(recorded, /Answer: Grid \(grid\)\n  Comment: we have images \| really/);
  assert.match(recorded, /filters: Filters\?\n  Answer: later/);
  assert.match(recorded, /sort: Default sort\?\n  Answer: open/);
  assert.match(recorded, /1 answered, 1 later, 1 open/);

  // Answers pasted through standard input; an unchanged answer is not counted again.
  const piped = spawnSync(process.execPath, ['.harness/run.mjs', 'decide', 'record', 'search'], {
    cwd: root, encoding: 'utf8', input: 'DECISIONS search\nlayout = grid | we have images | really\nsort = new\n',
  });
  assert.equal(piped.status, 0, piped.stderr);
  assert.match(piped.stdout, /Recorded 1 changed answer/);
  assert.match(read(path.join(decisions, 'search.html')), /"recorded":\{"layout":\{"choice":"grid"/);
  run(['decide', 'form', 'search']);
  assert.match(read(path.join(decisions, 'search.html')), /"sort":\{"choice":"new"/);

  // New questions keep the answers to questions that remain with valid options.
  const replaced = { ...SEARCH, questions: [SEARCH.questions[0], { ...SEARCH.questions[1], options: [
    { id: 'drawer', label: 'Drawer' }, { id: 'top', label: 'Top bar' }] }] };
  run(['decide', 'form', 'search', '--from', questions('replaced', replaced)]);
  const shown = run(['decide', 'show', 'search']);
  assert.match(shown, /layout: .*\n  Answer: Grid/);
  assert.match(shown, /filters: .*\n  Answer: later/);
  assert.doesNotMatch(shown, /sort/);
});

test('bad questions and bad answers are refused without changes', (t) => {
  const { run, questions, decisions } = project(t);
  const broken = [
    { title: 'x', questions: [] },
    { title: 'x', questions: [{ id: 'one', question: 'q', options: [{ id: 'a', label: 'A' }] }] },
    { title: 'x', questions: [{ id: 'one', question: 'q', options: [{ id: 'later', label: 'A' }, { id: 'b', label: 'B' }] }] },
    { title: 'x', questions: [{ id: 'one', question: 'q', options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], recommended: 'c' }] },
    { title: 'x', questions: [{ id: 'One', question: 'q', options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }] }] },
  ];
  for (const [index, value] of broken.entries()) {
    run(['decide', 'form', `broken-${index}`, '--from', questions(`broken-${index}`, value)], { ok: false });
  }
  run(['decide', 'form', 'Bad Name', '--from', questions('ok', SEARCH)], { ok: false });
  run(['decide', 'show', 'missing'], { ok: false });

  run(['decide', 'form', 'search', '--from', questions('search', SEARCH)]);
  const before = read(path.join(decisions, 'search.json'));
  const attempt = (text) => {
    const file = path.join(path.dirname(decisions), `answers-${Math.random()}.txt`);
    write(file, text);
    return run(['decide', 'record', 'search', file], { ok: false });
  };
  assert.match(attempt('DECISIONS other\nlayout = grid'), /for other, not search/);
  assert.match(attempt('DECISIONS search\nlayout = grid\ncolor = red'), /no question color/);
  assert.match(attempt('DECISIONS search\nlayout = table'), /table is not one of list, grid or later/);
  assert.match(attempt('layout = grid'), /starts with "DECISIONS <name>"/);
  assert.match(attempt('DECISIONS search\nlayout: grid'), /Cannot read this answer line/);
  assert.equal(read(path.join(decisions, 'search.json')), before);
});

test('decisions need Git and are shared by every worktree', (t) => {
  const outside = temporaryDirectory(t);
  install(outside, 'generic', { apply: true });
  assert.match(runNode(outside, '.harness/run.mjs', ['decide', 'list'], { ok: false }), /Decisions need Git/);

  const { root, run, questions } = project(t);
  write(path.join(root, '.gitignore'), '.harness/local/\n');
  git(root, 'add', '-A');
  git(root, ...GIT_IDENTITY, 'commit', '-q', '-m', 'chore: start');
  run(['decide', 'form', 'search', '--from', questions('search', SEARCH)]);
  const worktree = path.join(temporaryDirectory(t), 'second');
  git(root, 'worktree', 'add', '-q', '-b', 'feature', worktree);
  assert.match(runNode(worktree, '.harness/run.mjs', ['decide', 'show', 'search']), /0 answered, 0 later, 3 open/);
  assert.ok(!git(root, 'status', '--porcelain', '-uall').includes('decisions'));
});

// Run the form script with a small fake DOM: the copied text must be what "decide record" reads.
function runForm(html, stored = null, language = 'en-US') {
  const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
  const data = html.match(/<script id="data" type="application\/json">([\s\S]*?)<\/script>/)[1];
  const elements = new Map();
  const node = (tag) => {
    const listeners = {};
    return {
      tag, children: [], textContent: '', value: '', checked: false,
      append(...items) { this.children.push(...items); },
      replaceChildren(...items) { this.children = items; },
      addEventListener(type, listener) { listeners[type] = listener; },
      fire(type) { return listeners[type]?.(); },
      select() {},
    };
  };
  const byId = (id) => {
    if (!elements.has(id)) {
      elements.set(id, Object.assign(node('div'), id === 'data' ? { textContent: data } : {}));
    }
    return elements.get(id);
  };
  const storage = new Map(stored ? [['harness-decision:search', stored]] : []);
  const context = {
    document: { getElementById: byId, createElement: node, title: '', execCommand() {}, documentElement: {} },
    localStorage: { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
    navigator: { language, clipboard: { writeText: async () => {} } },
    structuredClone, JSON, Object,
  };
  vm.runInNewContext(script, context);
  return { byId, storage };
}

test('the form copies answers in the format decide record reads', (t) => {
  const { run, questions, decisions } = project(t);
  run(['decide', 'form', 'search', '--from', questions('search', SEARCH)]);
  const html = read(path.join(decisions, 'search.html'));
  const form = runForm(html);
  assert.equal(form.byId('output').value, 'DECISIONS search\nlayout = ?\nfilters = ?\nsort = ?');
  assert.match(form.byId('status').textContent, /3 question\(s\) still open/);
  const french = runForm(html, null, 'fr-FR');
  assert.equal(french.byId('accept-all').textContent, 'Accepter toutes les recommandations');
  assert.equal(french.byId('output').value, form.byId('output').value);
  form.byId('accept-all').fire('click');
  const copied = form.byId('output').value;
  assert.equal(copied, 'DECISIONS search\nlayout = list\nfilters = top\nsort = ?');

  // The draft survives a reload of the same form, and is ignored once answers are recorded.
  const draft = form.storage.get('harness-decision:search');
  assert.equal(runForm(html, draft).byId('output').value, copied);
  const answers = path.join(path.dirname(decisions), 'answers.txt');
  write(answers, copied.replace('sort = ?', 'sort = name | alphabetical'));
  run(['decide', 'record', 'search', answers]);
  run(['decide', 'form', 'search']);
  const refreshed = runForm(read(path.join(decisions, 'search.html')), draft);
  assert.equal(refreshed.byId('output').value, 'DECISIONS search\nlayout = list\nfilters = top\nsort = name | alphabetical');
});
