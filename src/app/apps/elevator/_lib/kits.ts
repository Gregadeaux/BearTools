import type { Rigging } from "./model";

// What each bearing-block system means for the build. All three ride on 2x1 in
// tube that the team cuts to length, and none of the vendors publishes a minimum
// overlap, so overlap stays a number the user sets. Sources are in README.md.

export type Kit = {
  id: string;
  name: string;
  /** The rigging the kit is built around, or null when the team picks. */
  rigging: Rigging | null;
  note: string;
};

export const KITS: Kit[] = [
  {
    id: "wcp",
    name: "WCP Belt-in-Tube",
    rigging: "continuous",
    note: "One belt runs inside the tubes and turns on an idler block in each tube end. The belt block and corner block stand about 2.5 in above the tube.",
  },
  {
    id: "sds",
    name: "SDS Billet Blocks",
    rigging: null,
    note: "Bearing blocks and tube plugs only, four blocks per stage. You add the rope, chain or belt, so the rigging is your choice.",
  },
  {
    id: "thrifty",
    name: "Thrifty Elevator",
    rigging: "cascade",
    note: "Chain lifts the first stage and Dyneema rope lifts the carriage at twice its speed. Blocks sit flush with the tube ends, so they cost no travel.",
  },
];

export const RIGGING_NOTE: Record<Rigging, string> = {
  cascade: "Every stage moves together and by the same amount.",
  continuous: "Stages rise one at a time, carriage first.",
};
