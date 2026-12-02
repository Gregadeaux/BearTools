// Skills are written once in .agents/skills (the folder most coding agents read)
// and copied to .claude/skills (the folder Claude Code reads).
// Copies, not symlinks, so the repo works on Windows without extra setup.
// Run with: npm run skills:sync      Check only: npm run skills:check
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(root, ".agents", "skills");
const targets = [path.join(root, ".claude", "skills")];
const checkOnly = process.argv.includes("--check");

function listing(dir, base = dir) {
  if (!existsSync(dir)) return new Map();
  const files = new Map();
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      for (const [key, value] of listing(full, base)) files.set(key, value);
    } else {
      const key = path.relative(base, full).replaceAll("\\", "/");
      files.set(key, readFileSync(full, "utf8").replaceAll("\r\n", "\n"));
    }
  }
  return files;
}

let outOfSync = false;
for (const target of targets) {
  const name = path.relative(root, target).replaceAll("\\", "/");
  if (checkOnly) {
    const want = listing(source);
    const have = listing(target);
    const same =
      want.size === have.size &&
      [...want].every(([file, content]) => have.get(file) === content);
    if (!same) {
      outOfSync = true;
      console.error(`✗ ${name} does not match .agents/skills.`);
    }
  } else {
    rmSync(target, { recursive: true, force: true });
    cpSync(source, target, { recursive: true });
    console.log(`✓ Copied .agents/skills to ${name}`);
  }
}

if (outOfSync) {
  console.error("  Fix: edit skills in .agents/skills only, then run: npm run skills:sync");
  process.exit(1);
}
if (checkOnly) console.log("✓ Skill copies are in sync");
