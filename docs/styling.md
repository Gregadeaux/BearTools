# Styling

Every mini-app shares one look, in the style of shadcn/ui. It comes from three layers.

| Layer | Provides | Where |
| --- | --- | --- |
| **ui-sdk components** | Behavior: keyboard, focus, accessibility | `@ui-sdk/react/<component>` |
| **ui-sdk stylesheet** | The default look of those components | `@ui-sdk/core/web.css`, imported in `src/app/globals.css` |
| **Tailwind CSS** | Layout and spacing around them | Classes in your JSX |

## The theme

`src/app/globals.css` is the only place the theme is set. It does two things:

1. Sets ui-sdk's `--ui-*` tokens: corner radius, fonts, warm neutral surfaces, and the honey brand color (`--ui-primary`). It also defines the six accent colors apps can choose from.

   The site is light for everyone (`color-scheme: light`). Every color is still written as `light-dark(light, dark)`, so following each visitor's system setting instead is one line: `color-scheme: light dark`.
2. Maps those tokens to Tailwind names, so your classes use the same values.

| Tailwind class | Token | Use for |
| --- | --- | --- |
| `bg-background` | `--ui-background` | Page and card surfaces |
| `text-foreground` | `--ui-foreground` | Normal text |
| `bg-muted` | `--ui-muted` | Hover and subtle fills |
| `text-muted-foreground` | `--ui-muted-foreground` | Secondary text |
| `border-border` | `--ui-border` | Dividers and card edges |
| `border-input` | `--ui-input` | Edges of controls |
| `bg-primary`, `text-primary-foreground` | `--ui-primary`, `--ui-primary-foreground` | Filled, important elements |
| `text-accent`, `border-accent` | `--app-accent` | A highlight in the current app's color |
| `bg-accent-soft` | `--app-accent`, mixed into the background | The tinted fill behind such a highlight |
| `bg-sidebar` | `--sidebar` | The sidebar surface |
| `text-destructive` | `--ui-destructive` | Errors |
| `outline-ring` | `--ui-ring-border` | Focus outlines |
| `rounded-ui` | `--ui-radius` | Corners |

Because colors are tokens, changing the brand later is a few lines in one file. That only holds if no app hard-codes a color, so: no `bg-white`, no `text-gray-600`, no hex codes, no `dark:` variants.

## Accent colors

Each app picks one `accent` in its `manifest.ts`: `amber`, `rose`, `violet`, `blue`, `teal` or `green`. `AppFrame` puts `data-accent="..."` on the app's wrapper, and inside it `text-accent`, `border-accent` and `bg-accent-soft` resolve to that color. The sidebar and overview use the same mechanism for each app's icon.

Use it sparingly: a key number, a status chip, the selected item. Buttons stay in the brand color so actions look the same in every app.

To add a seventh accent: add `--accent-<name>` and a `[data-accent="<name>"]` rule in `globals.css`, the name in `APP_ACCENTS` in `src/lib/apps/types.ts`, and the name in `scripts/new-app.mjs`.

## Using components

```tsx
import { Button } from "@ui-sdk/react/button";

<Button data-variant="solid">Save</Button>   // the main action
<Button>Cancel</Button>                      // a secondary action
<Button data-variant="destructive">Delete</Button>
```

- Find the right component: the table in `.agents/skills/ui-sdk/references/build-interface.md`.
- Learn its parts: `node_modules/@ui-sdk/react/docs/components/<name>.md`.
- What the stylesheet draws for you (icons, sizes): `.agents/skills/ui-sdk/references/styles.md`.

Components show their state as attributes, which Tailwind can target: `data-pressed:bg-muted`, `data-open:...`, `data-disabled:opacity-50`.

## Shared pieces

- `AppFrame` (`src/components/app-frame.tsx`): the title block at the top of every app. Already in each app's `layout.tsx`.
- `Card` (`src/components/card.tsx`): a bordered box.
- `AppIcon` (`src/components/app-icon.tsx`): the app's first letter on a tile in its accent color.
- `DashboardShell` (`src/components/dashboard-shell.tsx`): the sidebar and top bar around every page. Below 1024px the sidebar becomes a menu button that opens a ui-sdk `Drawer`.

If several apps need the same new piece, propose adding it to `src/components` rather than copying it a third time.

## Changing the theme (maintainers)

Edit the `:root` block in `src/app/globals.css`. For example, a different brand color:

```css
:root {
  --ui-primary: light-dark(oklch(0.45 0.15 260), oklch(0.75 0.12 260));
  --ui-primary-foreground: light-dark(oklch(1 0 0), oklch(0.15 0 0));
}
```

Check contrast afterward: text needs 4.5:1 against its background, control edges and focus rings 3:1. The pairs to check are listed in `.agents/skills/ui-sdk/references/styles.md`.

The first three lines of `globals.css` (`@layer ui-sdk;`, the Tailwind import, the `web.css` import) must stay in that order, or Tailwind's reset overrides the component styles.
