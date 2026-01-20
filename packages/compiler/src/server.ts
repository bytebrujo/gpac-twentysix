import { join } from "node:path";
import { existsSync, mkdirSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import {
  CompileRequestSchema,
  ValidateRequestSchema,
  type CompileResult,
  type ValidateResult,
} from "@gpac-interactive/shared";
import { compile as compileScript } from "@gpac-interactive/aot-compiler";
import { compileBTToMP4, validateBT } from "./mp4box.js";
import { generatePreview, cleanupPreviews } from "./preview.js";

/** Server configuration */
export interface ServerConfig {
  port: number;
  host: string;
  outputDir: string;
  tempDir: string;
  mp4boxPath?: string;
  baseUrl: string;
}

/** Default configuration */
const defaultConfig: ServerConfig = {
  port: parseInt(process.env.PORT || "3001", 10),
  host: process.env.HOST || "0.0.0.0",
  outputDir: process.env.OUTPUT_DIR || join(tmpdir(), "gpac-compiler/output"),
  tempDir: process.env.TEMP_DIR || join(tmpdir(), "gpac-compiler/temp"),
  mp4boxPath: process.env.MP4BOX_PATH,
  baseUrl: process.env.BASE_URL || "http://localhost:3001",
};

/** CORS headers */
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

/** Create JSON response */
function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...corsHeaders,
    },
  });
}

/** Create error response */
function errorResponse(message: string, status = 400): Response {
  return jsonResponse({ error: message }, status);
}

/** Handle compile request */
async function handleCompile(
  request: Request,
  config: ServerConfig
): Promise<Response> {
  try {
    const body = await request.json();
    const parseResult = CompileRequestSchema.safeParse(body);

    if (!parseResult.success) {
      return errorResponse(`Invalid request: ${parseResult.error.message}`);
    }

    const req = parseResult.data;

    // Compile any TypeScript scripts to scene operations
    if (req.scripts && req.scripts.length > 0) {
      for (const script of req.scripts) {
        const scriptResult = compileScript(script.source);
        if (!scriptResult.success) {
          return jsonResponse({
            success: false,
            errors: scriptResult.errors.map((e) => ({
              code: e.code,
              message: e.message,
              line: e.line,
              column: e.column,
              file: script.id,
            })),
          } satisfies CompileResult);
        }
      }
    }

    // Compile BT/XMT to MP4
    const mp4Result = await compileBTToMP4(req.sceneSource, req.videoId, {
      mp4boxPath: config.mp4boxPath,
      tempDir: config.tempDir,
    });

    if (!mp4Result.success) {
      return jsonResponse({
        success: false,
        errors: mp4Result.errors,
      } satisfies CompileResult);
    }

    // Generate preview GIF
    let previewGifUrl: string | undefined;
    if (mp4Result.outputPath) {
      const previewResult = await generatePreview(mp4Result.outputPath, {
        tempDir: config.tempDir,
      });

      if (previewResult.success && previewResult.gifPath) {
        // Copy to output directory
        const gifFilename = `${req.videoId}-preview.gif`;
        const gifOutputPath = join(config.outputDir, gifFilename);
        await Bun.write(gifOutputPath, previewResult.gifData!);
        previewGifUrl = `${config.baseUrl}/output/${gifFilename}`;
      }
    }

    // Move MP4 to output directory
    const outputFilename = `${req.videoId}.mp4`;
    const outputPath = join(config.outputDir, outputFilename);

    if (mp4Result.outputPath) {
      const mp4Data = await Bun.file(mp4Result.outputPath).arrayBuffer();
      await Bun.write(outputPath, mp4Data);
    }

    const fileStats = existsSync(outputPath) ? statSync(outputPath) : null;

    return jsonResponse({
      success: true,
      outputUrl: `${config.baseUrl}/output/${outputFilename}`,
      previewGifUrl,
      duration: mp4Result.duration,
      fileSize: fileStats?.size,
    } satisfies CompileResult);
  } catch (error) {
    console.error("Compile error:", error);
    return errorResponse(
      error instanceof Error ? error.message : "Internal server error",
      500
    );
  }
}

