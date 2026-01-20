/**
 * Types for Scene Graph Inspector Devtools
 */

import type { Bounds } from "../core/types.js";

/** Node type categories for display */
export type NodeCategory =
  | "group"
  | "transform"
  | "shape"
  | "geometry"
  | "appearance"
  | "sensor"
  | "media"
  | "text"
  | "background"
  | "unknown";

/** Represents a node in the scene graph tree */
export interface InspectorNode {
  /** WASM pointer to the node */
  readonly ptr: number;
  /** Node ID (from BIFS) */
  readonly id: number;
  /** Node tag (type identifier) */
  readonly tag: number;
  /** Human-readable node type name */
  readonly typeName: string;
  /** Node category for UI grouping */
  readonly category: NodeCategory;
  /** Optional node name */
  readonly name: string | null;
  /** Computed bounding box (if available) */
  readonly bounds: Bounds | null;
  /** Child nodes */
  readonly children: InspectorNode[];
  /** Node fields/properties */
  readonly fields: InspectorField[];
  /** Depth in tree (0 = root) */
  readonly depth: number;
  /** Whether this node is expanded in UI */
  expanded: boolean;
}

/** Represents a field/property on a node */
export interface InspectorField {
  /** Field index */
  readonly index: number;
  /** Field name */
  readonly name: string;
  /** Field type (BIFS field type) */
  readonly fieldType: FieldType;
  /** Field value (parsed) */
  readonly value: InspectorFieldValue;
  /** Whether this field is animatable */
  readonly animatable: boolean;
}

/** BIFS field types */
export enum FieldType {
  SFBool = 0,
  SFFloat = 1,
  SFTime = 2,
  SFInt32 = 3,
  SFString = 4,
  SFVec2f = 5,
  SFVec3f = 6,
  SFRotation = 7,
  SFColor = 8,
  SFImage = 9,
  SFNode = 10,
  MFBool = 11,
  MFFloat = 12,
  MFTime = 13,
  MFInt32 = 14,
  MFString = 15,
  MFVec2f = 16,
  MFVec3f = 17,
  MFRotation = 18,
  MFColor = 19,
  MFNode = 20,
  SFVec4f = 21,
  MFVec4f = 22,
  SFUrl = 23,
  MFUrl = 24,
  Unknown = 255,
}

/** Possible field values */
export type InspectorFieldValue =
  | { type: "bool"; value: boolean }
  | { type: "int"; value: number }
  | { type: "float"; value: number }
  | { type: "string"; value: string }
  | { type: "vec2"; value: [number, number] }
  | { type: "vec3"; value: [number, number, number] }
  | { type: "vec4"; value: [number, number, number, number] }
  | { type: "color"; value: [number, number, number] }
  | { type: "rotation"; value: [number, number, number, number] }
  | { type: "node"; nodePtr: number; typeName: string }
  | { type: "nodeArray"; nodes: Array<{ ptr: number; typeName: string }> }
  | { type: "array"; values: (number | string | boolean)[] }
  | { type: "url"; value: string }
  | { type: "unknown"; raw: string };

/** Inspector selection state */
export interface InspectorSelection {
  /** Selected node (null if none) */
  readonly node: InspectorNode | null;
  /** Path from root to selected node */
  readonly path: number[];
  /** Whether selection is locked (won't change on hover) */
  locked: boolean;
}

/** Inspector state snapshot */
export interface InspectorSnapshot {
  /** Root node of scene graph */
  readonly root: InspectorNode | null;
  /** Total node count */
  readonly nodeCount: number;
  /** Current selection */
  readonly selection: InspectorSelection;
  /** Timestamp of snapshot */
  readonly timestamp: number;
  /** Current video time */
  readonly videoTime: number;
}

/** Inspector options */
export interface SceneGraphInspectorOptions {
  /** Callback when selection changes */
  onSelectionChange?: (selection: InspectorSelection) => void;
  /** Callback when tree updates */
  onTreeUpdate?: (snapshot: InspectorSnapshot) => void;
  /** Whether to auto-refresh on each frame */
  autoRefresh?: boolean;
  /** Refresh interval in ms (default 100) */
  refreshInterval?: number;
  /** Maximum tree depth to traverse (default 50) */
  maxDepth?: number;
}

/** Highlight style for selected nodes */
export interface HighlightStyle {
  /** Fill color with alpha */
  fillColor: [number, number, number, number];
  /** Border color */
  borderColor: [number, number, number];
  /** Border width */
  borderWidth: number;
  /** Whether to show node label */
  showLabel: boolean;
  /** Label font size */
  labelFontSize: number;
}

/** Node statistics */
export interface NodeStatistics {
  /** Count by category */
  byCategory: Record<NodeCategory, number>;
  /** Count by tag */
  byTag: Record<number, number>;
  /** Total nodes */
  total: number;
  /** Max depth */
  maxDepth: number;
  /** Nodes with bounds */
  withBounds: number;
}
