/*
 * Sizes in millimetres, copied from the machine profiles that ship with Bambu
 * Studio (resources/profiles/BBL/machine, "printable_area", "printable_height",
 * "bed_exclude_area" and "extruder_printable_area").
 */
export type Printer = {
  id: string;
  name: string;
  width: number;
  depth: number;
  height: number;
  /** Strip on the left and right that one nozzle can't reach. */
  sideKeepOut?: number;
  /** A front left corner the printer needs for itself. */
  cornerKeepOut?: { width: number; depth: number };
  note?: string;
};

const CUTTER_CORNER = {
  cornerKeepOut: { width: 18, depth: 28 },
  note: "The front left corner stays empty: the printer cuts filament there.",
};

export const PRINTERS: Printer[] = [
  { id: "a1-mini", name: "A1 mini", width: 180, depth: 180, height: 180 },
  { id: "a1", name: "A1", width: 256, depth: 256, height: 256 },
  { id: "a2l", name: "A2L", width: 330, depth: 320, height: 325 },
  { id: "p1", name: "P1P / P1S", width: 256, depth: 256, height: 250, ...CUTTER_CORNER },
  { id: "p2s", name: "P2S", width: 256, depth: 256, height: 256 },
  { id: "x1", name: "X1 / X1 Carbon / X1E", width: 256, depth: 256, height: 250, ...CUTTER_CORNER },
  {
    id: "x2d", name: "X2D", width: 256, depth: 256, height: 256,
    note: "Print with the left nozzle: the right one can't reach the left edge.",
  },
  { id: "h2s", name: "H2S", width: 340, depth: 320, height: 340 },
  {
    id: "h2d", name: "H2D / H2D Pro", width: 350, depth: 320, height: 320, sideKeepOut: 25,
    note: "Uses the 300 mm in the middle that both nozzles can reach.",
  },
  {
    id: "h2c", name: "H2C", width: 330, depth: 320, height: 320, sideKeepOut: 5,
    note: "Print with the left nozzle: the right one can't reach the left edge.",
  },
];

export function findPrinter(id: string) {
  return PRINTERS.find((printer) => printer.id === id) ?? PRINTERS[3];
}

/** Whether any printer can make something this wide and tall. */
export function fitsAnyPrinter(width: number, height: number) {
  return PRINTERS.some((p) => height <= p.height && width <= Math.min(p.width, p.depth) - 10);
}
