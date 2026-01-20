/**
 * Inspector Overlay for Visual Debugging
 *
 * Renders visual overlays on the canvas to highlight:
 * - Selected nodes
 * - Hovered nodes
 * - Node bounds
 * - Node labels
 */

import type { Bounds } from "../core/types.js";
import type { InspectorNode, HighlightStyle } from "./types.js";
import { DEFAULT_HIGHLIGHT_STYLE } from "./SceneGraphInspector.js";

/** Overlay rendering options */
export interface InspectorOverlayOptions {
  /** Style for selected node highlight */
  selectionStyle?: Partial<HighlightStyle>;
  /** Style for hovered node highlight */
  hoverStyle?: Partial<HighlightStyle>;
  /** Whether to show all bounds (not just selected) */
  showAllBounds?: boolean;
  /** Opacity for non-selected bounds */
  allBoundsOpacity?: number;
  /** Show node type labels */
  showLabels?: boolean;
  /** Show coordinates in labels */
  showCoordinates?: boolean;
}

/**
 * Inspector Overlay for rendering debug visuals
 *
 * @example
 * ```typescript
 * const overlay = new InspectorOverlay(canvas, {
 *   showLabels: true,
 *   showAllBounds: false,
 * });
 *
 * // In render loop
 * overlay.render({
 *   selectedNode: inspector.getSelection().node,
 *   hoveredNode: hoveredNodeFromMouse,
 *   allNodes: inspector.getAllNodes(),
 *   transform: { translateX: width/2, translateY: height/2, scale: 1 },
 * });
 * ```
 */
export class InspectorOverlay {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private options: Required<InspectorOverlayOptions>;

