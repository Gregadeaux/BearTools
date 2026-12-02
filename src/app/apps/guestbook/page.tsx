import { Suspense } from "react";
import { Card } from "@/components/card";
import { EntryForm } from "./_components/entry-form";
import { EntryList } from "./_components/entry-list";

export default function Page() {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card>
        <EntryForm />
      </Card>
      <Card>
        <h2 className="mb-2 font-medium">Messages</h2>
        {/* Database reads happen per request, so they need a Suspense boundary. */}
        <Suspense
          fallback={<p className="text-sm text-muted-foreground">Loading…</p>}
        >
          <EntryList />
        </Suspense>
      </Card>
    </div>
  );
}
