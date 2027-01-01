// Fails the build if the dev-only mock marker string leaks into apps/web/dist.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const MARKER = "__MEDIGUARD_MOCK__";
const distDir = fileURLToPath(new URL("../dist", import.meta.url));
const hits = [];

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full);
    else if (/\.(js|mjs|css|html|json|webmanifest|txt|svg)$/i.test(name)) {
      const content = readFileSync(full, "utf8");
      if (content.includes(MARKER)) hits.push(full);
    }
  }
}

walk(distDir);
if (hits.length > 0) {
  console.error(`ERROR: Found dev-only mock marker "${MARKER}" in production build:\n${hits.join("\n")}`);
  process.exit(1);
}
console.log(`check-no-mock: OK (no "${MARKER}" found in dist/)`);
