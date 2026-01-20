import { Effect, Exit, Layer, Runtime, Scope } from "effect";
import type {
  Hotspot,
  InteractionAnalytics,
  InteractionEvent,
  PlayerOptions,
  PlayerState,
  PerformanceTier,
  SceneConfig,
  SceneGraphSnapshot,
} from "./types.js";
import { WasmCore, WasmCoreLive } from "../services/WasmCore.js";
import { CodecManager, CodecManagerLive } from "../services/CodecManager.js";
import type { PlayerError } from "../errors/index.js";
import { ContentLoadError, BifsDecodeError } from "../errors/index.js";
import { GF_Err } from "../wasm/types.js";
import { KeyboardNavigator, type FocusState } from "../accessibility/index.js";

/** Detect device performance tier */
function detectPerformanceTier(): PerformanceTier {
  // Check for device memory API
  const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 4;

  // Check for hardware concurrency
  const cores = navigator.hardwareConcurrency ?? 4;

  // Simple heuristic
  if (memory >= 8 && cores >= 8) return "high";
  if (memory >= 4 && cores >= 4) return "mid";
  return "low";
}

/** Get scene config for performance tier */
function getConfigForTier(tier: PerformanceTier): SceneConfig {
  switch (tier) {
    case "high":
      return { maxNodes: 10000, targetFps: 60, effects: true };
    case "mid":
      return { maxNodes: 5000, targetFps: 30, effects: true };
    case "low":
      return { maxNodes: 1000, targetFps: 30, effects: false };
  }
}

/** Event callback types */
type InteractionCallback = (event: InteractionEvent) => void;
type StateChangeCallback = (state: PlayerState) => void;
type ErrorCallback = (error: PlayerError) => void;
type FocusChangeCallback = (state: FocusState) => void;

/** Main player class - public API */
export class GPACInteractivePlayer {
  private readonly container: HTMLElement;
  private readonly _config: SceneConfig;
  private readonly runtime: Runtime.Runtime<WasmCore | CodecManager>;
  private readonly scope: Scope.CloseableScope;

  private state: PlayerState = { _tag: "idle" };
  private hotspots: Hotspot[] = [];
  private currentTime = 0;
  private animationFrameId: number | null = null;

  private interactionCallbacks: InteractionCallback[] = [];
  private stateChangeCallbacks: StateChangeCallback[] = [];
  private errorCallbacks: ErrorCallback[] = [];
  private focusChangeCallbacks: FocusChangeCallback[] = [];

  private keyboardNavigator!: KeyboardNavigator;

  // Mutable internal analytics (readonly when exposed via getAnalytics())
  private analytics = {
    totalInteractions: 0,
    interactionsByType: { click: 0, hover: 0, focus: 0 } as Record<string, number>,
    interactionsByHotspot: {} as Record<string, number>,
    averageFps: 0,
    droppedFrames: 0,
  };

  private constructor(
    container: HTMLElement,
    config: SceneConfig,
    runtime: Runtime.Runtime<WasmCore | CodecManager>,
    scope: Scope.CloseableScope
  ) {
    this.container = container;
    this._config = config;
    this.runtime = runtime;
    this.scope = scope;

    // Initialize keyboard navigator
    this.keyboardNavigator = new KeyboardNavigator({
      spatialNavigation: true,
      onFocusChange: (state) => {
        this.focusChangeCallbacks.forEach((cb) => cb(state));
      },
      onActivate: (event) => {
        this.emitInteraction(event);
      },
      getCurrentTime: () => this.currentTime,
    });

    // Attach to container
    this.keyboardNavigator.attach(container);
  }

