// Writes lib/core/legal.dart from the website's privacy and terms pages, so both show the same text. Run from mobile/: node tool/legal.mjs
import fs from "node:fs";
import ts from "../../node_modules/typescript/lib/typescript.js";
const q = (x) => "'" + x.replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/\$/g, "\\$").replace(/\n/g, "\\n") + "'";
let out = "// Made from src/app/{privacy,terms}/page.tsx. Run tool/legal.mjs after changing them.\ntypedef LegalText = ({String title, String intro, List<(String, List<Object>)> parts});\n\nconst legal = <String, LegalText>{\n";
for (const page of ["privacy", "terms"]) {
  const js = ts.transpileModule(fs.readFileSync(`../src/app/${page}/page.tsx`, "utf8"), { compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS } }).outputText;
  const m = { exports: {} };
  new Function("require", "module", "exports", "React", js)(() => ({}), m, m.exports, { createElement: (_, p) => p });
  const p = m.exports.default();
  for (const l of ["ar", "en"]) out += `  '${page}_${l}': (title: ${q(p[l].title)}, intro: ${q(p[l].intro)}, parts: [\n${p[l].parts.map(([h, ...c]) => `    (${q(h)}, [${c.map((x) => (Array.isArray(x) ? `<String>[${x.map(q).join(", ")}]` : q(x))).join(", ")}]),\n`).join("")}  ]),\n`;
}
fs.writeFileSync("lib/core/legal.dart", out + "};\n");
