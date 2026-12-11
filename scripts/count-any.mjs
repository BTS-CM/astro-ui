#!/usr/bin/env node
/**
 * Counts `any` type nodes in src/ using the TypeScript AST (comments and
 * strings are ignored). Supports a ratchet baseline so type debt can only
 * shrink.
 *
 * Usage:
 *   node scripts/count-any.mjs                # print per-file counts + total
 *   node scripts/count-any.mjs --json         # machine-readable output
 *   node scripts/count-any.mjs --update       # rewrite scripts/type-baseline.json
 *   node scripts/count-any.mjs --check        # fail if any file regressed
 */
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const ROOT = path.resolve("src");
const BASELINE = path.resolve("scripts/type-baseline.json");

/** @returns {Map<string, number>} relative path -> any count */
function countAny() {
  const counts = new Map();
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      if (!/\.(ts|tsx)$/.test(entry.name)) continue;
      const source = fs.readFileSync(full, "utf8");
      const sf = ts.createSourceFile(
        entry.name,
        source,
        ts.ScriptTarget.ESNext,
        true,
        entry.name.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS
      );
      let count = 0;
      const visit = (node) => {
        if (node.kind === ts.SyntaxKind.AnyKeyword) count++;
        ts.forEachChild(node, visit);
      };
      visit(sf);
      if (count > 0) counts.set(path.relative(ROOT, full), count);
    }
  };
  walk(ROOT);
  return counts;
}

const counts = countAny();
const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
const total = sorted.reduce((sum, [, n]) => sum + n, 0);
const args = new Set(process.argv.slice(2));

if (args.has("--json")) {
  console.log(JSON.stringify({ total, files: Object.fromEntries(sorted) }, null, 2));
} else if (args.has("--update")) {
  const baseline = Object.fromEntries([...sorted].sort((a, b) => a[0].localeCompare(b[0])));
  fs.writeFileSync(BASELINE, JSON.stringify({ total, files: baseline }, null, 2) + "\n");
  console.log(`Baseline written: ${total} any in ${sorted.length} files`);
} else if (args.has("--check")) {
  if (!fs.existsSync(BASELINE)) {
    console.error(`Missing baseline ${BASELINE}; run with --update first`);
    process.exit(2);
  }
  const baseline = JSON.parse(fs.readFileSync(BASELINE, "utf8"));
  const regressions = [];
  for (const [file, n] of sorted) {
    const before = baseline.files[file] ?? 0;
    if (n > before) regressions.push(`${file}: ${before} -> ${n}`);
  }
  if (regressions.length) {
    console.error("any regressions:\n  " + regressions.join("\n  "));
    process.exit(1);
  }
  console.log(`Ratchet OK (${total} any, baseline ${baseline.total})`);
} else {
  for (const [file, n] of sorted.slice(0, 40)) console.log(String(n).padStart(5), file);
  console.log(`TOTAL ${total} any in ${sorted.length} files`);
}
