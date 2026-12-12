#!/usr/bin/env node
/**
 * Core conformance: compares the BitShares C++ protocol definitions in
 * `bitshares-core-develop/` with the TypeScript wire definitions in `src/bts`.
 *
 * It answers two questions:
 *   --fields  do our serializers declare the same fields, in the same order,
 *             as the core's FC_REFLECT macros? (operations + shared structs)
 *   --types   what is each field's C++ type next to our TS serializer, so a
 *             human/agent can check the mapping?
 *
 * Fee-parameter structs are skipped: the fee schedule is set by network
 * participants and does not track the repo values. Virtual operations are
 * reported separately and excluded from the exit code.
 *
 * Usage:
 *   node scripts/core-conformance.mjs                # summary
 *   node scripts/core-conformance.mjs --fields       # field/order mismatches
 *   node scripts/core-conformance.mjs --types        # type mapping table
 *   node scripts/core-conformance.mjs --json
 * Exit code: 1 when a non-virtual operation or shared struct mismatches.
 */
import fs from "node:fs";
import path from "node:path";

const CORE = process.env.BITSHARES_CORE || "bitshares-core-develop";
const PROTOCOL = path.join(CORE, "libraries/protocol/include/graphene/protocol");
const OPS_FILE = "src/bts/serializer/operations.ts";
const TYPES_FILE = "src/bts/serializer/types.ts";

const args = new Set(process.argv.slice(2));

function readProtocolHeaders() {
  return fs
    .readdirSync(PROTOCOL)
    .filter((f) => f.endsWith(".hpp"))
    .map((f) => ({ file: f, text: fs.readFileSync(path.join(PROTOCOL, f), "utf8") }));
}

/** Balanced-brace body of `struct <name> ... { ... }` in one header. */
function structBody(header, name) {
  const re = new RegExp(`struct\\s+${name}\\b[^{;]*\\{`);
  const m = re.exec(header);
  if (!m) return null;
  let i = m.index + m[0].length;
  let depth = 1;
  const start = i;
  while (i < header.length && depth > 0) {
    if (header[i] === "{") depth++;
    else if (header[i] === "}") depth--;
    i++;
  }
  return header.slice(start, i - 1);
}

/** Member declaration type for `field` inside a struct body (best effort). */
function fieldType(body, field) {
  if (!body) return "?";
  // Drop nested helper structs (e.g. fee_params_t) so their members are not
  // mistaken for fields of the outer struct.
  let cleaned = "";
  let rest = body;
  for (;;) {
    const m = /struct\s+\w+\s*\{/.exec(rest);
    if (!m) {
      cleaned += rest;
      break;
    }
    cleaned += rest.slice(0, m.index);
    let i = m.index + m[0].length;
    let depth = 1;
    while (i < rest.length && depth > 0) {
      if (rest[i] === "{") depth++;
      else if (rest[i] === "}") depth--;
      i++;
    }
    rest = rest.slice(i);
  }
  body = cleaned;
  const re = new RegExp(
    `^\\s*([\\w:<>,\\s]+?)\\s+${field}\\s*(?:=[^;]*)?;`,
    "m"
  );
  const m = re.exec(body);
  return m ? m[1].replace(/\s+/g, " ").trim() : "?";
}

// ---------------------------------------------------------------- C++ side
const headers = readProtocolHeaders();
const headerText = headers.map((h) => h.text).join("\n");

const cppStructs = new Map(); // name -> { fields, header }
for (const m of headerText.matchAll(
  /FC_REFLECT\(\s*(?:graphene::protocol::)?(\w+)\s*,\s*((?:\([^)]*\)\s*)+)\)/g
)) {
  const name = m[1];
  if (name.includes("fee_params")) continue;
  cppStructs.set(name, {
    fields: [...m[2].matchAll(/\(([^)]*)\)/g)].map((f) => f[1]),
  });
}

// Virtual operations, as marked in the core's operation static_variant.
const virtualOps = new Set();
const opVariant = /using operation = fc::static_variant<([\s\S]*?)>;/.exec(headerText);
if (opVariant) {
  for (const line of opVariant[1].split("\n")) {
    const m = /(\w+_operation)\s*,?\s*\/\/\s*VIRTUAL/.exec(line);
    if (m) virtualOps.add(m[1]);
  }
}

