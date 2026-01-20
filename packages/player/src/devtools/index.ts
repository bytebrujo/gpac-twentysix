/**
 * Devtools module for BIFS Scene Graph Inspector
 *
 * Provides debugging and inspection capabilities:
 * - Scene graph tree visualization
 * - Node property inspection
 * - Visual node highlighting
 * - Performance statistics
 */

export { SceneGraphInspector, DEFAULT_HIGHLIGHT_STYLE } from "./SceneGraphInspector.js";
export { InspectorOverlay } from "./InspectorOverlay.js";
export type { InspectorOverlayOptions } from "./InspectorOverlay.js";
export type {
  InspectorNode,
  InspectorField,
  InspectorFieldValue,
  InspectorSelection,
  InspectorSnapshot,
  SceneGraphInspectorOptions,
  NodeCategory,
  NodeStatistics,
  FieldType,
  HighlightStyle,
} from "./types.js";
export { FieldType as InspectorFieldType } from "./types.js";
