/** Where the page is, as the address says it. An idea is named by any of its cards. */
export type Spot =
  | { kind: "hub" }
  | { kind: "area"; id: number }
  | { kind: "idea"; id: number }
  | { kind: "dressing" }
  | { kind: "bench" };

type Params = { get(name: string): string | null };

export const HUB: Spot = { kind: "hub" };

export function readNumber(params: Params, name: string): number | undefined {
  const value = Number(params.get(name));
  return Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

export function readSpot(params: Params): Spot {
  const idea = readNumber(params, "idea");
  if (idea) return { kind: "idea", id: idea };
  const area = readNumber(params, "area");
  if (area) return { kind: "area", id: area };
  const room = params.get("room");
  return room === "dressing" || room === "bench" ? { kind: room } : HUB;
}

export function spotAddress(shopId: number, spot: Spot): string {
  const base = `?shop=${shopId}`;
  if (spot.kind === "area" || spot.kind === "idea") return `${base}&${spot.kind}=${spot.id}`;
  return spot.kind === "hub" ? base : `${base}&room=${spot.kind}`;
}
