// Collects FRC parts from WestCoast Products, AndyMark and The Thrifty Bot: numbers, names and CAD files.
//   node src/app/apps/parts/_tools/collect-shops.mjs wcp pages     reads the lists (or andymark, thrifty)
//   node src/app/apps/parts/_tools/collect-shops.mjs wcp files     downloads the STEP files
// Each vendor gave our team permission. Be a good guest: 10 seconds between requests, and stop
// if a site refuses. Stop it and start it again at any time.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const DELAY = 10_000;
/** WCP's own list of CAD files, which its product pages read. */
const WCP_LIST = "1tehCmOW95wxx2V0X33oasOaFoO0024LO5azaQxQdc6E";
const WCP_TABS =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vSPZeZHcDPnZQIcYWm8WMmOUDzfBuh5zs9hROb3MuPvnkusPZuQDykwHV8uUDsjj8nRnv2LYrAV-hHZ/pubhtml";
/** AndyMark also sells things that aren't robot parts for FRC. */
const NOT_FRC =
  /tech challenge|lego|merchandise|tools|bundle|perimeter|field kit|competition table|FIRST® Robotics Competition|FIRST Robotics Competition|FTC|hobby|discontinued/i;
/** Other companies' products that WCP lists. Their CAD isn't WCP's to give permission for. */
const NOT_WCP = /CTRE|TalonFXS|LimeLight|SMC|Omio|Mitee-Bite|Banner|FRC Radio/i;
const SHOPS = {
  wcp: "https://wcproducts.com",
  andymark: "https://www.andymark.com",
  thrifty: "https://www.thethriftybot.com",
};

const [shop, step] = process.argv.slice(2);
const site = SHOPS[shop];
if (!site || !["pages", "files"].includes(step)) {
  console.error("Say which vendor and step: wcp, andymark or thrifty, then pages or files");
  process.exit(1);
}
const root = process.env.PARTS_DIR || "./data/parts";
const work = path.join(root, "import", shop);
const cad = path.join(root, "cad");
mkdirSync(path.join(work, "pages"), { recursive: true });
mkdirSync(cad, { recursive: true });

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
let last = 0;
let missing = 0;
async function get(url) {
  for (let attempt = 1; ; attempt += 1) {
    await wait(Math.max(0, last + DELAY - Date.now()));
    last = Date.now();
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": "parts-importer/1.0" },
        signal: AbortSignal.timeout(180_000),
      });
      const body = Buffer.from(await response.arrayBuffer());
      // AndyMark's file storage says 403 for a file that isn't there. Several in a row is a refusal.
      const absent = response.status === 403 && body.includes("<Code>AccessDenied</Code>") && missing < 5;
      missing = absent ? missing + 1 : 0;
      if (response.status === 429 || (response.status === 403 && !absent)) {
        console.error(`${new URL(url).host} answered ${response.status}. Stopping; don't work around it.`);
        process.exit(2);
      }
      return { ok: response.ok, status: response.status, headers: response.headers, body };
    } catch (error) {
      if (attempt === 3) throw error;
      await wait(30_000);
    }
  }
}

/** Written under another name first, so a stopped run never leaves half a file. */
function save(file, content) {
  writeFileSync(`${file}.part`, content);
  renameSync(`${file}.part`, file);
}

/** Reads something once and remembers what `pick` found in it. */
async function once(name, url, pick) {
  const file = path.join(work, "pages", `${name.replace(/[^A-Za-z0-9-]+/g, "_")}.json`);
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
  const { ok, status, body } = await get(url);
  if (!ok) console.log(`  ${status} ${url}`);
  const found = ok ? pick(body.toString("utf8")) : null;
  save(file, JSON.stringify(found));
  return found;
}

const unescape = (text) =>
  text.replaceAll("&quot;", '"').replaceAll("&#39;", "'").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");

/** Shopify's own public product list, 250 at a time. */
async function products() {
  const all = [];
  for (let page = 1; ; page += 1) {
    const found = await once(`products-${page}`, `${site}/products.json?limit=250&page=${page}`, (text) => JSON.parse(text).products);
    all.push(...(found ?? []));
    if ((found ?? []).length < 250) return all;
  }
}

