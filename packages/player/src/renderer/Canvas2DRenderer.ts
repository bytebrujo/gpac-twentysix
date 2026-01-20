/**
 * Canvas2D Renderer for BIFS Scene Graph
 *
 * Provides 2D rendering of BIFS scene graphs using HTML Canvas.
 * Supports basic 2D shapes, transforms, and materials.
 */

import type { GPACWasmModule } from "../wasm/types.js";

/** BIFS 2D Node Tags (subset) */
export enum BIFSNodeTag {
  // Grouping
  OrderedGroup = 65,
  Layer2D = 68,
  Transform2D = 97,

  // Shapes
  Shape = 87,
  Rectangle = 84,
  Circle = 30,
  Curve2D = 36,
  IndexedLineSet2D = 61,
  IndexedFaceSet2D = 60,
  PointSet2D = 79,

  // Appearance
  Appearance = 8,
  Material2D = 71,

  // Background
  Background2D = 13,

  // Text
  Text = 93,
  FontStyle = 50,

  // Coordinates
  Coordinate2D = 33,

  // Sensors
  TouchSensor = 98,
}

/** Transform state for rendering */
interface TransformState {
  translateX: number;
  translateY: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
}

/** Material state */
interface MaterialState {
  emissiveColor: [number, number, number];
  filled: boolean;
  lineColor: [number, number, number];
  lineWidth: number;
}

/**
 * Canvas2D Renderer for BIFS scenes
 */
export class Canvas2DRenderer {
  private ctx: CanvasRenderingContext2D;
  private module: GPACWasmModule;
  private width: number;
  private height: number;

  // Default material (used when none specified)
  private readonly defaultMaterial: MaterialState = {
    emissiveColor: [0, 0, 0],
    filled: false,
    lineColor: [0, 0, 0],
    lineWidth: 1,
  };

  /** Get the default material */
  getDefaultMaterial(): MaterialState {
    return { ...this.defaultMaterial };
  }

