---
name: web-explore
description: Quickly prototype a feature, UI variant or technical idea inside an existing app when the user asks for disposable, exploratory, YOLO or quick-and-dirty work.
---

Use the isolation rules in `.harness/WORKFLOW.md`. This is a side experiment in an existing project. Never bootstrap an empty directory or install the harness as part of Explore.

Start directly from the user's idea. Read only the relevant screens, assets, tokens or interfaces for reference. Review a supplied mockup for important gaps before coding. Skip production plans, tickets, checkpoints, lint, test suites, documentation and Git operations.

Run `python .harness/run.py explore NAME` with a short lowercase slug. Write only inside the returned directory. To iterate on a previous experiment, add `--existing` and check for redirected paths inside it before editing. Never replace another experiment.

Make the smallest runnable example. For a visual idea, prefer a self-contained `index.html` with local assets, mock data and simulated interactions. For a technical question, isolate the operation with synthetic inputs. Avoid live services, credentials, production writes and automatic browser exploration. Dependency and external action approvals still apply.

Give the path, how to try it and what is simulated. Let the user iterate, set it aside or promote the idea. Keep abandoned work unless deletion is requested. Promotion returns to normal planning and approval. Reimplement the approved behavior under production rules. Never copy a prototype into production automatically.
