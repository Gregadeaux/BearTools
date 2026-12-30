// One idea on the wall: its first card in front, what grew from it tucked behind, and a label under it.
import { Group } from "three";
import type { Family } from "../_lib/ideas";
import type { Person, PersonId, Piece } from "../_lib/types";
import { holds, peopleCount, shortName } from "../_lib/words";
import { fuse } from "./fuse";
import { box, disposeTree, font, INK } from "./kit";
import {
  cut, drawBadge, drawCard, drawVotes, fit, lines, PAPER, picture, SOFT,
  type Pen, type Photos, type Picture,
} from "./pictures";

/** Where the cards behind the first one go: across, up, and how crooked they hang. */
const TUCKED = [
  [-2.35, 1.5, 0.09], [2.4, 1.35, -0.08], [-2.45, -1.05, -0.07], [2.45, -1.15, 0.06],
] as const;

const LABEL_HEIGHT = 2.35;

const usefulness = (piece: Piece) => (piece.block ? 0 : piece.picture ? 1 : piece.kind === "onshape" ? 2 : 3);

export type Stack = {
  group: Group;
  readonly root: Piece;
  /** Draws the cards and the label, when the stack is about to come into view. */
  fill(): void;
  /** Lets go of the drawings again, far out of view. Big rooms would fill a phone's memory otherwise. */
  empty(): void;
  readonly filled: boolean;
  /** Shows the new state of the idea. Only what changed is drawn again. */
  update(root: Piece, family: Family, people: Map<PersonId, Person>): void;
  dispose(): void;
};

type Card = { piece: Piece; front: Picture };

export type StackOptions = {
  tint: readonly [string, string];
  photos: Photos;
  /** Smaller canvases, for a room with many ideas. */
  small: boolean;
};

export function makeStack(root: Piece, family: Family, people: Map<PersonId, Person>, options: StackOptions): Stack {
  const { tint, photos, small } = options;
  const group = new Group();
  let cards: Card[] = [];
  let hanging = new Group();
  let filled = false;
  let shownCards = "";
  let shownLabel = "";
  let alive = true;
  let now = root;
  let pileNow: Piece[] = [];

  const label = picture(6.6, LABEL_HEIGHT, small ? 640 : 768);
  label.position.set(0, -2.68 - LABEL_HEIGHT / 2, 0.2);
  group.add(label, hanging);

  const draw = (card: Card) => {
    card.front.redraw((pen, w, h) =>
      drawCard(pen, w, h, card.piece, tint, photos, () => {
        if (alive && filled && cards.includes(card)) draw(card);
      }),
    );
  };

  const hang = (pile: Piece[]) => {
    const old = hanging;
    hanging = new Group();
    cards = [];
    const frames = new Group();
    hanging.add(frames);
    const add = (piece: Piece, w: number, h: number, x: number, y: number, z: number, turn: number, first: boolean) => {
      const frame = box(w + 0.3, h + 0.3, 0.12, first ? "#ffc548" : "#c98b4b", x, y, z);
      frame.rotation.z = turn;
      frames.add(frame);
      const front = picture(w, h, first ? (small ? 560 : 768) : small ? 300 : 420);
      front.position.set(x, y, z + 0.09);
      front.rotation.z = turn;
      hanging.add(front);
      cards.push({ piece, front });
    };
    const [first, ...rest] = pile;
    rest.sort((a, b) => usefulness(a) - usefulness(b));
    rest
      .slice(0, TUCKED.length)
      .forEach((piece, i) => add(piece, 3.1, 2.03, TUCKED[i][0], TUCKED[i][1], 0.1 + i * 0.13, TUCKED[i][2], false));
    add(first, 4.7, 3.08, 0, 0, 0.72, 0, true);
    if (rest.length > TUCKED.length) {
      const more = picture(1.9, 0.8, 256, (pen, w, h) => {
        pen.fillStyle = "#14253b";
        pen.fillRect(0, 0, w, h);
        pen.fillStyle = "#fff";
        pen.textAlign = "center";
        pen.fillText(fit(pen, `+${rest.length - TUCKED.length} more`, w * 0.92, h * 0.6, 700), w / 2, h * 0.7);
      });
      more.position.set(3.2, -2.35, 0.9);
      hanging.add(more);
    }
    fuse(frames);
    if (filled) cards.forEach(draw);
    group.add(hanging);
    disposeTree(old);
  };

  const update: Stack["update"] = (next, nextFamily, nextPeople) => {
    now = next;
    const pile = nextFamily.pile(next);
    const cardsKey = JSON.stringify(
      pile.map(({ id, kind, title, body, url, picture: photo, block, color, hidden }) =>
        [id, kind, title, body, url, photo, block, color, hidden]),
    );
    if (cardsKey !== shownCards) {
      shownCards = cardsKey;
      hang(pile);
    }
    people = nextPeople;
    pileNow = pile;
    if (filled) drawText();
  };

  const drawText = () => {
    const about = [now.title, `${shortName(people, now.by)}, ${peopleCount(now)}`, holds(pileNow)] as const;
    const labelKey = JSON.stringify([about, now.votes.map((votes) => votes.length), now.hidden]);
    if (labelKey !== shownLabel) {
      shownLabel = labelKey;
      label.redraw((pen, w, h) => drawLabel(pen, w, h, now, about));
    }
  };
  update(root, family, people);

  return {
    group,
    get root() {
      return now;
    },
    get filled() {
      return filled;
    },
    fill() {
      if (filled) return;
      filled = true;
      cards.forEach(draw);
      drawText();
    },
    empty() {
      if (!filled) return;
      filled = false;
      shownLabel = "";
      for (const { front } of cards) front.empty();
      label.empty();
    },
    update,
    dispose() {
      alive = false;
      disposeTree(group);
    },
  };
}

