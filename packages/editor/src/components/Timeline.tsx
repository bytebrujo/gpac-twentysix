import { type Component, For, Show, createMemo } from "solid-js";
import { projectStore } from "../stores/project.js";

/** Format time as MM:SS.mmm */
function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, "0")}:${secs.toFixed(2).padStart(5, "0")}`;
}

export const Timeline: Component = () => {
  const { state, actions } = projectStore;

  const duration = createMemo(() => state.project.videoDuration || 60);
  const progress = createMemo(() => (state.currentTime / duration()) * 100);

  // Get markers sorted by timestamp
  const sortedMarkers = createMemo(() =>
    [...state.project.markers].sort((a, b) => a.timestamp - b.timestamp)
  );

  // Get hotspots active at current time
  const activeHotspots = createMemo(() =>
    state.project.hotspots.filter(
      (h) =>
        state.currentTime >= h.activeTimeRange.start &&
        state.currentTime <= h.activeTimeRange.end
    )
  );

  const handleTimelineClick = (e: MouseEvent) => {
    const target = e.currentTarget as HTMLElement;
    const rect = target.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const newTime = (x / rect.width) * duration();
    actions.setCurrentTime(Math.max(0, Math.min(duration(), newTime)));
  };

  const handleMarkerDrag = (markerId: string, e: MouseEvent) => {
    e.stopPropagation();
    const timeline = document.querySelector(".timeline-track") as HTMLElement;
    if (!timeline) return;

    const rect = timeline.getBoundingClientRect();

    const onMove = (moveEvent: MouseEvent) => {
      const x = moveEvent.clientX - rect.left;
      const newTime = Math.max(0, Math.min(duration(), (x / rect.width) * duration()));
      actions.updateMarker(markerId, { timestamp: newTime });
    };

    const onUp = () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    };

    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  };

  return (
    <div class="timeline">
      <div class="timeline-controls">
        <button
          class="timeline-button"
          onClick={() => actions.setIsPlaying(!state.isPlaying)}
        >
          {state.isPlaying ? "Pause" : "Play"}
        </button>
        <span class="timeline-time">
          {formatTime(state.currentTime)} / {formatTime(duration())}
        </span>
      </div>

      <div class="timeline-track" onClick={handleTimelineClick}>
        {/* Progress bar */}
        <div class="timeline-progress" style={{ width: `${progress()}%` }} />

        {/* Playhead */}
        <div class="timeline-playhead" style={{ left: `${progress()}%` }} />

        {/* Hotspot time ranges */}
        <Show when={state.viewState.showHotspots}>
          <For each={state.project.hotspots}>
            {(hotspot) => {
              const left = (hotspot.activeTimeRange.start / duration()) * 100;
              const width =
                ((hotspot.activeTimeRange.end - hotspot.activeTimeRange.start) /
                  duration()) *
                100;
              return (
                <div
                  class={`timeline-hotspot ${
                    state.selectedHotspotId === hotspot.id ? "selected" : ""
                  }`}
                  style={{
                    left: `${left}%`,
                    width: `${width}%`,
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    actions.selectHotspot(hotspot.id);
                  }}
                  title={hotspot.id}
                />
              );
            }}
          </For>
        </Show>

        {/* Markers */}
        <Show when={state.viewState.showMarkers}>
          <For each={sortedMarkers()}>
            {(marker) => {
              const position = (marker.timestamp / duration()) * 100;
              return (
                <div
                  class={`timeline-marker ${
                    state.selectedMarkerId === marker.id ? "selected" : ""
                  }`}
                  style={{ left: `${position}%` }}
                  onClick={(e) => {
                    e.stopPropagation();
                    actions.selectMarker(marker.id);
                    actions.setCurrentTime(marker.timestamp);
                  }}
                  onMouseDown={(e) => handleMarkerDrag(marker.id, e)}
                  title={marker.label || `Marker at ${formatTime(marker.timestamp)}`}
                />
              );
            }}
          </For>
        </Show>
      </div>

      {/* Active hotspots indicator */}
      <Show when={activeHotspots().length > 0}>
        <div class="timeline-active-hotspots">
          Active: {activeHotspots().map((h) => h.id).join(", ")}
        </div>
      </Show>
    </div>
  );
};
