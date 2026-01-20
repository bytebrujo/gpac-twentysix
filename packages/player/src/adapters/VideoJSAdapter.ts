/**
 * Video.js Adapter for GPAC Interactive Player
 *
 * Provides integration with Video.js players, enabling BIFS overlay
 * rendering synchronized with video playback.
 */

import type { IVideoRenderer } from "../renderer/types.js";
import type { GPACWasmModule } from "../wasm/types.js";
import { WebGLRenderer } from "../renderer/WebGLRenderer.js";

/**
 * Video.js player interface (minimal type for the adapter)
 * Users should install Video.js types for full type support
 */
export interface VideoJSPlayer {
  /** Get the underlying tech (provides access to video element) */
  tech(safety: { IWillNotUseThisInPlugins: true }): {
    el(): HTMLVideoElement;
  };

  /** Check if player is ready */
  ready(callback: () => void): void;

  /** Get current playback time */
  currentTime(): number;

  /** Check if video is paused */
  paused(): boolean;

  /** Event listener */
  on(event: string, callback: () => void): void;

  /** Remove event listener */
  off(event: string, callback: () => void): void;

  /** Get video dimensions */
  videoWidth(): number;
  videoHeight(): number;
}

/**
 * Video frame callback metadata (modern browsers)
 */
interface VideoFrameMetadata {
  presentationTime: DOMHighResTimeStamp;
  expectedDisplayTime: DOMHighResTimeStamp;
  width: number;
  height: number;
  mediaTime: number;
  presentedFrames: number;
  processingDuration?: number;
}

/**
 * Extended HTMLVideoElement with requestVideoFrameCallback
 * Using type intersection to avoid interface conflicts
 */
type VideoElementWithFrameCallback = HTMLVideoElement & {
  requestVideoFrameCallback?(
    callback: (now: DOMHighResTimeStamp, metadata: VideoFrameMetadata) => void
  ): number;
};

/**
 * VideoJS Adapter options
 */
export interface VideoJSAdapterOptions {
  /** Video.js player instance */
  player: VideoJSPlayer;

  /** GPAC WASM module */
  module: GPACWasmModule;

  /** Optional canvas element (creates one if not provided) */
  canvas?: HTMLCanvasElement;

  /** Overlay z-index */
  zIndex?: number;
}

/**
 * VideoJS Adapter for BIFS overlay rendering
 *
 * @example
 * ```typescript
 * // Create adapter after Video.js player is ready
 * const player = videojs('my-video');
 * player.ready(() => {
 *   const adapter = new VideoJSAdapter({
 *     player,
 *     module: wasmModule,
 *   });
 *
 *   // Load BIFS scene
 *   adapter.loadScene(sceneGraphPtr);
 *
 *   // Start rendering
 *   adapter.start();
 * });
 * ```
 */
export class VideoJSAdapter {
  private player: VideoJSPlayer;
  private module: GPACWasmModule;
  private renderer: IVideoRenderer;
  private canvas: HTMLCanvasElement;
  private video: HTMLVideoElement | null = null;

  private isRunning = false;
  private frameCallbackHandle: number | null = null;
  private animationFrameId: number | null = null;
  private sceneGraphPtr: number | null = null;

  constructor(options: VideoJSAdapterOptions) {
    this.player = options.player;
    this.module = options.module;

    // Get video element from player
    this.player.ready(() => {
      this.video = this.player.tech({ IWillNotUseThisInPlugins: true }).el();
      this.setupCanvas(options);
      this.setupEventListeners();
    });

    // Create or use provided canvas
    this.canvas = options.canvas ?? this.createOverlayCanvas(options.zIndex);

    // Create WebGL renderer
    this.renderer = new WebGLRenderer(this.canvas, this.module, {
      clearColor: [0, 0, 0, 0], // Transparent for overlay
    });
  }

  /**
   * Create an overlay canvas element
   */
  private createOverlayCanvas(zIndex = 10): HTMLCanvasElement {
    const canvas = document.createElement("canvas");
    canvas.style.position = "absolute";
    canvas.style.top = "0";
    canvas.style.left = "0";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.pointerEvents = "none";
    canvas.style.zIndex = String(zIndex);
    return canvas;
  }

  /**
   * Set up the canvas as an overlay
   */
  private setupCanvas(options: VideoJSAdapterOptions): void {
    if (!this.video) return;

    // Set canvas dimensions to match video
    const width = this.player.videoWidth() || this.video.videoWidth || 640;
    const height = this.player.videoHeight() || this.video.videoHeight || 360;
    this.canvas.width = width;
    this.canvas.height = height;

    // If no canvas was provided, insert into player
    if (!options.canvas) {
      const playerEl = this.video.closest(".video-js");
      if (playerEl) {
        playerEl.appendChild(this.canvas);
      }
    }
  }

