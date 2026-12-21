# Tickets and Git

Use `production/backlog.md` in the current prototype. Keep ID, title, source, status, scope, exclusions, risks, acceptance examples, verification, dates and commit references. Keep dropped work with its reason and reopening condition. A verified change awaits review until accepted. Record the finishing commit before marking work done.

Use `dev` for routine integration, a dedicated branch for a large feature and isolated branches for parallel workers. Check the actual branch first. If the project uses a different layout, ask before changing it. Preserve intermediate commits with ordinary merges. Follow approval boundaries in the shared agreement.

Use conventional commits. For `feat` and `fix`, add a separate `Task: PREFIX-12` line using the project prefix. Stage a matching entry at the top of `production/devlog.md` in the same commit.

    ## PREFIX-12 (Title)
    - What: Observable change
    - Why: User impact or decision
    - Next: Remaining work or none

Run `node .harness/run.mjs commit-check <message-file>` on the proposed message and staged diff. When the harness hooks are enabled, Git runs it on every commit. It checks structure only. Review the content and file scope yourself.

For releases, propose a patch for fixes, a minor for features and a major for breaking changes after stabilization. The user decides when to ship 1.0.0. Obtain changelog approval, verify the release and prepare the version on dev. Merge into main and tag only as authorized. Push and deployment require separate approval.
