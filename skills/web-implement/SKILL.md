---
name: web-implement
description: Implement an approved application ticket and verify its acceptance criteria.
---

Follow `.harness/WORKFLOW.md`. Select context for `web-implement` and the affected paths as described there.

For ticket work, run `node .harness/run.mjs ticket show ID`, read its Markdown plan and run `ticket start ID`. For a small direct fix, use the requested outcome. Map each criterion to an observable assertion and find the nearest existing tests. For bugs capture the failure first. For a contract change trace callers and stale clients. Implement a small vertical slice using existing patterns.

Run named checks via node .harness/run.mjs check <name>, then the default checks where appropriate. Use web-qa only for relevant journey checks. Use interactive browsing only on request. Review the diff for unrelated edits, sensitive data and stale docs. Return a criterion-by-criterion result. List the product choices you made without the user and add them to the ticket's `## Open decisions`. Tick each box of the ticket's acceptance checklist only once its evidence exists, as `- [x] Requirement. Evidence: ...`. Leave a box unchecked rather than stretch it. When checks pass, record the evidence and run `ticket status ID verified --evidence "..."`. It is refused while a box is unchecked or names no evidence. Leave `done` to the user's acceptance. Report any pending devlog work.
