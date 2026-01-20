import {
  type Component,
  For,
  Show,
  createSignal,
  createEffect,
  onMount,
  onCleanup,
} from "solid-js";
import { projectStore } from "../stores/project.js";
import type { Bounds, HotspotType } from "@gpac-interactive/shared";

interface DragState {
  isDragging: boolean;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  type: "create" | "move" | "resize";
  hotspotId?: string;
  resizeHandle?: string;
}

export const Canvas: Component = () => {
  const { state, actions } = projectStore;
  let canvasRef: HTMLDivElement | undefined;
  let overlayRef: HTMLDivElement | undefined;
  let videoRef: HTMLVideoElement | undefined;

  const [dragState, setDragState] = createSignal<DragState | null>(null);
  const [, setCanvasSize] = createSignal({ width: 640, height: 360 });

  // Control video playback based on isPlaying state
  // Track videoUrl to ensure effect runs after video element is created
  createEffect(() => {
    const _url = state.project.videoUrl; // Track this to re-run when video loads
    const isPlaying = state.isPlaying;

    // Use setTimeout to ensure video element is mounted
    setTimeout(() => {
      if (!videoRef) return;
      if (isPlaying) {
        videoRef.play().catch(() => {
          // Autoplay may be blocked, update state
          actions.setIsPlaying(false);
        });
      } else {
        videoRef.pause();
      }
    }, 0);
  });

  // Sync video seek when currentTime changes from timeline
  createEffect(() => {
    const _url = state.project.videoUrl; // Track this to re-run when video loads
    const currentTime = state.currentTime;

    setTimeout(() => {
      if (!videoRef) return;
      const timeDiff = Math.abs(videoRef.currentTime - currentTime);
      // Only seek if difference is significant (avoid feedback loop)
      if (timeDiff > 0.5) {
        videoRef.currentTime = currentTime;
      }
    }, 0);
  });

  // Handle resize
  onMount(() => {
    const updateSize = () => {
      if (canvasRef) {
        const rect = canvasRef.getBoundingClientRect();
        setCanvasSize({ width: rect.width, height: rect.height });
      }
    };

    updateSize();
    window.addEventListener("resize", updateSize);
    onCleanup(() => window.removeEventListener("resize", updateSize));
  });

  // Convert screen coordinates to video coordinates
  const screenToVideo = (screenX: number, screenY: number) => {
    if (!canvasRef) return { x: 0, y: 0 };
    const rect = canvasRef.getBoundingClientRect();
    const zoom = state.viewState.zoom;
    return {
      x: (screenX - rect.left - state.viewState.panX) / zoom,
      y: (screenY - rect.top - state.viewState.panY) / zoom,
    };
  };

  // Convert video coordinates to screen coordinates
  const videoToScreen = (videoX: number, videoY: number) => {
    const zoom = state.viewState.zoom;
    return {
      x: videoX * zoom + state.viewState.panX,
      y: videoY * zoom + state.viewState.panY,
    };
  };

  // Start a resize drag on a hotspot
  const handleResizeStart = (e: MouseEvent, hotspotId: string, handle: string) => {
    e.stopPropagation();
    e.preventDefault();

    const hotspot = state.project.hotspots.find((h) => h.id === hotspotId);
    if (!hotspot) return;

    setDragState({
      isDragging: true,
      startX: e.clientX,
      startY: e.clientY,
      currentX: e.clientX,
      currentY: e.clientY,
      type: "resize",
      hotspotId,
      resizeHandle: handle,
    });
  };

  const handleMouseDown = (e: MouseEvent) => {
    if (!canvasRef) return;

    const videoPos = screenToVideo(e.clientX, e.clientY);

    // Check if we're clicking on a hotspot
    const clickedHotspot = state.project.hotspots.find((h) => {
      const { x, y, width, height } = h.bounds;
      return (
        videoPos.x >= x &&
        videoPos.x <= x + width &&
        videoPos.y >= y &&
        videoPos.y <= y + height
      );
    });

    if (state.tool === "select") {
      if (clickedHotspot) {
        actions.selectHotspot(clickedHotspot.id);
        setDragState({
          isDragging: true,
          startX: e.clientX,
          startY: e.clientY,
          currentX: e.clientX,
          currentY: e.clientY,
          type: "move",
          hotspotId: clickedHotspot.id,
        });
      } else {
        actions.selectHotspot(null);
      }
    } else if (state.tool === "pan") {
      setDragState({
        isDragging: true,
        startX: e.clientX - state.viewState.panX,
        startY: e.clientY - state.viewState.panY,
        currentX: e.clientX,
        currentY: e.clientY,
        type: "move",
      });
    } else if (state.tool === "hotspot-rect" || state.tool === "hotspot-circle") {
      setDragState({
        isDragging: true,
        startX: videoPos.x,
        startY: videoPos.y,
        currentX: videoPos.x,
        currentY: videoPos.y,
        type: "create",
      });
    }
  };

  const handleMouseMove = (e: MouseEvent) => {
    const drag = dragState();
    if (!drag?.isDragging) return;

    if (state.tool === "pan" && drag.type === "move") {
      actions.setPan(e.clientX - drag.startX, e.clientY - drag.startY);
    } else if (state.tool === "select" && drag.type === "move" && drag.hotspotId) {
      const dx = (e.clientX - drag.currentX) / state.viewState.zoom;
      const dy = (e.clientY - drag.currentY) / state.viewState.zoom;
      const hotspot = state.project.hotspots.find((h) => h.id === drag.hotspotId);
      if (hotspot) {
        actions.updateHotspot(drag.hotspotId, {
          bounds: {
            ...hotspot.bounds,
            x: hotspot.bounds.x + dx,
            y: hotspot.bounds.y + dy,
          },
        });
      }
      setDragState({ ...drag, currentX: e.clientX, currentY: e.clientY });
    } else if (drag.type === "resize" && drag.hotspotId && drag.resizeHandle) {
      // Calculate the delta in video coordinates
      const dx = (e.clientX - drag.currentX) / state.viewState.zoom;
      const dy = (e.clientY - drag.currentY) / state.viewState.zoom;
      const hotspot = state.project.hotspots.find((h) => h.id === drag.hotspotId);

      if (hotspot) {
        const { x, y, width, height } = hotspot.bounds;
        let newBounds: Bounds;

        // Resize based on which handle is being dragged
        switch (drag.resizeHandle) {
          case "nw": // top-left: move origin and shrink
            newBounds = {
              x: x + dx,
              y: y + dy,
              width: Math.max(10, width - dx),
              height: Math.max(10, height - dy),
            };
            break;
          case "ne": // top-right: move y origin, expand width
            newBounds = {
              x,
              y: y + dy,
              width: Math.max(10, width + dx),
              height: Math.max(10, height - dy),
            };
            break;
          case "sw": // bottom-left: move x origin, expand height
            newBounds = {
              x: x + dx,
              y,
              width: Math.max(10, width - dx),
              height: Math.max(10, height + dy),
            };
            break;
          case "se": // bottom-right: expand both
            newBounds = {
              x,
              y,
              width: Math.max(10, width + dx),
              height: Math.max(10, height + dy),
            };
            break;
          default:
            newBounds = hotspot.bounds;
        }

        actions.updateHotspot(drag.hotspotId, { bounds: newBounds });
      }
      setDragState({ ...drag, currentX: e.clientX, currentY: e.clientY });
    } else if (drag.type === "create") {
      const videoPos = screenToVideo(e.clientX, e.clientY);
      setDragState({ ...drag, currentX: videoPos.x, currentY: videoPos.y });
    }
  };

  const handleMouseUp = () => {
    const drag = dragState();
    if (!drag?.isDragging) return;

    if (drag.type === "create") {
      const x = Math.min(drag.startX, drag.currentX);
      const y = Math.min(drag.startY, drag.currentY);
      const width = Math.abs(drag.currentX - drag.startX);
      const height = Math.abs(drag.currentY - drag.startY);

      // Only create hotspot if it has meaningful size
      if (width >= 10 && height >= 10) {
        const type: HotspotType =
          state.tool === "hotspot-circle" ? "button" : "link";

        actions.addHotspot({
          type,
          bounds: { x, y, width, height },
          activeTimeRange: {
            start: state.currentTime,
            end: Math.min(
              state.currentTime + 5,
              state.project.videoDuration || state.currentTime + 5
            ),
          },
          metadata: {},
        });

        // Switch back to select tool
        actions.setTool("select");
      }
    }

    setDragState(null);
  };

  // Render hotspot bounds as screen coordinates
  const getHotspotStyle = (bounds: Bounds) => {
    const topLeft = videoToScreen(bounds.x, bounds.y);
    const zoom = state.viewState.zoom;
    return {
      left: `${topLeft.x}px`,
      top: `${topLeft.y}px`,
      width: `${bounds.width * zoom}px`,
      height: `${bounds.height * zoom}px`,
    };
  };

  // Get drag preview bounds
  const getDragPreviewStyle = () => {
    const drag = dragState();
    if (!drag || drag.type !== "create") return null;

    const x = Math.min(drag.startX, drag.currentX);
    const y = Math.min(drag.startY, drag.currentY);
    const width = Math.abs(drag.currentX - drag.startX);
    const height = Math.abs(drag.currentY - drag.startY);

    const topLeft = videoToScreen(x, y);
    const zoom = state.viewState.zoom;

    return {
      left: `${topLeft.x}px`,
      top: `${topLeft.y}px`,
      width: `${width * zoom}px`,
      height: `${height * zoom}px`,
    };
  };

  return (
    <div
      class="canvas-container"
      ref={canvasRef}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
    >
      {/* Video player (if video URL is set) */}
      <Show when={state.project.videoUrl}>
        <div
          class="canvas-video"
          style={{
            transform: `scale(${state.viewState.zoom}) translate(${state.viewState.panX / state.viewState.zoom}px, ${state.viewState.panY / state.viewState.zoom}px)`,
          }}
        >
          <video
            ref={videoRef}
            src={state.project.videoUrl!}
            style={{
              width: "100%",
              height: "100%",
              "object-fit": "contain",
            }}
            onTimeUpdate={(e) => {
              actions.setCurrentTime(e.currentTarget.currentTime);
            }}
            onLoadedMetadata={(e) => {
              const video = e.currentTarget;
              if (video.duration && isFinite(video.duration)) {
                actions.setVideoDuration(video.duration);
              }
            }}
            onEnded={() => {
              actions.setIsPlaying(false);
            }}
          />
        </div>
      </Show>

      {/* Placeholder when no video */}
      <Show when={!state.project.videoUrl}>
        <div class="canvas-placeholder">
          <p>No video loaded</p>
          <p>Upload a video or enter a URL to get started</p>
        </div>
      </Show>

      {/* Hotspot overlay */}
      <div class="canvas-overlay" ref={overlayRef}>
        {/* Grid */}
        <Show when={state.viewState.showGrid}>
          <div class="canvas-grid" />
        </Show>

        {/* Hotspots */}
        <Show when={state.viewState.showHotspots}>
          <For each={state.project.hotspots}>
            {(hotspot) => {
              const isActive =
                state.currentTime >= hotspot.activeTimeRange.start &&
                state.currentTime <= hotspot.activeTimeRange.end;
              const isSelected = state.selectedHotspotId === hotspot.id;

              return (
                <div
                  class={`canvas-hotspot ${isActive ? "active" : ""} ${
                    isSelected ? "selected" : ""
                  }`}
                  style={getHotspotStyle(hotspot.bounds)}
                  onClick={(e) => {
                    e.stopPropagation();
                    actions.selectHotspot(hotspot.id);
                  }}
                >
                  <span class="canvas-hotspot-label">{hotspot.id}</span>
                  <Show when={isSelected}>
                    <div
                      class="resize-handle nw"
                      onMouseDown={(e) => handleResizeStart(e, hotspot.id, "nw")}
                    />
                    <div
                      class="resize-handle ne"
                      onMouseDown={(e) => handleResizeStart(e, hotspot.id, "ne")}
                    />
                    <div
                      class="resize-handle sw"
                      onMouseDown={(e) => handleResizeStart(e, hotspot.id, "sw")}
                    />
                    <div
                      class="resize-handle se"
                      onMouseDown={(e) => handleResizeStart(e, hotspot.id, "se")}
                    />
                  </Show>
                </div>
              );
            }}
          </For>
        </Show>

        {/* Drag preview */}
        <Show when={dragState()?.type === "create"}>
          <div class="canvas-hotspot preview" style={getDragPreviewStyle()!} />
        </Show>
      </div>
    </div>
  );
};
