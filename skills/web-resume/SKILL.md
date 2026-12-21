---
name: web-resume
description: Resume work after a session change or handoff between Claude and Codex.
---

Follow `.harness/WORKFLOW.md`. Select context for `web-resume` and the affected paths as described there.

Run python .harness/run.py resume. Read the active ticket, latest related devlog entry and relevant diff. Compare branch, uncommitted files and current evidence with the checkpoint. Resolve contradictions using the working tree and explicit user decisions. Do not assume approval from an old plan.

Summarize the last verified result, any blocker and the next concrete action. Continue the requested work when authorized. Save a fresh checkpoint at the next handoff without credentials or personal data.
