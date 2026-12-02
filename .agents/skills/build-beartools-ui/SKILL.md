---
name: build-beartools-ui
description: The look-and-feel rules for every BearTools mini-app. Covers which ui-sdk component to use, the theme tokens that keep dark mode working, layout with Tailwind, and the shared Card and AppFrame. Use before writing or changing any page, form, button, dialog or other UI in this repository.
---

# Build UI the BearTools way

Every mini-app should look like part of the same site. That comes from three things: ui-sdk components, theme tokens, and a few shared pieces.

## 1. Controls come from ui-sdk

Anything a person clicks, types in or opens is a ui-sdk component. Import each from its own entry:

```tsx
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel, FieldDescription, FieldError } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
```

Before using a component:

1. Find it in the table in `.agents/skills/ui-sdk/references/build-interface.md` ("The person needs to..." → component).
2. Read its page: `node_modules/@ui-sdk/react/docs/components/<name>.md`. The Composition section shows how its parts nest. Don't guess parts or props; this library is newer than most models' training data.

Rules:

- There is no root import: `from "@ui-sdk/react"` does not work.
- A text input goes inside a `Field` with a `FieldLabel`. Every control needs a name people can see or an `aria-label`.
- The main button on a screen gets `data-variant="solid"`. A dangerous one gets `data-variant="destructive"`. Others get no variant.
- Don't hand-write `<button>`, `<input>`, `<select>`, `<dialog>` or any `role="..."` widget.
- Don't install another component library or run the shadcn CLI. The shadcn look comes from ui-sdk's stylesheet.

## 2. Colors come from tokens

The site follows the system's light or dark setting automatically. That only works if you use these Tailwind classes instead of fixed colors:

| Use | Class |
| --- | --- |
| Page or card surface | `bg-background` |
| Normal text | `text-foreground` (already the default) |
| Secondary text, hints | `text-muted-foreground` |
| Hover or subtle fill | `bg-muted` |
| Lines and card edges | `border-border` |
| Filled, important things | `bg-primary text-primary-foreground` |
| Errors | `text-destructive` |
| Rounded corners | `rounded-ui` |

Never write `bg-white`, `bg-black`, `text-gray-500`, `border-neutral-200`, a hex code, or `dark:` variants. If you need a color that has no token, ask.

## 3. Layout comes from Tailwind and shared pieces

- `AppFrame` (already in the app's `layout.tsx`) draws the app's title and description. Don't add another page title.
- `Card` from `@/components/card` is the bordered box. Use it to group content: `<Card className="flex flex-col gap-4">`.
- Use Tailwind for spacing and layout only: `flex`, `grid`, `gap-4`, `max-w-md`, `sm:grid-cols-2`.
- Space things with `gap-*` on a flex or grid parent rather than margins on children.
- Text sizes: `text-sm` for secondary text, default for body, `text-lg font-medium` for a section heading. One `h1` per page, and `AppFrame` already has it, so start at `h2`.
- Links are underlined by default. Leave them that way inside text.
- Make it work on a phone: single column by default, more columns from `sm:` or `md:` up.

## 4. Server or client?

- Files are server components unless they start with `"use client"`.
- Add `"use client"` only to the component that needs state, effects or event handlers, and keep that component small. `page.tsx` usually stays a server component and renders it.
- ui-sdk components work in both.

## 5. Look at it

Open the page with `npm run dev`. Check it narrow and wide, in light and dark mode, and using only the keyboard (Tab, Enter, Escape). Text must be easy to read against its background.

## Examples to copy

- A form with state: `src/app/apps/hello/_components/greeter.tsx`
- A form that saves to the server and shows an error: `src/app/apps/guestbook/_components/entry-form.tsx`
- A grid of cards: `src/app/page.tsx`

For anything deeper (building a component ui-sdk doesn't ship, testing, making a page usable by agents), follow the `ui-sdk` skill.
