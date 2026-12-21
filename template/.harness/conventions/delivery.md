# Tickets and Git

Track work with the local tickets described in the shared agreement. The Markdown file of a ticket keeps its title, source, scope, exclusions, risks, acceptance checklist, open decisions, dependencies, affected files and evidence. Its state records status, dates and history. Record the finishing commit in the evidence before setting `verified`. A verified change awaits user acceptance. Dropped work keeps its reason and reopening condition. The versioned devlog is the durable record of delivered work. Run `node .harness/run.mjs tickets board --open` for a read-only overview in the browser. Run `node .harness/run.mjs tickets export FILE` before moving to another machine.

Use `dev` for routine integration, a dedicated branch for a large feature and isolated branches for parallel workers. Check the actual branch first. If the project uses a different layout, ask before changing it. Preserve intermediate commits with ordinary merges. Follow approval boundaries in the shared agreement.

Use conventional commits. For `feat`, add a separate `Task: PREFIX-12` line using the project prefix. A `fix` from a ticket adds its line too. A quick fix requested directly needs no ticket: commit it as `fix` without a `Task:` line. Whenever a `Task:` line is present, stage a matching entry at the top of `production/devlog.md` in the same commit.

    ## PREFIX-12 (Title)
    - What: Observable change
    - Why: User impact or decision
    - Next: Remaining work or none

Run `node .harness/run.mjs commit-check <message-file>` on the proposed message and staged diff. When the harness hooks are enabled, Git runs it on every commit. It checks structure only. Review the content and file scope yourself.

For releases, propose a patch for fixes, a minor for features and a major for breaking changes after stabilization. The user decides when to ship 1.0.0. Obtain changelog approval, verify the release and prepare the version on dev. Merge into main and tag only as authorized. Push and deployment require separate approval.
