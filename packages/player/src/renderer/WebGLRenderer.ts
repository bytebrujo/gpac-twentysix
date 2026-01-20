/**
 * WebGL 2.0 Renderer for BIFS Scene Graph
 *
 * Provides hardware-accelerated rendering of BIFS scene graphs.
 * Supports basic 2D shapes, transforms, materials, and video compositing.
 */

import type { GPACWasmModule } from "../wasm/types.js";
import type { IVideoRenderer, MaterialState, TransformState } from "./types.js";
import { BIFSNodeTag } from "./Canvas2DRenderer.js";
import { ShaderManager, type ShaderProgram } from "./shaders/index.js";

/**
 * WebGL 2.0 Renderer for BIFS scenes
 */
export class WebGLRenderer implements IVideoRenderer {
  private gl: WebGL2RenderingContext;
  private module: GPACWasmModule;
  private canvas: HTMLCanvasElement;
  private width: number;
  private height: number;

  private shaderManager: ShaderManager;

  // Geometry buffers
  private quadVAO: WebGLVertexArrayObject | null = null;
  private quadVBO: WebGLBuffer | null = null;

  // Video compositing
  private videoTexture: WebGLTexture | null = null;
  private videoFramebuffer: WebGLFramebuffer | null = null;

  // Default material
  private readonly defaultMaterial: MaterialState = {
    emissiveColor: [0, 0, 0],
    filled: false,
    lineColor: [0, 0, 0],
    lineWidth: 1,
  };

  // Clear color (white by default)
  private clearColor: [number, number, number, number] = [1, 1, 1, 1];

