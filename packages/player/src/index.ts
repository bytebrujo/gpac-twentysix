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
export type { GPACWasmModule } from "./services/WasmCore.js";
