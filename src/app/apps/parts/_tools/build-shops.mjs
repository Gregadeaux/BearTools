// Turns what collect-shops.mjs collected into catalog entries, replacing that vendor's earlier
// imported ones. Hand-made entries, other vendors' parts and all notes are left alone.
//   node src/app/apps/parts/_tools/build-shops.mjs wcp andymark thrifty
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { CATEGORIES, families, inches, mountingFrom, text } from "./build-shared.mjs";

const VENDORS = { wcp: "WestCoast Products", andymark: "AndyMark", thrifty: "The Thrifty Bot" };
const root = process.env.PARTS_DIR || "./data/parts";
const read = (file) => JSON.parse(readFileSync(file, "utf8"));
const measured = read(path.join(root, "import", "measured.json"));
const mounting = mountingFrom(measured);
const catalog = read(path.join(root, "catalog.json"));
/** The first WCP parts were written by hand from drawings and say more than an import can. */
const BY_HAND = new Set(["WCP-0720", "WCP-0783", "WCP-0940", "WCP-1009", "WCP-2113"]);

/** For parts whose name alone doesn't say: what the vendor files them under. */
const GROUPS = [
  [/^Kraken X\d+ Powered by TalonFX$/, "motor"],
  [/CANcoder/i, "sensor"],
  [/bolt|screw|nut|rivet|washer|retaining|insert|\bpins?\b|hardware/i, "fastener"],
  [/tub(e|ing)|sheet|extrusion|angle|channel|structure|stock/i, "structure"],
  [/gusset|bracket|plate/i, "bracket"],
  [/standoff|spacer/i, "spacer"],
  [/pneumatic|solenoid|cylinder/i, "pneumatics"],
  [/elevator|telescope/i, "elevator"],
  [/wire|cable|connector|electr|batter|radio|fuse|breaker|control|vision|servo/i, "electronics"],
];
const find = (list, name) => list.find(([pattern]) => pattern.test(name))?.[1];
const category = (name, group = "") =>
  find(CATEGORIES, name) ?? find(GROUPS, name.replace(/\(.*/, "")) ?? find(CATEGORIES, group) ?? find(GROUPS, group) ?? "other";
const vendorSpec = (name, value, ref) => ({ name, value, source: "vendor", ref });

/** Numbers that follow from a gear's or belt's own name. */
function fromName(name, kind) {
  const specs = [];
  const teeth = /\b(\d+)[ -]?(?:t|T|tooth|Tooth)\b/.exec(name)?.[1];
  if (teeth && ["gear", "sprocket", "pulley", "belt"].includes(kind)) specs.push(vendorSpec("Teeth", teeth, "part name"));
  if (kind !== "gear" || !/\b20 ?DP\b/i.test(name) || !teeth) return specs;
  specs.push(vendorSpec("Diametral pitch", "20 DP", "part name"));
  const spacing = /(\d+)t (?:Center Distance|CD)\b/i.exec(name)?.[1];
  // A gear cut for another center distance doesn't have the usual pitch diameter.
  if (spacing) {
    const value = `count it as ${spacing} teeth (${inches(spacing / 20)} in) when working out shaft spacing`;
    specs.push(vendorSpec("Center distance", value, "part name"));
  } else {
    specs.push({ name: "Pitch diameter", value: `${inches(teeth / 20)} in`, source: "calculated", ref: "teeth / 20" });
  }
  return specs;
}

/** A gear's teeth decide its outside diameter, so CAD of another size shows another gear. */
function wrongSize(specs) {
  const pitch = Number.parseFloat(specs.find(({ name, source }) => name === "Pitch diameter" && source === "calculated")?.value);
  return (file) => {
    const found = measured[file];
    if (!pitch || !found?.min) return null;
    const sizes = found.max.map((max, axis) => max - found.min[axis]);
    if (sizes.some((size) => Math.abs(size - (pitch + 0.1)) < 0.06)) return null;
    return `The CAD measures ${sizes.map(inches).join(" x ")} in, but a 20 DP gear with this many teeth is normally about ${inches(pitch + 0.1)} in across. Check the drawing before relying on the CAD or the calculated pitch diameter.`;
  };
}

/** STEP files for an entry, with a warning on any that may show something else. */
function filesFor(names, warn) {
  return names
    .filter((file) => existsSync(path.join(root, "cad", file)))
    .map((file) => {
      const found = measured[file];
      const warnings = [
        warn(file),
        (!found || found.error) && "Not checked: our CAD library could not read this file in the time allowed.",
        found?.valid === false && "Loads, but the CAD library reports invalid geometry. It may need repair before cutting or joining.",
      ].filter(Boolean);
      return {
        file,
        label: names.length > 1 ? `STEP: ${file.replace(/\.\w+$/, "")}` : "STEP",
        ...(warnings.length > 0 && { warning: warnings.join(" ") }),
      };
    });
}

function finish({ number, vendor, name, kind, aliases = [], specs, names, warn = () => null, noCad, links }) {
  const wrong = wrongSize(specs);
  const files = filesFor(names, (file) => warn(file) ?? wrong(file));
  const doubtful = files.some(({ warning }) => /may show/.test(warning ?? ""));
  if (files.length === 0 && names.length > 0) noCad = "the vendor has one, but it isn't in this library yet: see the links";
  if (files.length === 0) specs.push({ name: "CAD file", value: noCad, source: "unknown" });
  return {
    number,
    vendor,
    name,
    category: kind,
    aliases: [...new Set(aliases.filter((one) => one && one !== name))],
    specs,
    // An assembly page can link dozens of files; the first few are enough to place it.
    mounting: files.slice(0, 4).flatMap(({ file }) => mounting(file, files.length > 1 || doubtful)),
    families: families(name, kind),
    assemblies: [],
    files,
    links,
  };
}

const build = {
  wcp(index, downloads) {
    const entries = new Map();
    // A part can be in several groups; a current one says more than "discontinued".
    const sorted = index.toSorted((a, b) => /discontinued|legacy/i.test(a.group) - /discontinued|legacy/i.test(b.group));
    for (const part of sorted) {
      if (entries.has(part.number) || BY_HAND.has(part.number) || !part.name) continue;
      const table = "WCP's CAD table";
      const kind = category(part.name, part.group);
      const specs = fromName(part.name, kind);
      if (part.material) specs.push(vendorSpec("Material", part.material, table));
      if (part.weight) specs.push(vendorSpec("Weight", part.weight.replace(/\s+/g, " "), table));
      if (/discontinued|legacy/i.test(part.group)) specs.push(vendorSpec("Status", `WCP lists it under "${part.group}". Check that it can still be bought.`, table));
      entries.set(part.number, finish({
        number: part.number,
        vendor: VENDORS.wcp,
        name: part.name,
        kind,
        aliases: [part.group.replace(/^Discontinued /, "")],
        specs,
        names: part.files.flatMap(({ url }) => downloads[url] ?? []),
        noCad: part.otherMaker
          ? "made by another company, so not copied here: see the links"
          : part.files.length > 0
            ? "WCP has one, but it isn't in this library yet: see the links"
            : "none in WCP's table",
        links: [
          { label: "Product page", url: `https://wcproducts.com/products/${part.number.toLowerCase()}` },
          ...(part.drawing ? [{ label: "Drawing", url: part.drawing }] : []),
          ...part.onshape.map((url) => ({ label: "Onshape", url })),
        ],
      }));
    }
    return entries;
  },
  andymark: (index, downloads) => shopEntries("andymark", index, downloads, /^am-\d{4}\w*/i),
  thrifty: (index, downloads) => shopEntries("thrifty", index, downloads, /^TTB-\d{4}/i),
};

/** Specifications written as "<li><b>Material:</b> Steel</li>". */
function specList(html, page) {
  const specs = new Map();
  for (const [, item] of html.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)) {
    const [, name, value] = /^\s*<(?:b|strong)>([^<]{2,60}?):?\s*<\/(?:b|strong)>:?([\s\S]+)$/.exec(item) ?? [];
    if (!name) continue;
    const plain = text(value).replace(/^:\s*/, "");
    if (plain && plain.length <= 200 && !specs.has(text(name))) specs.set(text(name), vendorSpec(text(name), plain, page));
  }
  return [...specs.values()];
}