// ---------------------------------------------------------------- TS side
function parseSerializerFile(file) {
  const ts = fs.readFileSync(file, "utf8");
  const entries = new Map(); // name -> { fields: [{key, value}] }
  const pattern = /export const (\w+) = new Serializer\(\s*"\w+"\s*,\s*\{/g;
  for (const m of ts.matchAll(pattern)) {
    const name = m[1];
    let i = m.index + m[0].length;
    let depth = 1;
    while (i < ts.length && depth > 0) {
      if (ts[i] === "{") depth++;
      else if (ts[i] === "}") depth--;
      i++;
    }
    let body = ts.slice(m.index + m[0].length, i - 1);
    body = body.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
    const fields = [];
    let depth2 = 0;
    let cur = "";
    const flush = () => {
      const f = cur.trim();
      if (!f) return;
      const colon = f.indexOf(":");
      fields.push({
        key: colon < 0 ? f : f.slice(0, colon).trim(),
        value: colon < 0 ? "" : f.slice(colon + 1).trim(),
      });
      cur = "";
    };
    for (const ch of body) {
      if ("{[(".includes(ch)) depth2++;
      else if ("}])".includes(ch)) depth2--;
      if (ch === "," && depth2 === 0) flush();
      else cur += ch;
    }
    flush();
    entries.set(name, { fields });
  }
  return entries;
}

const tsEntries = new Map();
for (const file of [OPS_FILE, TYPES_FILE]) {
  for (const [name, entry] of parseSerializerFile(file)) {
    tsEntries.set(name, { ...entry, file });
  }
}

// ---------------------------------------------------------------- compare
const tsNameOf = (cpp) => (cpp.endsWith("_operation") ? cpp.slice(0, -"_operation".length) : cpp);

const results = { operations: [], structs: [], onlyCpp: [], onlyTs: [] };
for (const [cpp, { fields }] of cppStructs) {
  const name = cpp.endsWith("_operation") ? tsNameOf(cpp) : cpp;
  if (!tsEntries.has(name)) {
    results.onlyCpp.push(cpp);
    continue;
  }
  const ts = tsEntries.get(name);
  const tsFields = ts.fields.map((f) => f.key);
  const record = {
    cpp,
    ts: name,
    file: ts.file,
    virtual: virtualOps.has(cpp),
    match: JSON.stringify(fields) === JSON.stringify(tsFields),
    cppFields: fields,
    tsFields,
    cppOnly: fields.filter((f) => !tsFields.includes(f)),
    tsOnly: tsFields.filter((f) => !fields.includes(f)),
  };
  (cpp.endsWith("_operation") ? results.operations : results.structs).push(record);
}
for (const name of tsEntries.keys()) {
  const hasCpp = [...cppStructs.keys()].some((c) => (c.endsWith("_operation") ? tsNameOf(c) : c) === name);
  if (!hasCpp) results.onlyTs.push(name);
}

const mismatches = [...results.operations, ...results.structs].filter((r) => !r.match);
const realMismatches = mismatches.filter((r) => !r.virtual);

function printFields() {
  console.log(`\nOperations: ${results.operations.length} compared, ${results.operations.filter((r) => r.match).length} match`);
  console.log(`Shared structs: ${results.structs.length} compared, ${results.structs.filter((r) => r.match).length} match`);
  console.log(`\nMismatches (${mismatches.length}, ${mismatches.length - realMismatches.length} virtual):`);
  for (const r of mismatches) {
    console.log(`\n${r.virtual ? "[VIRTUAL, skipped] " : ""}${r.cpp} -> ${r.ts} (${r.file})`);
    console.log(`  C++ (${r.cppFields.length}): ${r.cppFields.join(", ")}`);
    console.log(`  TS  (${r.tsFields.length}): ${r.tsFields.join(", ")}`);
    if (r.cppOnly.length) console.log(`  missing in TS: ${r.cppOnly.join(", ")}`);
    if (r.tsOnly.length) console.log(`  extra in TS:   ${r.tsOnly.join(", ")}`);
  }
}

function printTypes() {
  for (const r of [...results.operations, ...results.structs]) {
    const ts = tsEntries.get(r.ts);
    console.log(`\n## ${r.cpp} -> ${r.ts} (${r.file})${r.virtual ? " [VIRTUAL]" : ""}`);
    // A struct name can exist in several headers (e.g. memo_data in both
    // confidential.hpp and memo.hpp); the FC_REFLECT site is authoritative.
    const reflectRe = new RegExp(
      `FC_REFLECT\\(\\s*(?:graphene::protocol::)?${r.cpp}\\s*,`
    );
    const cppHeader =
      headers.find((h) => reflectRe.test(h.text) && structBody(h.text, r.cpp)) ||
      headers.find((h) => structBody(h.text, r.cpp));
    const body = cppHeader ? structBody(cppHeader.text, r.cpp) : null;
    r.cppFields.forEach((field, i) => {
      const tsField = ts.fields.find((f) => f.key === field);
      const cppType = fieldType(body, field);
      const tsType = tsField ? tsField.value : "<missing>";
      const flag = tsField ? "" : "  <-- MISSING IN TS";
      console.log(`  ${field}: ${cppType}  <->  ${tsType}${flag}`);
    });
    for (const f of ts.fields) {
      if (!r.cppFields.includes(f.key)) console.log(`  ${f.key}: <none in C++>  <->  ${f.value}`);
    }
  }
}

if (args.has("--json")) {
  console.log(
    JSON.stringify(
      {
        operations: results.operations.length,
        structs: results.structs.length,
        mismatches: mismatches.map((r) => ({
          cpp: r.cpp,
          ts: r.ts,
          virtual: r.virtual,
          cppOnly: r.cppOnly,
          tsOnly: r.tsOnly,
        })),
        onlyCpp: results.onlyCpp,
      },
      null,
      2
    )
  );
} else if (args.has("--types")) {
  printTypes();
} else if (args.has("--fields")) {
  printFields();
} else {
  console.log(
    `${results.operations.length} operations, ${results.structs.length} shared structs compared; ` +
      `${realMismatches.length} non-virtual mismatches, ${mismatches.length - realMismatches.length} virtual.`
  );
  for (const r of realMismatches) console.log(`  ${r.cpp} -> ${r.ts} (${r.file})`);
}

if (realMismatches.length) process.exitCode = 1;
