import { type Component, For } from "solid-js";
import { projectStore } from "../stores/project.js";

/**
 * ScriptList - Displays list of scripts in sidebar
 */
export const ScriptList: Component = () => {
  const { state, actions } = projectStore;

  const handleAddScript = () => {
    const scriptNum = state.project.scripts.length + 1;
    actions.addScript({
      name: `Script ${scriptNum}`,
      source: `// Script ${scriptNum}\n// Handle interactions here\n\nfunction onHotspotClick(event) {\n  // Your code here\n}\n`,
    });
  };

  return (
    <div class="script-list">
      <div class="script-list-header">
        <h4>Scripts</h4>
        <button
          class="script-add-button"
          onClick={handleAddScript}
          title="Add new script"
        >
          +
        </button>
      </div>

      <div class="script-list-items">
        <For each={state.project.scripts}>
          {(script) => (
            <div
              class={`script-list-item ${state.selectedScriptId === script.id ? "selected" : ""}`}
              onClick={() => actions.selectScript(script.id)}
            >
              <span class="script-icon">&#x1F4DC;</span>
              <span class="script-name">{script.name}</span>
            </div>
          )}
        </For>

        {state.project.scripts.length === 0 && (
          <div class="script-list-empty">
            No scripts yet. Click + to add one.
          </div>
        )}
      </div>
    </div>
  );
};
