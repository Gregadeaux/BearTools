/** The vendors we take parts from. A part's `vendor` must be one of these names. */
export const VENDORS = [
  { name: "WestCoast Products", prefix: "wcp", aliases: ["wcp", "west coast products"] },
  { name: "AndyMark", prefix: "am", aliases: ["am", "andy mark"] },
  { name: "REV Robotics", prefix: "rev", aliases: ["rev"] },
  { name: "The Thrifty Bot", prefix: "ttb", aliases: ["ttb", "thriftybot", "thrifty"] },
] as const;

export const VENDOR_NAMES: string[] = VENDORS.map((vendor) => vendor.name);