/** From what matters least on a label to what matters most. */
const LEAST_FIRST = ["note", "link", "drawing", "model"];

/** Leaves out details until the rest fits, instead of making it all too small to read. */
function shorten(pen: Pen, what: string, width: number): string {
  let parts = what.split(", ");
  for (const word of LEAST_FIRST) {
    if (pen.measureText(parts.join(", ")).width <= width) break;
    if (parts.length > 1) parts = parts.filter((part) => !part.includes(word));
  }
  return cut(pen, parts.join(", "), width);
}

function drawLabel(pen: Pen, w: number, h: number, root: Piece, [title, who, what]: readonly [string, string, string]) {
  const unit = w / 6.6;
  const room = w - unit * 0.5;
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, w, h);

  pen.fillStyle = INK;
  const left = unit * 0.25;
  const short = fit(pen, title, room, unit * 0.6, 700, unit * 0.44);
  const oneLine = short === title;
  if (oneLine) pen.fillText(title, left, unit * 0.7);
  else {
    pen.font = font(700, unit * 0.42);
    lines(pen, title, room, 2).forEach((line, i) => pen.fillText(line, left, unit * (0.47 + i * 0.43)));
  }
  pen.fillStyle = SOFT;
  const size = unit * 0.5;
  pen.fillText(fit(pen, who, room, size, 500), left, unit * (oneLine ? 1.32 : 1.4));
  pen.font = font(500, size);
  pen.fillText(shorten(pen, what, room), left, unit * (oneLine ? 1.9 : 1.94));
  if (root.hidden) {
    pen.globalAlpha = 0.55;
    pen.fillStyle = PAPER;
    pen.fillRect(0, 0, w, h);
    pen.globalAlpha = 1;
    drawBadge(pen, w - unit * 1.75, h - unit * 1.0, unit * 0.52, "Hidden");
  }
  pen.strokeStyle = INK;
  pen.lineWidth = w * 0.009;
  pen.strokeRect(3, 3, w - 6, h - 6);
  drawVotes(pen, root, 3, h - unit * 0.19, w - 6, unit * 0.16);
}
