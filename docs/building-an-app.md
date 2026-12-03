# Building a mini-app

This walks through a small app from nothing to done. The example is a tip calculator. Agents: the same steps are in the `create-mini-app` skill, in shorter form.

## 1. Decide what it is

Write one sentence: *"Tip Calculator splits a restaurant bill between friends."* Decide the slug (`tip-calculator`) and whether it needs to remember data. This one doesn't.

## 2. Generate it

```bash
git switch -c tip-calculator/first-version
npm run new:app -- tip-calculator --name "Tip Calculator"
npm run dev
```

Open <http://localhost:3000/apps/tip-calculator>. You'll see an empty card.

Fill in `description` and `authors`, and pick another `accent` color if you don't like the one you were given, in `src/app/apps/tip-calculator/manifest.ts`.

## 3. Build the page

A calculator reacts to typing, so it needs state, so it is a client component. Keep `page.tsx` on the server and put the interactive part in `_components/`:

```tsx
// src/app/apps/tip-calculator/page.tsx
import { Calculator } from "./_components/calculator";

export default function Page() {
  return <Calculator />;
}
```

```tsx
// src/app/apps/tip-calculator/_components/calculator.tsx
"use client";

import { Field, FieldLabel } from "@ui-sdk/react/field";
import { NumberInput } from "@ui-sdk/react/number-input";
import { useState } from "react";
import { Card } from "@/components/card";

export function Calculator() {
  const [bill, setBill] = useState<number | null>(null);
  // ...
}
```

Before writing the `NumberInput`, read `node_modules/@ui-sdk/react/docs/components/number-input.md` for its parts and props. That habit, reading the component's page before using it, is the most important one in this project. The snippet above is deliberately unfinished so that you (or your agent) look it up.

Follow [styling.md](styling.md) for colors and layout.

## 4. Add more pages (if you need them)

A folder with a `page.tsx` is a page:

```text
src/app/apps/tip-calculator/history/page.tsx   →  /apps/tip-calculator/history
```

Link between pages with `Link` from `next/link`.

## 5. Save data (if you need to)

If the app must remember things, see [database.md](database.md). In short: create `_db/schema.ts`, run `npm run db:generate`, read with `getDb()` inside `<Suspense>`, write with a server action. `src/app/apps/batteries/` shows all of it.

## 6. Finish

1. Update the app's `README.md`.
2. Run `npm run verify` and fix what it reports.
3. Try the app: wrong input, empty input, narrow window, keyboard only.
4. Commit and open a pull request (see the `submit-your-work` skill).
5. When a maintainer agrees it's ready, change `status` to `"live"` in the manifest.

## Common mistakes

| Mistake | What happens | Instead |
| --- | --- | --- |
| `useState` in a file without `"use client"` | Build error | Add `"use client"` as the first line of that component file |
| `"use client"` on `page.tsx` for a big page | Works, but everything ships to the browser and can't read the database | Keep the page on the server; make the small interactive part a client component |
| `import ... from "@ui-sdk/react"` | Module not found | Import from the entry: `@ui-sdk/react/button` |
| `bg-white text-black` | Ignores the theme; breaks when it changes | `bg-background text-foreground` |
| Importing from another app | `check:apps` fails | Copy the few lines, or ask for it to be shared |
| Calling `getDb()` outside `<Suspense>` | Build error about uncached data | Wrap the component in `<Suspense>` in the page |
