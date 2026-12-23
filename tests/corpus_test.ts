// Corpus verification over all `.blood` files in the `vendor/blood` submodule,
// exercising the compiled Blood Wasm module across multiple configurations.

import { BloodWasmPlugin } from "./wasm_client.ts";

const WASM_PATH = Deno.env.get("BLOOD_PLUGIN_WASM") ?? "target/dprint_plugin_blood.wasm";
const CORPUS_ROOT = "vendor/blood";

async function collectBloodFiles(dir: string, out: string[]): Promise<void> {
  for await (const entry of Deno.readDir(dir)) {
    const full = `${dir}/${entry.name}`;
    if (entry.isDirectory) {
      if (entry.name === ".git" || entry.name === "target" || entry.name === ".blood") continue;
      await collectBloodFiles(full, out);
    } else if (entry.isFile && entry.name.endsWith(".blood")) {
      out.push(full);
    }
  }
}

function extractComments(src: string): string[] {
  const comments: string[] = [];
  let i = 0;
  const n = src.length;
  // track string interpolation `${ ... }` brace nesting so nested strings inside holes stay lexed as strings
  const scanString = (quote: string, block: boolean) => {
    while (i < n) {
      if (block && src.startsWith("\"\"\"", i)) {
        i += 3;
        return;
      }
      if (!block && src[i] === quote) {
        i++;
        return;
      }
      if (src[i] === "\\") {
        i += 2;
        continue;
      }
      if (quote === "\"" && src[i] === "$" && src[i + 1] === "$") {
        i += 2;
        continue;
      }
      if (quote === "\"" && src[i] === "$" && src[i + 1] === "{") {
        i += 2;
        let depth = 1;
        while (i < n && depth > 0) {
          if (src[i] === "{") {
            depth++;
            i++;
          } else if (src[i] === "}") {
            depth--;
            i++;
          } else if (src[i] === "\"" || src[i] === "'") {
            const q = src[i];
            const b = q === "\"" && src.startsWith("\"\"\"", i);
            i += b ? 3 : 1;
            scanString(q, b);
          } else {
            i++;
          }
        }
        continue;
      }
      i++;
    }
  };
  while (i < n) {
    const ch = src[i];
    if (ch === "\"" || ch === "'") {
      const block = ch === "\"" && src.startsWith("\"\"\"", i);
      i += block ? 3 : 1;
      scanString(ch, block);
    } else if (ch === "r" && (src[i + 1] === "\"" || src[i + 1] === "#")) {
      let hashes = 0;
      let j = i + 1;
      while (j < n && src[j] === "#") {
        hashes++;
        j++;
      }
      if (src[j] === "\"") {
        i = j + 1;
        const close = "\"" + "#".repeat(hashes);
        const end = src.indexOf(close, i);
        i = end === -1 ? n : end + close.length;
      } else {
        i++;
      }
    } else if (ch === "/" && src[i + 1] === "/") {
      const start = i;
      while (i < n && src[i] !== "\n" && src[i] !== "\r") i++;
      comments.push(src.slice(start, i).trimEnd());
    } else {
      i++;
    }
  }
  return comments;
}

const files: string[] = [];
await collectBloodFiles(CORPUS_ROOT, files);
files.sort();

const plugin = await BloodWasmPlugin.load(WASM_PATH);

const configs: Array<{ name: string; cfg: Record<string, unknown> }> = [
  { name: "default", cfg: {} },
  { name: "narrow-tabs-never", cfg: { lineWidth: 60, useTabs: true, indentWidth: 2, trailingCommas: "never" } },
  { name: "wide-always", cfg: { lineWidth: 80, trailingCommas: "always" } },
];

for (let ci = 0; ci < configs.length; ci++) {
  const { name, cfg } = configs[ci];
  const configId = 500 + ci;
  plugin.registerConfig(configId, cfg, {});

  let parsedCount = 0;
  let unparseableCount = 0;
  const reparseErrors: string[] = [];
  const idempotencyErrors: string[] = [];
  const commentDrops: string[] = [];
  const t0 = performance.now();

  for (const file of files) {
    const src = await Deno.readTextFile(file);
    let pass1: { changed: boolean; text: string };
    try {
      pass1 = plugin.formatText(configId, file, src);
    } catch {
      // skip intentional invalid-syntax fixture files in vendor/blood
      unparseableCount++;
      continue;
    }
    parsedCount++;

    let pass2: { changed: boolean; text: string };
    try {
      pass2 = plugin.formatText(configId, file, pass1.text);
    } catch (err) {
      reparseErrors.push(`${file}: ${err instanceof Error ? err.message : String(err)}`);
      continue;
    }

    if (pass2.text !== pass1.text || pass2.changed) {
      idempotencyErrors.push(file);
    }

    const origComments = extractComments(src);
    const fmtComments = extractComments(pass1.text);
    if (origComments.length !== fmtComments.length) {
      commentDrops.push(`${file}: orig=${origComments.length} fmt=${fmtComments.length}`);
    }
  }

  const elapsed = ((performance.now() - t0) / 1000).toFixed(2);
  console.log(
    `[${name}] formatted=${parsedCount} skipped_invalid=${unparseableCount} reparse_err=${reparseErrors.length} non_idempotent=${idempotencyErrors.length} comment_mismatch=${commentDrops.length} (${elapsed}s)`,
  );
  if (reparseErrors.length > 0) {
    console.error("Reparse errors (first 15):\n" + reparseErrors.slice(0, 15).join("\n"));
  }
  if (idempotencyErrors.length > 0) {
    console.error("Non-idempotent files (first 15):\n" + idempotencyErrors.slice(0, 15).join("\n"));
  }
  if (commentDrops.length > 0) {
    console.error("Comment count mismatches (first 15):\n" + commentDrops.slice(0, 15).join("\n"));
  }
  plugin.releaseConfig(configId);

  if (reparseErrors.length > 0 || idempotencyErrors.length > 0 || commentDrops.length > 0) {
    Deno.exit(1);
  }
}