  constructor(
    canvas: HTMLCanvasElement,
    module: GPACWasmModule
  ) {
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Failed to get 2D context");
    }
    this.ctx = ctx;
    this.module = module;
    this.width = canvas.width;
    this.height = canvas.height;
  }

  /**
   * Render the scene graph to the canvas
   */
  render(sceneGraphPtr: number): void {
    // Clear canvas with white background
    this.ctx.fillStyle = "white";
    this.ctx.fillRect(0, 0, this.width, this.height);

    // Get root node
    const rootPtr = this.module._gf_sg_get_root_node(sceneGraphPtr);
    if (!rootPtr) {
      return;
    }

    // Set up coordinate system (BIFS uses center origin)
    this.ctx.save();
    this.ctx.translate(this.width / 2, this.height / 2);
    this.ctx.scale(1, -1); // Flip Y axis (BIFS Y is up)

    // Render the scene tree
    this.renderNode(rootPtr, {
      translateX: 0,
      translateY: 0,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
    });

    this.ctx.restore();
  }

  /**
   * Render a single node and its children
   */
  private renderNode(nodePtr: number, transform: TransformState): void {
    const tag = this.module._gf_node_get_tag(nodePtr);

    switch (tag) {
      case BIFSNodeTag.OrderedGroup:
      case BIFSNodeTag.Layer2D:
        this.renderGroup(nodePtr, transform);
        break;

      case BIFSNodeTag.Transform2D:
        this.renderTransform2D(nodePtr, transform);
        break;

      case BIFSNodeTag.Shape:
        this.renderShape(nodePtr, transform);
        break;

      case BIFSNodeTag.Background2D:
        this.renderBackground2D(nodePtr);
        break;

      default:
        // Try to render children for unknown grouping nodes
        this.renderChildren(nodePtr, transform);
    }
  }

  /**
   * Render a group node's children
   */
  private renderGroup(nodePtr: number, transform: TransformState): void {
    this.renderChildren(nodePtr, transform);
  }

  /**
   * Render Transform2D node
   */
  private renderTransform2D(nodePtr: number, parentTransform: TransformState): void {
    // Note: Getting transform values would require field access
    // For now, we'll just render children with parent transform
    // In a full implementation, we'd read translation, rotation, scale fields

    // Apply transform to context
    this.ctx.save();
    this.ctx.translate(parentTransform.translateX, parentTransform.translateY);
    this.ctx.rotate(parentTransform.rotation);
    this.ctx.scale(parentTransform.scaleX, parentTransform.scaleY);

    // Render children (transform values would be extracted from node fields)
    this.renderChildren(nodePtr, {
      translateX: 0,
      translateY: 0,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
    });

    this.ctx.restore();
  }

  /**
   * Render Shape node
   * @param nodePtr - Shape node pointer
   * @param transform - Current transform state
   */
  private renderShape(nodePtr: number, transform: TransformState): void {
    // In full implementation, would extract appearance and geometry from nodePtr
    void nodePtr;
    // Shape has appearance and geometry children
    // We would need to get these from node fields
    // For now, render a placeholder

    this.ctx.save();
    this.ctx.translate(transform.translateX, transform.translateY);

    // Placeholder: draw a simple shape
    this.ctx.beginPath();
    this.ctx.arc(0, 0, 20, 0, Math.PI * 2);
    this.ctx.strokeStyle = "#333";
    this.ctx.stroke();

    this.ctx.restore();
  }

  /**
   * Render Background2D
   * @param nodePtr - The Background2D node pointer (unused in basic impl)
   */
  private renderBackground2D(nodePtr: number): void {
    // In full implementation, would read backColor from nodePtr fields
    void nodePtr;
    // Background2D would have backColor field
    // For now, just fill with default
    this.ctx.save();
    this.ctx.resetTransform();
    this.ctx.fillStyle = "white";
    this.ctx.fillRect(0, 0, this.width, this.height);
    this.ctx.restore();
  }

  /**
   * Render Rectangle geometry
   */
  renderRectangle(
    width: number,
    height: number,
    material: MaterialState
  ): void {
    this.ctx.beginPath();
    this.ctx.rect(-width / 2, -height / 2, width, height);

    if (material.filled) {
      this.ctx.fillStyle = this.colorToCSS(material.emissiveColor);
      this.ctx.fill();
    } else {
      this.ctx.strokeStyle = this.colorToCSS(material.emissiveColor);
      this.ctx.lineWidth = material.lineWidth;
      this.ctx.stroke();
    }
  }

  /**
   * Render Circle geometry
   */
  renderCircle(radius: number, material: MaterialState): void {
    this.ctx.beginPath();
    this.ctx.arc(0, 0, radius, 0, Math.PI * 2);

    if (material.filled) {
      this.ctx.fillStyle = this.colorToCSS(material.emissiveColor);
      this.ctx.fill();
    } else {
      this.ctx.strokeStyle = this.colorToCSS(material.emissiveColor);
      this.ctx.lineWidth = material.lineWidth;
      this.ctx.stroke();
    }
  }

  /**
   * Render polyline
   */
  renderPolyline(points: number[], material: MaterialState): void {
    if (points.length < 4) return;

    this.ctx.beginPath();
    this.ctx.moveTo(points[0], points[1]);

    for (let i = 2; i < points.length; i += 2) {
      this.ctx.lineTo(points[i], points[i + 1]);
    }

    this.ctx.strokeStyle = this.colorToCSS(material.lineColor);
    this.ctx.lineWidth = material.lineWidth;
    this.ctx.stroke();
  }

  /**
   * Render polygon (closed polyline with fill)
   */
  renderPolygon(points: number[], material: MaterialState): void {
    if (points.length < 6) return;

    this.ctx.beginPath();
    this.ctx.moveTo(points[0], points[1]);

    for (let i = 2; i < points.length; i += 2) {
      this.ctx.lineTo(points[i], points[i + 1]);
    }

    this.ctx.closePath();

    if (material.filled) {
      this.ctx.fillStyle = this.colorToCSS(material.emissiveColor);
      this.ctx.fill();
    }

    this.ctx.strokeStyle = this.colorToCSS(material.lineColor);
    this.ctx.lineWidth = material.lineWidth;
    this.ctx.stroke();
  }

  /**
   * Render text
   */
  renderText(text: string, fontSize: number, material: MaterialState): void {
    this.ctx.save();
    this.ctx.scale(1, -1); // Flip back for text
    this.ctx.font = `${fontSize}px sans-serif`;
    this.ctx.textAlign = "center";
    this.ctx.textBaseline = "middle";
    this.ctx.fillStyle = this.colorToCSS(material.emissiveColor);
    this.ctx.fillText(text, 0, 0);
    this.ctx.restore();
  }

  /**
   * Render all children of a node
   * @param nodePtr - Parent node pointer
   * @param _transform - Current transform state (for child rendering)
   */
  private renderChildren(nodePtr: number, _transform: TransformState): void {
    // This would iterate over child nodes using the field API
    // For now, this is a placeholder
    // Full implementation requires gf_node_get_field and field type parsing
    const fieldCount = this.module._gf_node_get_field_count(nodePtr);

    // Log for debugging (would iterate fields to find "children" field)
    if (fieldCount > 0) {
      // Would parse field info to find children array and render each
    }
  }

  /**
   * Convert RGB [0-1] to CSS color
   */
  private colorToCSS(rgb: [number, number, number]): string {
    const r = Math.round(rgb[0] * 255);
    const g = Math.round(rgb[1] * 255);
    const b = Math.round(rgb[2] * 255);
    return `rgb(${r}, ${g}, ${b})`;
  }

  /**
   * Clear the canvas
   */
  clear(): void {
    this.ctx.fillStyle = "white";
    this.ctx.fillRect(0, 0, this.width, this.height);
  }

  /**
   * Resize the canvas
   */
  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.ctx.canvas.width = width;
    this.ctx.canvas.height = height;
  }

  /**
   * Get the rendering context
   */
  getContext(): CanvasRenderingContext2D {
    return this.ctx;
  }

  /**
   * Get the canvas element
   */
  getCanvas(): HTMLCanvasElement {
    return this.ctx.canvas;
  }

  /**
   * Dispose of renderer resources
   */
  dispose(): void {
    // Canvas2D doesn't have resources to dispose
  }

  /**
   * Render a focus ring around bounds (for accessibility)
   */
  renderFocusRing(
    x: number,
    y: number,
    width: number,
    height: number,
    style: {
      color?: [number, number, number];
      width?: number;
      offset?: number;
      cornerRadius?: number;
      animationPhase?: number;
    } = {}
  ): void {
    const {
      color = [0.31, 0.27, 0.9],
      width: ringWidth = 3,
      offset = 4,
      cornerRadius = 4,
      animationPhase,
    } = style;

    this.ctx.save();

    // Apply coordinate transform (BIFS center origin)
    this.ctx.translate(this.width / 2, this.height / 2);
    this.ctx.scale(1, -1);

    // Calculate ring bounds
    const ringX = x - offset;
    const ringY = y - offset;
    const ringW = width + offset * 2;
    const ringH = height + offset * 2;

    // Set stroke style
    let alpha = 1;
    if (animationPhase !== undefined) {
      // Pulsing animation
      alpha = 0.5 + 0.5 * Math.sin(animationPhase * Math.PI * 2);
    }

    this.ctx.strokeStyle = `rgba(${Math.round(color[0] * 255)}, ${Math.round(color[1] * 255)}, ${Math.round(color[2] * 255)}, ${alpha})`;
    this.ctx.lineWidth = ringWidth;

    // Draw rounded rectangle
    this.ctx.beginPath();
    this.roundedRect(ringX, ringY, ringW, ringH, cornerRadius);
    this.ctx.stroke();

    // Draw outer glow for better visibility
    this.ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.5})`;
    this.ctx.lineWidth = ringWidth + 2;
    this.ctx.beginPath();
    this.roundedRect(ringX - 1, ringY - 1, ringW + 2, ringH + 2, cornerRadius + 1);
    this.ctx.stroke();

    this.ctx.restore();
  }

  /**
   * Draw a rounded rectangle path
   */
  private roundedRect(
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number
  ): void {
    const r = Math.min(radius, width / 2, height / 2);
    this.ctx.moveTo(x + r, y);
    this.ctx.lineTo(x + width - r, y);
    this.ctx.quadraticCurveTo(x + width, y, x + width, y + r);
    this.ctx.lineTo(x + width, y + height - r);
    this.ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    this.ctx.lineTo(x + r, y + height);
    this.ctx.quadraticCurveTo(x, y + height, x, y + height - r);
    this.ctx.lineTo(x, y + r);
    this.ctx.quadraticCurveTo(x, y, x + r, y);
    this.ctx.closePath();
  }

  /**
   * Render a node highlight for devtools
   */
  renderNodeHighlight(
    x: number,
    y: number,
    width: number,
    height: number,
    style: {
      fillColor?: [number, number, number, number];
      borderColor?: [number, number, number];
      borderWidth?: number;
      label?: string;
      labelFontSize?: number;
    } = {}
  ): void {
    const {
      fillColor = [0.31, 0.53, 0.97, 0.2],
      borderColor = [0.31, 0.53, 0.97],
      borderWidth = 2,
      label,
      labelFontSize = 12,
    } = style;

    this.ctx.save();

    // Apply coordinate transform (BIFS center origin)
    this.ctx.translate(this.width / 2, this.height / 2);
    this.ctx.scale(1, -1);

    // Fill
    this.ctx.fillStyle = `rgba(${Math.round(fillColor[0] * 255)}, ${Math.round(fillColor[1] * 255)}, ${Math.round(fillColor[2] * 255)}, ${fillColor[3]})`;
    this.ctx.fillRect(x, y, width, height);

    // Border
    this.ctx.strokeStyle = `rgb(${Math.round(borderColor[0] * 255)}, ${Math.round(borderColor[1] * 255)}, ${Math.round(borderColor[2] * 255)})`;
    this.ctx.lineWidth = borderWidth;
    this.ctx.strokeRect(x, y, width, height);

    // Label
    if (label) {
      this.ctx.scale(1, -1); // Flip back for text

      const labelY = -(y + height);
      const padding = 4;

      // Measure text
      this.ctx.font = `${labelFontSize}px monospace`;
      const metrics = this.ctx.measureText(label);
      const textWidth = metrics.width;
      const textHeight = labelFontSize;

      // Background
      this.ctx.fillStyle = `rgb(${Math.round(borderColor[0] * 255)}, ${Math.round(borderColor[1] * 255)}, ${Math.round(borderColor[2] * 255)})`;
      this.ctx.fillRect(
        x - 1,
        labelY - textHeight - padding * 2,
        textWidth + padding * 2,
        textHeight + padding * 2
      );

      // Text
      this.ctx.fillStyle = "#ffffff";
      this.ctx.textBaseline = "top";
      this.ctx.fillText(label, x + padding - 1, labelY - textHeight - padding);
    }

    this.ctx.restore();
  }
}
