# Mattr Web Harness

**Local trial available.** To try the kit in an app, follow [INSTALL.md](INSTALL.md). To continue developing the kit in a fresh session, read [HANDOFF.md](HANDOFF.md).

Claude and Codex can each lead work on the same web app. Both use the [shared agreement](template/.harness/WORKFLOW.md), project settings and ten skills. Run one writer per checkout.

The local kit requires Node.js 22 or later. Git is used for project status, staged devlog checks and the pilot. No server, Notion account or npm package is required. The scripts use only Node.js built-in modules.

Node.js scripts handle installation, context paths, prototype folders, configured checks and manual checkpoints. The assistant follows written procedures for planning, code review, approvals and releases. Optional Git hooks check commit messages and protect `main` once enabled. Nothing else is enforced automatically. Test first in one checkout with one writer. See the [local review](ROADMAP.md#local-review) before relying on test results or Git checks.

## Before installation

Give either assistant the local path to [INSTALL.md](INSTALL.md). For example, “Follow the local Mattr Web Harness installation guide at ../webapp-harness-kit/INSTALL.md for this project.” The guide works from a local checkout without a package registry.

Ask the assistant to follow [Start](skills/web-start/SKILL.md) for a new project or [Adopt](skills/web-adopt/SKILL.md) for an existing app. From the kit root, either command prints the selected instructions and known top-level paths. The target directory must exist. These commands do not execute project code or install anything. The assistant performs the analysis.

~~~sh
node onboard.mjs start ../new-app
node onboard.mjs adopt ../existing-app
~~~

Start reviews the stack, confirms the device target and waits for setup approval. Adopt stops after the overview. Setup is a separate user decision.

## Install into a trusted test directory

Run from the kit root with an existing target directory outside the kit.

~~~sh
node install.mjs ../my-app
node install.mjs ../my-app --apply
node install.mjs ../my-app --verify
~~~

Review the preview before applying. Use the same profile for all three commands. The [profiles](profiles/) are `generic` (default, no checks configured), `npm` (expects test and build scripts, adds lint configs) and `dlp-deck` (pilot). Verify before customization. Later changes to installed files, including the devlog, are reported as differences. Verification is read-only.

The installer preserves identical files and stops before writing if it finds conflicts. For an older installation, preview in a fresh directory and review differences before merging. There is no automatic upgrade. The installer copies hook files but never enables them. It does not create remotes or global configuration.

## Work with either assistant

Open the installed project root. Ask in your own words. For example, “Give me a read-only overview of this project and stop.” After setup approval, record the agreed device target with `node .harness/run.mjs devices desktop-first`. Other choices are `desktop-only`, `mobile-first` and `multi-device`. This creates `.harness/devices.json` once. Review later changes directly in that file.

| Task | Claude Code | Codex |
| --- | --- | --- |
| Plan a new project | /web-start | $web-start |
| Inspect an existing app | /web-adopt | $web-adopt |
| Try a disposable feature in an existing app | /web-explore | $web-explore |
| Plan a feature | /web-feature | $web-feature |
| Design components | /web-design-system | $web-design-system |
| Implement a change | /web-implement | $web-implement |
| Verify a journey | /web-qa | $web-qa |
| Review changes | /web-review | $web-review |
| Resume work | /web-resume | $web-resume |
| Prepare a release | /web-release | $web-release |

## Explore a feature

Ask for a disposable prototype inside an existing app. The assistant uses `node .harness/run.mjs explore queue-layout` to create `.harness/local/prototypes/queue-layout/`. The command only prepares the folder. The assistant writes the experiment there using sample data. To continue, use the same name with `--existing`. Existing folders are never overwritten by the command.

To compare visual directions, ask for variants. The assistant first critiques any mockup you supplied, then runs `node .harness/run.mjs explore queue-layout --variants 10`, which writes a comparison page in that folder, and fills in ten clearly different variants. Open the page, switch between grid and one-by-one views or mobile, tablet and desktop widths, mark favorites, add a comment, then copy your choice and paste it in the chat:

```text
VARIANTS queue-layout
favorites = 3, 7 | denser list, bigger buttons
```

An approved variant is reimplemented through normal planning, never copied into production.

Local experiments are Git-ignored. Skip tickets, checkpoints, production lint and test suites. Keep dependencies and external actions subject to approval. Promotion requires a separate production change. Folder isolation is a workflow rule, not an operating system sandbox.

## Inspect the context for a task

Run these examples from an installed project. Substitute the paths you plan to touch.

~~~sh
node .harness/context.mjs web-implement src/api/orders.ts --area backend
node .harness/context.mjs web-review src/ui src/api --area frontend --area backend --client claude
~~~

The assistant selects the task and areas. The command lists paths without printing document contents or changing files. Both skill copies are identical. The default list uses the Codex copy. If skill discovery fails, open the listed skill directly.

1. The root entry points refer to the same working agreement and project settings.
2. Optional `HARNESS.md` files add rules for their directory and descendants. For example, `src/api/HARNESS.md` applies to orders in the first example. Keep module rules specific to that scope.
3. The selected skill and [conventions](template/.harness/conventions/) describe how to work. A backend-only change needs no frontend guide.
4. The assistant reads relevant ticket details, nearby tests and the current diff as needed. Only the resume route lists an existing checkpoint. The command does not ingest conversations or manage native client memory.

## Run checks and hand off work

Configure checks as argument arrays in `.harness/project.json`, for example `["npm", "test"]`. The runner replaces `{node}` with the current Node.js. For Python projects it replaces `{python}` with `HARNESS_PYTHON`, the project's `.venv` interpreter, or `python3` or `python` on the PATH, in that order. On Windows, `.cmd` tools such as `npm` run through `cmd.exe`. Use named checks for focused work. Without names it runs `default_checks`. An empty selection or the first failure stops the command.

A check can also be a list of argument arrays, run in order. `{changed}` becomes the files changed in this checkout: committed since the branch left `dev`, staged, unstaged and untracked, without the harness folders. `{changed:.ts,.css}` keeps those extensions. A command whose `{changed}` is empty is skipped. A passing check prints one line. A failing one prints the end of its output and keeps the full output in `.harness/local/checks/NAME.log`. A run that reports zero tests (`Ran 0 tests`, `tests 0`, `no tests ran`, `No test files found`, `No tests found`) fails.

The `npm` profile adds `.oxlintrc.json` and `prettier.config.mjs` with the game kit settings and a `lint` check on changed files: the dependency-free [style](template/.harness/lint/style.mjs) and [color](template/.harness/lint/colors.mjs) scripts, then oxlint and prettier through `npx --no-install`. The project needs `oxlint` and `prettier` as dev dependencies, installed only with the user's approval. `lint-all` scans `src`. The `lint` settings in `.harness/project.json` set the scanned files (`files`, default `src/**`), the design token files allowed to hold color literals (`tokens`), `max_line_length` and `tab_width`.

~~~sh
node .harness/run.mjs checkpoint --task "APP-7 Search" --done "API tested" --next "Check empty results"
node .harness/run.mjs resume
node .harness/run.mjs check
~~~

Each checkpoint lives in `.harness/local/checkpoint.md` and replaces the last one in that checkout. It records the save time, ticket, branch and commit. Resume warns when the branch or commit has changed since. Checkpoints and local QA evidence are Git-ignored. Follow the [delivery guide](template/.harness/conventions/delivery.md) for commits.

## Track tickets

Tickets are local and shared by every worktree of a repository. They live in the Git common directory under `.git/harness/tickets/`, so they need Git and never appear in commits.

~~~sh
node .harness/run.mjs ticket new "Search by name" --depends-on APP-3
node .harness/run.mjs ticket start APP-12
node .harness/run.mjs ticket status APP-12 verified --evidence "npm test: 42 passed"
node .harness/run.mjs tickets --parallel
node .harness/run.mjs tickets board --open
node .harness/run.mjs tickets export ../tickets-backup.md
~~~

Each ticket has two files. `APP-12.md` is the plan: user view, `## Acceptance checklist`, `## Open decisions`, `Depends on:` line, `## Affected files` list and technical brief. Agents edit it freely. `APP-12.json` is the state: status, holder, dates and history. Only the commands change it. Statuses are `todo`, `in-progress`, `blocked`, `verified`, `done` and `dropped`. `blocked` needs a reason, `verified` needs evidence and every acceptance box ticked with its own evidence, `done` needs the user's acceptance and `dropped` needs acceptance, a reason and a reopening condition.

One worktree holds a ticket at a time. Starting it elsewhere is refused unless `--take-over` is used with user approval. Resume flags tickets held by a removed worktree. `tickets --parallel` lists startable tickets, what the others wait for and planned files shared with other work.

Every ticket change, check, checkpoint, commit check and refused commit is appended to `.git/harness/events.jsonl` with its time, worktree and branch. No model is called. These events are the base for later local metrics.

`tickets board` writes a static page to `.harness/local/tickets.html`: one column per status, and the full ticket with its status notes in a dialog when a card is clicked. The page embeds its data and needs no server or network. Run the command again to refresh it. `--open` opens it in the default browser.

The ticket system deliberately stays small. It has no search, editing interface, notifications, attachments or sync between machines. Use `tickets export` before changing machines. A GitHub Issues sync is planned as an optional addition.

## Orchestrate

Say "orchestrate" or "parallélise": the [web-orchestrate](skills/web-orchestrate/SKILL.md) procedure proposes a batch of tickets, launches workers in their own worktrees after approval, reviews their branches and merges them as authorized. The kit never starts an agent itself: the client's delegation tool does.

```sh
node .harness/run.mjs orchestration
node .harness/run.mjs orchestration --worker "codex MODEL" --reviewer "claude MODEL" --max 3
node .harness/run.mjs tickets --parallel
node .harness/run.mjs ticket scope APP-3 work/APP-3
```

`orchestration` in `.harness/project.json` starts empty. On the first run the lead asks for the worker and reviewer client and model (or `auto`, where the lead chooses and says why) and how many workers run at once, then saves the answer. `tickets --parallel` groups startable tickets into batches with no shared affected files, lists tickets that need affected files or an acceptance checklist before a worker can take them, and holds back tickets that share files with work in progress. `ticket scope` lists the commits and files a worker branch changed since `dev` and flags files outside the ticket's affected files (the devlog is expected).

## Decide offline

With three or more open product choices, the agent writes compact questions and opens a static form instead of asking one by one. The [decision guide](template/.harness/conventions/decisions.md) gives the input and output formats.

```sh
node .harness/run.mjs decide form search-page --from questions.json --open
node .harness/run.mjs decide record search-page answers.txt
node .harness/run.mjs decide show search-page
node .harness/run.mjs decide list
```

The form shows each option with its impact and the recommendation, a "decide later" choice and a comment field. It can accept every recommendation at once, keeps a draft in the browser, and follows the browser language (English or French). "Copy answers" gives a short `DECISIONS name` text to paste in the chat. Recording refuses unknown questions or options and refreshes the form. Decisions live beside the tickets in `.git/harness/decisions/`, shared by every worktree and out of Git, so they can be recovered by name before any ticket exists. No server is involved.

## Release

Releases follow the [web-release](skills/web-release/SKILL.md) procedure, ported from a game project: a `chore: release vX.Y.Z` commit on `dev`, `main` fast-forwarded to it and an annotated tag, with a stop at every failed condition and an approved changelog before any version change. Project-specific parts live in `production/release.md`: version source, changelog file, release checks, delivery channel and rollback. Fill it in with the user before the first release.

```sh
node .harness/run.mjs release
node .harness/run.mjs release --version 1.0.0
```

The command is read-only: it never fetches, commits, tags or pushes. It refuses with every stop condition it finds (not on `dev`, uncommitted work, `dev` behind its upstream, `main` holding commits not on `dev`, nothing since the last tag, existing tag). Otherwise it proposes the next version from the conventional commits since the last `vX.Y.Z` tag: a `feat` bumps the middle digit, anything else the last one. It never proposes 1.0.0 or a new major, and flags breaking changes for the user to decide. It lists the commits, the devlog entries to rewrite into the changelog, shipped tickets and those still awaiting acceptance, and warns when `package.json` disagrees with the last tag.

## Enable Git hooks

Hooks are optional and need user approval. From the project root, with Git initialized:

~~~sh
node .harness/run.mjs hooks --enable
node .harness/run.mjs hooks
node .harness/run.mjs hooks --disable
~~~

Enabling sets `core.hooksPath` to `.harness/git-hooks` for this repository only. The `commit-msg` hook runs `commit-check`: a `feat` commit needs a `Task:` line, a `fix` may skip it for a quick change, and any `Task:` line needs a matching staged devlog entry. Each check is logged, including fixes committed without a ticket. The `pre-commit` hook refuses direct commits on `main`, except the first commit of a new repository. Set `protected_branches` in `.harness/project.json` to protect other names, for example `["master"]`. Merges are not blocked. Approval rules still apply.

The command refuses to replace another `core.hooksPath`, such as Husky, or existing hooks in `.git/hooks`. In that case, call `node .harness/run.mjs commit-check "$1"` and `node .harness/run.mjs branch-check` from those hooks. `git commit --no-verify` skips the hooks. Use it only when the user asks.

## Test the kit

Run `npm test` (or `node --test "tests/*.test.mjs"`) from the kit root. Edit each [skill](skills/) once. The installer copies it into both client trees.

The kit tracks its own work with its local tickets. The installer refuses to install into the kit, so [harness.mjs](harness.mjs) runs the template commands on the kit repository with its own [settings](.harness/project.json): `node harness.mjs tickets`, `node harness.mjs tickets board --open`, `node harness.mjs check`. It sets `HARNESS_ROOT`, which the commands read once and remove so checks never inherit it.

Keep local trial projects, such as clones compared with and without the kit, in `trials/`. Git ignores the folder, and the installer accepts a project folder under it although it is inside the kit. Clone with `git clone` and remove the `origin` remote so nothing is pushed back to the source.

For the optional [DLP Deck pilot](examples/dlp-deck.md), use a trusted checkout and its existing environment. In PowerShell:

~~~powershell
node install.mjs ../dlp-deck-video-extractor --profile dlp-deck
node pilot.mjs ../dlp-deck-video-extractor
~~~

The first command previews changes. The pilot copies tracked working files, including local edits, into a temporary directory. It installs there, runs resume and the Python suite with the checkout's `.venv` interpreter (or `--python PATH`), and removes the copy. Untracked files stay out of the copy. The pilot does not exercise the full browser journey.

Adapted from [gamedev-harness-kit](https://github.com/mattr13000/gamedev-harness-kit) at dde67d3. [MIT license](LICENSE).
