# Working with AI agents

This project is built to be worked on with AI coding agents, and to teach how to use them well. The agent writes most of the code. You are responsible for what gets merged.

## How this repo helps the agent

| Thing | What it gives the agent |
| --- | --- |
| `AGENTS.md` | The rules, commands and definition of done. Most tools load it automatically |
| `.agents/skills/` | Step-by-step guides for common jobs, loaded when relevant |
| `docs/` | Background and reasons |
| `src/app/apps/elevator`, `batteries` | Working examples to copy |
| `npm run verify` | A way for the agent to check itself |
| Docs inside `node_modules` | Accurate, version-matched docs for Next.js and ui-sdk |

### Which file does my tool read?

| Tool | Instructions | Skills |
| --- | --- | --- |
| Claude Code | `CLAUDE.md` (which loads `AGENTS.md`) | `.claude/skills/` |
| OpenAI Codex | `AGENTS.md` | `.agents/skills/` |
| Gemini CLI | `GEMINI.md` (which loads `AGENTS.md`) | `.agents/skills/` |
| GitHub Copilot | `AGENTS.md` and `.github/copilot-instructions.md` | `.agents/skills/` |
| Cursor, Kimi, DeepSeek-based tools, others | `AGENTS.md` | `.agents/skills/` if supported |

Tools change quickly. If yours doesn't pick the files up by itself, start your first message with: *"Read AGENTS.md and follow it."* For a skill: *"Read .agents/skills/create-mini-app/SKILL.md and follow it."* That works with any model.

## Asking well

A good request says what you want, where, and how you'll know it worked.

> Weak: *make a todo app*
>
> Strong: *Create a mini-app with the slug `todo`. One page: a text field and an Add button, and a list below with a checkbox to mark each item done and a button to delete it. Items are saved in the database. Follow AGENTS.md. When done, run `npm run verify` and tell me what you ran.*

Habits that pay off:

- **Small steps.** Ask for one feature, check it, commit, then ask for the next. Big requests produce big diffs you can't review.
- **Plan first for anything non-trivial.** *"Before writing code, tell me your plan and which files you'll touch."* Correcting a plan is cheap.
- **Point at examples.** *"Do it the way batteries does."*
- **Give the real error.** Paste the full message, not "it doesn't work".
- **Start a fresh conversation** when the agent goes in circles. Long conversations degrade.

## Checking what you get

Agents are confident even when wrong. Before accepting work:

1. **Read the diff** (`git diff`). If you can't explain a change, ask the agent to explain it, and keep asking until you can.
2. **Only your app changed?** Changes outside `src/app/apps/<your-slug>/` need a reason.
3. **Run `npm run verify` yourself.** Don't rely on "all checks pass".
4. **Use the feature in the browser**, including wrong input and a narrow window.
5. **Look for shortcuts**: `any`, `@ts-ignore`, `eslint-disable`, deleted checks, hard-coded colors, a new npm package you didn't ask for.

## What agents get wrong here

| Mistake | Why it happens | What to say |
| --- | --- | --- |
| Outdated Next.js code | Trained on older versions | "Read the guide in node_modules/next/dist/docs first." |
| Invented ui-sdk props, or shadcn/Radix imports | ui-sdk is newer than the model | "Read node_modules/@ui-sdk/react/docs/components/<name>.md and use only what's there." |
| Hand-written `<button>`/`<input>` | Habit | "Use the ui-sdk component." |
| `bg-white`, `text-gray-500` | Habit | "Use the theme tokens in docs/styling.md." |
| Editing shared files to fix an app problem | Shortest path | "Undo that. Solve it inside the app's folder." |
| "Fixing" errors by silencing them | It satisfies the check | "Remove the ignore and fix the cause." |
| Saying it tested when it didn't | No real feedback loop | "Show me the command output." |

Weaker or cheaper models make these mistakes more often. Give them smaller tasks, name the skill to follow, and check more carefully.

## Your responsibilities

- You can explain every line you submit.
- No secrets (keys, passwords, tokens) in prompts, code or commits.
- Don't paste other people's private data into an AI tool.
- Say in your pull request which tool you used and what you verified yourself.
- Follow your school's and course's rules on AI use.

## Improving the instructions

When an agent makes the same mistake twice, the instructions are missing something. Fix the source: add a line to `AGENTS.md` or the relevant skill in `.agents/skills/`, run `npm run skills:sync`, and open a pull request. Keep instructions short and specific; every extra line is something each agent has to read on every task.
