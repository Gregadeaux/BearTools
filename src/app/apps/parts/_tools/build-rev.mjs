// Turns the collected REV pages and measured CAD into catalog entries, replacing REV's
// earlier ones. Other vendors' parts and all notes are left alone.
//   node src/app/apps/parts/_tools/build-rev.mjs
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { CATEGORIES, families, inches, mountingFrom, text } from "./build-shared.mjs";

const VENDOR = "REV Robotics";
const root = process.env.PARTS_DIR || "./data/parts";
const work = path.join(root, "import", "rev");
const read = (file) => JSON.parse(readFileSync(file, "utf8"));
const index = read(path.join(work, "index.json"));
const measured = read(path.join(root, "import", "measured.json"));
const catalog = read(path.join(root, "catalog.json"));

const FALLBACK = { electronics: "electronics", structure: "structure", "hardware-tools": "fastener" };

const mounting = mountingFrom(measured);

const category = ({ name, title, category: page }) =>
  CATEGORIES.find(([pattern]) => pattern.test(name) || pattern.test(title))?.[1] ??
  FALLBACK[page.split("/")[0]] ??
  "other";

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
