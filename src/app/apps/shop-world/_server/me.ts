import "server-only";
import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { isLead, type Member } from "@/lib/auth/access";
import { isAuthOff } from "@/lib/auth/off";
import { getMember } from "@/lib/auth/server";
import { shopWorldPeople } from "../_db/schema";
import { cleanLook, type Look } from "../_lib/look";
import type { Me } from "../_lib/types";
import { personName } from "./check";
import { tellEveryone } from "./hub";
import { inTurn, logged, write } from "./store";

/** Who is asking, by our own number. Their BearParts account stays in the database. */
export type Asker = { id: number; name: string; role: Member["role"]; isLead: boolean; look: Look };

export const toMe = ({ id, name, look, isLead }: Asker): Me => ({ id, name, look, isLead });

const SEEN_EVERY_MS = 60_000;

/** `npm run dev` only: a cookie such as "Maya|student" makes you that person, to try things out with several people. */
async function pretendMember(): Promise<Member | null> {
  const value = (await cookies()).get("shop-world-dev")?.value;
  if (!value) return null;
  let text = value;
  try {
    text = decodeURIComponent(value);
  } catch {
    // Not encoded, so use it as it is.
  }
  const [name, role] = text.split("|");
  if (!name?.trim()) return null;
  return {
    id: `dev:${name.trim().toLowerCase()}`,
    name: name.trim(),
    role: role === "lead" || role === "admin" ? role : "student",
  };
}

/** Their row, added the first time they come by. Also remembers a changed name, because people can rename themselves on BearParts. */
export async function rememberPerson(member: Member): Promise<Asker> {
  const name = personName(member.name);
  return inTurn(async (db) => {
    const [row] = await db.select().from(shopWorldPeople).where(eq(shopWorldPeople.memberId, member.id));
    const asker = (id: number, look: unknown): Asker => ({
      id,
      name,
      role: member.role,
      isLead: isLead(member),
      look: cleanLook(look),
    });
    if (!row) {
      const [[added]] = await write(db, [
        db.insert(shopWorldPeople).values({ memberId: member.id, name, role: member.role }).returning(),
      ]);
      const me = asker(added.id, null);
      tellEveryone({ type: "person", person: { id: me.id, name, look: me.look } });
      return me;
    }
    const me = asker(row.id, row.look);
    const isRenamed = row.name !== name;
    if (isRenamed || row.role !== member.role || Date.now() - row.seenAt.getTime() > SEEN_EVERY_MS) {
      const seen = db
        .update(shopWorldPeople)
        .set({ name, role: member.role, seenAt: new Date() })
        .where(eq(shopWorldPeople.id, row.id));
      const entry = (action: string, before: string, after: string) =>
        logged(db, me, { action, kind: "person", id: row.id, detail: { title: name, before, after } });
      await write(db, [
        seen,
        ...(isRenamed ? [entry("rename", row.name, name)] : []),
        ...(row.role !== member.role ? [entry("role", row.role, member.role)] : []),
      ]);
      if (isRenamed) tellEveryone({ type: "person", person: { id: me.id, name, look: me.look } });
    }
    return me;
  });
}

/** Asks BearParts every time, so a changed role counts right away. Null for anyone who isn't a member. */
export async function findMe(): Promise<Asker | null> {
  const member = (isAuthOff() && (await pretendMember())) || (await getMember());
  return member && rememberPerson(member);
}

type Remembered = { id: number; isLead: boolean; until: number };
const shared = globalThis as { shopWorldKnown?: Map<string, Remembered> };
const known = (shared.shopWorldKnown ??= new Map());

/**
 * For what happens many times a minute, such as walking and loading pictures: remembers the answer for a minute,
 * by the exact sign-in cookies. Don't use it before a change.
 */
export async function findMeFast(): Promise<Pick<Asker, "id" | "isLead"> | null> {
  const signIn = (await cookies())
    .getAll()
    .filter(({ name }) => name.startsWith("sb-") || (isAuthOff() && name === "shop-world-dev"))
    .map(({ name, value }) => `${name}=${value}`)
    .sort()
    .join(";");
  const key = createHash("sha256").update(signIn).digest("hex");
  const now = Date.now();
  const before = known.get(key);
  if (before && before.until > now) return before;
  const me = await findMe();
  if (!me) return null;
  if (known.size > 500) {
    for (const [old, { until }] of known) if (until <= now) known.delete(old);
  }
  const answer = { id: me.id, isLead: me.isLead, until: now + SEEN_EVERY_MS };
  known.set(key, answer);
  return answer;
}
