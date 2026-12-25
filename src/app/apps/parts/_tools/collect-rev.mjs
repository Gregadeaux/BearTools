// Collects REV Robotics' FRC (ION) parts: numbers, names and CAD files.
//   node src/app/apps/parts/_tools/collect-rev.mjs pages   reads the product pages
//   node src/app/apps/parts/_tools/collect-rev.mjs files   downloads the STEP files
// REV lets education programs use its material non-commercially (CC BY-NC-SA 4.0):
// https://www.revrobotics.com/ip-policy/. Its robots.txt asks for 10 seconds between
// requests, so this is slow on purpose. Stop it and start it again at any time.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

const SITE = "https://www.revrobotics.com";
const START = [
  "brushless",
  "motion/motors-servos",
  "motion/gears-chain-belts",
  "motion/bearings-shafts-spacers",
  "motion/gearboxes",
  "motion/hubs-adapters",
  "motion/wheels",
  "motion/swerve-drive",
  "structure/maxtube",
  "structure/brackets",
  "structure/extrusion",
  "structure/material",
  "hardware-tools/fasteners",
  "hardware-tools/specialty-hardware",
  "electronics/control-system",
  "electronics/sensors-indicators",
];
/** Pages worth having that no category lists any more. */
const ALSO = { "rev-21-1650": "motion/motors-servos" }; // NEO V1.1
const DELAY = 10_000;

const root = process.env.PARTS_DIR || "./data/parts";
const work = path.join(root, "import", "rev");
const cad = path.join(root, "cad");
mkdirSync(path.join(work, "pages"), { recursive: true });
mkdirSync(cad, { recursive: true });

let last = 0;
async function get(url) {
  const wait = last + DELAY - Date.now();
  if (wait > 0) await new Promise((done) => setTimeout(done, wait));
  last = Date.now();
  const response = await fetch(url, {
    headers: { "User-Agent": "parts-importer/1.0" },
    signal: AbortSignal.timeout(120_000),
  });
  if (response.status === 429 || response.status === 403) {
    throw new Error(`REV answered ${response.status}. Stopping; don't work around it.`);
  }
  return response;
}

async function page(url) {
  const file = path.join(work, "pages", `${url.replace(SITE, "").replace(/[^A-Za-z0-9]+/g, "_")}.html`);
  if (existsSync(file)) return readFileSync(file, "utf8");
  const response = await get(url);
  if (!response.ok) {
    console.log(`  ${response.status} ${url}`);
    return "";
  }
  const html = await response.text();
  writeFileSync(file, html);
  return html;
}

