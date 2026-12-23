// @ts-check
const fs = require("fs");
const path = require("path");
const args = process.argv.slice(2);
const wasmPath = path.join(__dirname, "../../target/dprint_plugin_blood.wasm");
const targetPath = path.join(__dirname, "plugin.wasm");
fs.copyFileSync(wasmPath, targetPath);
// the license has to be distributed along with the plugin
fs.copyFileSync(path.join(__dirname, "../../LICENSE"), path.join(__dirname, "LICENSE"));

if (args.length > 0) {
  // update the version based on the first argument
  const packageJsonPath = path.join(__dirname, "package.json");
  const packageJsonText = fs.readFileSync(packageJsonPath, "utf8");
  const packageJson = JSON.parse(packageJsonText);
  if (args[0] === "sync-version") {
    const wasmBloodPath = path.join(__dirname, "../../src/plugin/wasm.blood");
    const wasmBloodText = fs.readFileSync(wasmBloodPath, "utf8");
    const versionMatch = wasmBloodText.match(/^pub const PLUGIN_VERSION:\s*str\s*=\s*"([^"]+)"/m);
    if (!versionMatch) {
      throw new Error("Could not find PLUGIN_VERSION in src/plugin/wasm.blood");
    }
    packageJson.version = versionMatch[1];
  } else {
    packageJson.version = args[0];
  }
  fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, undefined, 2) + "\n");
}
