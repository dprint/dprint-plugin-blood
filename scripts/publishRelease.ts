import { $, semver } from "automation";

const args = new Set(Deno.args);
const dryRun = args.has("--dry-run");
const bumpKind = args.has("--major")
  ? "major"
  : args.has("--minor")
  ? "minor"
  : args.has("--patch")
  ? "patch"
  : undefined;

if (!bumpKind) {
  throw new Error("Expected one of --patch, --minor, or --major");
}

const wasmBloodPath = "src/plugin/wasm.blood";
const npmPkgPath = "deployment/npm/package.json";

const wasmBloodText = await Deno.readTextFile(wasmBloodPath);
const versionMatch = wasmBloodText.match(/^pub const PLUGIN_VERSION:\s*str\s*=\s*"([^"]+)"/m);
if (!versionMatch) {
  throw new Error(`Could not find PLUGIN_VERSION in ${wasmBloodPath}`);
}

const currentVersion = semver.parse(versionMatch[1]);
const nextVersionObj = semver.increment(currentVersion, bumpKind);
const nextVersion = semver.format(nextVersionObj);

const updatedWasmBlood = wasmBloodText
  .replace(
    /^(pub const PLUGIN_VERSION:\s*str\s*=\s*)"[^"]+"/m,
    `$1"${nextVersion}"`,
  )
  .replace(
    /^(pub const PLUGIN_SCHEMA_URL:\s*str\s*=\s*"https:\/\/plugins\.dprint\.dev\/dprint\/dprint-plugin-blood\/)[^/]+(\/schema\.json")/m,
    `$1${nextVersion}$2`,
  );

const npmPkg = JSON.parse(await Deno.readTextFile(npmPkgPath));
npmPkg.version = nextVersion;
const updatedNpmPkg = JSON.stringify(npmPkg, undefined, 2) + "\n";

if (dryRun) {
  console.log(`Dry run: ${semver.format(currentVersion)} -> ${nextVersion}`);
  Deno.exit(0);
}

await Deno.writeTextFile(wasmBloodPath, updatedWasmBlood);
await Deno.writeTextFile(npmPkgPath, updatedNpmPkg);

await $`git add ${wasmBloodPath} ${npmPkgPath}`;
await $`git commit -m ${nextVersion}`;
await $`git tag ${nextVersion}`;
await $`git push origin HEAD`;
await $`git push origin ${nextVersion}`;
