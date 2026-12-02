# Guestbook

The reference app for one **with** a database. Copy its shape, not its content.

- `_db/schema.ts`: this app's tables. Every table name starts with `guestbook_`.
- `_actions.ts`: a server action that checks the input, writes a row, then calls `refresh()` so the page shows it.
- `_components/entry-list.tsx`: a server component that reads rows with `getDb()`.
- `_components/entry-form.tsx`: a client component that submits to the server action and shows its error.
- `page.tsx`: puts `EntryList` inside `<Suspense>`, which every component that reads the database needs.

After changing `_db/schema.ts`, run `npm run db:generate` and commit the new files in `/drizzle`. See `docs/database.md`.
