import { type Component, createSignal } from "solid-js";
import { Toolbar, Timeline, Canvas, PropertiesPanel, CompileButton, ScriptEditor } from "./components/index.js";

type SidebarTab = "properties" | "scripts";

export const App: Component = () => {
  const [activeTab, setActiveTab] = createSignal<SidebarTab>("properties");

  return (
    <div class="app">
      <header class="app-header">
        <h1>GPAC Interactive Editor</h1>
        <CompileButton />
      </header>

      <Toolbar />

      <main class="app-main">
        <div class="app-canvas-area">
          <Canvas />
        </div>
        <aside class="app-sidebar">
          <div class="sidebar-tabs">
            <button
              class={`sidebar-tab ${activeTab() === "properties" ? "active" : ""}`}
              onClick={() => setActiveTab("properties")}
            >
              Properties
            </button>
            <button
              class={`sidebar-tab ${activeTab() === "scripts" ? "active" : ""}`}
              onClick={() => setActiveTab("scripts")}
            >
              Scripts
            </button>
          </div>
          <div class="sidebar-content">
            {activeTab() === "properties" ? <PropertiesPanel /> : <ScriptEditor />}
          </div>
        </aside>
      </main>

      <footer class="app-footer">
        <Timeline />
      </footer>
    </div>
  );
};
