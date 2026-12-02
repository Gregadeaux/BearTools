---
name: submit-your-work
description: Saves work with git and shares it as a pull request on GitHub, the BearTools way - one branch per task, small commits, verify first, never push to main. Use when someone asks to commit, save, push, share, hand in or open a pull request for their changes.
---

# Submit your work

Only commit, push or open a pull request when the person asks you to.

## 1. Work on a branch

Never commit to `main` directly.

```bash
git status
git switch -c grade-tracker/add-course-form
```

Name the branch `<app-slug>/<what-it-does>`. If you're already on a branch for this task, stay on it.

## 2. Check what changed

```bash
git status
git diff
```

Read the whole diff. Look for:

- Files outside your app's folder that you didn't mean to change. Undo those.
- Secrets: API keys, passwords, tokens, `.env.local`. Never commit them. If one was committed, tell the person immediately; removing it later is not enough.
- Leftovers: `console.log`, commented-out code, test data.

## 3. Verify

```bash
npm run verify
```

Don't commit work that fails. See the `verify-your-work` skill.

## 4. Commit

Add files by name so nothing sneaks in:

```bash
git add src/app/apps/grade-tracker drizzle src/lib/apps/registry.ts
git commit -m "grade-tracker: add course form"
```

- Message format: `<app-slug>: <what changed>`, written as a short command ("add", "fix", "remove"). Use `platform:` for shared code and `docs:` for documentation.
- One idea per commit. If the message needs "and", make two commits.
- If you changed a `_db/schema.ts`, the new files in `drizzle/` go in the same commit.

## 5. Push and open a pull request

```bash
git push -u origin grade-tracker/add-course-form
gh pr create --fill
```

In the pull request description, say what the change does, how you tested it, and include a screenshot for UI changes. If AI wrote most of it, say which tool and what you checked yourself.

GitHub runs `npm run verify` on every pull request. If it fails there, open the failed step, read the error, fix it locally, commit and push again.

## Don't

- Don't `git push --force`, `git reset --hard`, or delete branches unless the person explicitly asks and understands what will be lost.
- Don't merge your own pull request unless a maintainer said you may.
- Don't resolve a merge conflict by picking a side blindly. Read both versions; if it's in a file outside your app, ask.
