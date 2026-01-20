/**
 * WASM module bindings for GPAC.
 * Provides TypeScript access to the GPAC WebAssembly module.
 */

// Type definitions
export type {
  GPACWasmModule,
  GPACWasmExports,
  EmscriptenRuntime,
} from "./types.js";

export { GF_Err, GF_MediaType, GF_BIFS_NodeTag } from "./types.js";

// Loader
export { loadGPACModule, clearModuleCache, isModuleLoaded } from "./loader.js";
export type { LoaderOptions } from "./loader.js";

// High-level APIs
export { BifsDecoder } from "./BifsDecoder.js";
export type {
  SceneNode,
  NodeField,
  BifsDecoderConfig,
} from "./BifsDecoder.js";

export { MP4Reader } from "./MP4Reader.js";
export type { TrackInfo, SampleData } from "./MP4Reader.js";
