// Checks that every mini-app follows the rules in docs/architecture.md.
// Run with: npm run check:apps
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const appsDir = path.join(root, "src", "app", "apps");
const registryPath = path.join(root, "src", "lib", "apps", "registry.ts");
const SLUG = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const REQUIRED = ["manifest.ts", "layout.tsx", "page.tsx", "README.md"];

const errors = [];
const fail = (where, message, fix) =>
  errors.push(`✗ ${where}\n    ${message}\n    Fix: ${fix}`);

function sourceFiles(dir) {
  const found = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...sourceFiles(full));
    else if (/\.(ts|tsx|mts|js|jsx|mjs)$/.test(entry.name)) found.push(full);
  }
  return found;
}

const rel = (file) => path.relative(root, file).replaceAll("\\", "/");
const importsOf = (code) =>
  [...code.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)["']([^"']+)["']/g)].map(
    (match) => match[1],
  );

const registry = readFileSync(registryPath, "utf8");
const slugs = existsSync(appsDir)
  ? readdirSync(appsDir).filter((name) =>
      statSync(path.join(appsDir, name)).isDirectory(),
    )
  : [];

for (const slug of slugs) {
  const dir = path.join(appsDir, slug);
  const where = `src/app/apps/${slug}`;

  if (!SLUG.test(slug)) {
    fail(
      where,
      "The folder name must be lowercase letters, digits and single hyphens, starting with a letter.",
      "Rename the folder, for example to 'grade-tracker'.",
    );
    continue;
  }

  for (const file of REQUIRED) {
    if (!existsSync(path.join(dir, file))) {
      fail(where, `Missing ${file}.`, `Create it. Copy the one in src/app/apps/elevator.`);
    }
  }

  const manifestPath = path.join(dir, "manifest.ts");
  const manifest = existsSync(manifestPath)
    ? readFileSync(manifestPath, "utf8")
    : "";
  if (manifest && !new RegExp(`slug:\\s*["']${slug}["']`).test(manifest)) {
    fail(
      `${where}/manifest.ts`,
      "The slug in the manifest does not match the folder name.",
      `Set slug: "${slug}".`,
    );
  }

  if (!registry.includes(`@/app/apps/${slug}/manifest`)) {
    fail(
      "src/lib/apps/registry.ts",
      `The app '${slug}' is not registered, so the sidebar and overview will not list it.`,
      `Import its manifest and add it to the apps array.`,
    );
  }

  const schemaPath = path.join(dir, "_db", "schema.ts");
  const hasSchema = existsSync(schemaPath);
  const saysDatabase = /usesDatabase:\s*true/.test(manifest);
  if (hasSchema && !saysDatabase) {
    fail(
      `${where}/manifest.ts`,
      "The app has _db/schema.ts but usesDatabase is not true.",
      "Set usesDatabase: true.",
    );
  }
  if (hasSchema) {
    const prefix = `${slug.replaceAll("-", "_")}_`;
    const schema = readFileSync(schemaPath, "utf8");
    for (const [, table] of schema.matchAll(/sqliteTable\(\s*["']([^"']+)["']/g)) {
      if (!table.startsWith(prefix)) {
        fail(
          `${where}/_db/schema.ts`,
          `The table '${table}' does not start with '${prefix}'.`,
          `Rename it to '${prefix}${table}'. The prefix keeps apps from sharing tables by accident.`,
        );
      }
    }
  }

  for (const file of sourceFiles(dir)) {
    const code = readFileSync(file, "utf8");
    for (const specifier of importsOf(code)) {
      let target = null;
      if (specifier.startsWith("@/")) {
        target = path.join(root, "src", specifier.slice(2));
      } else if (specifier.startsWith(".")) {
        target = path.resolve(path.dirname(file), specifier);
      }
      if (!target) continue;

      const inApps = !path.relative(appsDir, target).startsWith("..");
      const inThisApp = !path.relative(dir, target).startsWith("..");
      if (inApps && !inThisApp) {
        fail(
          rel(file),
          `Imports '${specifier}', which belongs to another app.`,
          "Apps never import from each other. Move the shared code to src/components or src/lib (ask a maintainer first).",
        );
      }
      if (specifier.startsWith("@/lib/db") && !saysDatabase) {
        fail(
          rel(file),
          "Uses the database, but the manifest says usesDatabase: false.",
          "Set usesDatabase: true in manifest.ts.",
        );
      }
    }
  }
}

for (const [, slug] of registry.matchAll(/@\/app\/apps\/([^/"']+)\/manifest/g)) {
  if (!slugs.includes(slug)) {
    fail(
      "src/lib/apps/registry.ts",
      `Registers '${slug}', but src/app/apps/${slug} does not exist.`,
      "Remove the import and the array entry.",
    );
  }
}

for (const shared of ["components", "lib"]) {
  const dir = path.join(root, "src", shared);
  if (!existsSync(dir)) continue;
  for (const file of sourceFiles(dir)) {
    if (file === registryPath) continue;
    for (const specifier of importsOf(readFileSync(file, "utf8"))) {
      if (specifier.startsWith("@/app/apps/")) {
        fail(
          rel(file),
          `Shared code imports '${specifier}' from a mini-app.`,
          "Shared code must not depend on any one app. Pass the value in as a prop or argument instead.",
        );
      }
    }
  }
}

if (errors.length > 0) {
  console.error(errors.join("\n\n"));
  console.error(`\n${errors.length} problem(s) found. See docs/architecture.md.`);
  process.exit(1);
}
console.log(`✓ ${slugs.length} app(s) follow the rules: ${slugs.join(", ")}`);
