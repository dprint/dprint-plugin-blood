// End-to-end JavaScript/Deno test suite running all dprint specs and ABI tests
// directly against the compiled Blood Wasm module.

import { BloodWasmPlugin } from "./wasm_client.ts";

const WASM_PATH = Deno.env.get("BLOOD_PLUGIN_WASM") ?? "target/dprint_plugin_blood.wasm";
const SPECS_DIR = "tests/specs";

interface SpecCase {
  message: string;
  input: string;
  expected: string;
  range?: [number, number];
}

interface ParsedSpecFile {
  config: Record<string, unknown>;
  cases: SpecCase[];
}

function parseConfigHeader(line: string): Record<string, unknown> {
  const inner = line.slice(2, -2).trim();
  if (!inner) return {};
  const config: Record<string, unknown> = {};
  for (const part of inner.split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const colon = trimmed.indexOf(":");
    if (colon === -1) throw new Error(`Invalid config pair: ${trimmed}`);
    const key = trimmed.slice(0, colon).trim();
    const rawVal = trimmed.slice(colon + 1).trim();
    if (rawVal === "true") config[key] = true;
    else if (rawVal === "false") config[key] = false;
    else if (/^-?\d+$/.test(rawVal)) config[key] = Number(rawVal);
    else config[key] = rawVal.replace(/^["']|["']$/g, "");
  }
  return config;
}

function extractRangeMarkers(text: string): { clean: string; range?: [number, number] } {
  const startIdx = text.indexOf("[|");
  if (startIdx === -1) return { clean: text };
  const withoutStart = text.slice(0, startIdx) + text.slice(startIdx + 2);
  const endIdx = withoutStart.indexOf("|]");
  if (endIdx === -1) throw new Error("Unmatched `[|` range marker");
  const clean = withoutStart.slice(0, endIdx) + withoutStart.slice(endIdx + 2);
  const startByte = new TextEncoder().encode(withoutStart.slice(0, startIdx)).length;
  const endByte = new TextEncoder().encode(withoutStart.slice(0, endIdx)).length;
  return { clean, range: [startByte, endByte] };
}

function parseSpecFile(content: string): ParsedSpecFile {
  const lines = content.replaceAll("\r\n", "\n").split("\n");
  let idx = 0;
  let config: Record<string, unknown> = {};

  while (idx < lines.length && lines[idx].trim() === "") idx++;
  if (idx < lines.length && lines[idx].startsWith("~~") && lines[idx].endsWith("~~")) {
    config = parseConfigHeader(lines[idx]);
    idx++;
  }

  const cases: SpecCase[] = [];
  while (idx < lines.length) {
    while (idx < lines.length && lines[idx].trim() === "") idx++;
    if (idx >= lines.length) break;
    const header = lines[idx];
    if (!header.startsWith("==") || !header.endsWith("==")) {
      throw new Error(`Expected '== ... ==' header at line ${idx + 1}, got: ${header}`);
    }
    const message = header.slice(2, -2).trim();
    idx++;

    const inputLines: string[] = [];
    while (idx < lines.length && lines[idx] !== "[expect]") {
      inputLines.push(lines[idx]);
      idx++;
    }
    if (idx >= lines.length) throw new Error(`Missing [expect] for test: ${message}`);
    idx++; // skip [expect]

    const expectLines: string[] = [];
    while (idx < lines.length && !(lines[idx].startsWith("==") && lines[idx].endsWith("=="))) {
      expectLines.push(lines[idx]);
      idx++;
    }

    // trim trailing blank lines separating specs, keeping single trailing newline
    while (inputLines.length > 0 && inputLines[inputLines.length - 1] === "") inputLines.pop();
    while (expectLines.length > 0 && expectLines[expectLines.length - 1] === "") expectLines.pop();

    const rawInput = inputLines.join("\n") + "\n";
    const rawExpected = expectLines.join("\n") + "\n";
    const inputExtracted = extractRangeMarkers(rawInput);
    const expectExtracted = extractRangeMarkers(rawExpected);

    cases.push({
      message,
      input: inputExtracted.clean,
      expected: expectExtracted.clean,
      range: inputExtracted.range,
    });
  }

  return { config, cases };
}

function assertEq(actual: unknown, expected: unknown, msg: string): void {
  if (actual !== expected) {
    throw new Error(`${msg}\n--- EXPECTED ---\n${expected}\n--- ACTUAL ---\n${actual}\n--- END ---`);
  }
}

const plugin = await BloodWasmPlugin.load(WASM_PATH);

Deno.test("wasm module has zero host imports and valid schema v4 metadata", () => {
  const imports = WebAssembly.Module.imports(plugin.module);
  assertEq(imports.length, 0, `Expected zero Wasm imports, found: ${JSON.stringify(imports)}`);
  assertEq(plugin.schemaVersion(), 4, "Schema version must be 4");

  const info = plugin.pluginInfo();
  assertEq(info.name, "dprint-plugin-blood", "Plugin name mismatch");
  assertEq(info.configKey, "blood", "Config key mismatch");
  assertEq(info.supportsRangeFormatting, true, "Range formatting must be enabled");

  const license = plugin.licenseText();
  if (!license.includes("MIT License")) {
    throw new Error("Expected MIT license text");
  }

  plugin.registerConfig(1, {}, {});
  const resolved = plugin.resolvedConfig(1);
  assertEq(resolved.lineWidth, 100, "Default lineWidth");
  assertEq(resolved.indentWidth, 4, "Default indentWidth");
  assertEq(resolved.useTabs, false, "Default useTabs");
  assertEq(resolved.newLineKind, "auto", "Default newLineKind");
  assertEq(resolved.bracePosition, "sameLineUnlessHanging", "Default bracePosition");
  assertEq(resolved.singleLineBlocks, "maintain", "Default singleLineBlocks");
  assertEq(resolved.effectsPosition, "nextLine", "Default effectsPosition");
  assertEq(resolved.contractsPosition, "nextLine", "Default contractsPosition");
  assertEq(resolved.blankLinesBetweenItems, "maintain", "Default blankLinesBetweenItems");
  assertEq(resolved.nextControlFlowPosition, "sameLine", "Default nextControlFlowPosition");
  assertEq(resolved.operatorPosition, "nextLine", "Default operatorPosition");
  assertEq(
    resolved["binaryExpression.linePerExpression"],
    false,
    "Default binaryExpression.linePerExpression",
  );
  assertEq(
    resolved["memberExpression.linePerExpression"],
    false,
    "Default memberExpression.linePerExpression",
  );
  assertEq(resolved.spaceSurroundingProperties, true, "Default spaceSurroundingProperties");
  assertEq(resolved.preferSingleLine, false, "Default preferSingleLine");
  assertEq(resolved.trailingCommas, "onlyMultiLine", "Default trailingCommas");
  assertEq(resolved.semicolons, false, "Default semicolons");
  assertEq(
    resolved["commentLine.forceSpaceAfterSlashes"],
    true,
    "Default commentLine.forceSpaceAfterSlashes",
  );
  assertEq(resolved.ignoreNodeCommentText, "dprint-ignore", "Default ignoreNodeCommentText");
  assertEq(resolved.ignoreFileCommentText, "dprint-ignore-file", "Default ignoreFileCommentText");
  assertEq(plugin.configDiagnostics(1).length, 0, "Default config should have zero diagnostics");

  const matching = plugin.fileMatching(1);
  assertEq(matching.fileExtensions.join(","), "blood", "File extensions");
  assertEq(matching.additive, false, "Additive must be false");

  const updates = plugin.checkConfigUpdates({});
  assertEq(updates.kind, "ok", "checkConfigUpdates kind");
  plugin.releaseConfig(1);
});

Deno.test("config diagnostics, global fallbacks, and override config", () => {
  plugin.registerConfig(2, {
    trailingCommas: "bogus",
    bracePosition: "bogus",
    singleLineBlocks: "bogus",
    effectsPosition: "bogus",
    contractsPosition: "bogus",
    blankLinesBetweenItems: "bogus",
    nextControlFlowPosition: "bogus",
    operatorPosition: "bogus",
    "binaryExpression.linePerExpression": "bogus",
    "memberExpression.linePerExpression": "bogus",
    spaceSurroundingProperties: "bogus",
    preferSingleLine: "bogus",
    semicolons: "bogus",
    semiColons: "prefer",
    "commentLine.forceSpaceAfterSlashes": "bogus",
    unknownKey: 123,
  }, {
    lineWidth: 80,
    useTabs: true,
  });
  const resolved = plugin.resolvedConfig(2);
  assertEq(resolved.lineWidth, 80, "Global lineWidth fallback");
  assertEq(resolved.useTabs, true, "Global useTabs fallback");
  const diags = plugin.configDiagnostics(2);
  assertEq(diags.length, 16, `Expected 16 diagnostics, got: ${JSON.stringify(diags)}`);

  plugin.registerConfig(20, { semicolons: true }, {});
  assertEq(plugin.resolvedConfig(20).semicolons, true, "semicolons: true resolves to true");
  assertEq(plugin.configDiagnostics(20).length, 0, "semicolons: true has zero diagnostics");
  plugin.releaseConfig(20);

  plugin.registerConfig(21, { semicolons: false }, {});
  assertEq(plugin.resolvedConfig(21).semicolons, false, "semicolons: false resolves to false");
  assertEq(plugin.configDiagnostics(21).length, 0, "semicolons: false has zero diagnostics");
  plugin.releaseConfig(21);

  plugin.registerConfig(22, { semicolons: "prefer" }, {});
  assertEq(plugin.resolvedConfig(22).semicolons, true, "semicolons: prefer resolves to true");
  assertEq(plugin.configDiagnostics(22).length, 0, "semicolons: prefer has zero diagnostics");
  plugin.releaseConfig(22);

  plugin.registerConfig(23, { semicolons: "asi" }, {});
  assertEq(plugin.resolvedConfig(23).semicolons, false, "semicolons: asi resolves to false");
  assertEq(plugin.configDiagnostics(23).length, 0, "semicolons: asi has zero diagnostics");
  plugin.releaseConfig(23);

  const formatted = plugin.formatText(2, "test.blood", "pub fn f() {\n    1\n}\n", {
    overrideConfig: { useTabs: false, indentWidth: 2 },
  });
  assertEq(formatted.text, "pub fn f() {\n  1\n}\n", "Override config should apply for single call");
  plugin.releaseConfig(2);
});

Deno.test("CRLF, LF, Auto newlines, UTF-8 BOM stripping, and parse errors", () => {
  plugin.registerConfig(3, {}, {});
  const autoCrlf = plugin.formatText(3, "a.blood", "pub fn f() {\r\n  1\r\n}\r\n");
  assertEq(autoCrlf.text, "pub fn f() {\r\n    1\r\n}\r\n", "Auto CRLF should preserve CRLF");

  const bom = plugin.formatText(3, "a.blood", "\uFEFFpub fn f() { 1 }\n");
  assertEq(bom.changed, true, "BOM removal counts as change");
  assertEq(bom.text, "pub fn f() { 1 }\n", "UTF-8 BOM should be stripped");

  const empty = plugin.formatText(3, "empty.blood", "");
  assertEq(empty.changed, false, "Empty file unchanged");

  let threw = false;
  try {
    plugin.formatText(3, "bad.blood", "pub fn broken( {\n");
  } catch (err) {
    threw = true;
    const msg = err instanceof Error ? err.message : String(err);
    if (!msg.includes("Line 1")) {
      throw new Error(`Expected line info in parse error, got: ${msg}`);
    }
  }
  assertEq(threw, true, "Invalid Blood syntax must fail with parse error");
  plugin.releaseConfig(3);
});

// Load and run every spec file in tests/specs/*.txt
const specFiles: string[] = [];
for await (const entry of Deno.readDir(SPECS_DIR)) {
  if (entry.isFile && entry.name.endsWith(".txt")) {
    specFiles.push(`${SPECS_DIR}/${entry.name}`);
  }
}
specFiles.sort();

let nextConfigId = 100;
for (const path of specFiles) {
  const content = await Deno.readTextFile(path);
  const spec = parseSpecFile(content);
  const configId = nextConfigId++;

  Deno.test(`spec: ${path} (${spec.cases.length} cases)`, () => {
    plugin.registerConfig(configId, spec.config, {});
    const diags = plugin.configDiagnostics(configId);
    assertEq(diags.length, 0, `Unexpected config diagnostics in ${path}: ${JSON.stringify(diags)}`);

    for (const c of spec.cases) {
      const first = plugin.formatText(configId, "test.blood", c.input, { range: c.range });
      assertEq(first.text, c.expected, `[${path}] ${c.message} (pass 1)`);

      if (!c.range) {
        const second = plugin.formatText(configId, "test.blood", first.text);
        assertEq(second.text, c.expected, `[${path}] ${c.message} (idempotency pass 2)`);
        assertEq(second.changed, false, `[${path}] ${c.message} (pass 2 should report unchanged)`);
      }
    }
    plugin.releaseConfig(configId);
  });
}
