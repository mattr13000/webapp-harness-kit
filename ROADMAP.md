# Mattr Web Harness roadmap

[Decisions](KNOWLEDGE.md) · [Game kit inventory](PORTING.md) · [Shared agreement](template/.harness/WORKFLOW.md)

Build a standalone harness, use it on real work, then decide when to package it. Measurement comes last. The phase order is agreed.

**Local trial available.** Start with [installation](INSTALL.md) to use the kit or [handoff](HANDOFF.md) to continue its development. See [review results](#local-review) for limits.

## Phase 1 — Standalone harness

Run locally with Claude or Codex, without a server or Notion. Keep the existing installer for disposable trials. DLP Deck is a pilot only. Each row describes an outcome. Prepare technical briefs as work is selected.

The kit tracks its own work with its local tickets. These tables keep the original plan. For live status and the work items outside it (MWH-15 onward), run `node harness.mjs tickets --all` or `node harness.mjs tickets board --open` from the kit root.

### Implemented, awaiting real client review

| ID | Outcome | Depends on | Acceptance example |
| --- | --- | --- | --- |
| MWH-1 | Shared collaboration rules | — | Both leads handle a small fix directly, ask before a significant feature and respect the same approval boundaries. |
| MWH-2 | Development conventions | 1 | A reviewer can locate UI, data, network and configuration changes and explain file boundaries from plain English headers. |
| MWH-3 | Context and skill selection | 1 | A backend fix loads applicable local rules, the ticket and relevant procedures. No UI playbook or token limit is imposed. |
| MWH-4 | Start | 3 | Challenge the stack, capture target devices and stop for approval before setup. |
| MWH-5 | Adopt | 3 | Run before installation. Present features, open work, problems and edge cases with confidence levels. Stop without writes or ticket proposals. |
| MWH-14 | Explore a feature in an existing app | 3 | Create and revisit a Git-ignored experiment. Skip production workflows. Keep source files untouched and require approval to integrate. |
| MWH-7 | Local tickets and handoff (v0) | 1, 3 | Version 0: local tickets in the Git common directory support short summaries, delayed technical briefs, scoped checkpoints and stale-state recovery across worktrees. |
| MWH-6 | Local entry points and documentation | 4, 5 | Both clients can follow an English local guide. Preview, conflicts, repeated setup and the three existing profiles still work. |

### Remaining work

| ID | Outcome | Depends on | Acceptance example |
| --- | --- | --- | --- |
| MWH-8 | Standalone decisions | 3 | A short guide and compact data produce an offline form for three choices. Recover answers by ID, including comments and deferred choices, before a ticket exists. |
| MWH-9 | Supervised orchestration | 7 | Show the proposed roles, models and file boundaries. After approval, isolate parallel work, review and integrate only as authorized. |
| MWH-10 | Guardrails and targeted tests | 2, 3 | Verify scoped changes through shared commands. Preserve useful failures, detect missing checks and avoid unsolicited interactive browsing. |
| MWH-11 | Git and release | 7, 10 | Rehearse a regular merge and version proposal in a fixture. Protect main. Keep commit, integration, push, release and deployment permissions separate. |
| MWH-12 | Visual variants and live catalog | 2, 14 | Critique a supplied mockup, compare ten variants, then implement an approved result separately. Show real component states in the app’s development environment. |
| MWH-13 | Cross-client trial | 6–12 | Complete the pilot below and a small end-to-end feature on an approved test project with the server off. Review gaps before wider use. |

**Next step.** Use the kit on a real project with both clients and collect events (MWH-19), and compare it with a client alone (MWH-26). MWH-7 v0, the static ticket board and the optional Git hooks exist. A GitHub Issues sync for moving between machines comes after the ticket format settles. The existing skill names describe procedures. They do not prove the automation in these tickets is complete.

### Acceptance scenario

1. Use a disposable app copy with no harness. Compare its file paths and contents before and after Adopt. Reject any write, setup action or inferred ticket.
2. In a separate approved setup phase, preview the DLP Deck profile in the copy. Apply twice. Expect zero additions on the second run. Repeat with conflicting instructions in a fixture and verify no partial installation.
3. Give the first client a sample ticket to verify download recovery. Check that it records scope, exclusions and evidence before handoff. Run `node .harness/run.mjs check resume` for the focused check. The separate `node .harness/run.mjs resume` command reads session state. Report the browser journey as unverified unless separately requested.
4. Resume with the other client. Verify the ticket, latest evidence, working state and remaining decision. Repeat with roles reversed and a stale checkpoint. Record an unavailable client as untested.
5. In a disposable Git fixture, verify local data stays out of Git and parallel work stays isolated. Never commit to the source projects. Keep private profiles, cookies and real downloads out of the pilot.
6. On a separate test project, take a small feature from a short approved plan through implementation, relevant tests, review and handoff. Exercise an offline decision form, a prototype and a delegated task in separate scenarios when needed. Use synthetic data and follow the same approvals as real work.

### Use the kit before phase 2

Use phase 1 across real sessions. Check whether the user had to repeat instructions, whether agents loaded unrelated material, whether handoffs lost decisions and whether any checks caused unnecessary work. Review these examples manually with the user. Adjust the kit and agree it is ready before starting distribution. No fixed trial duration or analytics infrastructure is required.

## Phase 2 — Import and distribution

- Let an agent discover a trusted source and install into a new or existing project without manual folder copying.
- Preview changes, preserve existing instructions, separate kit files from customizations and keep local data intact during upgrades and removal.
- Test on a fresh fixture and a customized one. Verify repeated installation and recovery from a conflict. Choose the distribution mechanism after field use. Publication requires a separate decision.

## Phase 3 — Metrics, supervised memory and local dashboard

- Verify each client’s event and usage interfaces with synthetic data. Decide privacy, retention and deletion before collecting real prompts.
- Capture available events through software. Label measurements, estimates and gaps. Track context size over time only as an observation. Never enforce a token threshold, truncate content, block work or inject a budget reminder.
- Provide scoped memory approval, expiry, history and context previews. Keep prompts outside normal context. Request model analysis only for user-initiated project retrospectives. The user transfers lessons to the kit manually.
- Expose project-local tickets, model settings, memory and reports through an optional dashboard. Verify the core still works when closed. Leave multi-project aggregation for a later decision.

## Open decisions

- Decide how intermediate agent commits contribute to the shared devlog without parallel edits to the same file.
- Confirm which checks can run automatically in each client. Keep a direct command for every shared check.
- Decide how existing projects adopt conventions. The initial diagnosis grants no permission to refactor.

## Local review

On 2026-12-21 the kit was ready for local evaluation in a single checkout. The following results cover scripts and fixtures. A live handoff between Claude and Codex and a full browser journey remain untested.

| Evidence | Result |
| --- | --- |
| `npm test` | 41 tests passed on Windows with Node.js 24.22 and Git 2.53. Coverage includes preview, apply, verification, conflicts, repeat setup, profile settings, client parity, context routes, device choice, Explore, checkpoint Git position and drift, missing project settings, devlog heading checks npm through its Windows command shim, and Git hooks on real commits (first commit on main, protected branches, `commit -a`, Husky and existing hooks left untouched), and tickets across real worktrees (sharing, holding, take-over, removed worktree, required notes, concurrent IDs, parallel view, export, static board, per-worktree checkpoints, event log) and the kit-root entry point. |
| [DLP Deck pilot](pilot.mjs) | 39 Python tests passed on a temporary copy with the checkout's `.venv` interpreter. HTTP cleanup warnings for 404 and 415 and a generic extractor warning appeared. The pilot runs installation, resume and unit checks. It does not open a browser or reproduce the source Git history. |
| [Start and Adopt](onboard.mjs) | The script prints instructions and known root names without changing the target. An assistant still has to read the project, review the stack or write the diagnosis. |
| [Local installer](install.mjs) | Verification compares files against the selected profile and kit. It reports intentional edits as differences. It does not test the installed app. |

### Reproduced limitations

- **MWH-7.** Version 0 on 2026-12-21: tickets and the event log live in the Git common directory and are shared by every worktree. One worktree holds a ticket at a time. Resume flags removed worktrees. Checkpoints are per checkout. Not yet covered: a GitHub Issues sync between machines, checkpoint history and comparison of uncommitted changes. Untested with a live Claude and Codex handoff.
- **MWH-10.** Fixed on 2026-12-21: a check whose output reports zero tests now fails (unittest, node --test, pytest, vitest, jest). Other runners that print a different message are not detected. An unconfigured generic profile fails explicitly.
- **MWH-11.** Fixed on 2026-12-21: the staged devlog entry heading must start with the exact ticket ID. A regression test covers an APP-1 entry that mentions APP-2. The check still verifies structure only. Added the same day: a read-only `release` proposal and the web-release procedure ported from GreedOrbit, rehearsed in a fixture (regular merge, fast-forward of main, tag, stop conditions). Push and merge into main stay written rules: no hook can tell whether the user approved them.

### Maintainer notes

- The [shared agreement](template/.harness/WORKFLOW.md) and [conventions](template/.harness/conventions/) guide the assistant. The installer copies optional Git hooks but never enables them. `hooks --enable` refuses to replace other hooks. Hooks cover commit messages and direct commits on `main` only. Preserve user changes and review the staged diff.
- The [delivery guide](template/.harness/conventions/delivery.md) describes the current ticket and devlog format. Keep any existing ticket IDs, titles, status, source, notes, dates and commit references when moving records. No Notion connection is needed.
- Add a skill for a recurring problem. Specify its trigger, inputs and expected result. Keep deterministic checks in shared scripts, test the installed copies and verify behavior in both clients.