  /** Create a new player instance */
  static async create(options: PlayerOptions): Promise<GPACInteractivePlayer> {
    const tier = options.performanceTier ?? detectPerformanceTier();
    const config = getConfigForTier(tier);

    // Build the service layer
    const layer = Layer.mergeAll(
      WasmCoreLive,
      CodecManagerLive(options.codecsUrl)
    );

    // Create runtime with scope for cleanup
    const scope = Effect.runSync(Scope.make());
    const runtime = await Effect.runPromise(
      Layer.toRuntime(layer).pipe(Scope.extend(scope))
    );

    const player = new GPACInteractivePlayer(
      options.container,
      config,
      runtime,
      scope
    );

    // Initialize WASM
    await player.runEffect(
      Effect.gen(function* () {
        const wasmCore = yield* WasmCore;
        yield* wasmCore.initialize({
          jsUrl: options.wasmJsUrl,
          wasmUrl: options.wasmUrl,
        });

        // Preload H.264 codec
        const codecManager = yield* CodecManager;
        yield* codecManager.preload("h264");
      })
    );

    return player;
  }

  /** Run an effect with the player's runtime */
  private async runEffect<A, E>(effect: Effect.Effect<A, E, WasmCore | CodecManager>): Promise<A> {
    return Runtime.runPromise(this.runtime)(effect);
  }

  /** Load content from URL */
  async load(url: string): Promise<void> {
    this.setState({ _tag: "loading", progress: 0 });

    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new ContentLoadError({
          url,
          message: `Failed to load content`,
          status: response.status,
        });
      }

      this.setState({ _tag: "loading", progress: 50 });

      const data = new Uint8Array(await response.arrayBuffer());

      // Decode BIFS content
      await this.runEffect(
        Effect.gen(function* () {
          const wasmCore = yield* WasmCore;
          const module = yield* wasmCore.getModule;
          const decoder = yield* wasmCore.getBifsDecoder;

          // Copy data to WASM memory
          const dataPtr = module._malloc(data.length);
          module.HEAPU8.set(data, dataPtr);

          try {
            // Decode the BIFS access unit (esId=1, timestamp=0)
            const err = module._gf_bifs_decode_au(decoder, 1, dataPtr, data.length, 0);
            if (err !== GF_Err.GF_OK) {
              return yield* Effect.fail(
                new BifsDecodeError({ message: `BIFS decode failed: error ${err}` })
              );
            }
          } finally {
            module._free(dataPtr);
          }
        })
      );

