import { type Component } from "solid-js";
import type { EditorTool } from "@gpac-interactive/shared";
import { projectStore } from "../stores/project.js";

const tools: { id: EditorTool; label: string; icon: string }[] = [
  { id: "select", label: "Select", icon: "cursor" },
  { id: "pan", label: "Pan", icon: "hand" },
  { id: "hotspot-rect", label: "Rectangle Hotspot", icon: "square" },
  { id: "hotspot-circle", label: "Circle Hotspot", icon: "circle" },
  { id: "marker", label: "Add Marker", icon: "flag" },
];

export const Toolbar: Component = () => {
  const { state, actions } = projectStore;

  return (
    <div class="toolbar">
      <div class="toolbar-group">
        {tools.map((tool) => (
          <button
            class={`toolbar-button ${state.tool === tool.id ? "active" : ""}`}
            onClick={() => actions.setTool(tool.id)}
            title={tool.label}
          >
            <span class={`icon icon-${tool.icon}`} />
          </button>
        ))}
      </div>

      <div class="toolbar-separator" />

      <div class="toolbar-group">
        <button
          class={`toolbar-button ${state.viewState.showGrid ? "active" : ""}`}
          onClick={() => actions.toggleGrid()}
          title="Toggle Grid"
        >
          <span class="icon icon-grid" />
        </button>
        <button
          class={`toolbar-button ${state.viewState.showHotspots ? "active" : ""}`}
          onClick={() => actions.toggleHotspots()}
          title="Toggle Hotspots"
        >
          <span class="icon icon-hotspot" />
        </button>
        <button
          class={`toolbar-button ${state.viewState.showMarkers ? "active" : ""}`}
          onClick={() => actions.toggleMarkers()}
          title="Toggle Markers"
        >
          <span class="icon icon-marker" />
        </button>
      </div>

      <div class="toolbar-separator" />

      <div class="toolbar-group">
        <button
          class="toolbar-button"
          onClick={() => actions.setZoom(state.viewState.zoom * 1.2)}
          title="Zoom In"
        >
          <span class="icon icon-zoom-in" />
        </button>
        <span class="zoom-level">{Math.round(state.viewState.zoom * 100)}%</span>
        <button
          class="toolbar-button"
          onClick={() => actions.setZoom(state.viewState.zoom / 1.2)}
          title="Zoom Out"
        >
          <span class="icon icon-zoom-out" />
        </button>
        <button
          class="toolbar-button"
          onClick={() => actions.setZoom(1)}
          title="Reset Zoom"
        >
          <span class="icon icon-fit" />
        </button>
      </div>
    </div>
  );
};
