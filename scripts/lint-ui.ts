/** Fails when a component uses an arbitrary Tailwind value, an inline style or a raw colour. Name it in globals.css instead. */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
const RULES: [RegExp, string][] = [
  [/(?<![\w\]])-?[a-z][a-z0-9:/.-]*-(?:\[[^\]\s"'`]+\]|\([^)\s"'`]*--[^)\s"'`]+\))/g, "arbitrary value"],
  [/(?<=["'`\s])[\w-]*\[[^\]\s"'`]+\]:[a-z]/g, "arbitrary variant"],
  [/\bstyle=\{/g, "inline style"],
  [/#[0-9a-fA-F]{6}\b/g, "raw colour"],
];
let bad = 0;
for (const f of readdirSync("src", { recursive: true, encoding: "utf8" }).filter((n) => n.endsWith(".tsx"))) {
  readFileSync(path.join("src", f), "utf8").split("\n").forEach((line, i) => {
    for (const [re, what] of RULES) for (const m of line.matchAll(re)) { bad++; console.log(`src/${f}:${i + 1}  ${what}  ${m[0]}`); }
  });
}
console.log(bad ? `${bad} problem(s). Add a token or utility to src/app/globals.css.` : "UI uses named tokens and Tailwind utilities only.");
process.exit(bad ? 1 : 0);
