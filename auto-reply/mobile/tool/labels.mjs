// Rewrites lib/core/labels.dart from the website's labels, so both use the same words. Run from mobile/: node tool/labels.mjs
import fs from "node:fs";
const s = fs.readFileSync("../src/lib/i18n/labels.ts", "utf8").replace(/\r/g, "");
const q = (x) => "'" + x.replace(/\\"/g, '"').replace(/'/g, "\\'").replace(/\$/g, "\\$") + "'";
let out = "// Made from src/lib/i18n/labels.ts, so the app and the dashboard use the same words. Run tool/labels.mjs after changing that file.\nimport 'i18n.dart';\n\n", m;
const re = /(?:export )?const (\w+): Record<[^=]*?L> = \{([\s\S]*?)\n?\};/g;
while ((m = re.exec(s))) {
  const rows = [...m[2].matchAll(/(?:"([^"]+)"|(\w+)): l\("((?:[^"\\]|\\.)*)", "((?:[^"\\]|\\.)*)"\)/g)];
  if (rows.length) out += `const Map<String, L> ${m[1]} = {\n` + rows.map((r) => `  ${q(r[1] ?? r[2])}: (${q(r[3])}, ${q(r[4])}),\n`).join("") + "};\n\n";
}
const sf = /const safety = l\("([^"]*)", "([^"]*)"\)/.exec(s);
fs.writeFileSync("lib/core/labels.dart", out + `L reasonL(String code) => reasons[code] ?? (${q(sf[1])}, ${q(sf[2])});\n`);
