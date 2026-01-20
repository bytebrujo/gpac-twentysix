/**
 * Shared renderer interfaces and types
 */

import type { GPACWasmModule } from "../wasm/types.js";

/** Material state for rendering */
export interface MaterialState {
  emissiveColor: [number, number, number];
  filled: boolean;
  lineColor: [number, number, number];
  lineWidth: number;
}

/** Transform state for rendering */
export interface TransformState {
  translateX: number;
  translateY: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
}

/** Renderer context types */
export type RenderingContext = WebGL2RenderingContext | CanvasRenderingContext2D;

/** Renderer type identifier */
export type RendererType = "webgl" | "canvas2d" | "auto";

/** Focus ring style options */
export interface FocusRingStyle {
  /** Ring color [r, g, b] normalized 0-1 */
  color: [number, number, number];
  /** Ring width in pixels */
  width: number;
  /** Offset from bounds in pixels */
  offset: number;
  /** Corner radius in pixels */
  cornerRadius: number;
  /** Optional animation phase (0-1) for pulsing effect */
  animationPhase?: number;
}

/** Node highlight style for devtools */
export interface NodeHighlightStyle {
  /** Fill color [r, g, b, a] normalized 0-1 */
  fillColor: [number, number, number, number];
  /** Border color [r, g, b] normalized 0-1 */
  borderColor: [number, number, number];
  /** Border width in pixels */
  borderWidth: number;
  /** Label text (optional) */
  label?: string;
  /** Label font size */
  labelFontSize?: number;
}

/** Default node highlight style */
export const DEFAULT_NODE_HIGHLIGHT_STYLE: NodeHighlightStyle = {
  fillColor: [0.31, 0.53, 0.97, 0.2],
  borderColor: [0.31, 0.53, 0.97],
  borderWidth: 2,
};

/** Default focus ring style */
export const DEFAULT_FOCUS_RING_STYLE: FocusRingStyle = {
  color: [0.31, 0.27, 0.9], // Indigo #4f46e5
  width: 3,
  offset: 4,
  cornerRadius: 4,
};

/**
 * Common renderer interface implemented by both Canvas2D and WebGL renderers
 */
export interface IRenderer {
  /** Render the scene graph to the canvas */
  render(sceneGraphPtr: number): void;

  /** Clear the canvas */
  clear(): void;

  /** Resize the canvas */
  resize(width: number, height: number): void;

  /** Get the underlying rendering context */
  getContext(): RenderingContext;

  /** Get the canvas element */
  getCanvas(): HTMLCanvasElement;

  /** Dispose of renderer resources */
  dispose(): void;

  /** Get the default material */
  getDefaultMaterial(): MaterialState;

  /** Render a rectangle */
  renderRectangle(width: number, height: number, material: MaterialState): void;

  /** Render a circle */
  renderCircle(radius: number, material: MaterialState): void;

  /** Render a polyline */
  renderPolyline(points: number[], material: MaterialState): void;

  /** Render a polygon */
  renderPolygon(points: number[], material: MaterialState): void;

  /** Render text */
  renderText(text: string, fontSize: number, material: MaterialState): void;

  /** Render a focus ring around bounds (for accessibility) */
  renderFocusRing(
    x: number,
    y: number,
    width: number,
    height: number,
    style?: Partial<FocusRingStyle>
  ): void;

  /** Render a node highlight for devtools (bounds in scene coordinates) */
  renderNodeHighlight(
    x: number,
    y: number,
    width: number,
    height: number,
    style?: Partial<NodeHighlightStyle>
  ): void;
}

/**
 * Extended renderer interface for video compositing (WebGL only)
 */
export interface IVideoRenderer extends IRenderer {
  /** Get the video texture (WebGL only) */
  getVideoTexture(): WebGLTexture | null;

  /** Update the video texture from a video element */
  updateVideoTexture(video: HTMLVideoElement): void;

  /** Composite video frame with BIFS overlay */
  compositeFrame(mediaTime: number): void;
}

/**
 * Renderer constructor options
 */
export interface RendererOptions {
  /** The canvas element to render to */
  canvas: HTMLCanvasElement;

  /** The GPAC WASM module */
  module: GPACWasmModule;

  /** Optional clear color [r, g, b, a] normalized 0-1 */
  clearColor?: [number, number, number, number];
}

/**
 * Check if WebGL2 is supported in the current environment
 */
export function isWebGL2Supported(): boolean {
  if (typeof document === "undefined") return false;
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2");
  return gl !== null;
}
