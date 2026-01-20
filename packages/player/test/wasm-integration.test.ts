/**
 * WASM Integration Tests
 * Tests the GPAC WASM module with real BIFS content
 */

import { describe, it, expect } from "bun:test";
import { readFile } from "fs/promises";
import { join } from "path";

// Note: Full WASM integration requires browser environment
// These tests validate the TypeScript bindings and types

describe("WASM Types", () => {
  it("exports GF_Err enum values", async () => {
    const { GF_Err } = await import("../src/wasm/types.js");
    expect(GF_Err.GF_OK).toBe(0);
    expect(GF_Err.GF_BAD_PARAM).toBe(-1);
    expect(GF_Err.GF_OUT_OF_MEM).toBe(-2);
  });

  it("exports GF_MediaType enum values", async () => {
    const { GF_MediaType } = await import("../src/wasm/types.js");
    expect(GF_MediaType.GF_ISOM_MEDIA_SCENE).toBe(0x62696673); // 'bifs'
    expect(GF_MediaType.GF_ISOM_MEDIA_VISUAL).toBe(0x76696465); // 'vide'
    expect(GF_MediaType.GF_ISOM_MEDIA_AUDIO).toBe(0x736f756e); // 'soun'
  });
});

describe("BIFS Test Content", () => {
  const testVideosDir = join(__dirname, "../../../test-videos/bifs");

  it("can read shapes test MP4", async () => {
    const mp4Path = join(testVideosDir, "bifs-2D-shapes-all.mp4");
    const data = await readFile(mp4Path);

    expect(data.length).toBeGreaterThan(0);
    // Check for MP4 file signature (ftyp box)
    const ftypSignature = data.subarray(4, 8).toString("ascii");
    expect(ftypSignature).toBe("ftyp");
  });

  it("can read touchsensor test MP4", async () => {
    const mp4Path = join(testVideosDir, "bifs-2D-interactivity-touchsensor-isover.mp4");
    const data = await readFile(mp4Path);

    expect(data.length).toBeGreaterThan(0);
    const ftypSignature = data.subarray(4, 8).toString("ascii");
    expect(ftypSignature).toBe("ftyp");
  });

  it("can read material2D test MP4", async () => {
    const mp4Path = join(testVideosDir, "bifs-2D-painting-material2D.mp4");
    const data = await readFile(mp4Path);

    expect(data.length).toBeGreaterThan(0);
    const ftypSignature = data.subarray(4, 8).toString("ascii");
    expect(ftypSignature).toBe("ftyp");
  });
});

describe("BifsDecoder class", () => {
  it("exports BifsDecoder", async () => {
    const { BifsDecoder } = await import("../src/wasm/BifsDecoder.js");
    expect(BifsDecoder).toBeDefined();
    expect(typeof BifsDecoder.create).toBe("function");
  });
});

describe("MP4Reader class", () => {
  it("exports MP4Reader", async () => {
    const { MP4Reader } = await import("../src/wasm/MP4Reader.js");
    expect(MP4Reader).toBeDefined();
    expect(typeof MP4Reader.fromBuffer).toBe("function");
  });
});

describe("Loader functions", () => {
  it("exports loader utilities", async () => {
    const { loadGPACModule, clearModuleCache, isModuleLoaded } = await import("../src/wasm/loader.js");
    expect(typeof loadGPACModule).toBe("function");
    expect(typeof clearModuleCache).toBe("function");
    expect(typeof isModuleLoaded).toBe("function");
    expect(isModuleLoaded()).toBe(false);
  });
});
