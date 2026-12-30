// What a bear can wear. The models are in _three/bears.ts; to add something, add it to both.
// Keep it fun: nothing that makes fun of a person, a culture, a religion or a uniform.
export const COLORS = [
  ["gold", "Gold", "#ffc548"], ["team", "Team blue", "#2459aa"], ["navy", "Navy", "#14253b"],
  ["sky", "Sky", "#5b9bf0"], ["green", "Green", "#14a07c"], ["lime", "Lime", "#a7d948"],
  ["orange", "Orange", "#e4572e"], ["red", "Red", "#c92f45"], ["pink", "Pink", "#f07fae"],
  ["purple", "Purple", "#a488f5"], ["brown", "Brown", "#8a5a33"], ["white", "White", "#ffffff"],
  ["black", "Black", "#33363a"],
] as const;

export const FURS = [
  ["brown", "Brown", "#9a6536", "#d9ae7c"], ["honey", "Honey", "#cf9a4b", "#f3dcae"],
  ["dark", "Dark brown", "#5c4033", "#b08d6e"], ["cinnamon", "Cinnamon", "#b5562f", "#eab58f"],
  ["polar", "Polar", "#f4f0e6", "#ffffff"], ["grey", "Grey", "#8f959c", "#d3d8dc"],
  ["blue", "Blue", "#7ea7dc", "#d5e5f8"], ["pink", "Pink", "#e79ab4", "#fbdce6"],
] as const;

export const ITEMS = {
  shirt: [["plain", "Plain"], ["num", "930"], ["stripe", "Stripes"], ["dot", "Dots"], ["star", "Star"], ["bolt", "Lightning"], ["team", "Half and half"]],
  hat: [["none", "None"], ["cap", "Cap"], ["beanie", "Beanie"], ["party", "Party hat"], ["top", "Top hat"], ["hard", "Hard hat"], ["prop", "Propeller cap"], ["crown", "Crown"], ["wizard", "Wizard hat"], ["chef", "Chef hat"], ["cone", "Traffic cone"], ["flower", "Daisy"]],
  wig: [["none", "None"], ["bob", "Bob"], ["long", "Long"], ["pig", "Pigtails"], ["spike", "Spikes"], ["mop", "Mop top"], ["pony", "Ponytail"], ["swirl", "Swirl"]],
  glasses: [["none", "None"], ["round", "Round"], ["square", "Square"], ["shades", "Shades"], ["star", "Stars"], ["heart", "Hearts"], ["safety", "Safety glasses"], ["goggles", "Goggles"]],
  extra: [["bow", "Bow tie"], ["scarf", "Scarf"], ["cape", "Cape"], ["pack", "Backpack"], ["belt", "Tool belt"], ["badge", "Team badge"], ["phones", "Headphones"], ["tache", "Moustache"]],
} as const;

export type Slot = keyof typeof ITEMS;
export type Color = (typeof COLORS)[number][0];
export type Fur = (typeof FURS)[number][0];
type Item<S extends Slot> = (typeof ITEMS)[S][number][0];

export type Look = {
  fur: Fur;
  shirt: Item<"shirt">; shirtColor: Color;
  hat: Item<"hat">; hatColor: Color;
  wig: Item<"wig">; wigColor: Color;
  glasses: Item<"glasses">; glassesColor: Color;
  extra: Item<"extra">[]; extraColor: Color;
};

export const PLAIN: Look = {
  fur: "brown", shirt: "plain", shirtColor: "gold", hat: "none", hatColor: "team", wig: "none",
  wigColor: "pink", glasses: "none", glassesColor: "red", extra: [], extraColor: "orange",
};

const pick = <T extends string>(list: readonly (readonly [T, ...string[]])[], value: unknown, otherwise: T): T =>
  list.find(([id]) => id === value)?.[0] ?? otherwise;

/** Keeps only what we know, so an old, broken or made-up outfit still gives a whole bear. */
export function cleanLook(value: unknown): Look {
  const v = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  const color = (key: keyof Look) => pick(COLORS, v[key], PLAIN[key] as Color);
  const worn = Array.isArray(v.extra) ? v.extra : [];
  return {
    fur: pick(FURS, v.fur, PLAIN.fur),
    shirt: pick(ITEMS.shirt, v.shirt, PLAIN.shirt), shirtColor: color("shirtColor"),
    hat: pick(ITEMS.hat, v.hat, PLAIN.hat), hatColor: color("hatColor"),
    wig: pick(ITEMS.wig, v.wig, PLAIN.wig), wigColor: color("wigColor"),
    glasses: pick(ITEMS.glasses, v.glasses, PLAIN.glasses), glassesColor: color("glassesColor"),
    extra: ITEMS.extra.map(([id]) => id).filter((id) => worn.includes(id)), extraColor: color("extraColor"),
  };
}
