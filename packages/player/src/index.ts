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
export {
  Canvas2DRenderer,
  BIFSNodeTag,
  WebGLRenderer,
  createRenderer,
  getRecommendedRendererType,
  isRendererTypeAvailable,
  isWebGL2Supported,
  ShaderManager,
} from "./renderer/index.js";
export type {
  IRenderer,
  IVideoRenderer,
  MaterialState,
  TransformState,
  RenderingContext,
  RendererType,
  RendererOptions,
  RendererFactoryOptions,
  ShaderProgram,
  ShaderProgramType,
  FocusRingStyle,
  NodeHighlightStyle,
} from "./renderer/index.js";
export { DEFAULT_FOCUS_RING_STYLE, DEFAULT_NODE_HIGHLIGHT_STYLE } from "./renderer/index.js";

// Adapters
export { VideoJSAdapter } from "./adapters/index.js";
export type { VideoJSPlayer, VideoJSAdapterOptions } from "./adapters/index.js";

// Accessibility
export { KeyboardNavigator } from "./accessibility/index.js";
export type { FocusState, KeyboardNavigatorOptions } from "./accessibility/index.js";

// Devtools
export { SceneGraphInspector, InspectorOverlay, DEFAULT_HIGHLIGHT_STYLE } from "./devtools/index.js";
export type {
  InspectorNode,
  InspectorField,
  InspectorFieldValue,
  InspectorSelection,
  InspectorSnapshot,
  SceneGraphInspectorOptions,
  NodeCategory,
  NodeStatistics,
  HighlightStyle,
  InspectorOverlayOptions,
} from "./devtools/index.js";
export { InspectorFieldType } from "./devtools/index.js";
