import { type Component, Show, createMemo, createSignal } from "solid-js";
import { projectStore } from "../stores/project.js";
import type { HotspotType } from "@gpac-interactive/shared";

// Track blob URLs to revoke them when no longer needed
let currentBlobUrl: string | null = null;

export const PropertiesPanel: Component = () => {
  const { state, actions } = projectStore;
  const [uploadError, setUploadError] = createSignal<string | null>(null);

  const selectedHotspot = createMemo(() =>
    state.project.hotspots.find((h) => h.id === state.selectedHotspotId)
  );

  const selectedMarker = createMemo(() =>
    state.project.markers.find((m) => m.id === state.selectedMarkerId)
  );

  // Handle video file upload
  const handleFileUpload = async (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith("video/")) {
      setUploadError("Please select a video file");
      return;
    }

    // Revoke previous blob URL if it exists
    if (currentBlobUrl) {
      URL.revokeObjectURL(currentBlobUrl);
    }

    // Create blob URL for the file
    const blobUrl = URL.createObjectURL(file);
    currentBlobUrl = blobUrl;
    setUploadError(null);

    // Set the video URL
    actions.setVideoUrl(blobUrl);

    // Try to get video duration using the same blob URL
    // Note: We don't revoke this URL since it's used by the video player
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      if (video.duration && isFinite(video.duration)) {
        actions.setVideoDuration(video.duration);
      }
      // Don't revoke blobUrl here - it's needed by the Canvas video player
    };
    video.src = blobUrl;
  };

  return (
    <div class="properties-panel">
      <h3>Properties</h3>

      {/* Hotspot properties */}
      <Show when={selectedHotspot()}>
        {(hotspot) => (
          <div class="properties-section">
            <h4>Hotspot</h4>

            <div class="property-row">
              <label>ID</label>
              <span class="property-value">{hotspot().id}</span>
            </div>

            <div class="property-row">
              <label>Type</label>
              <select
                value={hotspot().type}
                onChange={(e) =>
                  actions.updateHotspot(hotspot().id, {
                    type: e.currentTarget.value as HotspotType,
                  })
                }
              >
                <option value="button">Button</option>
                <option value="link">Link</option>
                <option value="product">Product</option>
                <option value="custom">Custom</option>
              </select>
            </div>

            <div class="property-group">
              <h5>Bounds</h5>
              <div class="property-row">
                <label>X</label>
                <input
                  type="number"
                  value={Math.round(hotspot().bounds.x)}
                  onChange={(e) =>
                    actions.updateHotspot(hotspot().id, {
                      bounds: { ...hotspot().bounds, x: Number(e.currentTarget.value) },
                    })
                  }
                />
              </div>
              <div class="property-row">
                <label>Y</label>
                <input
                  type="number"
                  value={Math.round(hotspot().bounds.y)}
                  onChange={(e) =>
                    actions.updateHotspot(hotspot().id, {
                      bounds: { ...hotspot().bounds, y: Number(e.currentTarget.value) },
                    })
                  }
                />
              </div>
              <div class="property-row">
                <label>Width</label>
                <input
                  type="number"
                  value={Math.round(hotspot().bounds.width)}
                  onChange={(e) =>
                    actions.updateHotspot(hotspot().id, {
                      bounds: { ...hotspot().bounds, width: Number(e.currentTarget.value) },
                    })
                  }
                />
              </div>
              <div class="property-row">
                <label>Height</label>
                <input
                  type="number"
                  value={Math.round(hotspot().bounds.height)}
                  onChange={(e) =>
                    actions.updateHotspot(hotspot().id, {
                      bounds: { ...hotspot().bounds, height: Number(e.currentTarget.value) },
                    })
                  }
                />
              </div>
            </div>

            <div class="property-group">
              <h5>Time Range</h5>
              <div class="property-row">
                <label>Start</label>
                <input
                  type="number"
                  step="0.1"
                  value={hotspot().activeTimeRange.start.toFixed(2)}
                  onChange={(e) =>
                    actions.updateHotspot(hotspot().id, {
                      activeTimeRange: {
                        ...hotspot().activeTimeRange,
                        start: Number(e.currentTarget.value),
                      },
                    })
                  }
                />
              </div>
              <div class="property-row">
                <label>End</label>
                <input
                  type="number"
                  step="0.1"
                  value={hotspot().activeTimeRange.end.toFixed(2)}
                  onChange={(e) =>
                    actions.updateHotspot(hotspot().id, {
                      activeTimeRange: {
                        ...hotspot().activeTimeRange,
                        end: Number(e.currentTarget.value),
                      },
                    })
                  }
                />
              </div>
            </div>

            <button
              class="danger-button"
              onClick={() => actions.removeHotspot(hotspot().id)}
            >
              Delete Hotspot
            </button>
          </div>
        )}
      </Show>

      {/* Marker properties */}
      <Show when={selectedMarker()}>
        {(marker) => (
          <div class="properties-section">
            <h4>Marker</h4>

            <div class="property-row">
              <label>Label</label>
              <input
                type="text"
                value={marker().label || ""}
                onChange={(e) =>
                  actions.updateMarker(marker().id, {
                    label: e.currentTarget.value,
                  })
                }
              />
            </div>

            <div class="property-row">
              <label>Time</label>
              <input
                type="number"
                step="0.1"
                value={marker().timestamp.toFixed(2)}
                onChange={(e) =>
                  actions.updateMarker(marker().id, {
                    timestamp: Number(e.currentTarget.value),
                  })
                }
              />
            </div>

            <button
              class="danger-button"
              onClick={() => actions.removeMarker(marker().id)}
            >
              Delete Marker
            </button>
          </div>
        )}
      </Show>

      {/* No selection */}
      <Show when={!selectedHotspot() && !selectedMarker()}>
        <div class="properties-empty">
          <p>Select a hotspot or marker to view its properties</p>
        </div>
      </Show>

      {/* Project properties (always visible) */}
      <div class="properties-section">
        <h4>Project</h4>
        <div class="property-row">
          <label>Name</label>
          <input
            type="text"
            value={state.project.name}
            onChange={(e) => actions.setProjectName(e.currentTarget.value)}
          />
        </div>
        <div class="property-row">
          <label>Video</label>
          <div class="video-input-group">
            <input
              type="file"
              accept="video/*"
              onChange={handleFileUpload}
              class="file-input"
            />
            <span class="or-divider">or</span>
            <input
              type="text"
              value={state.project.videoUrl || ""}
              onChange={(e) => actions.setVideoUrl(e.currentTarget.value)}
              placeholder="Enter video URL..."
              class="url-input"
            />
          </div>
          <Show when={uploadError()}>
            <span class="error-text">{uploadError()}</span>
          </Show>
        </div>
        <div class="property-row">
          <label>Hotspots</label>
          <span class="property-value">{state.project.hotspots.length}</span>
        </div>
        <div class="property-row">
          <label>Markers</label>
          <span class="property-value">{state.project.markers.length}</span>
        </div>
      </div>
    </div>
  );
};
