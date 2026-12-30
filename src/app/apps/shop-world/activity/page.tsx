import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card } from "@/components/card";
import { getDb } from "@/lib/db/client";
import {
  canUndo, DEEDS, loadLog, loadNames, loadOpenFlags, loadThings, thingKey, type LogRow, type Thing,
} from "../_server/activity";
import { readId } from "../_server/check";
import { PICTURES } from "../_server/data";
import { findMe, type Asker } from "../_server/me";
import { canSweep, findPerson, loadPosted, loadSweeps } from "../_server/sweep";
import type { Db } from "../_server/store";
import { Filters, FinishFlag, HideAll, HideOrRestore, RestoreAll, When } from "./_controls";
import { sentence } from "./_words";

export const metadata: Metadata = { title: "Who did what" };

const HERE = "/apps/shop-world/activity";
type Names = Map<number, string>;

const thingLink = (shopId: number, pieceId: number | null) =>
  `/apps/shop-world?shop=${shopId}${pieceId ? `&idea=${pieceId}` : ""}`;

/** One click shows everything this person did. */
function Person({ id, names }: { id: number; names: Names }) {
  return (
    <Link href={`${HERE}?person=${id}#log`} className="font-medium">
      {names.get(id) ?? "Someone"}
    </Link>
  );
}

const KIND_WORDS = { piece: "Card", reply: "Reply", build: "Build", shop: "Shop", area: "Subsystem" } as const;

