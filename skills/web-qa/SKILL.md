---
name: web-qa
description: Validate a browser journey across UI, API and persisted state with reproducible evidence.
---

Follow `.harness/WORKFLOW.md`. Select context for `web-qa` and the affected paths as described there.

Choose checks by impact. Use existing automated tests where relevant. Explore interactively only on explicit request. For a requested full journey, use a temporary profile, fixtures and isolated storage. Record build, viewport, locale and initial state. Exercise success plus the most costly failure and its recovery. Include keyboard navigation, focus after transitions, accessible errors, refresh and narrow layout for visible changes. Wait for observable states.

Compare the displayed result with the API response and persisted effect. Check double submission and stale responses where applicable. Save redacted evidence in production/qa/evidence/ by ticket. Return a table of expected, observed, evidence and pass/fail/blocked. State explicitly when a browser or dependency was unavailable. Clean up only test resources.
