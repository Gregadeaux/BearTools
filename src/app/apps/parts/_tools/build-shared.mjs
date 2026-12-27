// What build-rev.mjs and build-shops.mjs both need to turn a vendor's data into catalog entries.

export const CATEGORIES = [
  [/gearbox|planetary|cartridge|ratio plate/i, "gearbox"],
  [/swerve/i, "swerve"],
  [/encoder|sensor|limit switch/i, "sensor"],
  [/motor controller/i, "motor controller"],
  [/\bNEO\b.*motor|smart robot servo/i, "motor"],
  [/sprocket/i, "sprocket"],
  [/pulley/i, "pulley"],
  [/belt/i, "belt"],
  [/chain/i, "chain"],
  [/pinion|\bgears?\b/i, "gear"],
  [/bearing|bushing|rod end/i, "bearing"],
  [/spacer|standoff/i, "spacer"],
  [/screw|rivet|\bnut\b|washer|retaining ring/i, "fastener"],
  [/shaft collar/i, "shaft collar"],
  [/adapter|hub\b/i, "hub"],
  [/shaft|axle tube/i, "shaft"],
  [/wheel/i, "wheel"],
  [/maxtube|extrusion|angle -/i, "structure"],
  [/bracket|mount|nut strip/i, "bracket"],
];

/** Groups that only depend on the interface, so advice for them is true for any vendor. */
export function families(name, kind) {
  const found = [];
  if (kind === "gear" && /20 ?DP/i.test(name)) found.push("gears-20dp");
  if (/1\/2(in|") (rounded )?hex/i.test(name)) found.push("half-inch-hex");
  if (/bearing - flanged|flanged bearing/i.test(name)) found.push("flanged-bearings");
  if (kind === "motor" && /\bNEO\b|Kraken/.test(name)) found.push("brushless-motors");
  if (/maxspline/i.test(name)) found.push("rev-maxspline");
  if (/rt25/i.test(name)) found.push("rt25-belts");
  if (/#25/.test(name) && /sprocket|chain/i.test(name)) found.push("chain-25");
  if (/#35/.test(name) && /sprocket|chain/i.test(name)) found.push("chain-35");
  return found;
}

export const text = (html) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&deg;/g, "°")
    .replace(/&rsquo;|&#39;/g, "'")
    .replace(/&ndash;/g, "–")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

export const inches = (value) => String(Number(value.toFixed(4)));

const SOURCE = { source: "measured", ref: "measured from the STEP file" };
export const mountingFrom = (measured) => (file, many) => {
  const found = measured[file];
  if (!found || found.error) return [];
  const label = many ? ` (${file})` : "";
  const size = found.max.map((max, i) => inches(max - found.min[i]));
  const specs = [
    {
      name: `Size in the file${label}`,
      value: `X ${size[0]}, Y ${size[1]}, Z ${size[2]} in; X from ${found.min[0]} to ${found.max[0]}, Y from ${found.min[1]} to ${found.max[1]}, Z from ${found.min[2]} to ${found.max[2]}${found.solids > 1 ? `; ${found.solids} separate bodies` : ""}`,
      ...SOURCE,
    },
  ];
  for (const { diameter, axis, count, at } of (found.holes ?? []).slice(0, 8)) {
    const places = axis === "angled" ? "" : at.map((point) => `(${point.filter((_, i) => i !== "XYZ".indexOf(axis)).join(", ")})`).join(" ");
    const plane = axis === "angled" ? "" : ` at ${"XYZ".replace(axis, "").split("").join(", ")} = ${places}`;
    specs.push({
      name: `Round openings ${diameter} in${label}`,
      value: `${count}, ${axis === "angled" ? "at an angle to the axes" : `along ${axis}`}${plane}${count > at.length ? " and more" : ""}`,
      ...SOURCE,
    });
  }
  return specs;
};
