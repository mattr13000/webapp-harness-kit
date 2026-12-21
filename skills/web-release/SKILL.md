---
name: web-release
description: Prepare an app release with a user-facing changelog and rollback checks.
---

Follow `.harness/WORKFLOW.md`. Select context for `web-release` and the affected paths as described there.

Identify the actual version source, delivery channel, target environment and previous known-good artifact. Read changes since that release, and check `node .harness/run.mjs tickets --all` for verified tickets still awaiting user acceptance. Rewrite the devlog into user-facing changes and known limitations. Verify clean release inputs, the full test suite, build or packaging, clean start, upgrade and rollback including stored data.

Show candidate version, changelog, evidence, blockers and exact publication steps. Stop on failed checks or unknown target. Apply only authorized steps. After publication verify the reported version and a critical journey. Record the artifact and rollback reference.