/** The first sentences of a product's description, up to a readable length. */
function summary(html) {
  const words = text(html.replace(/<ul class="tabs">[\s\S]*?<\/ul>/, " ").replace(/<!--[\s\S]*?-->/g, " ").replace(/<(script|style|table)[\s\S]*?<\/\1>/g, " "));
  if (words.length <= 500) return words;
  const end = words.lastIndexOf(". ", 500);
  return end > 150 ? words.slice(0, end + 1) : `${words.slice(0, 500)}…`;
}

function shopEntries(shop, index, downloads, pattern) {
  const entries = new Map();
  const real = ({ number }) => number && pattern.test(number.trim());
  // The page that sells only this part describes it better than one that sells fifty.
  const sorted = index.toSorted((a, b) => a.variants.length - b.variants.length);
  const every = new Set(index.flatMap(({ variants }) => variants.filter(real).map(({ number }) => number.trim().toUpperCase())));
  const stem = (number) => /^[a-z]+-\d{4}/i.exec(number)[0].toUpperCase();
  const stems = new Set([...every].map(stem));
  const numbersIn = (file) => [...file.toUpperCase().matchAll(shop === "andymark" ? /AM-\d{4}/g : /TTB[-_]?\d{4}/g)].map(([one]) => one.replace(/^TTB[-_]?/, "TTB-"));

  for (const product of sorted) {
    // "Ships from Sydney" repeats a product under numbers for the Australian warehouse.
    if (/bundle|^ships from sydney/i.test(product.title)) continue;
    const variants = product.variants.filter(real);
    const names = product.files.flatMap(({ url }) => downloads[url] ?? []);
    for (const variant of variants) {
      const number = shop === "andymark" ? variant.number.trim().replace(/^AM-/, "am-") : variant.number.trim().toUpperCase();
      const key = number.toUpperCase();
      if (entries.has(key)) continue;
      // An option such as am-5020_45 needs the file with that whole number, not just am-5020.
      const wanted = number.includes("_")
        ? new RegExp(`${number.replace(/_/g, "[-_]")}(?![0-9A-Z])`, "i")
        : null;
      const own = names.filter((file) => (wanted ? wanted.test(file) : numbersIn(file).includes(stem(number))));
      // Files named for another option on this page belong to that one.
      const shared = names.filter((file) => !own.includes(file) && !numbersIn(file).some((one) => one !== stem(number) && stems.has(one)));
      const option = variant.name === "Default Title" ? "" : ` - ${variant.name}`;
      const name = `${product.title}${option}`;
      const kind = category(name, product.type);
      const many = variants.length > 1;
      const about = summary(product.body);
      const listed = specList(product.body, product.page);
      const specs = fromName(name, kind);
      for (const spec of listed) {
        if (specs.some((one) => one.name.toLowerCase() === spec.name.toLowerCase())) continue;
        specs.push(many ? { ...spec, name: `${spec.name} (all ${variants.length} options on the page)` } : spec);
      }
      if (about) specs.push(vendorSpec("Vendor's description", about, product.page));
      entries.set(key, finish({
        number,
        vendor: VENDORS[shop],
        name,
        kind,
        aliases: [product.type],
        specs,
        names: own.length > 0 ? own : shared,
        warn: (file) =>
          !own.includes(file) && (many || names.length > 1)
            ? `The vendor links this file on the product's page without this part's number in its name, so it may show another size or a whole assembly, not ${number}. Compare its size before using it.`
            : null,
        noCad: product.onshape.length > 0 ? "only in Onshape: see the links" : "none for this part on the vendor's page",
        links: [
          { label: "Product page", url: product.page },
          ...(product.drawings ?? [])
            .filter((one) => numbersIn(one.name).includes(stem(number)))
            .map(({ url, name: label }) => ({ label: `Drawing: ${label}`, url })),
          ...product.onshape.map((url) => ({ label: "Onshape", url })),
        ],
      }));
    }
  }
  return entries;
}

const shops = process.argv.slice(2);
if (shops.length === 0 || shops.some((shop) => !VENDORS[shop])) {
  console.error(`Say which vendors: ${Object.keys(VENDORS).join(", ")}`);
  process.exit(1);
}
for (const shop of shops) {
  const work = path.join(root, "import", shop);
  const made = [...build[shop](read(path.join(work, "index.json")), read(path.join(work, "files.json"))).values()];
  catalog.parts = [
    ...catalog.parts.filter(({ vendor, number }) => vendor !== VENDORS[shop] || BY_HAND.has(number)),
    ...made,
  ];
  console.log(`${VENDORS[shop]}: ${made.length} parts, ${made.filter(({ files }) => files.length > 0).length} with CAD, ${made.filter(({ files }) => files.some(({ warning }) => warning)).length} with a warning, ${made.filter(({ category: kind }) => kind === "other").length} without a category`);
}
const file = path.join(root, "catalog.json");
writeFileSync(`${file}.new`, JSON.stringify(catalog, null, 1));
renameSync(`${file}.new`, file);
