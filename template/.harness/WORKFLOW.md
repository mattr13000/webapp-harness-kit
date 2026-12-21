# Shared working agreement

Claude and Codex can each lead a session. Use the user's language in conversation. Write project content in plain English, including comments, briefs, logs and commits. Preserve original text in localization, quotes, user data and raw prompts.

## Choose the next action

- A clear small fix authorizes the scoped edit and focused checks. Respect requests to plan first. A review or diagnosis stays read-only.
- For a significant feature, check assumptions and point out omissions. Show a short plan with outcomes, exclusions and risks. Wait for approval before coding. Split work by testable outcomes. Detail only the next ticket. Handle technical subtasks yourself.
- Ask one question at a time. Recommend a choice and explain its impact. With three or more open choices, offer a decision form if available. Otherwise stay in chat. Honor prior answers within their scope. Ask again for material scope changes.
- For new projects, challenge the stack and confirm target devices before setup. For adoption, report features, open work, problems and edge cases, then stop. No writes, setup or ticket proposals.
- For disposable work in an existing app, use Explore immediately. Skip production planning, tickets, checks and checkpoints. Only write under the selected `.harness/local/prototypes/` folder. Use sample data. Return to the normal workflow before integrating.

## Select context

Use the smallest relevant route. Run `node .harness/context.mjs SKILL [PATH ...]` from the project root. Add `--area frontend` or `--area backend` for the layers touched. Repeat for both. Use `--client claude` to list the Claude copy. Both copies have the same content. The command lists paths. Read those needed for the current step, skipping files already in context.

| Request | Skill |
| --- | --- |
| Plan a new project | web-start |
| Understand an existing project | web-adopt |
| Try an idea in an existing project, including YOLO or throwaway work | web-explore |
| Plan a feature | web-feature |
| Design production components or review a mockup | web-design-system |
| Fix or implement | web-implement |
| Check a user journey | web-qa |
| Review changes | web-review |
| Resume or switch leads | web-resume |
| Prepare a release | web-release |

If the tool is unavailable, open the matching skill directly, for example `.agents/skills/web-review/SKILL.md` or its Claude copy. Under `.harness/conventions/`, read development and verification for implementation or review, frontend or backend for the layers touched, and delivery for Git work. Read applicable project instructions and optional `HARNESS.md` files along the affected paths, from general to specific. Recheck when entering another module. Local conventions refine the common rules within their scope.

Read `.harness/project.json` for stack, checks and any configured guide. Use `.harness/devices.json` for agreed screen targets when present. Use the relevant parts of the guide, code map, active ticket, diff and nearby tests. Load the checkpoint at handoff. Leave unrelated history, other skills and raw prompt logs out of the task.

## Respect boundaries

- Preserve unrelated edits. Use one writer per checkout. A local exception stays local. Do not turn it into a project rule without consent.
- Ask before adding any runtime or development dependency. Explain purpose, alternatives, maintenance, size, license and security. An explicit approval in the plan counts.
- Before delegation, propose roles, models, file ownership, dependencies and checks. Wait for approval. Isolate parallel workers in separate worktrees. Give each a scoped brief and review the combined result.
- Use `dev` for integration. Never commit directly on `main`. The only exception is an approved new repository: make its initial commit on `main`, then create `dev` from it. Only delegated workers may commit their scoped work without a separate request, on their own temporary branches. Get approval for all other commits, integration, tagging, push, publication, deployment and external ticket edits. Preserve intermediate commits. Enable the harness Git hooks only with user approval, and never skip them with `--no-verify` unless the user asks. Before Git delivery read `.harness/conventions/delivery.md`.
- Never weaken checks to pass. Use isolated fixtures and redact evidence. Match verification to impact. Only explore a browser interactively when the user asks.

## Report and resume

Keep routine bookkeeping quiet. Report changed behavior, verification, skipped checks and risks. Distinguish technical readiness from user acceptance. Record open product choices under the ticket's `## Open decisions` and ask about those that block the work. In the final report, list the product choices you made without the user and the option you took, so the user can confirm or change them.

Track production work in local tickets with `node .harness/run.mjs ticket ...`. They are shared by every worktree of the repository and stay out of Git. After the user approves a plan, create one ticket per testable outcome with `ticket new`, then fill the user view in the printed Markdown file. Prepare the technical brief when the ticket is selected, keeping its `Depends on:` line and `## Affected files` list current. Run `ticket start ID` before working on it. Never edit the ticket JSON by hand. Set `verified` with evidence when checks pass and every box of the acceptance checklist is ticked with its evidence. Set `done` or `dropped` only after the user accepts, and record their words with `--accepted`. Use `--take-over` and `ticket release` only with user approval. Before proposing parallel work, run `tickets --parallel`.

At meaningful transitions during authorized production work, save progress with `node .harness/run.mjs checkpoint --task "ID and title" --done "verified result" --next "next action" --blocked "open decision or none"`. Skip writes during read-only tasks and skip checkpoints in Explore. At handoff run `node .harness/run.mjs resume`. It shows this checkout's checkpoint and Git drift, tickets held here, tickets awaiting user acceptance and tickets held by a removed worktree. Compare the checkpoint with the actual branch, diff and evidence.