  /**
   * Set up event listeners
   */
  private setupEventListeners(): void {
    // Handle resize
    this.player.on("resize", this.handleResize);
    this.player.on("loadedmetadata", this.handleResize);

    // Handle play/pause
    this.player.on("play", this.handlePlay);
    this.player.on("pause", this.handlePause);
  }

  /**
   * Handle video resize
   */
  private handleResize = (): void => {
    if (!this.video) return;

    const width = this.player.videoWidth() || this.video.videoWidth;
    const height = this.player.videoHeight() || this.video.videoHeight;

    if (width && height) {
      this.canvas.width = width;
      this.canvas.height = height;
      this.renderer.resize(width, height);
    }
  };

  /**
   * Handle play event
   */
  private handlePlay = (): void => {
    if (this.sceneGraphPtr) {
      this.start();
    }
  };

  /**
   * Handle pause event
   */
  private handlePause = (): void => {
    // Continue rendering while paused (for interaction)
    // Stop if explicitly stopped via stop()
  };

  /**
   * Load a BIFS scene graph
   */
  loadScene(sceneGraphPtr: number): void {
    this.sceneGraphPtr = sceneGraphPtr;
  }

  /**
   * Start the render loop
   */
  start(): void {
    if (this.isRunning) return;
    this.isRunning = true;
    this.setupFrameSync();
  }

  /**
   * Stop the render loop
   */
  stop(): void {
    this.isRunning = false;

    if (this.frameCallbackHandle !== null && this.video) {
      // cancelVideoFrameCallback is available when requestVideoFrameCallback is
      const video = this.video as HTMLVideoElement & {
        cancelVideoFrameCallback?(handle: number): void;
      };
      video.cancelVideoFrameCallback?.(this.frameCallbackHandle);
      this.frameCallbackHandle = null;
    }

    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  /**
   * Set up frame synchronization
   *
   * Uses requestVideoFrameCallback for frame-accurate sync in modern browsers,
   * falls back to requestAnimationFrame for older browsers.
   */
  private setupFrameSync(): void {
    if (!this.video) return;

    const videoWithCallback = this.video as VideoElementWithFrameCallback;

    if (typeof videoWithCallback.requestVideoFrameCallback === "function") {
      // Frame-accurate sync (modern browsers: Chrome 83+, Edge 83+, Opera 69+)
      this.setupVideoFrameCallback(videoWithCallback);
    } else {
      // RAF fallback (Safari, Firefox, older browsers)
      this.setupRAFFallback();
    }
  }

  /**
   * Set up requestVideoFrameCallback-based sync
   */
  private setupVideoFrameCallback(video: VideoElementWithFrameCallback): void {
    const onFrame = (
      _now: DOMHighResTimeStamp,
      metadata: VideoFrameMetadata
    ): void => {
      if (!this.isRunning) return;

      // Update video texture
      this.renderer.updateVideoTexture(video);

      // Render BIFS overlay
      this.renderFrame(metadata.mediaTime);

      // Request next frame
      this.frameCallbackHandle = video.requestVideoFrameCallback!(onFrame);
    };

    this.frameCallbackHandle = video.requestVideoFrameCallback!(onFrame);
  }

  /**
   * Set up requestAnimationFrame-based sync (fallback)
   */
  private setupRAFFallback(): void {
    const onFrame = (): void => {
      if (!this.isRunning || !this.video) return;

      // Update video texture
      this.renderer.updateVideoTexture(this.video);

      // Render BIFS overlay using currentTime
      this.renderFrame(this.video.currentTime);

      // Request next frame
      this.animationFrameId = requestAnimationFrame(onFrame);
    };

    this.animationFrameId = requestAnimationFrame(onFrame);
  }

  /**
   * Render a single frame
   */
  private renderFrame(mediaTime: number): void {
    // Composite video and BIFS overlay
    this.renderer.compositeFrame(mediaTime);

    // Render scene graph if loaded
    if (this.sceneGraphPtr) {
      this.renderer.render(this.sceneGraphPtr);
    }
  }

  /**
   * Get the current media time
   */
  getCurrentTime(): number {
    return this.player.currentTime();
  }

  /**
   * Check if playback is paused
   */
  isPaused(): boolean {
    return this.player.paused();
  }

  /**
   * Get the WebGL renderer (for direct access if needed)
   */
  getRenderer(): IVideoRenderer {
    return this.renderer;
  }

  /**
   * Get the overlay canvas
   */
  getCanvas(): HTMLCanvasElement {
    return this.canvas;
  }

  /**
   * Dispose of the adapter and clean up resources
   */
  dispose(): void {
    this.stop();

    // Remove event listeners
    this.player.off("resize", this.handleResize);
    this.player.off("loadedmetadata", this.handleResize);
    this.player.off("play", this.handlePlay);
    this.player.off("pause", this.handlePause);

    // Dispose renderer
    this.renderer.dispose();

    // Remove canvas if we created it
    if (this.canvas.parentNode) {
      this.canvas.parentNode.removeChild(this.canvas);
    }
  }
}
