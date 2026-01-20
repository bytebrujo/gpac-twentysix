/**
 * WebGL Shader Program Manager
 */

import {
  BASIC_VERTEX_SHADER,
  BASIC_FRAGMENT_SHADER,
  CIRCLE_VERTEX_SHADER,
  CIRCLE_FRAGMENT_SHADER,
  LINE_VERTEX_SHADER,
  LINE_FRAGMENT_SHADER,
  TEXTURE_VERTEX_SHADER,
  TEXTURE_FRAGMENT_SHADER,
  TEXT_VERTEX_SHADER,
  TEXT_FRAGMENT_SHADER,
} from "./basic.glsl.js";

/** Shader program types */
export type ShaderProgramType =
  | "basic"
  | "circle"
  | "line"
  | "texture"
  | "text";

/** Compiled shader program with uniform locations */
export interface ShaderProgram {
  program: WebGLProgram;
  uniforms: Map<string, WebGLUniformLocation>;
  attributes: Map<string, number>;
}

/** Shader source pair */
interface ShaderSource {
  vertex: string;
  fragment: string;
}

/** Shader sources by type */
const SHADER_SOURCES: Record<ShaderProgramType, ShaderSource> = {
  basic: {
    vertex: BASIC_VERTEX_SHADER,
    fragment: BASIC_FRAGMENT_SHADER,
  },
  circle: {
    vertex: CIRCLE_VERTEX_SHADER,
    fragment: CIRCLE_FRAGMENT_SHADER,
  },
  line: {
    vertex: LINE_VERTEX_SHADER,
    fragment: LINE_FRAGMENT_SHADER,
  },
  texture: {
    vertex: TEXTURE_VERTEX_SHADER,
    fragment: TEXTURE_FRAGMENT_SHADER,
  },
  text: {
    vertex: TEXT_VERTEX_SHADER,
    fragment: TEXT_FRAGMENT_SHADER,
  },
};

/**
 * Shader Program Manager
 *
 * Compiles, caches, and manages WebGL shader programs
 */
export class ShaderManager {
  private gl: WebGL2RenderingContext;
  private programs: Map<ShaderProgramType, ShaderProgram> = new Map();

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
  }

  /**
   * Get or compile a shader program
   */
  getProgram(type: ShaderProgramType): ShaderProgram {
    let program = this.programs.get(type);
    if (!program) {
      program = this.compileProgram(type);
      this.programs.set(type, program);
    }
    return program;
  }

  /**
   * Compile a shader program
   */
  private compileProgram(type: ShaderProgramType): ShaderProgram {
    const source = SHADER_SOURCES[type];
    const gl = this.gl;

    // Compile vertex shader
    const vertexShader = this.compileShader(gl.VERTEX_SHADER, source.vertex);

    // Compile fragment shader
    const fragmentShader = this.compileShader(gl.FRAGMENT_SHADER, source.fragment);

    // Create program
    const program = gl.createProgram();
    if (!program) {
      throw new Error("Failed to create shader program");
    }

    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const error = gl.getProgramInfoLog(program);
      gl.deleteProgram(program);
      throw new Error(`Failed to link shader program: ${error}`);
    }

    // Clean up individual shaders (they're linked to the program now)
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);

    // Get uniform locations
    const uniforms = this.getUniformLocations(program, type);

    // Get attribute locations
    const attributes = this.getAttributeLocations(program, type);

    return { program, uniforms, attributes };
  }

  /**
   * Compile a single shader
   */
  private compileShader(type: number, source: string): WebGLShader {
    const gl = this.gl;
    const shader = gl.createShader(type);
    if (!shader) {
      throw new Error("Failed to create shader");
    }

    gl.shaderSource(shader, source);
    gl.compileShader(shader);

    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const error = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      const shaderType = type === gl.VERTEX_SHADER ? "vertex" : "fragment";
      throw new Error(`Failed to compile ${shaderType} shader: ${error}`);
    }

    return shader;
  }

  /**
   * Get uniform locations for a program type
   */
  private getUniformLocations(
    program: WebGLProgram,
    type: ShaderProgramType
  ): Map<string, WebGLUniformLocation> {
    const gl = this.gl;
    const uniforms = new Map<string, WebGLUniformLocation>();

    // Common uniforms
    const commonUniforms = ["u_resolution", "u_translation", "u_scale", "u_color"];

    // Type-specific uniforms
    const typeUniforms: Record<ShaderProgramType, string[]> = {
      basic: ["u_rotation"],
      circle: ["u_radius", "u_fillColor", "u_strokeColor", "u_strokeWidth", "u_filled"],
      line: ["u_lineWidth"],
      texture: ["u_texture"],
      text: ["u_texture"],
    };

    const allUniforms = [...commonUniforms, ...typeUniforms[type]];

    for (const name of allUniforms) {
      const location = gl.getUniformLocation(program, name);
      if (location !== null) {
        uniforms.set(name, location);
      }
    }

    return uniforms;
  }

  /**
   * Get attribute locations for a program type
   */
  private getAttributeLocations(
    program: WebGLProgram,
    type: ShaderProgramType
  ): Map<string, number> {
    const gl = this.gl;
    const attributes = new Map<string, number>();

    // Common attributes
    const commonAttributes = ["a_position"];

    // Type-specific attributes
    const typeAttributes: Record<ShaderProgramType, string[]> = {
      basic: [],
      circle: [],
      line: ["a_normal"],
      texture: ["a_texCoord"],
      text: ["a_texCoord"],
    };

    const allAttributes = [...commonAttributes, ...typeAttributes[type]];

    for (const name of allAttributes) {
      const location = gl.getAttribLocation(program, name);
      if (location !== -1) {
        attributes.set(name, location);
      }
    }

    return attributes;
  }

  /**
   * Use a shader program
   */
  use(type: ShaderProgramType): ShaderProgram {
    const program = this.getProgram(type);
    this.gl.useProgram(program.program);
    return program;
  }

  /**
   * Dispose of all shader programs
   */
  dispose(): void {
    const gl = this.gl;
    for (const [, { program }] of this.programs) {
      gl.deleteProgram(program);
    }
    this.programs.clear();
  }
}

// Re-export shader sources for testing
export {
  BASIC_VERTEX_SHADER,
  BASIC_FRAGMENT_SHADER,
  CIRCLE_VERTEX_SHADER,
  CIRCLE_FRAGMENT_SHADER,
  LINE_VERTEX_SHADER,
  LINE_FRAGMENT_SHADER,
  TEXTURE_VERTEX_SHADER,
  TEXTURE_FRAGMENT_SHADER,
  TEXT_VERTEX_SHADER,
  TEXT_FRAGMENT_SHADER,
};
