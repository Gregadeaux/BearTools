# Copilot instructions

The instructions for this repository are in [`AGENTS.md`](../AGENTS.md) at the repository root. Read that file first and follow it. It lists the rules, the commands, the definition of done, and the skills in `.agents/skills/`.

The short version:

- You are working on one mini-app in `src/app/apps/<slug>/`. Stay inside it.
- Use `@ui-sdk/react` components and theme tokens (`bg-background`, `text-muted-foreground`...). No other UI library, no hard-coded colors.
- Run `npm run verify` before saying the work is done.