  constructor(
    canvas: HTMLCanvasElement,
    module: GPACWasmModule,
    options?: { clearColor?: [number, number, number, number] }
  ) {
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      antialias: true,
      premultipliedAlpha: false,
    });
    if (!gl) {
      throw new Error("WebGL 2.0 is not supported");
    }

    this.gl = gl;
    this.module = module;
    this.canvas = canvas;
    this.width = canvas.width;
    this.height = canvas.height;

    if (options?.clearColor) {
      this.clearColor = options.clearColor;
    }

    // Initialize shader manager
    this.shaderManager = new ShaderManager(gl);

    // Set up WebGL state
    this.setupGL();

    // Create geometry buffers
    this.createGeometryBuffers();
  }

  /**
   * Initialize WebGL state
   */
  private setupGL(): void {
    const gl = this.gl;

    // Enable blending for transparency
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    // Set viewport
    gl.viewport(0, 0, this.width, this.height);

    // Set clear color
    gl.clearColor(...this.clearColor);
  }

  /**
   * Create geometry buffers for basic shapes
   */
  private createGeometryBuffers(): void {
    const gl = this.gl;

    // Unit quad (-1 to 1)
    const quadVertices = new Float32Array([
      -1, -1,
       1, -1,
       1,  1,
      -1, -1,
       1,  1,
      -1,  1,
    ]);

    // Create VAO
    this.quadVAO = gl.createVertexArray();
    gl.bindVertexArray(this.quadVAO);

    // Create VBO
    this.quadVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVBO);
    gl.bufferData(gl.ARRAY_BUFFER, quadVertices, gl.STATIC_DRAW);

    // Set up vertex attributes
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    // Unbind
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  /** Get the default material */
  getDefaultMaterial(): MaterialState {
    return { ...this.defaultMaterial };
  }

  /** Get the rendering context */
  getContext(): WebGL2RenderingContext {
    return this.gl;
  }

  /** Get the canvas element */
  getCanvas(): HTMLCanvasElement {
    return this.canvas;
  }

  /**
   * Render the scene graph to the canvas
   */
  render(sceneGraphPtr: number): void {
    const gl = this.gl;

    // Clear canvas
    gl.clear(gl.COLOR_BUFFER_BIT);

    // Get root node
    const rootPtr = this.module._gf_sg_get_root_node(sceneGraphPtr);
    if (!rootPtr) {
      return;
    }

    // Render the scene tree
    this.renderNode(rootPtr, {
      translateX: 0,
      translateY: 0,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
    });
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
    // In a full implementation, we'd read translation, rotation, scale fields
    // For now, just render children with parent transform
    void nodePtr;
    void parentTransform;

    this.renderChildren(nodePtr, {
      translateX: 0,
      translateY: 0,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
    });
  }

  /**
   * Render Shape node
   */
  private renderShape(nodePtr: number, transform: TransformState): void {
    // In full implementation, would extract appearance and geometry
    // For now, render a placeholder circle
    void nodePtr;

    this.renderCircleInternal(
      transform.translateX,
      transform.translateY,
      20,
      this.defaultMaterial
    );
  }

  /**
   * Render Background2D
   */
  private renderBackground2D(nodePtr: number): void {
    // In full implementation, would read backColor from nodePtr fields
    void nodePtr;

    // Just clear with the clear color (already done in render())
  }

  /**
   * Render all children of a node
   */
  private renderChildren(nodePtr: number, _transform: TransformState): void {
    const fieldCount = this.module._gf_node_get_field_count(nodePtr);

    // Would parse field info to find children array and render each
    if (fieldCount > 0) {
      // Placeholder: full implementation requires field API
    }
  }

  /**
   * Clear the canvas
   */
  clear(): void {
    this.gl.clear(this.gl.COLOR_BUFFER_BIT);
  }

  /**
   * Resize the canvas
   */
  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.canvas.width = width;
    this.canvas.height = height;
    this.gl.viewport(0, 0, width, height);

    // Recreate video texture if needed
    if (this.videoTexture) {
      this.createVideoTexture();
    }
  }

  /**
   * Render a rectangle
   */
  renderRectangle(width: number, height: number, material: MaterialState): void {
    this.renderRectangleInternal(0, 0, width, height, 0, material);
  }

  /**
   * Internal rectangle rendering with full transform
   */
  private renderRectangleInternal(
    x: number,
    y: number,
    width: number,
    height: number,
    rotation: number,
    material: MaterialState
  ): void {
    const gl = this.gl;
    const program = this.shaderManager.use("basic");

    gl.bindVertexArray(this.quadVAO);

    // Set uniforms
    this.setResolutionUniform(program);
    gl.uniform2f(program.uniforms.get("u_translation")!, x, y);
    gl.uniform2f(program.uniforms.get("u_scale")!, width / 2, height / 2);
    gl.uniform1f(program.uniforms.get("u_rotation")!, rotation);

    // Set color based on filled state
    const color = material.filled ? material.emissiveColor : material.lineColor;
    gl.uniform4f(
      program.uniforms.get("u_color")!,
      color[0],
      color[1],
      color[2],
      1.0
    );

    if (material.filled) {
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    } else {
      // Draw outline
      gl.lineWidth(material.lineWidth);
      gl.drawArrays(gl.LINE_LOOP, 0, 4);
    }

    gl.bindVertexArray(null);
  }

  /**
   * Render a circle
   */
  renderCircle(radius: number, material: MaterialState): void {
    this.renderCircleInternal(0, 0, radius, material);
  }

  /**
   * Internal circle rendering with position
   */
  private renderCircleInternal(
    x: number,
    y: number,
    radius: number,
    material: MaterialState
  ): void {
    const gl = this.gl;
    const program = this.shaderManager.use("circle");

    gl.bindVertexArray(this.quadVAO);

    // Set uniforms
    this.setResolutionUniform(program);
    gl.uniform2f(program.uniforms.get("u_translation")!, x, y);
    gl.uniform1f(program.uniforms.get("u_radius")!, radius);
    gl.uniform1i(program.uniforms.get("u_filled")!, material.filled ? 1 : 0);

    gl.uniform4f(
      program.uniforms.get("u_fillColor")!,
      material.emissiveColor[0],
      material.emissiveColor[1],
      material.emissiveColor[2],
      1.0
    );

    gl.uniform4f(
      program.uniforms.get("u_strokeColor")!,
      material.lineColor[0],
      material.lineColor[1],
      material.lineColor[2],
      1.0
    );

    gl.uniform1f(program.uniforms.get("u_strokeWidth")!, material.lineWidth);

    gl.drawArrays(gl.TRIANGLES, 0, 6);

    gl.bindVertexArray(null);
  }

  /**
   * Render a polyline
   */
  renderPolyline(points: number[], material: MaterialState): void {
    if (points.length < 4) return;

    const gl = this.gl;
    const program = this.shaderManager.use("basic");

    // Create line buffer
    const lineBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.DYNAMIC_DRAW);

    // Set uniforms
    this.setResolutionUniform(program);
    gl.uniform2f(program.uniforms.get("u_translation")!, 0, 0);
    gl.uniform2f(program.uniforms.get("u_scale")!, 1, 1);
    gl.uniform1f(program.uniforms.get("u_rotation")!, 0);
    gl.uniform4f(
      program.uniforms.get("u_color")!,
      material.lineColor[0],
      material.lineColor[1],
      material.lineColor[2],
      1.0
    );

    // Set up attribute
    const positionLoc = program.attributes.get("a_position")!;
    gl.enableVertexAttribArray(positionLoc);
    gl.vertexAttribPointer(positionLoc, 2, gl.FLOAT, false, 0, 0);

    // Draw
    gl.lineWidth(material.lineWidth);
    gl.drawArrays(gl.LINE_STRIP, 0, points.length / 2);

    // Cleanup
    gl.deleteBuffer(lineBuffer);
  }

  /**
   * Render a polygon
   */
  renderPolygon(points: number[], material: MaterialState): void {
    if (points.length < 6) return;

    const gl = this.gl;
    const program = this.shaderManager.use("basic");

    // Create polygon buffer
    const polyBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, polyBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.DYNAMIC_DRAW);

    // Set uniforms
    this.setResolutionUniform(program);
    gl.uniform2f(program.uniforms.get("u_translation")!, 0, 0);
    gl.uniform2f(program.uniforms.get("u_scale")!, 1, 1);
    gl.uniform1f(program.uniforms.get("u_rotation")!, 0);

    // Set up attribute
    const positionLoc = program.attributes.get("a_position")!;
    gl.enableVertexAttribArray(positionLoc);
    gl.vertexAttribPointer(positionLoc, 2, gl.FLOAT, false, 0, 0);

    if (material.filled) {
      gl.uniform4f(
        program.uniforms.get("u_color")!,
        material.emissiveColor[0],
        material.emissiveColor[1],
        material.emissiveColor[2],
        1.0
      );
      gl.drawArrays(gl.TRIANGLE_FAN, 0, points.length / 2);
    }

    // Draw outline
    gl.uniform4f(
      program.uniforms.get("u_color")!,
      material.lineColor[0],
      material.lineColor[1],
      material.lineColor[2],
      1.0
    );
    gl.lineWidth(material.lineWidth);
    gl.drawArrays(gl.LINE_LOOP, 0, points.length / 2);

    // Cleanup
    gl.deleteBuffer(polyBuffer);
  }

  /**
   * Render text (basic implementation using Canvas2D for text rendering)
   */
  renderText(text: string, fontSize: number, material: MaterialState): void {
    // For basic text, we use an off-screen canvas and texture
    // Full SDF text rendering would be added in Phase 6
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Measure text
    ctx.font = `${fontSize}px sans-serif`;
    const metrics = ctx.measureText(text);
    const width = Math.ceil(metrics.width);
    const height = Math.ceil(fontSize * 1.5);

    canvas.width = width;
    canvas.height = height;

    // Render text to canvas
    ctx.font = `${fontSize}px sans-serif`;
    ctx.fillStyle = `rgb(${Math.round(material.emissiveColor[0] * 255)}, ${Math.round(material.emissiveColor[1] * 255)}, ${Math.round(material.emissiveColor[2] * 255)})`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.fillText(text, width / 2, height / 2);

    // Create texture from canvas
    const gl = this.gl;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    // Render textured quad
    this.renderTexturedQuad(0, 0, width, height, texture);

    // Cleanup
    gl.deleteTexture(texture);
  }

  /**
   * Render a textured quad
   */
  private renderTexturedQuad(
    x: number,
    y: number,
    width: number,
    height: number,
    texture: WebGLTexture
  ): void {
    const gl = this.gl;
    const program = this.shaderManager.use("text");

    // Create textured quad buffer
    const vertices = new Float32Array([
      // positions      // texCoords
      -1, -1, 0, 1,
       1, -1, 1, 1,
       1,  1, 1, 0,
      -1, -1, 0, 1,
       1,  1, 1, 0,
      -1,  1, 0, 0,
    ]);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW);

    // Set uniforms
    this.setResolutionUniform(program);
    gl.uniform2f(program.uniforms.get("u_translation")!, x, y);
    gl.uniform2f(program.uniforms.get("u_scale")!, width / 2, height / 2);
    gl.uniform4f(program.uniforms.get("u_color")!, 1, 1, 1, 1);

    // Bind texture
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(program.uniforms.get("u_texture")!, 0);

    // Set up attributes
    const positionLoc = program.attributes.get("a_position")!;
    const texCoordLoc = program.attributes.get("a_texCoord")!;

    gl.enableVertexAttribArray(positionLoc);
    gl.vertexAttribPointer(positionLoc, 2, gl.FLOAT, false, 16, 0);

    gl.enableVertexAttribArray(texCoordLoc);
    gl.vertexAttribPointer(texCoordLoc, 2, gl.FLOAT, false, 16, 8);

    // Draw
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // Cleanup
    gl.deleteBuffer(buffer);
  }

  /**
   * Set the resolution uniform
   */
  private setResolutionUniform(program: ShaderProgram): void {
    const location = program.uniforms.get("u_resolution");
    if (location) {
      this.gl.uniform2f(location, this.width, this.height);
    }
  }

  // ============================================================================
  // Video Compositing Methods (IVideoRenderer implementation)
  // ============================================================================

  /**
   * Get the video texture
   */
  getVideoTexture(): WebGLTexture | null {
    return this.videoTexture;
  }

  /**
   * Create or recreate the video texture
   */
  private createVideoTexture(): void {
    const gl = this.gl;

    // Delete existing texture if present
    if (this.videoTexture) {
      gl.deleteTexture(this.videoTexture);
    }

    // Create new texture
    this.videoTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.videoTexture);

    // Set texture parameters
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  /**
   * Update the video texture from a video element
   */
  updateVideoTexture(video: HTMLVideoElement): void {
    const gl = this.gl;

    if (!this.videoTexture) {
      this.createVideoTexture();
    }

    gl.bindTexture(gl.TEXTURE_2D, this.videoTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  /**
   * Composite video frame with BIFS overlay
   */
  compositeFrame(mediaTime: number): void {
    const gl = this.gl;

    // Clear with transparent
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    // Render video as background
    if (this.videoTexture) {
      this.renderFullscreenQuad(this.videoTexture);
    }

    // Restore clear color
    gl.clearColor(...this.clearColor);

    // Media time would be used to determine which BIFS commands to apply
    void mediaTime;

    // BIFS overlay would be rendered here based on scene graph state
  }

  /**
   * Render a fullscreen textured quad (for video background)
   */
  private renderFullscreenQuad(texture: WebGLTexture): void {
    const gl = this.gl;
    const program = this.shaderManager.use("texture");

    // Fullscreen quad vertices with texture coords
    const vertices = new Float32Array([
      // positions  // texCoords
      -1, -1, 0, 1,
       1, -1, 1, 1,
       1,  1, 1, 0,
      -1, -1, 0, 1,
       1,  1, 1, 0,
      -1,  1, 0, 0,
    ]);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW);

    // Bind texture
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(program.uniforms.get("u_texture")!, 0);

    // Set up attributes
    const positionLoc = program.attributes.get("a_position")!;
    const texCoordLoc = program.attributes.get("a_texCoord")!;

    gl.enableVertexAttribArray(positionLoc);
    gl.vertexAttribPointer(positionLoc, 2, gl.FLOAT, false, 16, 0);

    gl.enableVertexAttribArray(texCoordLoc);
    gl.vertexAttribPointer(texCoordLoc, 2, gl.FLOAT, false, 16, 8);

    // Draw
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // Cleanup
    gl.deleteBuffer(buffer);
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

    const gl = this.gl;
    const program = this.shaderManager.use("basic");

    // Calculate ring bounds
    const ringX = x - offset;
    const ringY = y - offset;
    const ringW = width + offset * 2;
    const ringH = height + offset * 2;

    // Calculate alpha for animation
    let alpha = 1;
    if (animationPhase !== undefined) {
      alpha = 0.5 + 0.5 * Math.sin(animationPhase * Math.PI * 2);
    }

    // Generate rounded rectangle outline vertices
    const vertices = this.generateRoundedRectOutline(
      ringX,
      ringY,
      ringW,
      ringH,
      cornerRadius,
      ringWidth
    );

    // Create buffer
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.DYNAMIC_DRAW);

    // Set uniforms
    this.setResolutionUniform(program);
    gl.uniform2f(program.uniforms.get("u_translation")!, 0, 0);
    gl.uniform2f(program.uniforms.get("u_scale")!, 1, 1);
    gl.uniform1f(program.uniforms.get("u_rotation")!, 0);

    // Draw outer glow (white, wider)
    gl.uniform4f(program.uniforms.get("u_color")!, 1, 1, 1, alpha * 0.5);
    const positionLoc = program.attributes.get("a_position")!;
    gl.enableVertexAttribArray(positionLoc);
    gl.vertexAttribPointer(positionLoc, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, vertices.length / 2);

    // Draw main focus ring
    const innerVertices = this.generateRoundedRectOutline(
      ringX + 1,
      ringY + 1,
      ringW - 2,
      ringH - 2,
      cornerRadius,
      ringWidth - 2
    );

    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(innerVertices), gl.DYNAMIC_DRAW);
    gl.uniform4f(program.uniforms.get("u_color")!, color[0], color[1], color[2], alpha);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, innerVertices.length / 2);

    // Cleanup
    gl.deleteBuffer(buffer);
  }

  /**
   * Generate vertices for a rounded rectangle outline (as triangle strip)
   */
  private generateRoundedRectOutline(
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
    strokeWidth: number
  ): number[] {
    const vertices: number[] = [];
    const r = Math.min(radius, width / 2, height / 2);
    const segments = 8; // Segments per corner

    // Helper to add inner/outer point pair
    const addPoint = (px: number, py: number, nx: number, ny: number) => {
      // Outer point
      vertices.push(px + nx * strokeWidth * 0.5, py + ny * strokeWidth * 0.5);
      // Inner point
      vertices.push(px - nx * strokeWidth * 0.5, py - ny * strokeWidth * 0.5);
    };

    // Top edge (left to right)
    addPoint(x + r, y, 0, -1);
    addPoint(x + width - r, y, 0, -1);

    // Top-right corner
    for (let i = 0; i <= segments; i++) {
      const angle = -Math.PI / 2 + (Math.PI / 2) * (i / segments);
      const cx = x + width - r;
      const cy = y + r;
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r;
      addPoint(px, py, Math.cos(angle), Math.sin(angle));
    }

    // Right edge
    addPoint(x + width, y + r, 1, 0);
    addPoint(x + width, y + height - r, 1, 0);

    // Bottom-right corner
    for (let i = 0; i <= segments; i++) {
      const angle = 0 + (Math.PI / 2) * (i / segments);
      const cx = x + width - r;
      const cy = y + height - r;
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r;
      addPoint(px, py, Math.cos(angle), Math.sin(angle));
    }

    // Bottom edge
    addPoint(x + width - r, y + height, 0, 1);
    addPoint(x + r, y + height, 0, 1);

    // Bottom-left corner
    for (let i = 0; i <= segments; i++) {
      const angle = Math.PI / 2 + (Math.PI / 2) * (i / segments);
      const cx = x + r;
      const cy = y + height - r;
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r;
      addPoint(px, py, Math.cos(angle), Math.sin(angle));
    }

    // Left edge
    addPoint(x, y + height - r, -1, 0);
    addPoint(x, y + r, -1, 0);

    // Top-left corner
    for (let i = 0; i <= segments; i++) {
      const angle = Math.PI + (Math.PI / 2) * (i / segments);
      const cx = x + r;
      const cy = y + r;
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r;
      addPoint(px, py, Math.cos(angle), Math.sin(angle));
    }

    // Close the loop
    addPoint(x + r, y, 0, -1);

    return vertices;
  }

  /**
   * Render a node highlight for devtools (bounds in scene coordinates)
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
    } = style;

    const gl = this.gl;
    const program = this.shaderManager.use("basic");

    // Set resolution uniform
    this.setResolutionUniform(program);

    // Set transform uniforms (center origin)
    gl.uniform2f(program.uniforms.get("u_translation")!, 0, 0);
    gl.uniform2f(program.uniforms.get("u_scale")!, 1, 1);
    gl.uniform1f(program.uniforms.get("u_rotation")!, 0);

    // Create quad vertices for fill
    const fillVertices = new Float32Array([
      x, y,
      x + width, y,
      x + width, y + height,
      x, y,
      x + width, y + height,
      x, y + height,
    ]);

    // Buffer for fill
    const fillBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, fillBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, fillVertices, gl.DYNAMIC_DRAW);

    // Enable blending for transparency
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    // Draw fill
    gl.uniform4f(
      program.uniforms.get("u_color")!,
      fillColor[0],
      fillColor[1],
      fillColor[2],
      fillColor[3]
    );

    const positionLoc = program.attributes.get("a_position")!;
    gl.enableVertexAttribArray(positionLoc);
    gl.vertexAttribPointer(positionLoc, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // Draw border using line strip
    const borderVertices = new Float32Array([
      x, y,
      x + width, y,
      x + width, y + height,
      x, y + height,
      x, y,
    ]);

    gl.bufferData(gl.ARRAY_BUFFER, borderVertices, gl.DYNAMIC_DRAW);
    gl.uniform4f(
      program.uniforms.get("u_color")!,
      borderColor[0],
      borderColor[1],
      borderColor[2],
      1.0
    );
    gl.lineWidth(borderWidth);
    gl.drawArrays(gl.LINE_STRIP, 0, 5);

    // Cleanup
    gl.deleteBuffer(fillBuffer);
  }

  /**
   * Dispose of renderer resources
   */
  dispose(): void {
    const gl = this.gl;

    // Dispose shader programs
    this.shaderManager.dispose();

    // Delete geometry buffers
    if (this.quadVBO) gl.deleteBuffer(this.quadVBO);
    if (this.quadVAO) gl.deleteVertexArray(this.quadVAO);

    // Delete video resources
    if (this.videoTexture) gl.deleteTexture(this.videoTexture);
    if (this.videoFramebuffer) gl.deleteFramebuffer(this.videoFramebuffer);
  }
}
