# Install Mattr Web Harness from a local checkout

Claude and Codex use this same guide. Use Node.js 22 or later. No npm package is installed. Run the first two sections from the trusted kit directory containing this guide. Replace `../my-app` with the user's existing target directory outside the kit. Quote paths containing spaces. Keep the same target and profile throughout.

## 1. Choose the entry point

Read the [shared agreement](template/.harness/WORKFLOW.md). Before installation, read the selected instructions from this kit. Do not expect any harness files in the target.

- New app: run `node onboard.mjs start "../my-app"`. Follow [Start](skills/web-start/SKILL.md). Review the stack and device targets. Get approval for the proposed setup before writing.
- Existing app: run `node onboard.mjs adopt "../my-app"`. Follow [Adopt](skills/web-adopt/SKILL.md). Give the read-only overview and stop. Continue only when the user requests setup.
- Already installed: open the project root and use its working agreement. For a disposable feature, follow [Explore](skills/web-explore/SKILL.md). Do not reinstall to start an experiment.

If the user already approved setup for this target, reuse that approval within scope. Confirm any missing device choice before setup. Never infer permission to change dependencies, initialize Git, push or publish.

## 2. Preview, apply and verify

Use `generic` for an unconfigured project, `npm` for an npm project with test and build scripts (it also adds `.oxlintrc.json`, `prettier.config.mjs` and a `lint` check that needs `oxlint` and `prettier` as dev dependencies, after the user approves them), or `dlp-deck` only for the disposable pilot. Inspect the [profile](profiles/) before selecting it. The installer never runs project commands.

~~~sh
node install.mjs "../my-app" --profile generic
~~~

Check the printed destination and planned files. A profile can print next steps, such as dev dependencies to add. The installer never runs them: ask the user before running any of them. If a path conflicts, preserve it and stop. Compare the kit files with the existing project rules and propose a separate merge for approval. Never delete or rename user instructions to force installation.

After approval, apply the reviewed plan and verify the fresh installation before customizing it.

~~~sh
node install.mjs "../my-app" --profile generic --apply
node install.mjs "../my-app" --profile generic --verify
~~~

Verification checks every expected file, allowing LF and CRLF line endings. Extra files are ignored. It reports missing files and conflicts without repairing them. A repeated apply on a matching installation creates zero files. Later edits to project settings, devlog or instructions can cause expected differences. Tickets live in Git and are never checked. Review them before taking any action. This command does not test the app or upgrade the kit.

## 3. Check both local routes

Switch to the installed project root.

~~~sh
node .harness/context.mjs web-adopt --client claude
node .harness/context.mjs web-adopt --client codex
~~~

Both lists should point to the same agreement and settings. The skill paths use `.claude/skills/` and `.agents/skills/` respectively. If the client does not discover a skill, read the listed file directly. The commands verify paths only.

Record the approved device target with `node .harness/run.mjs devices TARGET`. Use `desktop-only`, `desktop-first`, `mobile-first` or `multi-device`. Keep existing settings if they differ and ask before changing them.

Review `.harness/project.json` before running checks. The generic profile starts empty. Configure only real project commands. Report any gaps and stop at the agreed setup boundary.
