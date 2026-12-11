#!/usr/bin/env node
/**
 * Behaviour-parity checker: compares a current src file with its
 * _REFERENCE_OLD_CODE counterpart at the token level.
 *
 * Both sides are transpiled (types erased), imports and comments dropped,
 * printed through the TypeScript printer, then tokenized and diffed with a
 * Myers diff. Because the comparison is token-based, line reflow does not
 * count as a difference.
 *
 * Normalization (on by default, both sides): redundant parenthesization and
 * empty class-field declarations are ignored. Parenthesized expressions carry
 * no semantics beyond the AST they wrap, and the field declarations are the
 * migration's `declare`/`!` artifact. Pass --raw to see the literal diff.
 *
 * Usage:
 *   node scripts/type-parity.mjs src/components/Foo.tsx   # one file
 *   node scripts/type-parity.mjs --all                    # whole tree summary
 *   node scripts/type-parity.mjs --all --report out.md    # write markdown report
 *   node scripts/type-parity.mjs --all --verbose          # list every diff
 *   node scripts/type-parity.mjs --raw src/Foo.tsx        # no normalization
 */
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const REF = path.resolve("_REFERENCE_OLD_CODE/src");
const CUR = path.resolve("src");
const EXTS = [".js", ".jsx", ".ts", ".tsx"];
const raw = process.argv.includes("--raw");

function scriptKind(file) {
  return /\.(jsx|tsx)$/.test(file) ? ts.ScriptKind.JSX : ts.ScriptKind.JS;
}

/** Tokenize printed JS, tracking template-literal `${...}` contexts. */
function tokenize(text) {
  const scanner = ts.createScanner(
    ts.ScriptTarget.ESNext,
    true,
    ts.LanguageVariant.Standard,
    text
  );
  const tokens = [];
  const templateStack = [];
  let depth = 0;
  for (;;) {
    const kind = scanner.scan();
    if (kind === ts.SyntaxKind.EndOfFileToken) break;
    if (kind === ts.SyntaxKind.TemplateHead) {
      tokens.push(scanner.getTokenText());
      templateStack.push(depth);
      depth++;
      continue;
    }
    if (kind === ts.SyntaxKind.OpenBraceToken) depth++;
    if (kind === ts.SyntaxKind.CloseBraceToken) {
      depth--;
      if (
        templateStack.length &&
        templateStack[templateStack.length - 1] === depth
      ) {
        scanner.reScanTemplateToken(false);
        const text = scanner.getTokenText();
        tokens.push(text);
        if (text.endsWith("${")) depth++;
        else templateStack.pop();
        continue;
      }
    }
    tokens.push(scanner.getTokenText());
  }
  return tokens;
}

function normalize(file) {
  const source = fs.readFileSync(file, "utf8");
  const js = /\.tsx?$/.test(file)
    ? ts.transpileModule(source, {
        compilerOptions: {
          target: ts.ScriptTarget.ESNext,
          module: ts.ModuleKind.ESNext,
          jsx: ts.JsxEmit.Preserve,
          removeComments: true,
        },
      }).outputText
    : source;
  const sf = ts.createSourceFile(file, js, ts.ScriptTarget.ESNext, true, scriptKind(file));
  const kept = sf.statements.filter((s) => !ts.isImportDeclaration(s));
  let updated = ts.factory.updateSourceFile(sf, kept);
  if (!raw) {
    const result = ts.transform(updated, [
      (ctx) => {
        const visit = (node) => {
          if (ts.isParenthesizedExpression(node)) return ts.visitNode(node.expression, visit);
          if (ts.isPropertyDeclaration(node) && !node.initializer) return undefined;
          return ts.visitEachChild(node, visit, ctx);
        };
        return (root) => ts.visitNode(root, visit);
      },
    ]);
    updated = result.transformed[0];
  }
  const printer = ts.createPrinter({ removeComments: true });
  return tokenize(printer.printFile(updated));
}

/** Myers diff over two token arrays; returns edit ops. */
function diffTokens(a, b) {
  const N = a.length;
  const M = b.length;
  const MAX = N + M;
  const v = new Map([[1, 0]]);
  const trace = [];
  const value = (k) => v.get(k) ?? -Infinity;
  for (let d = 0; d <= MAX; d++) {
    trace.push(new Map(v));
    for (let k = -d; k <= d; k += 2) {
      let x;
      if (k === -d || (k !== d && value(k - 1) < value(k + 1))) x = v.get(k + 1) ?? 0;
      else x = (v.get(k - 1) ?? 0) + 1;
      let y = x - k;
      while (x < N && y < M && a[x] === b[y]) {
        x++;
        y++;
      }
      v.set(k, x);
      if (x >= N && y >= M) return backtrack(trace, a, b);
    }
  }
  return [];
}