  constructor(canvas: HTMLCanvasElement, options: InspectorOverlayOptions = {}) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Failed to get 2D context for overlay");
    }
    this.ctx = ctx;

    this.options = {
      selectionStyle: {
        ...DEFAULT_HIGHLIGHT_STYLE,
        ...options.selectionStyle,
      },
      hoverStyle: {
        fillColor: [0.97, 0.73, 0.31, 0.15],
        borderColor: [0.97, 0.73, 0.31],
        borderWidth: 2,
        showLabel: true,
        labelFontSize: 11,
        ...options.hoverStyle,
      },
      showAllBounds: options.showAllBounds ?? false,
      allBoundsOpacity: options.allBoundsOpacity ?? 0.3,
      showLabels: options.showLabels ?? true,
      showCoordinates: options.showCoordinates ?? false,
    };
  }

  /**
   * Render the inspector overlay
   */
  render(state: {
    selectedNode: InspectorNode | null;
    hoveredNode: InspectorNode | null;
    allNodes?: InspectorNode[];
    transform?: {
      translateX: number;
      translateY: number;
      scale: number;
    };
  }): void {
    const { selectedNode, hoveredNode, allNodes, transform } = state;

    // Clear overlay (transparent)
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // Apply transform (BIFS coordinate system)
    this.ctx.save();
    if (transform) {
      this.ctx.translate(transform.translateX, transform.translateY);
      this.ctx.scale(transform.scale, -transform.scale); // Flip Y
    } else {
      // Default: center origin, Y-up
      this.ctx.translate(this.canvas.width / 2, this.canvas.height / 2);
      this.ctx.scale(1, -1);
    }

    // Render all bounds (if enabled)
    if (this.options.showAllBounds && allNodes) {
      for (const node of allNodes) {
        if (
          node.bounds &&
          node !== selectedNode &&
          node !== hoveredNode
        ) {
          this.renderBounds(node.bounds, {
            fillColor: [0.5, 0.5, 0.5, 0.05],
            borderColor: [0.5, 0.5, 0.5],
            borderWidth: 1,
            showLabel: false,
            labelFontSize: 10,
          });
        }
      }
    }

    // Render hovered node (under selection)
    if (hoveredNode?.bounds && hoveredNode !== selectedNode) {
      this.renderBounds(
        hoveredNode.bounds,
        this.options.hoverStyle as HighlightStyle,
        hoveredNode
      );
    }

    // Render selected node (on top)
    if (selectedNode?.bounds) {
      this.renderBounds(
        selectedNode.bounds,
        this.options.selectionStyle as HighlightStyle,
        selectedNode
      );
    }

    this.ctx.restore();
  }

  /**
   * Render bounds rectangle with optional label
   */
  private renderBounds(
    bounds: Bounds,
    style: HighlightStyle,
    node?: InspectorNode
  ): void {
    const { x, y, width, height } = bounds;

    // Fill
    this.ctx.fillStyle = this.colorToRGBA(style.fillColor);
    this.ctx.fillRect(x, y, width, height);

    // Border
    this.ctx.strokeStyle = this.colorToRGB(style.borderColor);
    this.ctx.lineWidth = style.borderWidth;
    this.ctx.strokeRect(x, y, width, height);

    // Label
    if (style.showLabel && node && this.options.showLabels) {
      this.renderLabel(node, bounds, style);
    }
  }

  /**
   * Render node label
   */
  private renderLabel(
    node: InspectorNode,
    bounds: Bounds,
    style: HighlightStyle
  ): void {
    // Flip context for text
    this.ctx.save();
    this.ctx.scale(1, -1);

    const labelY = -(bounds.y + bounds.height); // Flip Y
    const labelX = bounds.x;

    // Build label text
    let label = node.typeName;
    if (node.name) {
      label += ` "${node.name}"`;
    }
    if (this.options.showCoordinates) {
      label += ` (${bounds.x.toFixed(0)}, ${bounds.y.toFixed(0)})`;
    }

    // Measure text
    this.ctx.font = `${style.labelFontSize}px monospace`;
    const metrics = this.ctx.measureText(label);
    const textWidth = metrics.width;
    const textHeight = style.labelFontSize;
    const padding = 4;

    // Background
    this.ctx.fillStyle = this.colorToRGB(style.borderColor);
    this.ctx.fillRect(
      labelX - 1,
      labelY - textHeight - padding * 2,
      textWidth + padding * 2,
      textHeight + padding * 2
    );

    // Text
    this.ctx.fillStyle = "#ffffff";
    this.ctx.textBaseline = "top";
    this.ctx.fillText(label, labelX + padding - 1, labelY - textHeight - padding);

    this.ctx.restore();
  }

  /**
   * Render a tree view of node hierarchy (mini-map style)
   */
  renderTreeMiniMap(
    root: InspectorNode | null,
    position: { x: number; y: number },
    maxWidth: number = 200,
    maxHeight: number = 300
  ): void {
    if (!root) return;

    this.ctx.save();
    this.ctx.resetTransform();

    const padding = 10;
    const nodeHeight = 16;
    const indent = 12;

    // Background
    this.ctx.fillStyle = "rgba(0, 0, 0, 0.8)";
    this.ctx.fillRect(position.x, position.y, maxWidth, maxHeight);

    // Border
    this.ctx.strokeStyle = "#444";
    this.ctx.lineWidth = 1;
    this.ctx.strokeRect(position.x, position.y, maxWidth, maxHeight);

    // Title
    this.ctx.fillStyle = "#fff";
    this.ctx.font = "bold 12px monospace";
    this.ctx.fillText("Scene Graph", position.x + padding, position.y + padding + 10);

    // Tree
    let y = position.y + padding + 30;
    const renderNode = (node: InspectorNode, depth: number): boolean => {
      if (y > position.y + maxHeight - padding) return false;

      const x = position.x + padding + depth * indent;

      // Node indicator
      if (node.children.length > 0) {
        this.ctx.fillStyle = "#888";
        this.ctx.fillText(node.expanded ? "▼" : "▶", x - 10, y);
      }

      // Category color
      const categoryColors: Record<string, string> = {
        group: "#88f",
        transform: "#f88",
        shape: "#8f8",
        geometry: "#ff8",
        appearance: "#f8f",
        sensor: "#8ff",
        text: "#fff",
        background: "#aaa",
        unknown: "#666",
      };

      this.ctx.fillStyle = categoryColors[node.category] ?? "#666";
      this.ctx.font = "11px monospace";
      this.ctx.fillText(node.typeName, x, y);

      y += nodeHeight;

      // Render children if expanded
      if (node.expanded) {
        for (const child of node.children) {
          if (!renderNode(child, depth + 1)) return false;
        }
      }

      return true;
    };

    renderNode(root, 0);

    this.ctx.restore();
  }

  /**
   * Render performance statistics panel
   */
  renderStatsPanel(
    stats: {
      nodeCount: number;
      maxDepth: number;
      fps?: number;
      renderTime?: number;
    },
    position: { x: number; y: number }
  ): void {
    this.ctx.save();
    this.ctx.resetTransform();

    const padding = 8;
    const lineHeight = 16;
    const width = 150;
    const height = 80;

    // Background
    this.ctx.fillStyle = "rgba(0, 0, 0, 0.8)";
    this.ctx.fillRect(position.x, position.y, width, height);

    // Border
    this.ctx.strokeStyle = "#444";
    this.ctx.lineWidth = 1;
    this.ctx.strokeRect(position.x, position.y, width, height);

    // Stats
    this.ctx.fillStyle = "#fff";
    this.ctx.font = "11px monospace";
    let y = position.y + padding + 10;

    this.ctx.fillText(`Nodes: ${stats.nodeCount}`, position.x + padding, y);
    y += lineHeight;
    this.ctx.fillText(`Max Depth: ${stats.maxDepth}`, position.x + padding, y);
    y += lineHeight;

    if (stats.fps !== undefined) {
      this.ctx.fillText(`FPS: ${stats.fps.toFixed(1)}`, position.x + padding, y);
      y += lineHeight;
    }

    if (stats.renderTime !== undefined) {
      this.ctx.fillText(
        `Render: ${stats.renderTime.toFixed(2)}ms`,
        position.x + padding,
        y
      );
    }

    this.ctx.restore();
  }

  /**
   * Get node at screen position (for mouse interaction)
   */
  getNodeAtPosition(
    screenX: number,
    screenY: number,
    nodes: InspectorNode[],
    transform?: {
      translateX: number;
      translateY: number;
      scale: number;
    }
  ): InspectorNode | null {
    // Convert screen coordinates to scene coordinates
    const tx = transform?.translateX ?? this.canvas.width / 2;
    const ty = transform?.translateY ?? this.canvas.height / 2;
    const scale = transform?.scale ?? 1;

    // Screen to scene transformation (inverse of render transform)
    const sceneX = (screenX - tx) / scale;
    const sceneY = -(screenY - ty) / scale; // Flip Y

    // Find node with bounds containing point (reverse order for top-most first)
    for (let i = nodes.length - 1; i >= 0; i--) {
      const node = nodes[i];
      if (node.bounds && this.pointInBounds(sceneX, sceneY, node.bounds)) {
        return node;
      }
    }

    return null;
  }

  /**
   * Check if point is within bounds
   */
  private pointInBounds(x: number, y: number, bounds: Bounds): boolean {
    return (
      x >= bounds.x &&
      x <= bounds.x + bounds.width &&
      y >= bounds.y &&
      y <= bounds.y + bounds.height
    );
  }

  /**
   * Convert RGB array to CSS rgb string
   */
  private colorToRGB(color: [number, number, number]): string {
    return `rgb(${Math.round(color[0] * 255)}, ${Math.round(color[1] * 255)}, ${Math.round(color[2] * 255)})`;
  }

  /**
   * Convert RGBA array to CSS rgba string
   */
  private colorToRGBA(color: [number, number, number, number]): string {
    return `rgba(${Math.round(color[0] * 255)}, ${Math.round(color[1] * 255)}, ${Math.round(color[2] * 255)}, ${color[3]})`;
  }

  /**
   * Update canvas reference (if resized)
   */
  setCanvas(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Failed to get 2D context for overlay");
    }
    this.ctx = ctx;
  }

  /**
   * Clear the overlay
   */
  clear(): void {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }
}
