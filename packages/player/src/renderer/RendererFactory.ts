/**
 * Renderer Factory
 *
 * Auto-selects the best available renderer (WebGL 2.0 or Canvas2D)
 * based on browser capabilities.
 */

import type { GPACWasmModule } from "../wasm/types.js";
import type { IRenderer, RendererType } from "./types.js";
import { isWebGL2Supported } from "./types.js";
import { Canvas2DRenderer } from "./Canvas2DRenderer.js";
import { WebGLRenderer } from "./WebGLRenderer.js";

/**
 * Renderer factory options
 */
export interface RendererFactoryOptions {
  /** Canvas element to render to */
  canvas: HTMLCanvasElement;

  /** GPAC WASM module */
  module: GPACWasmModule;

  /** Renderer type preference */
  type?: RendererType;

  /** Clear color [r, g, b, a] normalized 0-1 */
  clearColor?: [number, number, number, number];
}

/**
 * Create a renderer based on browser capabilities and preferences
 *
 * @param options - Renderer factory options
 * @returns The created renderer
 *
 * @example
 * ```typescript
 * // Auto-select best renderer
 * const renderer = createRenderer({
 *   canvas: document.querySelector('canvas')!,
 *   module: wasmModule
 * });
 *
 * // Force Canvas2D renderer
 * const canvas2d = createRenderer({
 *   canvas: canvasElement,
 *   module: wasmModule,
 *   type: 'canvas2d'
 * });
 *
 * // Force WebGL renderer (will throw if not supported)
 * const webgl = createRenderer({
 *   canvas: canvasElement,
 *   module: wasmModule,
 *   type: 'webgl'
 * });
 * ```
 */
export function createRenderer(options: RendererFactoryOptions): IRenderer {
  const { canvas, module, type = "auto", clearColor } = options;

  if (type === "webgl") {
    // Force WebGL - will throw if not supported
    return new WebGLRenderer(canvas, module, { clearColor });
  }

  if (type === "canvas2d") {
    // Force Canvas2D
    return new Canvas2DRenderer(canvas, module);
  }

  // Auto-select: prefer WebGL if available
  if (isWebGL2Supported()) {
    try {
      return new WebGLRenderer(canvas, module, { clearColor });
    } catch {
      // Fall back to Canvas2D if WebGL initialization fails
      console.warn("WebGL initialization failed, falling back to Canvas2D");
    }
  }

  return new Canvas2DRenderer(canvas, module);
}

/**
 * Get the best available renderer type without creating a renderer
 *
 * @returns The recommended renderer type
 */
export function getRecommendedRendererType(): RendererType {
  return isWebGL2Supported() ? "webgl" : "canvas2d";
}

/**
 * Check if a specific renderer type is available
 *
 * @param type - The renderer type to check
 * @returns Whether the renderer type is available
 */
export function isRendererTypeAvailable(type: RendererType): boolean {
  switch (type) {
    case "webgl":
      return isWebGL2Supported();
    case "canvas2d":
      return true; // Canvas2D is always available
    case "auto":
      return true;
  }
}
