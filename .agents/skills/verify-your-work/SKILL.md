---
name: verify-your-work
description: The checks to run before saying a change to BearTools is finished, and how to read and fix each kind of failure (lint, TypeScript, app rules, build). Use at the end of every task, before committing, and whenever npm run verify, the build or CI fails.
---

# Verify your work

"It should work" is not done. Run the checks, read the output, and look at the page.

## 1. Run everything

```bash
npm run verify
```

It runs these in order and stops at the first failure:

| Step | Command | What it catches |
| --- | --- | --- |
| Lint | `npm run lint` | Likely bugs and bad patterns |
| Types | `npm run typecheck` | Wrong props, missing values, typos in names |
| App rules | `npm run check:apps` | An app missing files, unregistered, importing from another app, or with badly named tables |
| Skill copies | `npm run skills:check` | `.claude/skills` differing from `.agents/skills` |
| Build | `npm run build` | Everything the real site would fail on |

You can run any single step while fixing it, then run `npm run verify` again at the end.

## 2. Fix failures properly

Read the **first** error fully: file, line and message. Later errors are often caused by the first.

- **Lint or type error**: fix the code it points at. Don't add `any`, `// @ts-ignore`, `// @ts-expect-error` or `eslint-disable` to make it go away.
- **`check:apps` error**: each one prints a `Fix:` line. Do that.
- **`skills:check` error**: run `npm run skills:sync`. Only ever edit skills in `.agents/skills`.
- **Build error mentioning "Uncached data was accessed outside of `<Suspense>`"**: a component that calls `getDb()` (or reads cookies, headers or the current time) isn't wrapped in `<Suspense>`. Wrap it in the page.
- **Build error about `"use client"`, hooks or event handlers**: a file uses `useState`, `useEffect` or `onClick` without `"use client"` as its first line.
- **"Module not found" for `@ui-sdk/react`**: import from the component's entry, like `@ui-sdk/react/button`.
- **An error you don't understand**: search the docs in `node_modules/next/dist/docs/` or `node_modules/@ui-sdk/react/docs/` for its key words before changing code.

If you tried twice and it still fails, stop and show the person the exact error instead of trying random changes.

## 3. Look at it

Checks can't see whether the page is right.

1. `npm run dev`, open `http://localhost:3000/apps/<slug>`.
2. Use the feature the way a person would, including a wrong input and an empty state.
3. Check the browser console for errors.
4. Check a narrow window (the sidebar becomes a menu button below 1024px).

If you can't open a browser, say so clearly and ask the person to do this step.

## 4. Report honestly

Tell the person:

- What you changed, by file.
- Which commands you ran and whether each passed.
- What you did **not** check.

Never say a check passed if you didn't run it.
