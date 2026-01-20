import { type Component, Show } from "solid-js";
import { projectStore } from "../stores/project.js";
import type { CompileRequest } from "@gpac-interactive/shared";

/** API base URL */
const API_BASE = import.meta.env.VITE_API_BASE || "/api";

export const CompileButton: Component = () => {
  const { state, actions } = projectStore;

  const handleCompile = async () => {
    if (state.compileStatus === "compiling") return;

    actions.setCompileStatus("compiling");

    try {
      const request: CompileRequest = {
        videoId: state.project.id,
        sceneSource: state.project.sceneSource,
        sourceFormat: state.project.sourceFormat,
        hotspots: state.project.hotspots,
        markers: state.project.markers,
      };

      const response = await fetch(`${API_BASE}/compile`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
      });

      const result = await response.json();

      if (result.success) {
        actions.setCompileStatus("success");
        // Show download link or open in new tab
        if (result.outputUrl) {
          window.open(result.outputUrl, "_blank");
        }
      } else {
        const errorMsg = result.errors?.[0]?.message || "Compilation failed";
        actions.setCompileStatus("error", errorMsg);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Network error";
      actions.setCompileStatus("error", message);
    }
  };

  const handleDownload = () => {
    // Download compiled MP4
    const link = document.createElement("a");
    link.href = `${API_BASE}/output/${state.project.id}.mp4`;
    link.download = `${state.project.name}.mp4`;
    link.click();
  };

  return (
    <div class="compile-section">
      <button
        class={`compile-button ${state.compileStatus}`}
        onClick={handleCompile}
        disabled={state.compileStatus === "compiling" || !state.project.sceneSource}
      >
        <Show when={state.compileStatus === "compiling"} fallback="Compile">
          Compiling...
        </Show>
      </button>

      <Show when={state.compileStatus === "success"}>
        <button class="download-button" onClick={handleDownload}>
          Download MP4
        </button>
      </Show>

      <Show when={state.compileStatus === "error"}>
        <div class="compile-error">
          <span class="error-icon">!</span>
          <span class="error-message">{state.compileError}</span>
        </div>
      </Show>
    </div>
  );
};