const plain = (html) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&quot;|&#34;|&#x22;/g, '"')
    .replace(/&#39;|&#x27;|&rsquo;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

/** The links in a piece of a page that matter to us. */
function linksIn(html) {
  // Some buttons open their file with a script, and some links use the store's internal address.
  const urls = [...html.matchAll(/(?:href="|window\.open\(')([^"']+)/g)]
    .map((match) => match[1].replaceAll("&amp;", "&").trim())
    .filter((url) => URL.canParse(url, SITE))
    .map((url) => new URL(url, SITE).href.replace(/^https:\/\/store-\w+\.mybigcommerce\.com\//, `${SITE}/`))
    // Two links on REV's site have a stray "#" in front of the file name.
    .map((url) => url.replace("/content/cad/#", "/content/cad/"));
  return {
    step: [...new Set(urls.filter((url) => /revrobotics\.com\/.*\.(step|stp|zip)$/i.test(url)))],
    drawing: urls.find((url) => /-DR[^/]*\.pdf$/i.test(url)) ?? null,
    onshape: urls.find((url) => url.includes("cad.onshape.com")) ?? null,
  };
}

const NUMBER = /REV-\d{2}-\d{4}(?:-[A-Z0-9]+)*/i;

function partsOn(html, url, category) {
  const title = plain(/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1] ?? "");
  // Tables of options have a CAD column. Lists of what's in a kit don't, and aren't parts here.
  const rows = [...html.matchAll(/<table[\s\S]*?<\/table>/g)]
    .filter(([table]) => /CAD|\.STEP|PITCH LENGTH/i.test(table))
    .flatMap(([table]) => {
      const found = [...table.matchAll(/<tr[\s\S]*?<\/tr>/g)].map(([row]) => ({
        cells: [...row.matchAll(/<t[dh][\s\S]*?<\/t[dh]>/g)].map(([cell]) => plain(cell)),
        row,
      }));
      return found.map((row) => ({ ...row, head: found[0].cells }));
    })
    .filter(({ cells }) => cells.length >= 2 && NUMBER.test(cells[0]));
  if (rows.length > 0) {
    return rows.map(({ cells, head, row }) => ({
      number: NUMBER.exec(cells[0])[0].toUpperCase(),
      name: /NAME/i.test(head[1]) ? cells[1] : `${title} - ${cells[1]} ${head[1].toLowerCase()}`,
      columns: Object.fromEntries(
        head.map((name, i) => [name, cells[i]]).filter(([name, value]) => value && !/SKU|NAME|CAD/i.test(name)),
      ),
      page: url,
      title,
      category,
      ...linksIn(row),
    }));
  }
  const number = NUMBER.exec(url)?.[0] ?? NUMBER.exec(plain(/SKU:[\s\S]{0,300}/.exec(html)?.[0] ?? ""))?.[0];
  const links = linksIn(html);
  if (!number) return links.step.length ? [{ number: null, name: title, page: url, title, category, ...links }] : [];
  return [{ number: number.toUpperCase(), name: title, page: url, title, category, ...links }];
}

async function pages() {
  const products = new Map();
  for (const category of START) {
    let next = `${SITE}/ion/${category}/`;
    if (category === "brushless") next = `${SITE}/ion/brushless/`;
    const seen = new Set();
    while (next && !seen.has(next)) {
      seen.add(next);
      const html = await page(next);
      const cards = html.matchAll(/class="[^"]*card-title[^"]*"[^>]*>\s*<a[^>]*href="([^"]+)"/g);
      for (const [, url] of cards) {
        const product = new URL(url, SITE).href;
        if (product.startsWith(SITE) && !products.has(product)) products.set(product, category);
      }
      const link = /pagination-item--next"[^>]*>\s*<a[^>]*href="([^"]+)"/.exec(html)?.[1];
      next = link ? new URL(link.replaceAll("&amp;", "&"), seen.values().next().value).href : null;
    }
    console.log(`${category}: ${products.size} products so far`);
  }
  for (const [slug, category] of Object.entries(ALSO)) products.set(`${SITE}/${slug}/`, category);
  const parts = [];
  for (const [url, category] of products) parts.push(...partsOn(await page(url), url, category));
  writeFileSync(path.join(work, "index.json"), JSON.stringify(parts, null, 2));
  console.log(`${products.size} products, ${parts.length} parts, ${new Set(parts.flatMap((part) => part.step)).size} CAD files`);
}

async function files() {
  const parts = JSON.parse(readFileSync(path.join(work, "index.json"), "utf8"));
  const wanted = [...new Set(parts.flatMap((part) => part.step))];
  let count = 0;
  for (const url of wanted) {
    const name = decodeURIComponent(url.split("/").pop()).replace(/[^A-Za-z0-9._-]+/g, "-");
    const file = path.join(cad, name);
    count += 1;
    if (existsSync(file)) continue;
    const response = await get(url);
    if (!response.ok) {
      console.log(`  ${response.status} ${url}`);
      continue;
    }
    // Written under another name first, so a stopped download never looks finished.
    writeFileSync(`${file}.part`, Buffer.from(await response.arrayBuffer()));
    renameSync(`${file}.part`, file);
    if (count % 20 === 0) console.log(`${count} of ${wanted.length}`);
  }
  // Some parts' CAD only comes inside a zip, named by part number.
  for (const zip of readdirSync(cad).filter((name) => /\.zip$/i.test(name))) {
    execFileSync("unzip", ["-n", "-q", "-j", path.join(cad, zip), "*REV-*.STEP", "-d", cad]);
  }
  console.log(`Done: ${wanted.length} files`);
}

const step = { pages, files }[process.argv[2]];
if (!step) {
  console.error("Say which step to run: pages or files");
  process.exit(1);
}
await step();
