import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { Card } from "@/components/card";
import { NoteCard } from "../_components/note-card";
import { SignOutButton } from "../_components/review-buttons";
import { SignInForm } from "../_components/sign-in-form";
import { fingerprint, loadApprovals } from "../_lib/approvals";
import { loadCatalog, notesFor } from "../_lib/catalog";
import { currentReviewer, isReviewSetUp } from "../_lib/reviewer";
import type { Catalog } from "../_lib/types";

export const metadata: Metadata = { title: "Review advice", robots: { index: false } };

async function Review() {
  // Sign-in and the catalog both depend on the time, so never prepare this ahead of a visit.
  await connection();
  // Everything below is private: it must stay behind this check.
  const reviewer = await currentReviewer();
  if (!reviewer) {
    return (
      <Card className="flex flex-col gap-4">
        <h2 className="text-lg font-medium">Review advice</h2>
        {isReviewSetUp() ? (
          <SignInForm />
        ) : (
          <p>Review is not set up yet. A maintainer needs to add review keys: see the app’s README.</p>
        )}
      </Card>
    );
  }

  let catalog: Catalog;
  try {
    catalog = await loadCatalog();
  } catch (error) {
    console.error("parts: review page", error);
    return (
      <Card>
        <p>The parts library could not be read. The server log says why.</p>
      </Card>
    );
  }
  const { parts, notes } = catalog;
  const approvals = await loadApprovals(notes);
  const isApproved = (id: string) => approvals.get(id)?.current ?? false;
  const lists = [
    { value: "drafts", label: "Drafts", empty: "Nothing left to review.", notes: notes.filter(({ id }) => !isApproved(id)) },
    { value: "approved", label: "Approved", empty: "Nothing is approved yet.", notes: notes.filter(({ id }) => isApproved(id)) },
  ];

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-medium">Review advice</h2>
          <SignOutButton />
        </div>
        <p>
          Signed in as {reviewer}. Claude gives this advice along with the parts and says whether it
          is approved, and by whom. Approve a note only if you would tell a student the same thing.
        </p>
      </Card>
      <Tabs defaultValue="drafts">
        <TabsList aria-label="Advice">
          {lists.map(({ value, label, notes: list }) => (
            <TabsTab key={value} value={value}>
              {label} ({list.length})
            </TabsTab>
          ))}
        </TabsList>
        {lists.map(({ value, empty, notes: list }) => (
          <TabsPanel key={value} value={value}>
            <div className="flex flex-col gap-4 pt-2">
              {list.length === 0 && <p className="text-sm text-muted-foreground">{empty}</p>}
              {list.map((note) => (
                <NoteCard
                  key={note.id}
                  note={note}
                  parts={parts.filter((part) => notesFor(part, [note]).length > 0)}
                  seen={fingerprint(note)}
                  approval={approvals.get(note.id)}
                />
              ))}
            </div>
          </TabsPanel>
        ))}
      </Tabs>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense
      fallback={
        <Card>
          <p className="text-sm text-muted-foreground">Loading…</p>
        </Card>
      }
    >
      <Review />
    </Suspense>
  );
}
