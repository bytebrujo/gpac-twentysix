import { spawn } from "bun";
import { existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import type { CompileError } from "@gpac-interactive/shared";

/** Options for MP4Box compilation */
export interface MP4BoxOptions {
  /** Path to MP4Box binary (default: searches PATH) */
  mp4boxPath?: string;
  /** Temporary directory for intermediate files */
  tempDir?: string;
  /** Timeout in milliseconds (default: 30000) */
  timeout?: number;
}

/** Result of MP4Box compilation */
export interface MP4BoxResult {
  success: boolean;
  outputPath?: string;
  errors: CompileError[];
  stdout: string;
  stderr: string;
  duration: number;
}

/** Find MP4Box binary */
function findMP4Box(customPath?: string): string {
  if (customPath && existsSync(customPath)) {
    return customPath;
  }

  // Check common locations
  const locations = [
    // Project build
    join(process.cwd(), "../gpac-core/bin/gcc/MP4Box"),
    join(process.cwd(), "../../packages/gpac-core/bin/gcc/MP4Box"),
    // System locations
    "/usr/local/bin/MP4Box",
    "/usr/bin/MP4Box",
    "/opt/homebrew/bin/MP4Box",
  ];

  for (const loc of locations) {
    if (existsSync(loc)) {
      return loc;
    }
  }

  // Fall back to PATH
  return "MP4Box";
}

/** Compile BT source to MP4 using MP4Box */
export async function compileBTToMP4(
  btSource: string,
  outputName: string,
  options: MP4BoxOptions = {}
): Promise<MP4BoxResult> {
  const startTime = Date.now();
  const mp4boxPath = findMP4Box(options.mp4boxPath);
  const tempDir = options.tempDir || join(tmpdir(), "gpac-compiler");
  const timeout = options.timeout || 30000;

  // Ensure temp directory exists
  if (!existsSync(tempDir)) {
    mkdirSync(tempDir, { recursive: true });
  }

  const sessionId = randomUUID();
  const inputPath = join(tempDir, `${sessionId}.bt`);
  const outputPath = join(tempDir, `${outputName}.mp4`);

  try {
    // Write BT source to temp file
    await Bun.write(inputPath, btSource);

    // Build MP4Box command
    // -mp4: specify input is for BIFS/LASeR encoding
    // Input file followed by -out for output
    const args = ["-mp4", inputPath, "-out", outputPath];

    // Spawn MP4Box process
    const proc = spawn([mp4boxPath, ...args], {
      cwd: tempDir,
      env: {
        ...process.env,
        // Set library path for GPAC libraries
        DYLD_LIBRARY_PATH: join(dirname(mp4boxPath), "../lib"),
        LD_LIBRARY_PATH: join(dirname(mp4boxPath), "../lib"),
      },
      stdout: "pipe",
      stderr: "pipe",
    });

    // Wait for completion with timeout
    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];

    // Read streams
    const readStream = async (stream: ReadableStream<Uint8Array>, chunks: Buffer[]) => {
      const reader = stream.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(Buffer.from(value));
      }
    };

    await Promise.race([
      Promise.all([
        readStream(proc.stdout, stdoutChunks),
        readStream(proc.stderr, stderrChunks),
        proc.exited,
      ]),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("MP4Box timeout")), timeout)
      ),
    ]);

    const stdout = Buffer.concat(stdoutChunks).toString("utf-8");
    const stderr = Buffer.concat(stderrChunks).toString("utf-8");
    const exitCode = proc.exitCode;
    const duration = Date.now() - startTime;

    // Parse errors from stderr
    const errors = parseMP4BoxErrors(stderr);

    if (exitCode !== 0 || !existsSync(outputPath)) {
      return {
        success: false,
        errors: errors.length > 0 ? errors : [{
          code: "MP4BOX_FAILED",
          message: `MP4Box exited with code ${exitCode}`,
        }],
        stdout,
        stderr,
        duration,
      };
    }

    return {
      success: true,
      outputPath,
      errors: [],
      stdout,
      stderr,
      duration,
    };
  } catch (error) {
    return {
      success: false,
      errors: [{
        code: "MP4BOX_ERROR",
        message: error instanceof Error ? error.message : String(error),
      }],
      stdout: "",
      stderr: "",
      duration: Date.now() - startTime,
    };
  } finally {
    // Cleanup input file (keep output)
    try {
      await Bun.write(inputPath, ""); // Clear contents
      // Could also unlink but let's keep for debugging
    } catch {
      // Ignore cleanup errors
    }
  }
}

