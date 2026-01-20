/**
 * WASM module loader for GPAC.
 * Handles loading and initializing the Emscripten-compiled GPAC module.
 */

import { Effect } from "effect";
import { WasmLoadError } from "../errors/index.js";
import type { GPACWasmModule } from "./types.js";

/** Options for loading the WASM module */
export interface LoaderOptions {
  /** URL to the JavaScript loader (gpac-core.js) */
  jsUrl?: string;
  /** URL to the WASM binary (gpac-core.wasm) - if different from auto-detected */
  wasmUrl?: string;
  /** Custom fetch function for loading */
  fetch?: typeof globalThis.fetch;
}

const DEFAULT_JS_URL = "/gpac-core.js";

/** Cached module instance */
let cachedModule: GPACWasmModule | null = null;

/**
 * Load the GPAC WASM module.
 * Uses the Emscripten-generated JavaScript loader for proper initialization.
 */
export function loadGPACModule(
  options: LoaderOptions = {}
): Effect.Effect<GPACWasmModule, WasmLoadError> {
  return Effect.gen(function* () {
    // Return cached module if already loaded
    if (cachedModule) {
      return cachedModule;
    }

    const jsUrl = options.jsUrl ?? DEFAULT_JS_URL;

    // Dynamically import the Emscripten JS loader
    const module = yield* Effect.tryPromise({
      try: async () => {
        // In browser, dynamically load the JS module
        // The Emscripten loader exports a factory function
        const GPACCore = await importEmscriptenLoader(jsUrl);

        // Initialize the module
        const wasmModule = await GPACCore({
          // Override locateFile to support custom WASM URL
          locateFile: (path: string) => {
            if (path.endsWith(".wasm") && options.wasmUrl) {
              return options.wasmUrl;
            }
            // Default: same directory as JS file
            const base = jsUrl.substring(0, jsUrl.lastIndexOf("/") + 1);
            return base + path;
          },
        });

        return wasmModule as GPACWasmModule;
      },
      catch: (error) =>
        new WasmLoadError({
          message: `Failed to load GPAC WASM module from ${jsUrl}`,
          cause: error,
        }),
    });

    cachedModule = module;
    return module;
  });
}

/**
 * Import the Emscripten JS loader dynamically.
 * Handles both script tag loading (browser) and module import.
 */
async function importEmscriptenLoader(
  jsUrl: string
): Promise<(options?: object) => Promise<GPACWasmModule>> {
  // Try ES module import first
  try {
    const module = await import(/* @vite-ignore */ jsUrl);
    // Emscripten modules export default or named 'GPACCore'
    return module.default ?? module.GPACCore ?? module;
  } catch {
    // Fallback: load via script tag and access global
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = jsUrl;
      script.onload = () => {
        // Emscripten with MODULARIZE creates a global with EXPORT_NAME
        const global = globalThis as unknown as { GPACCore?: unknown };
        if (typeof global.GPACCore === "function") {
          resolve(global.GPACCore as (options?: object) => Promise<GPACWasmModule>);
        } else {
          reject(new Error("GPACCore not found in global scope"));
        }
      };
      script.onerror = () => reject(new Error(`Failed to load script: ${jsUrl}`));
      document.head.appendChild(script);
    });
  }
}

/**
 * Clear the cached module (for testing or cleanup).
 */
export function clearModuleCache(): void {
  cachedModule = null;
}

/**
 * Check if the module is already loaded.
 */
export function isModuleLoaded(): boolean {
  return cachedModule !== null;
}