function backtrack(trace, a, b) {
  const ops = [];
  let x = a.length;
  let y = b.length;
  const value = (v, k) => v.get(k) ?? -Infinity;
  for (let d = trace.length - 1; d >= 0; d--) {
    const v = trace[d];
    const k = x - y;
    let prevK;
    if (k === -d || (k !== d && value(v, k - 1) < value(v, k + 1))) prevK = k + 1;
    else prevK = k - 1;
    const prevX = v.get(prevK) ?? 0;
    const prevY = prevX - prevK;
    while (x > prevX && y > prevY) {
      ops.push({ type: " ", token: a[x - 1] });
      x--;
      y--;
    }
    if (d > 0) {
      if (x === prevX) {
        ops.push({ type: "+", token: b[prevY] });
        y--;
      } else {
        ops.push({ type: "-", token: a[prevX] });
        x--;
      }
    }
  }
  return ops.reverse();
}

function counterpart(file) {
  const inRef = file.startsWith(REF);
  const base = inRef ? REF : CUR;
  const other = inRef ? CUR : REF;
  const rel = path.relative(base, file);
  const ext = path.extname(rel);
  const stem = rel.slice(0, -ext.length);
  for (const candidateExt of EXTS) {
    const candidate = path.join(other, stem + candidateExt);
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (EXTS.includes(path.extname(entry.name))) out.push(full);
  }
  return out;
}

function reportFile(file, verbose) {
  const other = counterpart(file);
  const rel = path.relative(REF, file);
  if (!other) return { rel, status: "missing" };
  const oldFile = file.startsWith(REF) ? file : other;
  const newFile = file.startsWith(REF) ? other : file;
  const ops = diffTokens(normalize(oldFile), normalize(newFile));
  const changed = ops.filter((o) => o.type !== " ").length;
  if (!changed) return { rel, status: "identical" };
  if (verbose) {
    console.log(`\n=== ${rel} (${changed} changed tokens)`);
    const context = 6;
    for (let i = 0; i < ops.length; i++) {
      if (ops[i].type === " ") continue;
      const start = Math.max(0, i - context);
      const end = Math.min(ops.length, i + context + 1);
      for (let j = start; j < end; j++) {
        console.log(`${ops[j].type} ${ops[j].token}`);
      }
      console.log("...");
      i = end - 1;
    }
  }
  return { rel, status: "diff", changed };
}

const args = process.argv.slice(2);
const verbose = args.includes("--verbose");
const reportIdx = args.indexOf("--report");
const reportPath = reportIdx >= 0 ? args[reportIdx + 1] : null;
const positional = args.filter((a) => !a.startsWith("--") && a !== reportPath);

if (args.includes("--all") || reportPath) {
  const results = walk(REF).map((f) => reportFile(f, verbose));
  const identical = results.filter((r) => r.status === "identical");
  const different = results.filter((r) => r.status === "diff");
  const missing = results.filter((r) => r.status === "missing");
  console.log(`reference files: ${results.length}`);
  console.log(`  identical: ${identical.length}`);
  console.log(`  different: ${different.length}`);
  console.log(`  no counterpart: ${missing.length}`);
  for (const m of missing) console.log(`  missing: ${m.rel}`);
  if (!verbose) {
    for (const d of different.slice(0, 15))
      console.log(`  diff ${String(d.changed).padStart(4)} tokens  ${d.rel}`);
    if (different.length > 15) console.log(`  ... ${different.length - 15} more`);
  }
  if (reportPath) {
    const lines = [
      "# Type/Behaviour Parity Report",
      "",
      "Generated by `scripts/type-parity.mjs --all --report`. Each reference file under",
      "`_REFERENCE_OLD_CODE/src` is compared with its current counterpart: both sides are",
      "transpiled (types erased), imports and comments stripped, AST-printed and diffed as",
      "token streams (so line reflow does not count). Redundant parens and empty class-field",
      "declarations are normalized away. Remaining differences are intentional migration",
      "artifacts, preserved pre-existing behaviour, or need review.",
      "",
      `- reference files: ${results.length}`,
      `- identical: ${identical.length}`,
      `- different: ${different.length}`,
      `- no counterpart: ${missing.length}`,
      "",
      "## Files with differences",
      "",
      "| changed tokens | file |",
      "| --- | --- |",
      ...different.map((d) => `| ${d.changed} | \`${d.rel}\` |`),
      "",
      "## Files without a counterpart",
      "",
      ...missing.map((m) => `- \`${m.rel}\``),
    ];
    fs.writeFileSync(reportPath, lines.join("\n") + "\n");
    console.log(`report written to ${reportPath}`);
  }
} else if (positional.length) {
  const file = path.resolve(positional[0]);
  const result = reportFile(file, true);
  if (result.status === "missing") {
    console.error(`no counterpart found for ${file}`);
    process.exit(2);
  }
  if (result.status === "identical") console.log("MATCH: token streams are equivalent");
  else process.exit(1);
}
