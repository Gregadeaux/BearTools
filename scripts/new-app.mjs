// Creates a new mini-app and registers it.
// Run with: npm run new:app -- <slug> [--name "Display Name"] [--db]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const slug = args.find((arg) => !arg.startsWith("--"));
const withDb = args.includes("--db");
const nameIndex = args.indexOf("--name");
const givenName = nameIndex >= 0 ? args[nameIndex + 1] : undefined;

function stop(message) {
  console.error(`✗ ${message}`);
  console.error('Usage: npm run new:app -- <slug> [--name "Display Name"] [--db]');
  process.exit(1);
}

if (!slug) stop("Give the app a slug, for example: grade-tracker");
if (slug === givenName) stop("Put the slug before --name.");
if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(slug)) {
  stop("The slug must be lowercase letters, digits and single hyphens, starting with a letter.");
}

const dir = path.join(root, "src", "app", "apps", slug);
if (existsSync(dir)) stop(`src/app/apps/${slug} already exists.`);

const words = slug.split("-");
const name = givenName ?? words.map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
const camel = words.map((w, i) => (i === 0 ? w : w[0].toUpperCase() + w.slice(1))).join("");
const accents = ["amber", "rose", "violet", "blue", "teal", "green"];
const accent = accents[[...slug].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % accents.length];
const table = `${slug.replaceAll("-", "_")}_items`;

const files = {
  "manifest.ts": `import { defineApp } from "@/lib/apps/types";

export default defineApp({
  slug: "${slug}",
  name: ${JSON.stringify(name)},
  description: "TODO: one sentence saying what this app does.",
  accent: "${accent}",
  status: "draft",
  usesDatabase: ${withDb},
  authors: ["TODO: your name"],
});
`,
  "layout.tsx": `import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppFrame } from "@/components/app-frame";
import manifest from "./manifest";

export const metadata: Metadata = {
  title: manifest.name,
  description: manifest.description,
};

export default function Layout({ children }: { children: ReactNode }) {
  return <AppFrame app={manifest}>{children}</AppFrame>;
}
`,
  "page.tsx": `import { Card } from "@/components/card";

export default function Page() {
  return (
    <Card>
      <p className="text-sm text-muted-foreground">
        This app is empty. Start in src/app/apps/${slug}/page.tsx.
      </p>
    </Card>
  );
}
`,
  "README.md": `# ${name}

TODO: what this app does, who it is for, and anything the next person needs to know.

## Files

- \`manifest.ts\`: name, description and status.
- \`page.tsx\`: the app's first page.
${withDb ? "- `_db/schema.ts`: this app's database tables.\n" : ""}`,
};

if (withDb) {
  files["_db/schema.ts"] = `import { sql } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// Table names must start with "${slug.replaceAll("-", "_")}_".
export const ${camel}Items = sqliteTable("${table}", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql\`(unixepoch())\`),
});
`;
}

for (const [file, content] of Object.entries(files)) {
  const full = path.join(dir, file);
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, content);
}

const registryPath = path.join(root, "src", "lib", "apps", "registry.ts");
const marker = "  // new-app:insert";
let registry = readFileSync(registryPath, "utf8");
if (!registry.includes(marker)) {
  stop("Could not find the '// new-app:insert' line in src/lib/apps/registry.ts. Register the app by hand.");
}
const importLine = `import ${camel} from "@/app/apps/${slug}/manifest";\n`;
const lastImport = [...registry.matchAll(/^import .*\n/gm)].at(-1);
const at = lastImport.index + lastImport[0].length;
registry = registry.slice(0, at) + importLine + registry.slice(at);
registry = registry.replace(marker, `  ${camel},\n${marker}`);
writeFileSync(registryPath, registry);

console.log(`✓ Created src/app/apps/${slug}`);
console.log(`✓ Registered it in src/lib/apps/registry.ts`);
console.log(`\nNext:`);
console.log(`  1. npm run dev, then open http://localhost:3000/apps/${slug}`);
console.log(`  2. Fill in the TODOs in manifest.ts and README.md`);
if (withDb) {
  console.log(`  3. Edit _db/schema.ts, then run: npm run db:generate`);
}
