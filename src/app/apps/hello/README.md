# Hello

The reference app for one **without** a database. Copy its shape, not its content.

- `manifest.ts`: name, description and status. Listed in `src/lib/apps/registry.ts`.
- `layout.tsx`: wraps every page of the app in the shared `AppFrame`.
- `page.tsx`: a server component. It only renders the client component.
- `_components/greeter.tsx`: a client component (`"use client"`) because it uses state. It is built from ui-sdk's `Field`, `Input` and `Button`.

Folders that start with `_` are private to the app: Next.js never turns them into pages.
