// Turns the collected REV pages and measured CAD into catalog entries, replacing REV's
// earlier ones. Other vendors' parts and all notes are left alone.
//   node src/app/apps/parts/_tools/build-rev.mjs
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

const VENDOR = "REV Robotics";
const root = process.env.PARTS_DIR || "./data/parts";
const work = path.join(root, "import", "rev");
const read = (file) => JSON.parse(readFileSync(file, "utf8"));
const index = read(path.join(work, "index.json"));
const measured = read(path.join(root, "import", "measured.json"));
const catalog = read(path.join(root, "catalog.json"));

const CATEGORIES = [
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
const FALLBACK = { electronics: "electronics", structure: "structure", "hardware-tools": "fastener" };

const category = ({ name, title, category: page }) =>
  CATEGORIES.find(([pattern]) => pattern.test(name) || pattern.test(title))?.[1] ??
  FALLBACK[page.split("/")[0]] ??
  "other";

/** Groups that only depend on the interface, so advice for them is true for any vendor. */
function families(name, kind) {
  const found = [];
  if (kind === "gear" && /20DP/i.test(name)) found.push("gears-20dp");
  if (/1\/2in (rounded )?hex/i.test(name)) found.push("half-inch-hex");
  if (/bearing - flanged/i.test(name)) found.push("flanged-bearings");
  if (kind === "motor" && /\bNEO\b/.test(name)) found.push("brushless-motors");
  if (/maxspline/i.test(name)) found.push("rev-maxspline");
  if (/rt25/i.test(name)) found.push("rt25-belts");
  if (/#25/.test(name) && /sprocket|chain/i.test(name)) found.push("chain-25");
  if (/#35/.test(name) && /sprocket|chain/i.test(name)) found.push("chain-35");
  return found;
}

const text = (html) =>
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

/** The nested "Specifications" list of a page, as lines with the headings above them. */
function specLines(url) {
  const file = path.join(work, "pages", `${url.replace("https://www.revrobotics.com", "").replace(/[^A-Za-z0-9]+/g, "_")}.html`);
  const html = readFileSync(file, "utf8");
  const start = html.search(/<h[2-4][^>]*>(?:(?!<\/h)[\s\S])*Specifications/);
  if (start < 0) return [];
  const rest = html.slice(html.indexOf("</h", start) + 5);
  const list = rest.slice(0, rest.search(/<h[2-4]|<table|<\/article/));
  const lines = [];
  const open = [];
  for (const [, tag, body] of list.matchAll(/<(\/?(?:ul|ol|li)\b)[^>]*>((?:(?!<\/?(?:ul|ol|li)\b)[\s\S])*)/g)) {
    if (tag === "li") {
      open.push({ text: text(body), leaf: true });
      if (open.length > 1) open.at(-2).leaf = false;
      lines.push({ line: open.at(-1), above: open.slice(0, -1).map((item) => item.text) });
    } else if (tag === "/li") open.pop();
  }
  return lines.filter(({ line }) => line.leaf && line.text).map(({ line, above }) => ({ text: line.text, above }));
}

const same = (name) => name.toLowerCase().replace(/- *\d+ *pack$/, "").replace(/\(.*?\)|[^a-z0-9/.]+/g, "");
const base = (number) => number.replace(/-(?:PK|P)\d+.*$/, "");

/** Only the specifications that clearly belong to this exact part. */
function vendorSpecs(part, alone) {
  const lines = specLines(part.page).map(({ text: line, above }) => {
    const at = line.indexOf(":");
    return { name: line.slice(0, at).trim(), value: line.slice(at + 1).trim(), above, ok: /[a-z]/i.test(line.slice(0, at)) };
  });
  const usable = lines.filter(({ name, value, ok }) => ok && value && name.length <= 60 && value.length <= 160 && !/see table/i.test(value));
  let mine;
  if (alone) {
    mine = usable.map((line) => ({ ...line, name: [...line.above, line.name].map((word) => word.replace(/:$/, "")).join(" – ") }));
  } else {
    const heads = usable.filter(({ above }) => above.length === 1);
    mine = heads.filter(({ above: [head] }) => {
      const numbers = head.match(/REV-\d{2}-\d{4}/g);
      return numbers ? numbers.includes(base(part.number)) : same(head) === same(part.name);
    });
    // With no headings at all, the list describes every option on the page.
    const count = (name) => usable.filter((line) => line.name === name).length;
    if (lines.every(({ above }) => above.length === 0)) mine = usable.filter(({ name }) => count(name) === 1);
  }
  return mine.map(({ name, value }) => ({ name, value, source: "vendor", ref: part.page }));
}

const inches = (value) => String(Number(value.toFixed(4)));

function calculated({ name }, kind) {
  const teeth = /(\d+)T\b/.exec(name.replace(/15T Spline|14T Spline/i, ""))?.[1];
  if (kind !== "gear" || !/20DP/i.test(name) || !teeth) return [];
  const spacing = /\((\d+)T C-C\)/i.exec(name)?.[1];
  const specs = [
    { name: "Teeth", value: teeth, source: "vendor", ref: "part name" },
    { name: "Diametral pitch", value: "20 DP", source: "vendor", ref: "part name" },
    { name: "Pitch diameter", value: `${inches(teeth / 20)} in`, source: "calculated", ref: "teeth / 20" },
  ];
  if (spacing) {
    specs.push({
      name: "Center distance",
      value: `count it as ${spacing} teeth (${inches(spacing / 20)} in) when working out shaft spacing`,
      source: "vendor",
      ref: "part name",
    });
  }
  return specs;
}

const SOURCE = { source: "measured", ref: "measured from the STEP file" };
function mounting(file, many) {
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
}

/** REV often links the CAD of an assembly, or of a related part, on a part's own page. */
function borrowed(file, number) {
  if (file.toUpperCase().includes(base(number)) || /wheel-\d+in-/i.test(file)) return null;
  const other = /^REV-\d{2}-\d{4}/i.exec(file)?.[0].toUpperCase();
  const name = other && index.find((part) => part.number && base(part.number) === other)?.name;
  const what = name ? `${other} (${name})` : file.replace(/\.\w+$/, "");
  return `REV links this file on the part's page, but it is named for ${what}. It may show a different part or a whole assembly, not ${number} alone. Look at it before using it as this part.`;
}

// Pages without part numbers in the text still name them in their CAD files.
const listed = new Set(index.map((part) => part.number && base(part.number)));
const parts = index.flatMap((part) => {
  if (part.number) return [part];
  const numbers = new Map();
  for (const url of part.step) {
    const number = /REV-\d{2}-\d{4}/i.exec(url)?.[0].toUpperCase();
    if (number && !listed.has(number)) numbers.set(number, [...(numbers.get(number) ?? []), url]);
  }
  return [...numbers].map(([number, step]) => ({ ...part, number, step, drawing: null, onshape: null, unnamed: true }));
});

const entries = new Map();
const report = { missing: [], unreadable: [], renumbered: [], repeated: [] };
for (const part of parts) {
  let { number } = part;
  const specs = [];
  if (entries.has(number)) {
    const other = part.step.length === 1 && /REV-\d{2}-\d{4}/i.exec(part.step[0])?.[0].toUpperCase();
    if (!other || other === base(number) || listed.has(other)) {
      report.repeated.push(number);
      continue;
    }
    specs.push({ name: "Part number", value: `REV's page prints ${number}, which is another part. Its CAD file is named ${other}. Check before ordering.`, source: "vendor", ref: part.page });
    report.renumbered.push(`${number} -> ${other}`);
    number = other;
  }
  const alone = !part.unnamed && parts.filter(({ page }) => page === part.page).length === 1;
  const kind = category(part);
  const files = [];
  const names = part.step
    .map((url) => decodeURIComponent(url.split("/").pop()).replace(/[^A-Za-z0-9._-]+/g, "-"))
    .filter((file) => !/\.zip$/i.test(file));
  // Parts without a CAD link of their own may have come out of one of REV's zips.
  if (names.length === 0 && existsSync(path.join(root, "cad", `${base(number)}.STEP`))) names.push(`${base(number)}.STEP`);
  names.sort((a, b) => Boolean(borrowed(a, number)) - Boolean(borrowed(b, number)));
  for (const file of names) {
    if (!existsSync(path.join(root, "cad", file))) {
      report.missing.push(file);
      continue;
    }
    const found = measured[file];
    if (!found || found.error) report.unreadable.push(`${file}: ${found?.error ?? "not measured"}`);
    const warnings = [
      borrowed(file, number),
      (!found || found.error) && "Not checked: our CAD library could not read this file in the time allowed.",
      found?.valid === false && "Loads, but the CAD library reports invalid geometry. It may need repair before cutting or joining.",
    ].filter(Boolean);
    files.push({
      file,
      label: names.length > 1 ? `STEP: ${file.replace(/\.\w+$/, "")}` : "STEP",
      ...(warnings.length > 0 && { warning: warnings.join(" ") }),
    });
  }
  specs.push(...calculated(part, kind));
  for (const [name, value] of Object.entries(part.columns ?? {})) {
    specs.push({ name: name[0] + name.slice(1).toLowerCase(), value, source: "vendor", ref: part.page });
  }
  for (const spec of part.unnamed ? [] : vendorSpecs({ ...part, number }, alone)) {
    if (!specs.some(({ name }) => name.toLowerCase() === spec.name.toLowerCase())) specs.push(spec);
  }
  if (files.length === 0) {
    const value = part.step.length ? "REV has one, but it isn't in this library yet: see the product page" : "none on REV's page";
    specs.push({ name: "CAD file", value, source: "unknown" });
  }
  const zips = part.step.filter((url) => /\.zip$/i.test(url));
  entries.set(number, {
    number,
    vendor: VENDOR,
    ...(base(number) !== number && { otherNumbers: [base(number)] }),
    name: part.unnamed ? `${part.title} (${number})` : part.name,
    category: kind,
    aliases: [
      ...(part.title && part.title !== part.name && !part.unnamed ? [part.title] : []),
      ...(/^MAXTube - /.test(part.name) ? ["box tube", "tubing"] : []),
    ],
    specs,
    mounting: files.flatMap(({ file }) => mounting(file, files.length > 1 || borrowed(file, number))),
    families: families(`${part.name} ${part.title}`, kind),
    assemblies: [],
    files,
    links: [
      { label: "Product page", url: part.page },
      ...(part.drawing ? [{ label: "Drawing", url: part.drawing }] : []),
      ...(part.onshape ? [{ label: "Onshape", url: part.onshape }] : []),
      ...zips.map((url) => ({ label: "More CAD (zip)", url })),
      { label: "CAD and data by REV Robotics, non-commercial use only (CC BY-NC-SA 4.0)", url: "https://www.revrobotics.com/ip-policy/" },
    ],
  });
}
// A pack's short number must not collide with another entry.
const taken = new Set([...entries.keys(), ...index.map(({ number }) => number)]);
for (const entry of entries.values()) {
  if (!entry.otherNumbers) continue;
  if (taken.has(entry.otherNumbers[0])) delete entry.otherNumbers;
  else taken.add(entry.otherNumbers[0]);
}

catalog.parts = [...catalog.parts.filter(({ vendor }) => vendor !== VENDOR), ...entries.values()];
const file = path.join(root, "catalog.json");
writeFileSync(`${file}.new`, JSON.stringify(catalog, null, 1));
renameSync(`${file}.new`, file);
const all = [...entries.values()];
console.log(`${all.length} REV parts: ${all.filter(({ files }) => files.length).length} with CAD, ${all.filter(({ specs }) => specs.some(({ source }) => source === "vendor")).length} with REV's specifications`);
for (const [name, list] of Object.entries(report)) if (list.length) console.log(`${name} (${list.length}): ${[...new Set(list)].slice(0, 12).join("; ")}`);