const links = (html, pattern) =>
  [...html.matchAll(/href=(?:"([^"]+)"|'([^']+)')/g)].map(([, a, b]) => unescape(a ?? b)).filter((url) => pattern.test(url));

const entry = ({ handle, title, vendor, product_type, tags, body_html, variants }) => ({
  title,
  page: `${site}/products/${handle}`,
  maker: vendor,
  type: product_type,
  tags,
  body: body_html ?? "",
  variants: variants.map(({ title: name, sku }) => ({ name, number: sku })),
  onshape: links(body_html ?? "", /cad\.onshape\.com/),
  files: [],
});

/** A small reader for CSV with quoted cells. */
function csv(text) {
  const rows = [[]];
  for (const [, comma, quoted, bare] of text.matchAll(/(,|\r?\n|^)(?:"((?:[^"]|"")*)"|([^",\r\n]*))/g)) {
    if (/\n/.test(comma)) rows.push([]);
    rows.at(-1).push((quoted?.replaceAll('""', '"') ?? bare ?? "").trim());
  }
  return rows;
}

const collect = {
  async wcp() {
    const tabs = await once("tabs", WCP_TABS, (text) =>
      [...text.matchAll(/items\.push\(\{name: "((?:[^"\\]|\\.)*)"[^}]*?gid: "(\d+)"/g)].map(([, name, gid]) => ({
        name: JSON.parse(`"${name.replace(/\\x([0-9a-f]{2})/gi, "\\u00$1")}"`),
        gid,
      })),
    );
    const parts = [];
    for (const { name, gid } of tabs) {
      const text = await once(
        `tab-${gid}`,
        `https://docs.google.com/spreadsheets/d/${WCP_LIST}/gviz/tq?tqx=out:csv&gid=${gid}`,
        (body) => body,
      );
      const [head = [], ...rows] = csv(text ?? "");
      const cell = (row, title) => {
        const value = row[head.findIndex((one) => one.toLowerCase().startsWith(title))] ?? "";
        return value === "-" ? "" : value;
      };
      for (const row of rows) {
        const number = row[0]?.toUpperCase();
        if (!/^[A-Z]+-\d/.test(number ?? "")) continue;
        const url = (title) => (/^https:\/\//.test(cell(row, title)) ? cell(row, title) : null);
        parts.push({
          number,
          name: cell(row, "description"),
          material: cell(row, "material"),
          weight: cell(row, "weight"),
          group: name,
          onshape: [url("onshape")].filter(Boolean),
          drawing: url("drawing"),
          otherMaker: NOT_WCP.test(name),
          files: [NOT_WCP.test(name) ? null : url("cad")].filter(Boolean).map((one) => ({ url: one, name: decodeURIComponent(one.split("/").pop()) })),
        });
      }
    }
    // The shop adds descriptions; the pages tagged IGNORE only point at another page.
    const shopPages = (await products()).filter(({ tags }) => !tags.includes("IGNORE")).map(entry);
    save(path.join(work, "shop.json"), JSON.stringify(shopPages, null, 1));
    return parts;
  },

  async andymark() {
    const wanted = (await products()).filter(
      // Other brands' designs aren't AndyMark's to give permission for.
      ({ vendor, product_type, tags }) => vendor === "AndyMark" && !NOT_FRC.test(product_type) && !tags.some((tag) => /^discontinued$|All FTC Parts/i.test(tag)),
    );
    console.log(`${wanted.length} product pages to read`);
    const parts = [];
    for (const product of wanted) {
      // Each file sits in a list on the page, with its full name as the text of the link.
      const files = await once(`page-${product.handle}`, `${site}/products/${product.handle}`, (html) => [
        ...new Set([...links(html, /documents\.andymark\.com/), ...(html.match(/https:\/\/documents\.andymark\.com\/[^"'<>\\]+/g) ?? []).map(unescape)]),
      ]);
      const found = (files ?? []).map((url) => ({ url, name: decodeURIComponent(url.split("/").pop()) }));
      parts.push({
        ...entry(product),
        files: found.filter(({ name }) => /\.(step|stp|zip)$/i.test(name)),
        drawings: found.filter(({ name }) => /\.pdf$/i.test(name)),
      });
      if (parts.length % 50 === 0) console.log(`${parts.length} of ${wanted.length}`);
    }
    return parts;
  },

  async thrifty() {
    const parts = [];
    for (const product of await products()) {
      const files = [];
      for (const url of new Set(links(product.body_html ?? "", /drive\.google\.com/))) {
        const folder = /folders\/([\w-]+)/.exec(url)?.[1];
        const id = /\/d\/([\w-]+)/.exec(url)?.[1] ?? /[?&]id=([\w-]+)/.exec(url)?.[1];
        const listed = folder
          ? await once(`folder-${folder}`, `https://drive.google.com/embeddedfolderview?id=${folder}`, (html) =>
              [...html.matchAll(/\/file\/d\/([\w-]+)[\s\S]*?flip-entry-title">([^<]+)/g)].map(([, one, name]) => ({ id: one, name: unescape(name) })),
            )
          : [{ id }];
        for (const one of listed ?? []) {
          if (!one.id || (one.name && !/\.(step|stp|zip)$/i.test(one.name))) continue;
          files.push({ url: `https://drive.usercontent.google.com/download?id=${one.id}&export=download&confirm=t`, name: one.name, folder });
        }
      }
      parts.push({ ...entry(product), files });
    }
    return parts;
  },
};

async function pages() {
  const parts = await collect[shop]();
  save(path.join(work, "index.json"), JSON.stringify(parts, null, 1));
  const count = new Set(parts.flatMap(({ files }) => files.map(({ url }) => url))).size;
  console.log(`Done: ${parts.length} ${shop === "wcp" ? "parts" : "products"}, ${count} CAD files`);
}

const clean = (name) => name.replace(/[^A-Za-z0-9._-]+/g, "-");

/** Remembers which files came from which address: files.json, { address: [names in cad/] }. */
async function files() {
  const listFile = path.join(work, "files.json");
  const done = existsSync(listFile) ? JSON.parse(readFileSync(listFile, "utf8")) : {};
  const taken = new Set(readdirSync(cad).map((name) => name.toLowerCase()));
  const store = (name, content) => {
    // Two different files can have the same name.
    let free = clean(name);
    for (let n = 2; taken.has(free.toLowerCase()); n += 1) free = clean(name).replace(/(\.\w+)$/, `-${n}$1`);
    save(path.join(cad, free), content);
    taken.add(free.toLowerCase());
    return free;
  };
  const index = JSON.parse(readFileSync(path.join(work, "index.json"), "utf8"));
  const wanted = new Map(index.flatMap((part) => part.files.map((file) => [file.url, file])));
  let count = 0;
  for (const [url, file] of wanted) {
    count += 1;
    if (count % 25 === 0) console.log(`${count} of ${wanted.size}`);
    if (done[url]) continue;
    const { ok, status, headers, body } = await get(url);
    const sent = /filename\*?=(?:UTF-8'')?"?([^";]+)/i.exec(headers.get("content-disposition") ?? "")?.[1];
    const name = file.name ?? (sent ? decodeURIComponent(sent) : "unnamed");
    if (ok && body.subarray(0, 12).toString() === "ISO-10303-21") {
      done[url] = [store(/\.(step|stp)$/i.test(name) ? name : `${name}.step`, body)];
    } else if (ok && body.subarray(0, 2).toString() === "PK") {
      const box = path.join(work, "zip");
      rmSync(box, { recursive: true, force: true });
      mkdirSync(box);
      save(path.join(box, "in.zip"), body);
      execFileSync("unzip", ["-q", "-o", "in.zip", "-d", "out"], { cwd: box });
      const inside = readdirSync(path.join(box, "out"), { recursive: true }).map(String);
      const label = clean(name.replace(/\.zip$/i, ""));
      done[url] = inside
        .filter((one) => /\.(step|stp)$/i.test(one) && !path.basename(one).startsWith("."))
        .map((one) => {
          const own = path.basename(one);
          return store(own.toUpperCase().startsWith(label.toUpperCase()) ? own : `${label}-${own}`, readFileSync(path.join(box, "out", one)));
        });
      rmSync(box, { recursive: true, force: true });
    } else {
      console.log(`  ${status} not a STEP file: ${name} ${url}`);
      if (ok || status === 404 || status === 403) done[url] = [];
    }
    save(listFile, JSON.stringify(done, null, 1));
  }
  const all = Object.values(done);
  console.log(`Done: ${all.flat().length} STEP files from ${all.length} downloads, ${all.filter((names) => !names.length).length} empty`);
}

await { pages, files }[step]();
