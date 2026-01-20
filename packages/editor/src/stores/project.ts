import { createRoot } from "solid-js";
import { createStore, produce } from "solid-js/store";
import type {
  Project,
  HotspotDefinition,
  TimelineMarker,
  EditorTool,
  EditorViewState,
} from "@gpac-interactive/shared";

/** Script definition for the editor */
export interface ScriptDefinition {
  id: string;
  name: string;
  source: string;
}

/** Generate a UUID */
function uuid(): string {
  return crypto.randomUUID();
}

/** Create a new empty project */
function createEmptyProject(): Project {
  const now = new Date().toISOString();
  return {
    id: uuid(),
    name: "Untitled Project",
    sceneSource: "",
    sourceFormat: "bt",
    hotspots: [],
    markers: [],
    scripts: [],
    createdAt: now,
    updatedAt: now,
  };
}

/** Project store state */
export interface ProjectState {
  project: Project;
  selectedHotspotId: string | null;
  selectedMarkerId: string | null;
  selectedScriptId: string | null;
  currentTime: number;
  isPlaying: boolean;
  tool: EditorTool;
  viewState: EditorViewState;
  isDirty: boolean;
  isSaving: boolean;
  compileStatus: "idle" | "compiling" | "success" | "error";
  compileError: string | null;
}

