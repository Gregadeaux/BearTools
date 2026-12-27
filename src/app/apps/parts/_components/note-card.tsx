import { Card } from "@/components/card";
import type { Approval } from "../_lib/approvals";
import type { Note, Part } from "../_lib/types";
import { ReviewButton } from "./review-buttons";

const SOURCES: Record<Note["sourceType"], string> = {
  vendor: "Vendor",
  guide: "Guide",
  forum: "Forum",
  mentor: "Mentor",
  reasoned: "Worked out by Claude, not quoted from anyone",
};

function appliesTo(note: Note, parts: Part[]): string {
  if (note.level === "part") return `${note.key} ${parts[0]?.name ?? ""}`;
  const some = parts.slice(0, 3).map(({ number }) => number).join(", ");
  return `${note.key}: ${parts.length} parts, such as ${some}`;
}

export function NoteCard({
  note,
  parts,
  seen,
  approval,
  canApprove,
}: {
  note: Note;
  /** The parts this note is shown with. */
  parts: Part[];
  seen: string;
  approval?: Approval;
  canApprove: boolean;
}) {
  const date = approval?.approvedAt.toISOString().slice(0, 10);
  return (
    <Card className="flex flex-col gap-3">
      <h3 className="text-sm font-medium break-words text-accent">{appliesTo(note, parts)}</h3>
      <p className="text-base">{note.text}</p>
      <p className="text-sm text-muted-foreground">
        Source: {SOURCES[note.sourceType]}
        {note.sourceUrl && (
          <>
            {" ("}
            <a href={note.sourceUrl} target="_blank" rel="noreferrer">
              open source
            </a>
            )
          </>
        )}
        . Confidence: {note.confidence}. Last checked {note.lastChecked}.
      </p>
      {approval && (
        <p className="text-sm">
          {approval.current
            ? `Approved by ${approval.reviewer} on ${date}.`
            : `Changed since ${approval.reviewer} approved it on ${date}, so it needs another look.`}
        </p>
      )}
      {canApprove && (
        <ReviewButton
          // A new wording is a new decision, so an old error must not stay on screen.
          key={seen}
          id={note.id}
          seen={seen}
          about={note.id.replaceAll("-", " ")}
          approved={approval?.current ?? false}
        />
      )}
    </Card>
  );
}
