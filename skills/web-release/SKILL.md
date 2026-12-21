---
name: web-release
description: Prepare an app release with a user-facing changelog and rollback checks.
---

Follow `.harness/WORKFLOW.md`.

Identify the actual version source, delivery channel, target environment and previous known-good artifact. Read changes since that release, and check `node .harness/run.mjs tickets --all` for verified tickets still awaiting user acceptance. Rewrite the devlog into user-facing changes and known limitations. Verify clean release inputs, the full test suite, build or packaging, clean start, upgrade and rollback including stored data.

Propose a patch for fixes, a minor for features and a major for breaking changes after stabilization. The user decides when to ship 1.0.0. Show candidate version, changelog, evidence, blockers and exact publication steps. Stop on failed checks or unknown target. After changelog approval, prepare the version on `dev`. Merge into `main`, tag, push and deploy only as each is authorized. After publication verify the reported version and a critical journey. Record the artifact and rollback reference.
