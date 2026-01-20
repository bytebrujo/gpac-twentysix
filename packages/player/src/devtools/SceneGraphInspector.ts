/**
 * Scene Graph Inspector for BIFS Devtools
 *
 * Provides real-time inspection of the BIFS scene graph:
 * - Tree view of all nodes
 * - Property inspection for selected nodes
 * - Node highlighting
 * - Performance statistics
 */

import type { GPACWasmModule } from "../wasm/types.js";
import type { Bounds } from "../core/types.js";
import { BIFSNodeTag } from "../renderer/Canvas2DRenderer.js";
import type {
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
import { FieldType as FT } from "./types.js";

/** Map of BIFS node tags to human-readable names */
const NODE_TAG_NAMES: Record<number, string> = {
  [BIFSNodeTag.OrderedGroup]: "OrderedGroup",
  [BIFSNodeTag.Layer2D]: "Layer2D",
  [BIFSNodeTag.Transform2D]: "Transform2D",
  [BIFSNodeTag.Shape]: "Shape",
  [BIFSNodeTag.Rectangle]: "Rectangle",
  [BIFSNodeTag.Circle]: "Circle",
  [BIFSNodeTag.Curve2D]: "Curve2D",
  [BIFSNodeTag.IndexedLineSet2D]: "IndexedLineSet2D",
  [BIFSNodeTag.IndexedFaceSet2D]: "IndexedFaceSet2D",
  [BIFSNodeTag.PointSet2D]: "PointSet2D",
  [BIFSNodeTag.Appearance]: "Appearance",
  [BIFSNodeTag.Material2D]: "Material2D",
  [BIFSNodeTag.Background2D]: "Background2D",
  [BIFSNodeTag.Text]: "Text",
  [BIFSNodeTag.FontStyle]: "FontStyle",
  [BIFSNodeTag.Coordinate2D]: "Coordinate2D",
  [BIFSNodeTag.TouchSensor]: "TouchSensor",
};

/** Map node tags to categories */
const NODE_TAG_CATEGORIES: Record<number, NodeCategory> = {
  [BIFSNodeTag.OrderedGroup]: "group",
  [BIFSNodeTag.Layer2D]: "group",
  [BIFSNodeTag.Transform2D]: "transform",
  [BIFSNodeTag.Shape]: "shape",
  [BIFSNodeTag.Rectangle]: "geometry",
  [BIFSNodeTag.Circle]: "geometry",
  [BIFSNodeTag.Curve2D]: "geometry",
  [BIFSNodeTag.IndexedLineSet2D]: "geometry",
  [BIFSNodeTag.IndexedFaceSet2D]: "geometry",
  [BIFSNodeTag.PointSet2D]: "geometry",
  [BIFSNodeTag.Appearance]: "appearance",
  [BIFSNodeTag.Material2D]: "appearance",
  [BIFSNodeTag.Background2D]: "background",
  [BIFSNodeTag.Text]: "text",
  [BIFSNodeTag.FontStyle]: "text",
  [BIFSNodeTag.Coordinate2D]: "geometry",
  [BIFSNodeTag.TouchSensor]: "sensor",
};

/** Default highlight style */
export const DEFAULT_HIGHLIGHT_STYLE: HighlightStyle = {
  fillColor: [0.31, 0.53, 0.97, 0.2],
  borderColor: [0.31, 0.53, 0.97],
  borderWidth: 2,
  showLabel: true,
  labelFontSize: 12,
};

/**
 * Scene Graph Inspector
 *
 * @example
 * ```typescript
 * const inspector = new SceneGraphInspector(wasmModule, {
 *   onSelectionChange: (selection) => {
 *     console.log('Selected:', selection.node?.typeName);
 *   },
 *   autoRefresh: true,
 * });
 *
 * // Build tree from scene graph
 * inspector.refresh(sceneGraphPtr, currentTime);
 *
 * // Select a node
 * inspector.selectNode(nodePtr);
 *
 * // Get current snapshot
 * const snapshot = inspector.getSnapshot();
 * ```
 */
export class SceneGraphInspector {
  private module: GPACWasmModule;
  private options: Required<SceneGraphInspectorOptions>;
  private root: InspectorNode | null = null;
  private nodeMap: Map<number, InspectorNode> = new Map();
  private selection: InspectorSelection = {
    node: null,
    path: [],
    locked: false,
  };
  private videoTime = 0;
  private refreshTimer: ReturnType<typeof setInterval> | null = null;
  private sceneGraphPtr: number = 0;

  constructor(module: GPACWasmModule, options: SceneGraphInspectorOptions = {}) {
    this.module = module;
    this.options = {
      onSelectionChange: options.onSelectionChange ?? (() => {}),
      onTreeUpdate: options.onTreeUpdate ?? (() => {}),
      autoRefresh: options.autoRefresh ?? false,
      refreshInterval: options.refreshInterval ?? 100,
      maxDepth: options.maxDepth ?? 50,
    };
  }

  /**
   * Start auto-refresh (if enabled)
   */
  startAutoRefresh(sceneGraphPtr: number): void {
    this.sceneGraphPtr = sceneGraphPtr;

    if (this.options.autoRefresh && !this.refreshTimer) {
      this.refreshTimer = setInterval(() => {
        if (this.sceneGraphPtr) {
          this.refresh(this.sceneGraphPtr, this.videoTime);
        }
      }, this.options.refreshInterval);
    }
  }

  /**
   * Stop auto-refresh
   */
  stopAutoRefresh(): void {
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer);
      this.refreshTimer = null;
    }
  }

  /**
   * Refresh the scene graph tree
   */
  refresh(sceneGraphPtr: number, videoTime: number = 0): InspectorSnapshot {
    this.sceneGraphPtr = sceneGraphPtr;
    this.videoTime = videoTime;
    this.nodeMap.clear();

    const rootPtr = this.module._gf_sg_get_root_node(sceneGraphPtr);

    if (rootPtr) {
      this.root = this.buildNodeTree(rootPtr, 0);
    } else {
      this.root = null;
    }

    // Update selection if node still exists
    if (this.selection.node) {
      const updatedNode = this.nodeMap.get(this.selection.node.ptr);
      if (updatedNode) {
        this.selection = {
          ...this.selection,
          node: updatedNode,
          path: this.getPathToNode(updatedNode),
        };
      } else {
        this.clearSelection();
      }
    }

    const snapshot = this.getSnapshot();
    this.options.onTreeUpdate(snapshot);
    return snapshot;
  }

  /**
   * Build node tree recursively
   */
  private buildNodeTree(nodePtr: number, depth: number): InspectorNode {
    if (depth > this.options.maxDepth) {
      return this.createPlaceholderNode(nodePtr, depth);
    }

    const tag = this.module._gf_node_get_tag(nodePtr);
    const id = this.module._gf_node_get_id(nodePtr);
    const namePtr = this.module._gf_node_get_name(nodePtr);
    const name = namePtr ? this.module.UTF8ToString(namePtr) : null;
    const fieldCount = this.module._gf_node_get_field_count(nodePtr);

    const typeName = NODE_TAG_NAMES[tag] ?? `Node_${tag}`;
    const category = NODE_TAG_CATEGORIES[tag] ?? "unknown";

    // Get fields
    const fields = this.extractFields(nodePtr, fieldCount);

    // Get children from fields
    const children: InspectorNode[] = [];
    for (const field of fields) {
      if (field.value.type === "node" && field.value.nodePtr) {
        children.push(this.buildNodeTree(field.value.nodePtr, depth + 1));
      } else if (field.value.type === "nodeArray") {
        for (const childRef of field.value.nodes) {
          children.push(this.buildNodeTree(childRef.ptr, depth + 1));
        }
      }
    }

    // Compute bounds for certain node types
    const bounds = this.computeBounds(nodePtr, tag, fields);

    const node: InspectorNode = {
      ptr: nodePtr,
      id,
      tag,
      typeName,
      category,
      name: name || null,
      bounds,
      children,
      fields: fields.filter(
        (f) => f.value.type !== "node" && f.value.type !== "nodeArray"
      ),
      depth,
      expanded: depth < 2, // Auto-expand first 2 levels
    };

    this.nodeMap.set(nodePtr, node);
    return node;
  }

  /**
   * Create a placeholder node for max depth
   */
  private createPlaceholderNode(nodePtr: number, depth: number): InspectorNode {
    return {
      ptr: nodePtr,
      id: 0,
      tag: 0,
      typeName: "...(max depth)",
      category: "unknown",
      name: null,
      bounds: null,
      children: [],
      fields: [],
      depth,
      expanded: false,
    };
  }

  /**
   * Extract fields from a node
   */
  private extractFields(nodePtr: number, fieldCount: number): InspectorField[] {
    const fields: InspectorField[] = [];

    // Allocate field info structure (matches GF_FieldInfo)
    // Size: fieldIndex(4) + fieldType(4) + name(ptr 4) + far_ptr(4) + ... = ~32 bytes
    const fieldInfoPtr = this.module._malloc(64);

    try {
      for (let i = 0; i < fieldCount; i++) {
        const err = this.module._gf_node_get_field(nodePtr, i, fieldInfoPtr);
        if (err !== 0) continue;

        // Read field info from memory
        const fieldIndex = this.module.HEAP32[fieldInfoPtr >> 2];
        const fieldType = this.module.HEAP32[(fieldInfoPtr >> 2) + 1];
        const namePtr = this.module.HEAP32[(fieldInfoPtr >> 2) + 2];
        const farPtr = this.module.HEAP32[(fieldInfoPtr >> 2) + 3];

        const name = namePtr ? this.module.UTF8ToString(namePtr) : `field_${i}`;
        const value = this.parseFieldValue(fieldType as FieldType, farPtr);

        fields.push({
          index: fieldIndex,
          name,
          fieldType: fieldType as FieldType,
          value,
          animatable: this.isAnimatableField(fieldType as FieldType),
        });
      }
    } finally {
      this.module._free(fieldInfoPtr);
    }

    return fields;
  }

  /**
   * Parse a field value from memory
   */
  private parseFieldValue(fieldType: FieldType, farPtr: number): InspectorFieldValue {
    if (!farPtr) {
      return { type: "unknown", raw: "null" };
    }

    try {
      switch (fieldType) {
        case FT.SFBool:
          return {
            type: "bool",
            value: this.module.getValue(farPtr, "i8") !== 0,
          };

        case FT.SFInt32:
          return {
            type: "int",
            value: this.module.getValue(farPtr, "i32"),
          };

        case FT.SFFloat:
        case FT.SFTime:
          return {
            type: "float",
            value: this.module.getValue(farPtr, "float"),
          };

        case FT.SFString:
        case FT.SFUrl: {
          const strPtr = this.module.getValue(farPtr, "i32");
          const str = strPtr ? this.module.UTF8ToString(strPtr) : "";
          return fieldType === FT.SFUrl
            ? { type: "url", value: str }
            : { type: "string", value: str };
        }

        case FT.SFVec2f:
          return {
            type: "vec2",
            value: [
              this.module.getValue(farPtr, "float"),
              this.module.getValue(farPtr + 4, "float"),
            ],
          };

        case FT.SFVec3f:
          return {
            type: "vec3",
            value: [
              this.module.getValue(farPtr, "float"),
              this.module.getValue(farPtr + 4, "float"),
              this.module.getValue(farPtr + 8, "float"),
            ],
          };

        case FT.SFVec4f:
          return {
            type: "vec4",
            value: [
              this.module.getValue(farPtr, "float"),
              this.module.getValue(farPtr + 4, "float"),
              this.module.getValue(farPtr + 8, "float"),
              this.module.getValue(farPtr + 12, "float"),
            ],
          };

        case FT.SFColor:
          return {
            type: "color",
            value: [
              this.module.getValue(farPtr, "float"),
              this.module.getValue(farPtr + 4, "float"),
              this.module.getValue(farPtr + 8, "float"),
            ],
          };

        case FT.SFRotation:
          return {
            type: "rotation",
            value: [
              this.module.getValue(farPtr, "float"),
              this.module.getValue(farPtr + 4, "float"),
              this.module.getValue(farPtr + 8, "float"),
              this.module.getValue(farPtr + 12, "float"),
            ],
          };

        case FT.SFNode: {
          const nodePtr = this.module.getValue(farPtr, "i32");
          if (nodePtr) {
            const tag = this.module._gf_node_get_tag(nodePtr);
            return {
              type: "node",
              nodePtr,
              typeName: NODE_TAG_NAMES[tag] ?? `Node_${tag}`,
            };
          }
          return { type: "unknown", raw: "null" };
        }

        case FT.MFNode: {
          // Multi-field node array
          const count = this.module.getValue(farPtr, "i32");
          const arrayPtr = this.module.getValue(farPtr + 4, "i32");
          const nodes: Array<{ ptr: number; typeName: string }> = [];

          for (let i = 0; i < count && i < 100; i++) {
            const childPtr = this.module.getValue(arrayPtr + i * 4, "i32");
            if (childPtr) {
              const tag = this.module._gf_node_get_tag(childPtr);
              nodes.push({
                ptr: childPtr,
                typeName: NODE_TAG_NAMES[tag] ?? `Node_${tag}`,
              });
            }
          }

          return { type: "nodeArray", nodes };
        }

        case FT.MFFloat:
        case FT.MFInt32: {
          const count = this.module.getValue(farPtr, "i32");
          const arrayPtr = this.module.getValue(farPtr + 4, "i32");
          const values: number[] = [];
          const valType = fieldType === FT.MFFloat ? "float" : "i32";

          for (let i = 0; i < count && i < 100; i++) {
            values.push(this.module.getValue(arrayPtr + i * 4, valType));
          }

          return { type: "array", values };
        }

        default:
          return { type: "unknown", raw: `type=${fieldType}` };
      }
    } catch {
      return { type: "unknown", raw: "error" };
    }
  }

  /**
   * Check if a field type is animatable
   */
  private isAnimatableField(fieldType: FieldType): boolean {
    return [
      FT.SFFloat,
      FT.SFVec2f,
      FT.SFVec3f,
      FT.SFColor,
      FT.SFRotation,
      FT.SFInt32,
    ].includes(fieldType);
  }

  /**
   * Compute bounds for a node (if applicable)
   */
  private computeBounds(
    _nodePtr: number,
    tag: number,
    fields: InspectorField[]
  ): Bounds | null {
    // Compute bounds based on node type
    switch (tag) {
      case BIFSNodeTag.Rectangle: {
        const sizeField = fields.find((f) => f.name === "size");
        if (sizeField?.value.type === "vec2") {
          const [w, h] = sizeField.value.value;
          return { x: -w / 2, y: -h / 2, width: w, height: h };
        }
        break;
      }

      case BIFSNodeTag.Circle: {
        const radiusField = fields.find((f) => f.name === "radius");
        if (radiusField?.value.type === "float") {
          const r = radiusField.value.value;
          return { x: -r, y: -r, width: r * 2, height: r * 2 };
        }
        break;
      }
    }

    return null;
  }

  /**
   * Select a node by pointer
   */
  selectNode(nodePtr: number): boolean {
    const node = this.nodeMap.get(nodePtr);
    if (!node) return false;

    this.selection = {
      node,
      path: this.getPathToNode(node),
      locked: this.selection.locked,
    };

    this.options.onSelectionChange(this.selection);
    return true;
  }

  /**
   * Select a node by path (indices from root)
   */
  selectByPath(path: number[]): boolean {
    let current = this.root;
    for (const index of path) {
      if (!current || index >= current.children.length) {
        return false;
      }
      current = current.children[index];
    }

    if (current) {
      this.selection = {
        node: current,
        path,
        locked: this.selection.locked,
      };
      this.options.onSelectionChange(this.selection);
      return true;
    }

    return false;
  }

  /**
   * Clear selection
   */
  clearSelection(): void {
    this.selection = {
      node: null,
      path: [],
      locked: false,
    };
    this.options.onSelectionChange(this.selection);
  }

  /**
   * Toggle selection lock
   */
  toggleSelectionLock(): void {
    this.selection = {
      ...this.selection,
      locked: !this.selection.locked,
    };
  }

  /**
   * Expand a node in the tree
   */
  expandNode(nodePtr: number): void {
    const node = this.nodeMap.get(nodePtr);
    if (node) {
      node.expanded = true;
    }
  }

  /**
   * Collapse a node in the tree
   */
  collapseNode(nodePtr: number): void {
    const node = this.nodeMap.get(nodePtr);
    if (node) {
      node.expanded = false;
    }
  }

  /**
   * Expand all nodes to a certain depth
   */
  expandToDepth(depth: number): void {
    const expandRecursive = (node: InspectorNode) => {
      node.expanded = node.depth < depth;
      for (const child of node.children) {
        expandRecursive(child);
      }
    };

    if (this.root) {
      expandRecursive(this.root);
    }
  }

  /**
   * Collapse all nodes
   */
  collapseAll(): void {
    const collapseRecursive = (node: InspectorNode) => {
      node.expanded = false;
      for (const child of node.children) {
        collapseRecursive(child);
      }
    };

    if (this.root) {
      collapseRecursive(this.root);
    }
  }

  /**
   * Get path from root to a node
   */
  private getPathToNode(target: InspectorNode): number[] {
    const path: number[] = [];

    const findPath = (node: InspectorNode, current: number[]): boolean => {
      if (node.ptr === target.ptr) {
        path.push(...current);
        return true;
      }

      for (let i = 0; i < node.children.length; i++) {
        if (findPath(node.children[i], [...current, i])) {
          return true;
        }
      }

      return false;
    };

    if (this.root) {
      findPath(this.root, []);
    }

    return path;
  }

  /**
   * Find node by name
   */
  findNodeByName(name: string): InspectorNode | null {
    for (const node of this.nodeMap.values()) {
      if (node.name === name) {
        return node;
      }
    }
    return null;
  }

  /**
   * Find nodes by type
   */
  findNodesByType(typeName: string): InspectorNode[] {
    const results: InspectorNode[] = [];
    for (const node of this.nodeMap.values()) {
      if (node.typeName === typeName) {
        results.push(node);
      }
    }
    return results;
  }

  /**
   * Find nodes by category
   */
  findNodesByCategory(category: NodeCategory): InspectorNode[] {
    const results: InspectorNode[] = [];
    for (const node of this.nodeMap.values()) {
      if (node.category === category) {
        results.push(node);
      }
    }
    return results;
  }

  /**
   * Get current snapshot
   */
  getSnapshot(): InspectorSnapshot {
    return {
      root: this.root,
      nodeCount: this.nodeMap.size,
      selection: this.selection,
      timestamp: Date.now(),
      videoTime: this.videoTime,
    };
  }

  /**
   * Get selection
   */
  getSelection(): InspectorSelection {
    return this.selection;
  }

  /**
   * Get node by pointer
   */
  getNode(ptr: number): InspectorNode | null {
    return this.nodeMap.get(ptr) ?? null;
  }

  /**
   * Get all nodes as flat array
   */
  getAllNodes(): InspectorNode[] {
    return Array.from(this.nodeMap.values());
  }

  /**
   * Calculate statistics about the scene graph
   */
  getStatistics(): NodeStatistics {
    const stats: NodeStatistics = {
      byCategory: {
        group: 0,
        transform: 0,
        shape: 0,
        geometry: 0,
        appearance: 0,
        sensor: 0,
        media: 0,
        text: 0,
        background: 0,
        unknown: 0,
      },
      byTag: {},
      total: this.nodeMap.size,
      maxDepth: 0,
      withBounds: 0,
    };

    for (const node of this.nodeMap.values()) {
      stats.byCategory[node.category]++;
      stats.byTag[node.tag] = (stats.byTag[node.tag] ?? 0) + 1;
      stats.maxDepth = Math.max(stats.maxDepth, node.depth);
      if (node.bounds) {
        stats.withBounds++;
      }
    }

    return stats;
  }

  /**
   * Export tree as JSON (for debugging/logging)
   */
  exportAsJSON(): string {
    const simplifyNode = (node: InspectorNode): object => ({
      type: node.typeName,
      name: node.name,
      id: node.id,
      bounds: node.bounds,
      fields: node.fields.map((f) => ({
        name: f.name,
        value: f.value,
      })),
      children: node.children.map(simplifyNode),
    });

    return JSON.stringify(
      this.root ? simplifyNode(this.root) : null,
      null,
      2
    );
  }

  /**
   * Dispose of inspector resources
   */
  dispose(): void {
    this.stopAutoRefresh();
    this.nodeMap.clear();
    this.root = null;
    this.selection = { node: null, path: [], locked: false };
  }
}
