// Check the variants comparison page: the explore command that writes it and the choice text it copies.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import vm from 'node:vm';

import { install, read, runNode, temporaryDirectory, write } from './helpers.mjs';

function project(t) {
  const root = temporaryDirectory(t);
  install(root, 'generic', { apply: true });
  write(path.join(root, 'index.html'), 'production');
  const run = (args, options) => runNode(root, '.harness/run.mjs', args, options);
  return { root, run };
}

// Run the page script with a small fake DOM, from the variant templates written by the command.
function runPage(html, stored = null, language = 'en-US') {
  const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
  const node = (properties = {}) => {
    const listeners = {};
    const classes = new Set();
    return {
      children: [], attributes: {}, dataset: {}, style: { setProperty() {} }, textContent: '', value: '',
      classList: { toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)), contains: (name) => classes.has(name) },
      append(...items) { this.children.push(...items); },
      setAttribute(name, value) { this.attributes[name] = value; },
      addEventListener(type, listener) { listeners[type] = listener; },
      fire(type, event = {}) { return listeners[type]?.({ target: this, ...event }); },
      select() {},
      ...properties,
    };
  };
  const templates = [...html.matchAll(/<template class="variant" data-title="([^"]*)" data-direction="([^"]*)">([\s\S]*?)<\/template>/g)]
    .map(([, title, direction, body]) => node({ dataset: { title, direction }, innerHTML: body }));
  const buttons = (attribute, values) => values.map((value) => node({ dataset: { [attribute]: value } }));
  const selections = {
    'template.variant': templates,
    '[data-view]': buttons('view', ['grid', 'single']),
    '[data-width]': buttons('width', ['390', '768', '1280', 'fit']),
    '[data-text]': buttons('text', [...html.matchAll(/data-text="(\w+)"/g)].map((match) => match[1])),
  };
  const elements = new Map();
  const byId = (id) => {
    if (!elements.has(id)) {
      elements.set(id, node(id === 'shared' ? { innerHTML: '<style></style>' } : {}));
    }
    return elements.get(id);
  };
  const documentNode = node({
    body: node({ dataset: { name: html.match(/data-name="([^"]*)"/)[1] } }),
    getElementById: byId, createElement: () => node(), querySelectorAll: (selector) => selections[selector],
    execCommand() {}, title: '',
  });
  const storage = new Map(stored ? [['harness-variants:queue', stored]] : []);
  vm.runInNewContext(script, {
    document: documentNode,
    localStorage: { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
    navigator: { language, clipboard: { writeText: async () => {} } },
    JSON, Object, Array, String, Number, Math,
  });
  const cards = byId('variants').children;
  return { byId, cards, document: documentNode, selections, storage };
}

test('explore writes a comparison page with one template per variant', (t) => {
  const { root, run } = project(t);
  const page = run(['explore', 'queue', '--variants', '3']).trim();
  assert.equal(page, '.harness/local/prototypes/queue/index.html');
  const html = read(path.join(root, page));
  assert.equal(html.match(/<template class="variant" data-title/g).length, 3);
  assert.ok(html.includes('data-name="queue"'));
  assert.ok(!html.includes('__NAME__') && !html.includes('__VARIANTS__'));
  assert.ok(html.includes('data-title="Variant 3"'));

  for (const count of ['1', '21', '2.5', 'ten']) {
    assert.match(run(['explore', 'other', '--variants', count], { ok: false }), /between 2 and 20/);
  }
  assert.ok(!fs.existsSync(path.join(root, '.harness/local/prototypes/other')));
  assert.match(run(['explore', 'queue', '--existing', '--variants', '3'], { ok: false }), /--existing alone/);
  assert.match(run(['explore', 'queue', '--variants', '3'], { ok: false }), /already exists/);
  assert.equal(read(path.join(root, page)), html);
});

test('the page copies favorites in the format the skill reads', (t) => {
  const { root, run } = project(t);
  const html = read(path.join(root, run(['explore', 'queue', '--variants', '4']).trim()));
  const page = runPage(html);
  assert.equal(page.cards.length, 4);
  assert.equal(page.byId('output').value, 'VARIANTS queue\nfavorites = none');
  assert.equal(page.byId('title').textContent, 'queue: 4 variants');

  page.cards[2].star.fire('click');
  page.cards[0].star.fire('click');
  page.byId('comment').value = 'denser\nlist,  bigger buttons';
  page.byId('comment').fire('input');
  assert.equal(page.byId('output').value, 'VARIANTS queue\nfavorites = 1, 3 | denser list, bigger buttons');
  assert.ok(page.cards[2].classList.contains('favorite'));
  assert.equal(page.cards[2].star.attributes['aria-pressed'], 'true');

  // One by one: the left arrow wraps to the last variant, F toggles it, and typing a comment is left alone.
  page.selections['[data-view]'][1].fire('click');
  page.document.fire('keydown', { key: 'ArrowLeft', target: { tagName: 'BODY' } });
  assert.ok(page.cards[3].classList.contains('current'));
  page.document.fire('keydown', { key: 'f', target: { tagName: 'BODY' } });
  page.document.fire('keydown', { key: 'f', target: { tagName: 'TEXTAREA' } });
  page.cards[0].star.fire('click');
  assert.equal(page.byId('output').value, 'VARIANTS queue\nfavorites = 3, 4 | denser list, bigger buttons');

  // The choice survives a reload; favorites beyond the variants on the page are dropped.
  const saved = JSON.parse(page.storage.get('harness-variants:queue'));
  assert.equal(runPage(html, JSON.stringify(saved)).byId('output').value, page.byId('output').value);
  const stale = runPage(html, JSON.stringify({ ...saved, favorites: [2, 9] }));
  assert.equal(stale.byId('output').value, 'VARIANTS queue\nfavorites = 2 | denser list, bigger buttons');

  const french = runPage(html, null, 'fr-FR');
  assert.equal(french.byId('title').textContent, 'queue: 4 variantes');
  assert.equal(french.selections['[data-text]'].find((button) => button.dataset.text === 'copy').textContent, 'Copier mon choix');
  assert.equal(french.byId('output').value, 'VARIANTS queue\nfavorites = none');
});

test('a hand-edited page with no variants still loads', (t) => {
  const { root, run } = project(t);
  const file = path.join(root, run(['explore', 'queue', '--variants', '2']).trim());
  write(file, read(file).replace(/<template class="variant" data-title[\s\S]*?<\/template>/g, ''));
  const page = runPage(read(file));
  assert.equal(page.cards.length, 0);
  page.selections['[data-view]'][1].fire('click');
  page.document.fire('keydown', { key: 'ArrowRight', target: { tagName: 'BODY' } });
  assert.equal(page.byId('output').value, 'VARIANTS queue\nfavorites = none');
});
