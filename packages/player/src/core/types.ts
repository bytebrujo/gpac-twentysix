/** Rectangular bounds for a hotspot */
export interface Bounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Time range during which a hotspot is active */
export interface TimeRange {
  readonly start: number;
  readonly end: number;
}

/** Types of interactive hotspots */
export type HotspotType = "button" | "link" | "product" | "custom";

/** Interactive hotspot in the scene */
export interface Hotspot {
  readonly id: string;
  readonly type: HotspotType;
  readonly bounds: Bounds;
  readonly visible: boolean;
  readonly activeTimeRange: TimeRange;
  readonly metadata: Record<string, unknown>;
}

/** Types of interaction events */
export type InteractionType = "click" | "hover" | "focus";

/** Event emitted when user interacts with a hotspot */
export interface InteractionEvent {
  readonly type: InteractionType;
  readonly hotspot: Hotspot;
  readonly timestamp: number;
  readonly videoTime: number;
}

/** Current state of the player */
export type PlayerState =
  | { readonly _tag: "idle" }
  | { readonly _tag: "loading"; readonly progress: number }
  | { readonly _tag: "ready" }
  | { readonly _tag: "playing"; readonly currentTime: number }
  | { readonly _tag: "paused"; readonly currentTime: number }
  | { readonly _tag: "error"; readonly error: string };

/** Snapshot of the scene graph at a point in time */
export interface SceneGraphSnapshot {
  readonly timestamp: number;
  readonly nodeCount: number;
  readonly hotspots: readonly Hotspot[];
  readonly activeNodes: readonly string[];
}

/** Analytics data from the player */
export interface InteractionAnalytics {
  readonly totalInteractions: number;
  readonly interactionsByType: Record<InteractionType, number>;
  readonly interactionsByHotspot: Record<string, number>;
  readonly averageFps: number;
  readonly droppedFrames: number;
}

/** Performance tier for adaptive quality */
export type PerformanceTier = "high" | "mid" | "low";

/** Configuration based on performance tier */
export interface SceneConfig {
  readonly maxNodes: number;
  readonly targetFps: number;
  readonly effects: boolean;
}

/** Player configuration options */
export interface PlayerOptions {
  /** Container element for the player */
  readonly container: HTMLElement;
  /** Enable anonymous performance analytics */
  readonly analytics?: boolean;
  /** Force a specific performance tier */
  readonly performanceTier?: PerformanceTier;
  /** Custom WASM JavaScript loader URL */
  readonly wasmJsUrl?: string;
  /** Custom WASM binary URL */
  readonly wasmUrl?: string;
  /** Custom codecs base URL */
  readonly codecsUrl?: string;
}
