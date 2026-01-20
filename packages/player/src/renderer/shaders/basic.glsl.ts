/**
 * Basic GLSL shaders for WebGL 2.0 renderer
 *
 * Coordinate system: BIFS uses center origin with Y-up
 * The shaders transform from BIFS coordinates to clip space
 */

/** Vertex shader for basic shapes (rectangles, quads) */
export const BASIC_VERTEX_SHADER = `#version 300 es
precision highp float;

// Vertex attributes
in vec2 a_position;

// Uniforms
uniform vec2 u_resolution;
uniform vec2 u_translation;
uniform vec2 u_scale;
uniform float u_rotation;

void main() {
  // Apply rotation
  float cosR = cos(u_rotation);
  float sinR = sin(u_rotation);
  mat2 rotationMatrix = mat2(cosR, -sinR, sinR, cosR);

  // Apply scale, rotation, then translation
  vec2 scaledPos = a_position * u_scale;
  vec2 rotatedPos = rotationMatrix * scaledPos;
  vec2 worldPos = rotatedPos + u_translation;

  // Convert to clip space (BIFS center origin, Y-up)
  // NDC: x and y range from -1 to 1
  vec2 clipSpace = worldPos / (u_resolution * 0.5);

  gl_Position = vec4(clipSpace, 0.0, 1.0);
}
`;

/** Fragment shader for solid colors */
export const BASIC_FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform vec4 u_color;

out vec4 fragColor;

void main() {
  fragColor = u_color;
}
`;

/** Vertex shader for circles using SDF */
export const CIRCLE_VERTEX_SHADER = `#version 300 es
precision highp float;

in vec2 a_position;

uniform vec2 u_resolution;
uniform vec2 u_translation;
uniform float u_radius;

out vec2 v_position;

void main() {
  // Scale position by radius (input is -1 to 1 quad)
  vec2 scaledPos = a_position * u_radius;
  vec2 worldPos = scaledPos + u_translation;

  // Pass local position for SDF calculation
  v_position = a_position;

  // Convert to clip space
  vec2 clipSpace = worldPos / (u_resolution * 0.5);
  gl_Position = vec4(clipSpace, 0.0, 1.0);
}
`;

/** Fragment shader for circles using SDF (smooth edges) */
export const CIRCLE_FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform vec4 u_fillColor;
uniform vec4 u_strokeColor;
uniform float u_strokeWidth;
uniform bool u_filled;
uniform float u_radius;

in vec2 v_position;
out vec4 fragColor;

void main() {
  // SDF for circle: distance from center
  float dist = length(v_position);

  // Anti-aliased edge
  float pixelSize = 2.0 / u_radius;
  float alpha = 1.0 - smoothstep(1.0 - pixelSize, 1.0, dist);

  if (u_filled) {
    fragColor = vec4(u_fillColor.rgb, u_fillColor.a * alpha);
  } else {
    // Stroke only
    float strokeInner = 1.0 - u_strokeWidth / u_radius;
    float strokeAlpha = smoothstep(strokeInner - pixelSize, strokeInner, dist) * alpha;
    fragColor = vec4(u_strokeColor.rgb, u_strokeColor.a * strokeAlpha);
  }
}
`;

/** Vertex shader for lines */
export const LINE_VERTEX_SHADER = `#version 300 es
precision highp float;

in vec2 a_position;
in vec2 a_normal;

uniform vec2 u_resolution;
uniform float u_lineWidth;

void main() {
  // Offset position by normal * line width
  vec2 worldPos = a_position + a_normal * u_lineWidth * 0.5;

  // Convert to clip space
  vec2 clipSpace = worldPos / (u_resolution * 0.5);
  gl_Position = vec4(clipSpace, 0.0, 1.0);
}
`;

/** Fragment shader for lines */
export const LINE_FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform vec4 u_color;

out vec4 fragColor;

void main() {
  fragColor = u_color;
}
`;

/** Vertex shader for textured quads (video compositing) */
export const TEXTURE_VERTEX_SHADER = `#version 300 es
precision highp float;

in vec2 a_position;
in vec2 a_texCoord;

uniform vec2 u_resolution;

out vec2 v_texCoord;

void main() {
  // Position is already in clip space (-1 to 1)
  gl_Position = vec4(a_position, 0.0, 1.0);
  v_texCoord = a_texCoord;
}
`;

/** Fragment shader for textured quads (video compositing) */
export const TEXTURE_FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform sampler2D u_texture;

in vec2 v_texCoord;
out vec4 fragColor;

void main() {
  fragColor = texture(u_texture, v_texCoord);
}
`;

/** Vertex shader for text rendering (basic quad with texture) */
export const TEXT_VERTEX_SHADER = `#version 300 es
precision highp float;

in vec2 a_position;
in vec2 a_texCoord;

uniform vec2 u_resolution;
uniform vec2 u_translation;
uniform vec2 u_scale;

out vec2 v_texCoord;

void main() {
  vec2 scaledPos = a_position * u_scale;
  vec2 worldPos = scaledPos + u_translation;

  vec2 clipSpace = worldPos / (u_resolution * 0.5);
  gl_Position = vec4(clipSpace, 0.0, 1.0);
  v_texCoord = a_texCoord;
}
`;

/** Fragment shader for text rendering */
export const TEXT_FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform sampler2D u_texture;
uniform vec4 u_color;

in vec2 v_texCoord;
out vec4 fragColor;

void main() {
  float alpha = texture(u_texture, v_texCoord).r;
  fragColor = vec4(u_color.rgb, u_color.a * alpha);
}
`;