      this.setState({ _tag: "loading", progress: 100 });
      this.setState({ _tag: "ready" });
    } catch (error) {
      const playerError = error instanceof ContentLoadError
        ? error
        : new ContentLoadError({ url, message: String(error) });

      this.setState({ _tag: "error", error: playerError.message });
      this.errorCallbacks.forEach((cb) => cb(playerError));
    }
  }

  /** Start playback */
  play(): void {
    if (this.state._tag !== "ready" && this.state._tag !== "paused") return;

    this.setState({ _tag: "playing", currentTime: this.currentTime });
    this.startRenderLoop();
  }

  /** Pause playback */
  pause(): void {
    if (this.state._tag !== "playing") return;

    this.stopRenderLoop();
    this.setState({ _tag: "paused", currentTime: this.currentTime });
  }

  /** Seek to time */
  seek(time: number): void {
    this.currentTime = time;
    if (this.state._tag === "playing") {
      this.setState({ _tag: "playing", currentTime: time });
    } else if (this.state._tag === "paused") {
      this.setState({ _tag: "paused", currentTime: time });
    }
  }

  /** Get current hotspots */
  getHotspots(): Hotspot[] {
    return this.hotspots.filter((h) => h.visible);
  }

  /** Get hotspot at point */
  getHotspotAtPoint(x: number, y: number): Hotspot | null {
    return (
      this.hotspots.find(
        (h) =>
          h.visible &&
          x >= h.bounds.x &&
          x <= h.bounds.x + h.bounds.width &&
          y >= h.bounds.y &&
          y <= h.bounds.y + h.bounds.height
      ) ?? null
    );
  }

  /** Get scene graph snapshot */
  getSceneGraphState(): SceneGraphSnapshot {
    return {
      timestamp: Date.now(),
      nodeCount: 0, // TODO: Get from WASM
      hotspots: this.hotspots,
      activeNodes: [],
    };
  }

  /** Register interaction callback */
  onInteraction(callback: InteractionCallback): () => void {
    this.interactionCallbacks.push(callback);
    return () => {
      const index = this.interactionCallbacks.indexOf(callback);
      if (index >= 0) this.interactionCallbacks.splice(index, 1);
    };
  }

  /** Register state change callback */
  onStateChange(callback: StateChangeCallback): () => void {
    this.stateChangeCallbacks.push(callback);
    return () => {
      const index = this.stateChangeCallbacks.indexOf(callback);
      if (index >= 0) this.stateChangeCallbacks.splice(index, 1);
    };
  }

  /** Register error callback */
  onError(callback: ErrorCallback): () => void {
    this.errorCallbacks.push(callback);
    return () => {
      const index = this.errorCallbacks.indexOf(callback);
      if (index >= 0) this.errorCallbacks.splice(index, 1);
    };
  }

  /** Register focus change callback */
  onFocusChange(callback: FocusChangeCallback): () => void {
    this.focusChangeCallbacks.push(callback);
    return () => {
      const index = this.focusChangeCallbacks.indexOf(callback);
      if (index >= 0) this.focusChangeCallbacks.splice(index, 1);
    };
  }

  /** Get analytics data */
  getAnalytics(): InteractionAnalytics {
    return { ...this.analytics };
  }

  // =========================================================================
  // Keyboard Navigation Methods
  // =========================================================================

  /** Focus the next hotspot */
  focusNextHotspot(): void {
    this.keyboardNavigator.focusNext();
  }

  /** Focus the previous hotspot */
  focusPreviousHotspot(): void {
    this.keyboardNavigator.focusPrevious();
  }

  /** Focus a specific hotspot by ID */
  focusHotspot(id: string): boolean {
    return this.keyboardNavigator.focusHotspot(id);
  }

  /** Clear hotspot focus */
  clearFocus(): void {
    this.keyboardNavigator.clearFocus();
  }

  /** Activate the currently focused hotspot */
  activateFocusedHotspot(): void {
    this.keyboardNavigator.activateFocused();
  }

  /** Get current focus state */
  getFocusState(): FocusState {
    return this.keyboardNavigator.getFocusState();
  }

  /** Cleanup resources */
  async destroy(): Promise<void> {
    this.stopRenderLoop();

    // Dispose keyboard navigator
    this.keyboardNavigator.dispose();

    await this.runEffect(
      Effect.gen(function* () {
        const wasmCore = yield* WasmCore;
        yield* wasmCore.cleanup;
      })
    );

    await Effect.runPromise(Scope.close(this.scope, Exit.void));
  }

  /** Fallback to basic video (no interactions) */
  fallbackToBasicVideo(): void {
    this.stopRenderLoop();
    this.hotspots = [];
    // TODO: Switch to basic video element
  }

  private setState(state: PlayerState): void {
    this.state = state;
    this.stateChangeCallbacks.forEach((cb) => cb(state));
  }

  private emitInteraction(event: InteractionEvent): void {
    // Update analytics
    this.analytics.totalInteractions++;
    this.analytics.interactionsByType[event.type]++;
    this.analytics.interactionsByHotspot[event.hotspot.id] =
      (this.analytics.interactionsByHotspot[event.hotspot.id] ?? 0) + 1;

    // Notify listeners
    this.interactionCallbacks.forEach((cb) => cb(event));
  }

  private startRenderLoop(): void {
    const render = async () => {
      const _rect = this.container.getBoundingClientRect();

      // TODO: Implement proper rendering using GPAC compositor
      // For now, this is a placeholder - actual rendering requires:
      // 1. Setting up EVG surface
      // 2. Traversing scene graph
      // 3. Rendering to canvas context
      await this.runEffect(
        Effect.gen(function* () {
          // Get scene graph root for future rendering
          const wasmCore = yield* WasmCore;
          const module = yield* wasmCore.getModule;
          const sceneGraph = yield* wasmCore.getSceneGraph;
          const _rootNode = module._gf_sg_get_root_node(sceneGraph);
          // Rendering will be implemented in Phase 6
        })
      );

      this.animationFrameId = requestAnimationFrame(render);
    };

    this.animationFrameId = requestAnimationFrame(render);
  }

  private stopRenderLoop(): void {
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }
}