function Flagged({ thing, flags, names }: { thing: Thing; flags: { id: number; by: number; why: string; at: number }[]; names: Names }) {
  return (
    <li className="flex flex-col gap-3 rounded-ui border border-border p-4">
      <div className="flex flex-col gap-1">
        <p className="text-sm text-muted-foreground">
          {KIND_WORDS[thing.kind]} by <Person id={thing.by} names={names} />
          {thing.hidden && `, already hidden by ${names.get(thing.hidden.by ?? 0) ?? "someone"}`}
        </p>
        <p className="font-medium break-words">
          <Link href={thingLink(thing.shopId, thing.pieceId)}>{thing.title}</Link>
        </p>
        {thing.text && <p className="text-sm break-words whitespace-pre-line">{thing.text}</p>}
        {thing.picture && (
          <p className="text-sm">
            <a href={PICTURES + thing.picture} target="_blank" rel="noopener noreferrer">See the picture</a>
          </p>
        )}
      </div>
      <ul className="flex flex-col gap-1 text-sm">
        {flags.map((flag) => (
          <li key={flag.id} className="break-words">
            <Person id={flag.by} names={names} /> flagged it{flag.why ? `: ${flag.why}` : ""}{" "}
            <span className="text-muted-foreground"><When at={flag.at} /></span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <HideOrRestore target={thing} about={thing.title} isHidden={thing.hidden !== null} />
        <FinishFlag id={flags[0].id} about={thing.title} />
      </div>
    </li>
  );
}

function LogLine({ row, thing, names }: { row: LogRow; thing: Thing | undefined; names: Names }) {
  const { before, about, after, texts } = sentence(row);
  const detail = (row.detail ?? {}) as { pieceId?: number; writtenBy?: number };
  const pieceId = row.targetKind === "piece" ? Number(row.targetId) : (detail.pieceId ?? null);
  const aboutLink = row.shopId
    ? thingLink(row.shopId, pieceId)
    : row.targetKind === "person" && `${HERE}?person=${row.targetId}#log`;
  const nowCalled = names.get(row.personId);
  return (
    <li className="flex flex-col items-start gap-2 border-t border-border py-3 sm:flex-row sm:justify-between sm:gap-4">
      <div className="flex max-w-full min-w-0 flex-col gap-1">
        <p className="break-words">
          <Link href={`${HERE}?person=${row.personId}#log`} className="font-medium">{row.name}</Link>
          {nowCalled !== row.name && ` (now ${nowCalled})`} {before}{" "}
          {about && (aboutLink ? <Link href={aboutLink}>{about}</Link> : about)}
          {after}
        </p>
        {detail.writtenBy !== undefined && detail.writtenBy !== row.personId && (
          <p className="text-sm">Written by <Person id={detail.writtenBy} names={names} /></p>
        )}
        {texts.map(({ label, text }) => (
          <p key={label} className="rounded-ui bg-muted px-3 py-2 text-sm break-words whitespace-pre-line">
            {label && <span className="block text-muted-foreground">{label}</span>}
            {text}
          </p>
        ))}
        {row.action === "upload" && (
          <p className="text-sm">
            <a href={PICTURES + row.targetId} target="_blank" rel="noopener noreferrer">See the picture</a>
          </p>
        )}
        <p className="text-sm text-muted-foreground">
          <When at={row.at.getTime()} />
          {thing?.hidden && (thing.kind === "shop" || thing.kind === "area" ? ", archived now" : ", hidden now")}
        </p>
      </div>
      {thing && <HideOrRestore target={thing} about={thing.title} isHidden={thing.hidden !== null} />}
    </li>
  );
}

const HOUR_MS = 3_600_000;

/** For when someone floods the shop: hides everything they posted, or puts it back. */
async function Sweeps({ db, me, personId }: { db: Db; me: Asker; personId: number }) {
  const person = await findPerson(db, personId);
  if (!person || !canSweep(me, person.role)) return null;
  const [posted, sweeps] = await Promise.all([loadPosted(db, person.id), loadSweeps(db, person.id)]);
  if (posted.length === 0 && sweeps.length === 0) return null;
  const now = new Date().getTime();
  const choices = [
    { when: "in the last hour", since: now - HOUR_MS },
    { when: "in the last day", since: now - 24 * HOUR_MS },
    { when: "ever", since: null },
  ].map((one) => ({ ...one, count: posted.filter((at) => at >= (one.since ?? 0)).length }));
  return (
    <section aria-labelledby="sweeps" className="flex flex-col gap-3 rounded-ui border border-border p-4">
      <h4 id="sweeps" className="font-medium break-words">Hide what {person.name} posted</h4>
      {posted.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {choices.filter(({ count }) => count > 0).map((one) => (
            <HideAll key={one.when} personId={person.id} name={person.name} {...one} />
          ))}
        </div>
      )}
      {sweeps.map(({ id, by, at, count }) => (
        <div key={id} className="flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 break-words">
            {by} hid {person.name}’s posts all at once, <When at={at} />.
          </p>
          <RestoreAll personId={person.id} sweepId={id} count={count} />
        </div>
      ))}
    </section>
  );
}

async function Activity({ searchParams }: Pick<PageProps<"/apps/shop-world/activity">, "searchParams">) {
  const asked = await searchParams;
  const me = await findMe();
  if (!me)
    return (
      <Card>
        <p>Your account could not be checked. Reload the page to try again.</p>
      </Card>
    );
  if (!me.isLead)
    return (
      <Card>
        <p>Only leads and admins can see this page.</p>
      </Card>
    );

  const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);
  const person = readId(one(asked.person));
  const before = readId(one(asked.before));
  const deed = Object.hasOwn(DEEDS, one(asked.deed) ?? "") ? one(asked.deed)! : "all";

  const db = await getDb();
  const [everyone, open, { rows, hasMore }] = await Promise.all([
    loadNames(db),
    loadOpenFlags(db),
    loadLog(db, { person, deed, before }),
  ]);
  const names: Names = new Map(everyone.map(({ id, name }) => [id, name]));
  const things = await loadThings(
    db,
    rows.filter(canUndo).map(({ targetKind, targetId }) => ({ kind: targetKind, id: Number(targetId) })),
  );
  const filter = { person: person ? String(person) : "all", deed };
  const pageLink = (more: Record<string, string>) => `${HERE}?${new URLSearchParams({ ...filter, ...more })}#log`;

  return (
    <>
      <Card className="flex flex-col gap-4">
        <h3 className="text-lg font-medium">Flags</h3>
        {open.length === 0 ? (
          <p>Nothing is waiting for you.</p>
        ) : (
          <ul className="flex flex-col gap-4">
            {open.map(({ thing, flags }) => (
              <Flagged key={thingKey(thing.kind, thing.id)} thing={thing} flags={flags} names={names} />
            ))}
          </ul>
        )}
      </Card>
      <Card id="log" className="flex scroll-mt-4 flex-col gap-4">
        <h3 className="text-lg font-medium">Everything, newest first</h3>
        <Filters
          person={filter.person}
          deed={deed}
          people={[
            { value: "all", label: "Everyone" },
            ...everyone.map(({ id, name, role }) => ({ value: String(id), label: role === "student" ? name : `${name}, ${role}` })),
          ]}
          deeds={Object.entries(DEEDS).map(([value, { label }]) => ({ value, label }))}
        />
        {person && <Sweeps db={db} me={me} personId={person} />}
        {rows.length === 0 ? (
          <p>Nothing here.</p>
        ) : (
          <ul className="flex flex-col">
            {rows.map((row) => (
              <LogLine
                key={row.id}
                row={row}
                thing={canUndo(row) ? things.get(thingKey(row.targetKind, row.targetId)) : undefined}
                names={names}
              />
            ))}
          </ul>
        )}
        <nav aria-label="Pages of the log" className="flex gap-4">
          {before && <Link href={pageLink({})}>Newest</Link>}
          {hasMore && <Link href={pageLink({ before: String(rows[rows.length - 1].id) })}>Older</Link>}
        </nav>
      </Card>
    </>
  );
}

export default function Page({ searchParams }: PageProps<"/apps/shop-world/activity">) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-medium">Who did what</h2>
        <Link href="/apps/shop-world">Back to the shop</Link>
      </div>
      <Suspense
        fallback={
          <Card>
            <p className="text-muted-foreground">Loading…</p>
          </Card>
        }
      >
        <Activity searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
