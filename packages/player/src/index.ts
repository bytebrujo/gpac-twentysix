// Core player API
export { GPACInteractivePlayer } from "./core/Player.js";

// Types
export type {
  Bounds,
  Hotspot,
  HotspotType,
  InteractionAnalytics,
  InteractionEvent,
  InteractionType,
  PerformanceTier,
  PlayerOptions,
  PlayerState,
  SceneConfig,
  SceneGraphSnapshot,
  TimeRange,
} from "./core/types.js";

// Errors
export {
  BifsDecodeError,
  CodecLoadError,
  ContentLoadError,
  RenderError,
  SceneGraphError,
  WasmLoadError,
} from "./errors/index.js";
export type { PlayerError } from "./errors/index.js";

// Services (for advanced usage)
export { CodecManager, CodecManagerLive } from "./services/CodecManager.js";
export type { CodecId } from "./services/CodecManager.js";
export { WasmCore, WasmCoreLive } from "./services/WasmCore.js";

// WASM bindings (for direct GPAC access)
export {
  BifsDecoder,
  MP4Reader,
  loadGPACModule,
  clearModuleCache,
  isModuleLoaded,
  GF_Err,
  GF_MediaType,
  GF_BIFS_NodeTag,
} from "./wasm/index.js";
export type {
  GPACWasmModule,
  GPACWasmExports,
  EmscriptenRuntime,
  LoaderOptions,
  SceneNode,
  NodeField,
  BifsDecoderConfig,
  TrackInfo,
  SampleData,
} from "./wasm/index.js";

// Renderer
export { Canvas2DRenderer, BIFSNodeTag } from "./renderer/index.js";
