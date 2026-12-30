// The agreement between the 3D world (_three/world.ts) and the page around it (_components).
// The page decides where you are and what is shown; the world draws it and says what was clicked.
import type { Look, Slot } from "../_lib/look";
import type { LiveBear, Me, Move, Person, Place, ShopData } from "../_lib/types";

export type FilterId = "all" | "model" | "stuck" | "fresh";

/** What a click in the world asks for. */
export type Go =
  | { to: "area"; id: number }
  | { to: "idea"; id: number }
  | { to: "dressing" }
  | { to: "bench" }
  /** An empty frame: hang a new idea here. */
  | { to: "new-idea" };

export type WorldOptions = {
  me: Me;
  onGo(go: Go): void;
  /** Your bear set off or stopped. Already limited to a few a second. */
  onMove(move: Move): void;
  /** Reduced motion: no idle animation, no walking bob, no camera glide. */
  calm: boolean;
};

export type World = {
  /** Shows a place. "idea:…" and "bench" are drawn by other parts of the page, so the world stops drawing there. */
  show(place: Place, data: ShopData, filter: FilterId): void;
  /** New data for the same place: rebuilds what changed without moving the camera or your bear. */
  update(data: ShopData, filter: FilterId): void;
  /** Other people's bears in this shop. The world shows the ones in the same place. */
  setBears(bears: LiveBear[], people: Map<number, Person>): void;
  setLook(look: Look): void;
  dispose(): void;
};

/** The host gets the canvas and the name tags. Throws when the browser can't do WebGL. */
export type CreateWorld = (host: HTMLElement, options: WorldOptions) => World;

/** A small picture of a bear wearing this, for the closet. Returns a data: address. */
export type LookThumbnail = (look: Look, slot: Slot | "fur") => string;
