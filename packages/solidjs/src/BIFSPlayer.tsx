import {
  type Component,
  createSignal,
  createEffect,
  onCleanup,
  onMount,
  Show,
} from "solid-js";
import {
  GPACInteractivePlayer,
  type InteractionEvent,
  type PlayerError,
  type PlayerState,
} from "@gpac-interactive/player";

export interface BIFSPlayerProps {
  /** URL to the BIFS content */
  src: string;
  /** Start playback automatically */
  autoplay?: boolean;
  /** Callback for interaction events */
  onInteraction?: (event: InteractionEvent) => void;
  /** Callback for player errors */
  onError?: (error: PlayerError) => void;
  /** Callback for state changes */
  onStateChange?: (state: PlayerState) => void;
  /** CSS class for the container */
  class?: string;
  /** Custom WASM module URL */
  wasmUrl?: string;
  /** Custom codecs base URL */
  codecsUrl?: string;
}

/** Loading indicator component */
const LoadingIndicator: Component = () => (
  <div
    style={{
      position: "absolute",
      top: "50%",
      left: "50%",
      transform: "translate(-50%, -50%)",
      display: "flex",
      "flex-direction": "column",
      "align-items": "center",
      gap: "12px",
    }}
  >
    <div
      style={{
        width: "48px",
        height: "48px",
        border: "4px solid rgba(255, 255, 255, 0.2)",
        "border-top-color": "#fff",
        "border-radius": "50%",
        animation: "spin 1s linear infinite",
      }}
    />
    <span style={{ color: "#fff", "font-size": "14px" }}>Loading...</span>
    <style>
      {`
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}
    </style>
  </div>
);

/** Error display component */
const ErrorDisplay: Component<{ message: string }> = (props) => (
  <div
    style={{
      position: "absolute",
      top: "50%",
      left: "50%",
      transform: "translate(-50%, -50%)",
      "text-align": "center",
      color: "#ff6b6b",
      padding: "20px",
    }}
  >
    <div style={{ "font-size": "24px", "margin-bottom": "8px" }}>Error</div>
    <div style={{ "font-size": "14px", opacity: 0.8 }}>{props.message}</div>
  </div>
);

/** BIFS Interactive Video Player Component */
export const BIFSPlayer: Component<BIFSPlayerProps> = (props) => {
  let containerRef: HTMLDivElement | undefined;
  const [player, setPlayer] = createSignal<GPACInteractivePlayer | null>(null);
  const [state, setState] = createSignal<PlayerState>({ _tag: "idle" });
  const [error, setError] = createSignal<string | null>(null);

  // Initialize player on mount
  onMount(async () => {
    if (!containerRef) return;

    try {
      const instance = await GPACInteractivePlayer.create({
        container: containerRef,
        wasmUrl: props.wasmUrl,
        codecsUrl: props.codecsUrl,
      });

      // Set up event handlers
      instance.onInteraction((event) => {
        props.onInteraction?.(event);
      });

      instance.onStateChange((newState) => {
        setState(newState);
        props.onStateChange?.(newState);
      });

      instance.onError((err) => {
        setError(err.message);
        props.onError?.(err);

        // Fallback to basic video on fatal errors
        if (state()._tag === "error") {
          instance.fallbackToBasicVideo();
        }
      });

      setPlayer(instance);

      // Load content
      await instance.load(props.src);

      // Autoplay if enabled
      if (props.autoplay) {
        instance.play();
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
    }
  });

  // Cleanup on unmount
  onCleanup(() => {
    const p = player();
    if (p) {
      p.destroy();
    }
  });

  // Handle src changes
  createEffect(() => {
    const p = player();
    const src = props.src;

    if (p && src) {
      p.load(src).then(() => {
        if (props.autoplay) {
          p.play();
        }
      });
    }
  });

  const isLoading = () => {
    const s = state();
    return s._tag === "loading" || s._tag === "idle";
  };

  const hasError = () => error() !== null;

  return (
    <div
      ref={containerRef}
      class={props.class}
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        "background-color": "#000",
        overflow: "hidden",
      }}
    >
      <Show when={isLoading() && !hasError()}>
        <LoadingIndicator />
      </Show>

      <Show when={hasError()}>
        <ErrorDisplay message={error()!} />
      </Show>
    </div>
  );
};

/** Hook to access player controls imperatively */
export function usePlayerControls(player: () => GPACInteractivePlayer | null) {
  return {
    play: () => player()?.play(),
    pause: () => player()?.pause(),
    seek: (time: number) => player()?.seek(time),
    getHotspots: () => player()?.getHotspots() ?? [],
    getHotspotAtPoint: (x: number, y: number) =>
      player()?.getHotspotAtPoint(x, y) ?? null,
    getAnalytics: () => player()?.getAnalytics(),
  };
}
