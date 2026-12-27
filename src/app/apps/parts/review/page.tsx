import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { Card } from "@/components/card";
import { isLead } from "@/lib/auth/access";
import { getMember } from "@/lib/auth/server";
import { NoteCard } from "../_components/note-card";
import { fingerprint, loadApprovals } from "../_lib/approvals";
import { loadCatalog, notesFor } from "../_lib/catalog";
import type { Catalog } from "../_lib/types";

export const metadata: Metadata = { title: "Review advice" };

async function Review() {
  // The account and the catalog both depend on the time, so never prepare this ahead of a visit.
  await connection();
  const member = await getMember();
  if (!member) {
    return (
      <Card>
        <p>Your account could not be checked. Reload the page to try again.</p>
      </Card>
    );
  }
  const canApprove = isLead(member);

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
        <h2 className="text-lg font-medium">Review advice</h2>
        <p>
          Claude gives this advice along with the parts and says whether it is approved, and by
          whom.
        </p>
        <p>
          {canApprove
            ? `Your approvals carry your name, ${member.name}. Approve a note only if you would tell a student the same thing.`
            : "Leads and admins approve it. If a note looks wrong to you, tell one of them."}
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
                  canApprove={canApprove}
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
