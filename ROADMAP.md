# Mattr Web Harness roadmap

Build a standalone harness, use it on real work, then decide how to distribute it. Measurement comes last.

## Phase 1 — Standalone harness (current)

Runs locally with Claude or Codex, without a server. Available now: shared collaboration rules and conventions, context selection, Start, Adopt and Explore, local tickets with per-checkout checkpoints, offline decision forms, supervised orchestration, configured checks and lint, optional Git hooks, a release proposal and visual variants.

Next: use the kit on real projects with both clients. Check whether instructions had to be repeated, whether agents loaded unrelated material, whether handoffs lost decisions and whether checks caused unnecessary work. Adjust the kit before starting phase 2.

## Phase 2 — Import and distribution

- Let an agent discover a trusted source and install into a new or existing project without manual folder copying.
- Preview changes, preserve existing instructions, separate kit files from customizations and keep local data intact during upgrades and removal.
- Verify repeated installation and recovery from a conflict on fresh and customized projects.

## Phase 3 — Metrics, supervised memory and local dashboard

- Capture available client events. Label measurements, estimates and gaps. Decide privacy, retention and deletion before collecting real prompts.
- Never enforce a token threshold, truncate content, block work or inject a budget reminder.
- Provide scoped memory approval, expiry, history and context previews.
- Expose project-local tickets, model settings, memory and reports through an optional dashboard. The core keeps working without it.

## Known limitations

- Coverage comes from scripts and fixture tests (`npm test`). A live handoff between Claude and Codex and a full browser journey are untested.
- Tickets and the event log live in the Git common directory and are shared by every worktree of one clone. There is no sync between machines yet. Checkpoints are per checkout and keep no history.
- A check that reports zero tests fails for unittest, node --test, pytest, vitest and jest. Other runners that word it differently are not detected.
- The staged devlog check verifies structure only, not content.
- Git hooks cover commit messages and direct commits on `main`. Push and merge approvals stay written rules: no hook can tell whether the user approved them.
- [Start and Adopt](onboard.mjs) print instructions without changing the target. The assistant still reads the project and writes the diagnosis.
- [Installer](install.mjs) verification compares files against the profile and kit. It does not test the installed app.
