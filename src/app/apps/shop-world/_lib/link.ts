import { readLink } from "./types";

/** Where a video starts, in seconds, when its address says so: t=90, t=1m30s or #t=90. */
function startOf(url: URL): number {
  const text = url.searchParams.get("t") ?? url.searchParams.get("start") ?? url.hash.match(/\bt=(\w+)/)?.[1];
  const parts = text?.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
  if (!parts) return 0;
  const [hours, minutes, seconds] = parts.slice(1).map((part) => Number(part ?? 0));
  return hours * 3600 + minutes * 60 + seconds;
}

function clock(time: number): string {
  const two = (value: number) => String(value).padStart(2, "0");
  const [hours, minutes, seconds] = [Math.floor(time / 3600), Math.floor(time / 60) % 60, time % 60];
  return hours ? `${hours}:${two(minutes)}:${two(seconds)}` : `${minutes}:${two(seconds)}`;
}

/** Where a card's link goes and what it says. Null when it isn't a web address. */
export function openLink(address: string): { href: string; words: string } | null {
  const link = readLink(address);
  if (!link) return null;
  const words = `Open on ${link.site}`;
  if (link.kind !== "video") return { href: link.url, words };
  const url = new URL(link.url);
  const start = startOf(url);
  // YouTube only listens to "start" in embedded players.
  if (start && url.searchParams.has("start") && !url.searchParams.has("t")) url.searchParams.set("t", String(start));
  return { href: url.href, words: start ? `${words}, from ${clock(start)}` : words };
}
