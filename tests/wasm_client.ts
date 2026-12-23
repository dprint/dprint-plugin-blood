// Minimal JavaScript/TypeScript client speaking the dprint Wasm Plugin Schema v4 ABI.

export interface PluginInfo {
  name: string;
  version: string;
  configKey: string;
  helpUrl: string;
  configSchemaUrl: string;
  updateUrl: string | null;
  supportsRangeFormatting: boolean;
  skipStableFormat: boolean;
}

export interface FileMatchingInfo {
  fileExtensions: string[];
  fileNames: string[];
  additive: boolean;
}

export interface ConfigDiagnostic {
  propertyName: string;
  message: string;
}

interface WasmExports {
  memory: WebAssembly.Memory;
  dprint_plugin_version_4(): number;
  get_shared_bytes_ptr(): number;
  clear_shared_bytes(size: number): number;
  get_plugin_info(): number;
  get_license_text(): number;
  register_config(configId: number): void;
  release_config(configId: number): void;
  get_resolved_config(configId: number): number;
  get_config_diagnostics(configId: number): number;
  get_config_file_matching(configId: number): number;
  check_config_updates(): number;
  set_override_config(): void;
  set_file_path(): void;
  format(configId: number): number;
  format_range(configId: number, start: number, end: number): number;
  get_formatted_text(): number;
  get_error_text(): number;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export class BloodWasmPlugin {
  readonly module: WebAssembly.Module;
  private readonly exports: WasmExports;

  private constructor(module: WebAssembly.Module, exports: WasmExports) {
    this.module = module;
    this.exports = exports;
  }

  static async load(wasmPath: string): Promise<BloodWasmPlugin> {
    const bytes = await Deno.readFile(wasmPath);
    const module = new WebAssembly.Module(bytes);
    const instance = new WebAssembly.Instance(module, {});
    return new BloodWasmPlugin(module, instance.exports as unknown as WasmExports);
  }

  private writeShared(bytes: Uint8Array): void {
    const ptr = this.exports.clear_shared_bytes(bytes.length) >>> 0;
    if (bytes.length > 0) {
      new Uint8Array(this.exports.memory.buffer, ptr, bytes.length).set(bytes);
    }
  }

  private writeSharedStr(text: string): void {
    this.writeShared(encoder.encode(text));
  }

  private readShared(len: number): Uint8Array {
    if (len === 0) return new Uint8Array(0);
    const ptr = this.exports.get_shared_bytes_ptr() >>> 0;
    return new Uint8Array(this.exports.memory.buffer, ptr, len).slice();
  }

  private readSharedStr(len: number): string {
    return decoder.decode(this.readShared(len));
  }

  schemaVersion(): number {
    return this.exports.dprint_plugin_version_4() >>> 0;
  }

  pluginInfo(): PluginInfo {
    const len = this.exports.get_plugin_info() >>> 0;
    return JSON.parse(this.readSharedStr(len));
  }

  licenseText(): string {
    const len = this.exports.get_license_text() >>> 0;
    return this.readSharedStr(len);
  }

  registerConfig(
    configId: number,
    pluginConfig: Record<string, unknown> = {},
    globalConfig: Record<string, unknown> = {},
  ): void {
    this.writeSharedStr(JSON.stringify({ plugin: pluginConfig, global: globalConfig }));
    this.exports.register_config(configId);
  }

  releaseConfig(configId: number): void {
    this.exports.release_config(configId);
  }

  resolvedConfig(configId: number): Record<string, unknown> {
    const len = this.exports.get_resolved_config(configId) >>> 0;
    return JSON.parse(this.readSharedStr(len));
  }

  configDiagnostics(configId: number): ConfigDiagnostic[] {
    const len = this.exports.get_config_diagnostics(configId) >>> 0;
    return JSON.parse(this.readSharedStr(len));
  }

  fileMatching(configId: number): FileMatchingInfo {
    const len = this.exports.get_config_file_matching(configId) >>> 0;
    return JSON.parse(this.readSharedStr(len));
  }

  checkConfigUpdates(config: Record<string, unknown> = {}): { kind: string; data: unknown } {
    this.writeSharedStr(JSON.stringify({ oldVersion: "0.0.0", config }));
    const len = this.exports.check_config_updates() >>> 0;
    return JSON.parse(this.readSharedStr(len));
  }

  formatText(
    configId: number,
    filePath: string,
    text: string,
    options?: {
      range?: [number, number];
      overrideConfig?: Record<string, unknown>;
    },
  ): { changed: boolean; text: string } {
    if (options?.overrideConfig) {
      this.writeSharedStr(JSON.stringify(options.overrideConfig));
      this.exports.set_override_config();
    }
    this.writeSharedStr(filePath);
    this.exports.set_file_path();
    this.writeSharedStr(text);

    const code = options?.range
      ? this.exports.format_range(configId, options.range[0], options.range[1])
      : this.exports.format(configId);

    if (code === 0) {
      return { changed: false, text };
    } else if (code === 1) {
      const len = this.exports.get_formatted_text() >>> 0;
      return { changed: true, text: this.readSharedStr(len) };
    } else if (code === 2) {
      const len = this.exports.get_error_text() >>> 0;
      throw new Error(this.readSharedStr(len));
    } else {
      throw new Error(`Unexpected dprint format return code: ${code}`);
    }
  }
}
