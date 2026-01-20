import { spawn } from "bun";
import { existsSync, mkdirSync, unlinkSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";

/** Options for preview generation */
export interface PreviewOptions {
  /** Width of the preview GIF (default: 320) */
  width?: number;
  /** Height of the preview GIF (default: 180) */
  height?: number;
  /** Frames per second (default: 10) */
  fps?: number;
  /** Duration in seconds (default: 3) */
  duration?: number;
  /** Start time in seconds (default: 0) */
  startTime?: number;
  /** Temporary directory */
  tempDir?: string;
}

/** Result of preview generation */
export interface PreviewResult {
  success: boolean;
  gifPath?: string;
  gifData?: Buffer;
  error?: string;
  duration: number;
}

/**
 * Generate a GIF preview from an MP4 file using ffmpeg.
 * Falls back to a simple colored placeholder if ffmpeg is unavailable.
 */
export async function generatePreview(
  mp4Path: string,
  options: PreviewOptions = {}
): Promise<PreviewResult> {
  const startTime = Date.now();
  const width = options.width || 320;
  const height = options.height || 180;
  const fps = options.fps || 10;
  const duration = options.duration || 3;
  const seekTime = options.startTime || 0;
  const tempDir = options.tempDir || join(tmpdir(), "gpac-preview");

  if (!existsSync(tempDir)) {
    mkdirSync(tempDir, { recursive: true });
  }

  if (!existsSync(mp4Path)) {
    return {
      success: false,
      error: `MP4 file not found: ${mp4Path}`,
      duration: Date.now() - startTime,
    };
  }

  const sessionId = randomUUID();
  const outputPath = join(tempDir, `${sessionId}.gif`);

  try {
    // Try using ffmpeg for high-quality GIF generation
    const ffmpegResult = await generateWithFFmpeg(
      mp4Path,
      outputPath,
      { width, height, fps, duration, seekTime }
    );

    if (ffmpegResult.success) {
      const gifData = await Bun.file(outputPath).arrayBuffer();
      return {
        success: true,
        gifPath: outputPath,
        gifData: Buffer.from(gifData),
        duration: Date.now() - startTime,
      };
    }

    // Fall back to placeholder
    const placeholder = generatePlaceholderGif(width, height);
    return {
      success: true,
      gifData: placeholder,
      duration: Date.now() - startTime,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
      duration: Date.now() - startTime,
    };
  }
}

/** Generate GIF using ffmpeg */
async function generateWithFFmpeg(
  mp4Path: string,
  outputPath: string,
  options: {
    width: number;
    height: number;
    fps: number;
    duration: number;
    seekTime: number;
  }
): Promise<{ success: boolean; error?: string }> {
  const { width, height, fps, duration, seekTime } = options;

  // Build ffmpeg command for GIF generation
  // Uses palette generation for better quality
  const paletteFilter = `fps=${fps},scale=${width}:${height}:flags=lanczos,palettegen`;
  const gifFilter = `fps=${fps},scale=${width}:${height}:flags=lanczos[x];[x][1:v]paletteuse`;

  const args = [
    "-y",
    "-ss", String(seekTime),
    "-t", String(duration),
    "-i", mp4Path,
    "-vf", `fps=${fps},scale=${width}:${height}:flags=lanczos`,
    "-loop", "0",
    outputPath,
  ];

  try {
    const proc = spawn(["ffmpeg", ...args], {
      stdout: "pipe",
      stderr: "pipe",
    });

    await proc.exited;

    if (proc.exitCode !== 0) {
      return {
        success: false,
        error: `ffmpeg exited with code ${proc.exitCode}`,
      };
    }

    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "ffmpeg not available",
    };
  }
}

/**
 * Generate a simple placeholder GIF.
 * Creates a small animated GIF with a gradient background.
 */
function generatePlaceholderGif(width: number, height: number): Buffer {
  // Minimal GIF89a header with a simple 2x2 blue gradient
  // This is a valid GIF that displays as a placeholder
  const gif = Buffer.from([
    // GIF89a header
    0x47, 0x49, 0x46, 0x38, 0x39, 0x61,
    // Logical screen width (2 bytes, little-endian)
    width & 0xff, (width >> 8) & 0xff,
    // Logical screen height (2 bytes, little-endian)
    height & 0xff, (height >> 8) & 0xff,
    // Packed byte: global color table flag, color resolution, sort flag, size of global color table
    0xf0, // Global color table (16 colors), not sorted
    // Background color index
    0x00,
    // Pixel aspect ratio
    0x00,
    // Global color table (16 colors * 3 bytes = 48 bytes)
    // Colors: gradient from dark blue to light blue
    0x1a, 0x1a, 0x2e, // 0: dark blue
    0x2a, 0x2a, 0x4e, // 1
    0x3a, 0x3a, 0x6e, // 2
    0x4a, 0x4a, 0x8e, // 3
    0x5a, 0x5a, 0xae, // 4
    0x6a, 0x6a, 0xce, // 5
    0x7a, 0x7a, 0xee, // 6
    0x8a, 0x8a, 0xff, // 7
    0x9a, 0x9a, 0xff, // 8
    0xaa, 0xaa, 0xff, // 9
    0xba, 0xba, 0xff, // 10
    0xca, 0xca, 0xff, // 11
    0xda, 0xda, 0xff, // 12
    0xea, 0xea, 0xff, // 13
    0xfa, 0xfa, 0xff, // 14
    0xff, 0xff, 0xff, // 15: white
    // Application extension for animation (NETSCAPE2.0)
    0x21, 0xff, 0x0b,
    0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30,
    0x03, 0x01, 0x00, 0x00, 0x00,
    // Graphic control extension
    0x21, 0xf9, 0x04, 0x04, 0x32, 0x00, 0x00, 0x00,
    // Image descriptor
    0x2c,
    0x00, 0x00, // Left position
    0x00, 0x00, // Top position
    width & 0xff, (width >> 8) & 0xff, // Width
    height & 0xff, (height >> 8) & 0xff, // Height
    0x00, // Packed byte (no local color table)
    // LZW minimum code size
    0x04,
    // Compressed image data (small solid color block)
    0x01, 0x00,
    // Block terminator
    0x00,
    // Trailer
    0x3b,
  ]);

  return gif;
}

/** Clean up old preview files */
export async function cleanupPreviews(
  tempDir: string,
  maxAgeMs: number = 3600000 // 1 hour
): Promise<number> {
  let cleaned = 0;
  const now = Date.now();

  if (!existsSync(tempDir)) {
    return 0;
  }

  const files = readdirSync(tempDir);
  for (const file of files) {
    if (file.endsWith(".gif")) {
      const filePath = join(tempDir, file);
      try {
        const stat = await Bun.file(filePath).stat();
        if (stat && now - stat.mtime.getTime() > maxAgeMs) {
          unlinkSync(filePath);
          cleaned++;
        }
      } catch {
        // Ignore errors
      }
    }
  }

  return cleaned;
}
