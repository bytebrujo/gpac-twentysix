/**
 * Renderer module for BIFS scene graphs
 */

export { Canvas2DRenderer, BIFSNodeTag } from "./Canvas2DRenderer.js";
export { WebGLRenderer } from "./WebGLRenderer.js";
export { createRenderer, getRecommendedRendererType, isRendererTypeAvailable } from "./RendererFactory.js";
export type { RendererFactoryOptions } from "./RendererFactory.js";
export type {
  IRenderer,
  IVideoRenderer,
  MaterialState,
  TransformState,
  RenderingContext,
  RendererType,
  RendererOptions,
  FocusRingStyle,
  NodeHighlightStyle,
} from "./types.js";
export { isWebGL2Supported, DEFAULT_FOCUS_RING_STYLE, DEFAULT_NODE_HIGHLIGHT_STYLE } from "./types.js";
export { ShaderManager } from "./shaders/index.js";
export type { ShaderProgram, ShaderProgramType } from "./shaders/index.js";
