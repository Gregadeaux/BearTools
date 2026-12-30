import { COLORS, FURS, ITEMS, type Look } from "../_lib/look";
import { REPLY_KINDS } from "../_lib/types";
import type { LogRow } from "../_server/activity";

/** One line of the log in plain words: `Maya` + before + `Spinning disc indexer` + after. */
export type Sentence = {
  before: string;
  /** What it is about. Null when the words say it all. */
  about: string | null;
  after: string;
  /** The words themselves, or what they were and what they became. */
  texts: { label: string | null; text: string }[];
};

const THINGS: Record<string, string> = {
  piece: "the card", reply: "the reply", build: "the build", shop: "the shop", area: "the subsystem",
};
const CARDS: Record<string, string> = {
  note: "a note", sketch: "a drawing", picture: "a picture", link: "a link", video: "a video",
  onshape: "an Onshape link", claude: "a Claude artifact", chatgpt: "a ChatGPT artifact",
};
const LOOK_WORDS: Record<keyof Look, string> = {
  fur: "Fur", shirt: "Shirt", shirtColor: "Shirt color", hat: "Hat", hatColor: "Hat color", wig: "Hair",
  wigColor: "Hair color", glasses: "Glasses", glassesColor: "Glasses color", extra: "Extras", extraColor: "Extras color",
};

const LOOK_NAMES = new Map<string, string>([
  ...FURS.map(([id, name]) => [`fur:${id}`, name] as const),
  ...COLORS.map(([id, name]) => [`color:${id}`, name] as const),
  ...Object.entries(ITEMS).flatMap(([slot, items]) => items.map(([id, name]) => [`${slot}:${id}`, name] as const)),
]);

function lookName(key: string, value: unknown): string {
  if (Array.isArray(value)) return value.map((one) => lookName(key, one)).join(", ") || "None";
  const list = key.endsWith("Color") ? "color" : key;
  return LOOK_NAMES.get(`${list}:${value}`) ?? "None";
}

/** "Hat: None, now Crown" */
function outfitChanges(before: unknown, after: unknown): string {
  const [old, next] = [before, after].map((look) => (look ?? {}) as Record<string, unknown>);
  return Object.entries(LOOK_WORDS)
    .map(([key, label]) => [label, lookName(key, old[key]), lookName(key, next[key])])
    .filter(([, was, is]) => was !== is)
    .map(([label, was, is]) => `${label}: ${was}, now ${is}`)
    .join("\n");
}

const words = (value: unknown) => (typeof value === "string" ? value.trim() : "");

export function sentence({ action, targetKind, at, detail: raw }: LogRow): Sentence {
  const detail = (raw ?? {}) as Record<string, unknown>;
  const title = words(detail.title) || "something";
  const thing = THINGS[targetKind] ?? "";
  const was = words(detail.before);
  const is = words(detail.after);
  const area = words(detail.area);
  const quote = (text: string, label: string | null = null) => (text ? [{ label, text }] : []);
  const say = (before: string, after = "", texts: Sentence["texts"] = []): Sentence => ({ before, about: title, after, texts });
  const why = quote(words(detail.why), "Why");

  switch (`${action} ${targetKind}`) {
    case "add piece":
      return say(`put up ${CARDS[words(detail.cardKind)] ?? "a card"},`, area && `, in ${area}`, quote(is));
    case "make-card piece":
      return say("made a card from the reply");
    case "carry piece":
      return say("linked a copy of", area && ` into ${area}`);
    case "block piece":
      return is ? say(`made ${is} the block of`) : say("took the block off");
    case "vote piece":
      if (!is) return say("took back their vote on", was && ` (it was ${was})`);
      return was ? say("changed their vote on", ` from ${was} to ${is}`) : say(`voted ${is} on`);
    case "vote reply":
      return say(is ? "agreed with the reply" : "no longer agrees with the reply");
    case "vote build":
      return say(is ? "voted for the build" : "took back their vote for the build");
    case "add reply": {
      const kind = REPLY_KINDS[words(detail.replyKind) as keyof typeof REPLY_KINDS]?.one.toLowerCase();
      return say(`replied with ${kind === "add-on" ? "an" : "a"} ${kind ?? "reply"} to`, "", quote(is));
    }
    case "add build":
    case "add shop":
    case "add area":
      return say(targetKind === "build" ? "put up the build" : `opened ${thing}`, "", quote(is));
    case "outfit person":
      return { before: "changed their bear’s outfit", about: null, after: "", texts: quote(outfitChanges(detail.before, detail.after)) };
    case "rename person":
      return {
        before: "changed their name on BearParts", about: null, after: "",
        texts: [...quote(was, "Before"), ...quote(is, "After")],
      };
    case "role person":
      return { before: `is now ${is} on BearParts and was ${was}`, about: null, after: "", texts: [] };
    case "hide-all person": {
      const since = typeof detail.since === "number" ? Math.round((at.getTime() - detail.since) / 3_600_000) : null;
      const when = since === null ? "" : since <= 1 ? " in the last hour" : ` in the last ${since} hours`;
      return say(`hid all ${detail.count} cards, replies and builds that`, ` posted${when}`, why);
    }
    case "restore-all person":
      return say(`put back ${detail.count} hidden cards, replies and builds of`);
    case "clean-up picture":
      return {
        before: `sent a picture, so Shop World deleted ${detail.count} old ones that were on no card`,
        about: null, after: "", texts: [],
      };
    case "upload picture":
      return { before: "sent a picture", about: null, after: "", texts: [] };
  }
  switch (action) {
    case "edit":
      return say(`changed ${thing}`, "", [...quote(was, "Before"), ...quote(is, "After")]);
    case "hide":
      return say(`hid ${thing}`, "", [...quote(was, "What it said"), ...why]);
    case "restore":
      return say(`put back ${thing}`);
    case "archive":
      return say(`archived ${thing}`);
    case "flag":
      return say(`flagged ${thing}`, "", why);
    case "finish-flag":
      return say("said this is fine after a flag:", "", why);
    default:
      return say(`${action} ${thing}`);
  }
}