/** Strip ANSI escape codes from string */
function stripAnsi(str: string): string {
  // eslint-disable-next-line no-control-regex
  return str.replace(/\x1B\[[0-9;]*[a-zA-Z]/g, "");
}

/** Parse MP4Box stderr for errors */
function parseMP4BoxErrors(stderr: string): CompileError[] {
  const errors: CompileError[] = [];
  const cleanStderr = stripAnsi(stderr);
  const lines = cleanStderr.split("\n");

  for (const line of lines) {
    // Match BT/WRL parsing errors like "[BT/WRL Parsing] InvalidNode: Unknown top-level element (line 1)"
    const btParseMatch = line.match(/\[BT\/WRL Parsing\]\s*(.+?)(?:\s*\(line\s*(\d+)\))?$/i);
    if (btParseMatch) {
      errors.push({
        code: "MP4BOX_ERROR",
        message: btParseMatch[1].trim(),
        line: btParseMatch[2] ? parseInt(btParseMatch[2], 10) : undefined,
      });
      continue;
    }

    // Match "Cannot load context" errors
    const loadMatch = line.match(/Cannot load context\s+.+?\s*-\s*(.+)/i);
    if (loadMatch) {
      errors.push({
        code: "MP4BOX_ERROR",
        message: loadMatch[1].trim(),
      });
      continue;
    }

    // Match error patterns like "Error: line 10: unknown node type" or "Error: Bad Parameter"
    const errorMatch = line.match(/(?:Error|error):\s*(?:line\s*(\d+):?\s*)?(.+)/i);
    if (errorMatch) {
      errors.push({
        code: "MP4BOX_ERROR",
        message: errorMatch[2].trim(),
        line: errorMatch[1] ? parseInt(errorMatch[1], 10) : undefined,
      });
      continue;
    }

    // Match warning patterns
    const warnMatch = line.match(/(?:Warning|warning):\s*(?:line\s*(\d+):?\s*)?(.+)/i);
    if (warnMatch) {
      errors.push({
        code: "MP4BOX_WARNING",
        message: warnMatch[2].trim(),
        line: warnMatch[1] ? parseInt(warnMatch[1], 10) : undefined,
      });
    }
  }

  return errors;
}

/** Validate BT source syntax (dry run) */
export async function validateBT(
  btSource: string,
  options: MP4BoxOptions = {}
): Promise<{ valid: boolean; errors: CompileError[] }> {
  const mp4boxPath = findMP4Box(options.mp4boxPath);
  const tempDir = options.tempDir || join(tmpdir(), "gpac-compiler");

  if (!existsSync(tempDir)) {
    mkdirSync(tempDir, { recursive: true });
  }

  const sessionId = randomUUID();
  const inputPath = join(tempDir, `${sessionId}-validate.bt`);
  const outputPath = join(tempDir, `${sessionId}-validate.mp4`);

  try {
    await Bun.write(inputPath, btSource);

    // Actually compile the BT file to validate it (MP4Box has no parse-only mode)
    const proc = spawn([mp4boxPath, "-mp4", inputPath, "-out", outputPath], {
      cwd: tempDir,
      env: {
        ...process.env,
        DYLD_LIBRARY_PATH: join(dirname(mp4boxPath), "../lib"),
        LD_LIBRARY_PATH: join(dirname(mp4boxPath), "../lib"),
      },
      stdout: "pipe",
      stderr: "pipe",
    });

    const stderrChunks: Buffer[] = [];
    const reader = proc.stderr.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      stderrChunks.push(Buffer.from(value));
    }

    await proc.exited;
    const stderr = Buffer.concat(stderrChunks).toString("utf-8");
    const errors = parseMP4BoxErrors(stderr);

    // Cleanup temp output file
    try {
      const { unlinkSync } = await import("node:fs");
      unlinkSync(outputPath);
    } catch {
      // Ignore cleanup errors
    }

    return {
      valid: proc.exitCode === 0 && errors.filter(e => e.code !== "MP4BOX_WARNING").length === 0,
      errors,
    };
  } catch (error) {
    return {
      valid: false,
      errors: [{
        code: "VALIDATION_ERROR",
        message: error instanceof Error ? error.message : String(error),
      }],
    };
  } finally {
    // Cleanup input file
    try {
      const { unlinkSync } = await import("node:fs");
      unlinkSync(inputPath);
    } catch {
      // Ignore cleanup errors
    }
  }
}
