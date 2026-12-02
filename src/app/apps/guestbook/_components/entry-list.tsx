import { desc } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { guestbookEntries } from "../_db/schema";

export async function EntryList() {
  const db = await getDb();
  const entries = await db
    .select()
    .from(guestbookEntries)
    .orderBy(desc(guestbookEntries.id))
    .limit(50);

  if (entries.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No messages yet. Be the first.
      </p>
    );
  }

  return (
    <ul className="flex flex-col divide-y divide-border">
      {entries.map((entry) => (
        <li key={entry.id} className="flex flex-col gap-1 py-3">
          <p>{entry.message}</p>
          <p className="text-sm text-muted-foreground">{entry.name}</p>
        </li>
      ))}
    </ul>
  );
}