/** Handle validate request */
async function handleValidate(
  request: Request,
  config: ServerConfig
): Promise<Response> {
  try {
    const body = await request.json();
    const parseResult = ValidateRequestSchema.safeParse(body);

    if (!parseResult.success) {
      return errorResponse(`Invalid request: ${parseResult.error.message}`);
    }

    const req = parseResult.data;

    // Validate BT source
    const result = await validateBT(req.source, {
      mp4boxPath: config.mp4boxPath,
      tempDir: config.tempDir,
    });

    return jsonResponse({
      valid: result.valid,
      errors: result.errors.filter((e) => e.code !== "MP4BOX_WARNING"),
      warnings: result.errors.filter((e) => e.code === "MP4BOX_WARNING"),
    } satisfies ValidateResult);
  } catch (error) {
    console.error("Validate error:", error);
    return errorResponse(
      error instanceof Error ? error.message : "Internal server error",
      500
    );
  }
}

/** Preview request body */
interface PreviewRequestBody {
  mp4Path: string;
  width?: number;
  height?: number;
  fps?: number;
  duration?: number;
  startTime?: number;
}

/** Handle preview request */
async function handlePreview(
  request: Request,
  config: ServerConfig
): Promise<Response> {
  try {
    const body = (await request.json()) as PreviewRequestBody;
    const { mp4Path, width, height, fps, duration, startTime } = body;

    if (!mp4Path) {
      return errorResponse("mp4Path is required");
    }

    const fullPath = join(config.outputDir, mp4Path);
    if (!existsSync(fullPath)) {
      return errorResponse("MP4 file not found", 404);
    }

    const result = await generatePreview(fullPath, {
      width,
      height,
      fps,
      duration,
      startTime,
      tempDir: config.tempDir,
    });

    if (!result.success) {
      return errorResponse(result.error || "Preview generation failed", 500);
    }

    return new Response(result.gifData ? new Uint8Array(result.gifData) : null, {
      headers: {
        "Content-Type": "image/gif",
        ...corsHeaders,
      },
    });
  } catch (error) {
    console.error("Preview error:", error);
    return errorResponse(
      error instanceof Error ? error.message : "Internal server error",
      500
    );
  }
}

/** Handle health check */
function handleHealth(): Response {
  return jsonResponse({
    status: "healthy",
    timestamp: new Date().toISOString(),
    version: "0.1.0",
  });
}

/** Serve static files from output directory */
async function handleStaticFile(
  path: string,
  config: ServerConfig
): Promise<Response> {
  const filePath = join(config.outputDir, path);

  if (!existsSync(filePath)) {
    return errorResponse("File not found", 404);
  }

  const file = Bun.file(filePath);
  const contentType = path.endsWith(".mp4")
    ? "video/mp4"
    : path.endsWith(".gif")
    ? "image/gif"
    : "application/octet-stream";

  return new Response(file, {
    headers: {
      "Content-Type": contentType,
      ...corsHeaders,
    },
  });
}

/** Create and start the server */
export function createServer(config: Partial<ServerConfig> = {}): void {
  const finalConfig = { ...defaultConfig, ...config };

  // Ensure directories exist
  if (!existsSync(finalConfig.outputDir)) {
    mkdirSync(finalConfig.outputDir, { recursive: true });
  }
  if (!existsSync(finalConfig.tempDir)) {
    mkdirSync(finalConfig.tempDir, { recursive: true });
  }

  // Start cleanup interval (every hour)
  setInterval(() => {
    cleanupPreviews(finalConfig.tempDir).catch(console.error);
  }, 3600000);

  const server = Bun.serve({
    port: finalConfig.port,
    hostname: finalConfig.host,

    async fetch(request: Request): Promise<Response> {
      const url = new URL(request.url);
      const path = url.pathname;

      // Handle CORS preflight
      if (request.method === "OPTIONS") {
        return new Response(null, { headers: corsHeaders });
      }

      // Route requests
      if (path === "/api/health" && request.method === "GET") {
        return handleHealth();
      }

      if (path === "/api/compile" && request.method === "POST") {
        return handleCompile(request, finalConfig);
      }

      if (path === "/api/validate" && request.method === "POST") {
        return handleValidate(request, finalConfig);
      }

      if (path === "/api/preview" && request.method === "POST") {
        return handlePreview(request, finalConfig);
      }

      if (path.startsWith("/output/")) {
        const filePath = path.replace("/output/", "");
        return handleStaticFile(filePath, finalConfig);
      }

      return errorResponse("Not found", 404);
    },
  });

  console.log(`Compiler service running at http://${finalConfig.host}:${finalConfig.port}`);
  console.log(`Output directory: ${finalConfig.outputDir}`);
}

// Start server if run directly
if (import.meta.main) {
  createServer();
}