/** Create the project store */
function createProjectStore() {
  const [state, setState] = createStore<ProjectState>({
    project: createEmptyProject(),
    selectedHotspotId: null,
    selectedMarkerId: null,
    selectedScriptId: null,
    currentTime: 0,
    isPlaying: false,
    tool: "select",
    viewState: {
      zoom: 1,
      panX: 0,
      panY: 0,
      showGrid: false,
      showHotspots: true,
      showMarkers: true,
    },
    isDirty: false,
    isSaving: false,
    compileStatus: "idle",
    compileError: null,
  });

  const actions = {
    /** Create a new project */
    newProject() {
      setState({
        project: createEmptyProject(),
        selectedHotspotId: null,
        selectedMarkerId: null,
        selectedScriptId: null,
        currentTime: 0,
        isDirty: false,
        compileStatus: "idle",
        compileError: null,
      });
    },

    /** Load a project */
    loadProject(project: Project) {
      setState({
        project,
        selectedHotspotId: null,
        selectedMarkerId: null,
        selectedScriptId: null,
        currentTime: 0,
        isDirty: false,
        compileStatus: "idle",
        compileError: null,
      });
    },

    /** Update project name */
    setProjectName(name: string) {
      setState(
        produce((s) => {
          s.project.name = name;
          s.project.updatedAt = new Date().toISOString();
          s.isDirty = true;
        })
      );
    },

    /** Set video URL */
    setVideoUrl(url: string) {
      setState(
        produce((s) => {
          s.project.videoUrl = url;
          s.project.updatedAt = new Date().toISOString();
          s.isDirty = true;
        })
      );
    },

    /** Set video duration */
    setVideoDuration(duration: number) {
      setState(
        produce((s) => {
          s.project.videoDuration = duration;
          s.project.updatedAt = new Date().toISOString();
        })
      );
    },

    /** Update scene source */
    setSceneSource(source: string) {
      setState(
        produce((s) => {
          s.project.sceneSource = source;
          s.project.updatedAt = new Date().toISOString();
          s.isDirty = true;
        })
      );
    },

    /** Add a hotspot */
    addHotspot(hotspot: Omit<HotspotDefinition, "id">) {
      const newHotspot: HotspotDefinition = {
        ...hotspot,
        id: uuid(),
      };

      setState(
        produce((s) => {
          s.project.hotspots.push(newHotspot);
          s.project.updatedAt = new Date().toISOString();
          s.selectedHotspotId = newHotspot.id;
          s.isDirty = true;
        })
      );

      return newHotspot.id;
    },

    /** Update a hotspot */
    updateHotspot(id: string, updates: Partial<HotspotDefinition>) {
      setState(
        produce((s) => {
          const index = s.project.hotspots.findIndex((h) => h.id === id);
          if (index !== -1) {
            Object.assign(s.project.hotspots[index], updates);
            s.project.updatedAt = new Date().toISOString();
            s.isDirty = true;
          }
        })
      );
    },

    /** Remove a hotspot */
    removeHotspot(id: string) {
      setState(
        produce((s) => {
          s.project.hotspots = s.project.hotspots.filter((h) => h.id !== id);
          if (s.selectedHotspotId === id) {
            s.selectedHotspotId = null;
          }
          s.project.updatedAt = new Date().toISOString();
          s.isDirty = true;
        })
      );
    },

    /** Select a hotspot */
    selectHotspot(id: string | null) {
      setState("selectedHotspotId", id);
    },

    /** Add a marker */
    addMarker(marker: Omit<TimelineMarker, "id">) {
      const newMarker: TimelineMarker = {
        ...marker,
        id: uuid(),
      };

      setState(
        produce((s) => {
          s.project.markers.push(newMarker);
          s.project.updatedAt = new Date().toISOString();
          s.selectedMarkerId = newMarker.id;
          s.isDirty = true;
        })
      );

      return newMarker.id;
    },

    /** Update a marker */
    updateMarker(id: string, updates: Partial<TimelineMarker>) {
      setState(
        produce((s) => {
          const index = s.project.markers.findIndex((m) => m.id === id);
          if (index !== -1) {
            Object.assign(s.project.markers[index], updates);
            s.project.updatedAt = new Date().toISOString();
            s.isDirty = true;
          }
        })
      );
    },

    /** Remove a marker */
    removeMarker(id: string) {
      setState(
        produce((s) => {
          s.project.markers = s.project.markers.filter((m) => m.id !== id);
          if (s.selectedMarkerId === id) {
            s.selectedMarkerId = null;
          }
          s.project.updatedAt = new Date().toISOString();
          s.isDirty = true;
        })
      );
    },

    /** Select a marker */
    selectMarker(id: string | null) {
      setState("selectedMarkerId", id);
    },

    /** Set current time */
    setCurrentTime(time: number) {
      setState("currentTime", time);
    },

    /** Set playing state */
    setIsPlaying(playing: boolean) {
      setState("isPlaying", playing);
    },

    /** Set current tool */
    setTool(tool: EditorTool) {
      setState("tool", tool);
    },

    /** Update view state */
    setViewState(updates: Partial<EditorViewState>) {
      setState("viewState", (prev) => ({ ...prev, ...updates }));
    },

    /** Set zoom level */
    setZoom(zoom: number) {
      setState("viewState", "zoom", Math.max(0.1, Math.min(5, zoom)));
    },

    /** Set pan position */
    setPan(x: number, y: number) {
      setState("viewState", (prev) => ({ ...prev, panX: x, panY: y }));
    },

    /** Toggle grid visibility */
    toggleGrid() {
      setState("viewState", "showGrid", (v) => !v);
    },

    /** Toggle hotspots visibility */
    toggleHotspots() {
      setState("viewState", "showHotspots", (v) => !v);
    },

    /** Toggle markers visibility */
    toggleMarkers() {
      setState("viewState", "showMarkers", (v) => !v);
    },

    /** Set compile status */
    setCompileStatus(status: ProjectState["compileStatus"], error?: string) {
      setState({
        compileStatus: status,
        compileError: error ?? null,
      });
    },

    /** Mark as saved */
    markSaved() {
      setState("isDirty", false);
    },

    // =========================================================================
    // Script Actions
    // =========================================================================

    /** Add a script */
    addScript(script: Omit<ScriptDefinition, "id">) {
      const newScript: ScriptDefinition = {
        ...script,
        id: uuid(),
      };

      setState(
        produce((s) => {
          s.project.scripts.push(newScript);
          s.project.updatedAt = new Date().toISOString();
          s.selectedScriptId = newScript.id;
          s.isDirty = true;
        })
      );

      return newScript.id;
    },

    /** Update a script */
    updateScript(id: string, updates: Partial<ScriptDefinition>) {
      setState(
        produce((s) => {
          const index = s.project.scripts.findIndex((sc) => sc.id === id);
          if (index !== -1) {
            Object.assign(s.project.scripts[index], updates);
            s.project.updatedAt = new Date().toISOString();
            s.isDirty = true;
          }
        })
      );
    },

    /** Remove a script */
    removeScript(id: string) {
      setState(
        produce((s) => {
          s.project.scripts = s.project.scripts.filter((sc) => sc.id !== id);
          if (s.selectedScriptId === id) {
            s.selectedScriptId = null;
          }
          s.project.updatedAt = new Date().toISOString();
          s.isDirty = true;
        })
      );
    },

    /** Select a script */
    selectScript(id: string | null) {
      setState("selectedScriptId", id);
    },
  };

  return { state, actions };
}

// Create singleton store
export const projectStore = createRoot(createProjectStore);
