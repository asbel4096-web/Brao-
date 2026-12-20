// Checks that this repo's contracts/bratsho_contracts.json is identical to the other repo's copy.
// Usage (from either repo): node contracts/check-sync.mjs <path-to-the-other-repo>
//   app repo:     node contracts/check-sync.mjs D:/bratsho_web
//   website repo: node contracts/check-sync.mjs D:/bratsho_app
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = join(dirname(fileURLToPath(import.meta.url)), "bratsho_contracts.json");
const other = process.argv[2];
if (!other) {
  console.error("usage: node contracts/check-sync.mjs <path-to-the-other-repo>");
  process.exit(2);
}
const there = join(other, "contracts", "bratsho_contracts.json");
const norm = (p) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const h = (s) => createHash("sha256").update(s).digest("hex");
const a = h(norm(here));
const b = h(norm(there));
console.log(`this : ${a}  ${here}`);
console.log(`other: ${b}  ${there}`);
if (a !== b) {
  console.error("CONTRACT MISMATCH: copy the changed file to the other repo in the same change.");
  process.exit(1);
}
console.log("contracts in sync");
