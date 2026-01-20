/**
 * MP4/ISOM file reader that wraps the GPAC WASM module.
 */

import { Effect } from "effect";
import { ContentLoadError, WasmLoadError } from "../errors/index.js";
import type { GPACWasmModule } from "./types.js";
import { GF_MediaType } from "./types.js";
import { loadGPACModule, type LoaderOptions } from "./loader.js";

/** Track information */
export interface TrackInfo {
  trackNumber: number;
  mediaType: number;
  mediaTypeName: string;
}

/** Sample data from a track */
export interface SampleData {
  trackNumber: number;
  sampleNumber: number;
  data: Uint8Array;
  descIndex: number;
}

/**
 * MP4 Reader class.
 * Provides access to MP4 file reading functionality.
 *
 * Note: For WASM without filesystem, data must be provided as memory buffer.
 * This implementation uses GPAC's memory-based file access.
 */
export class MP4Reader {
  private module: GPACWasmModule;
  private filePtr: number = 0;
  private dataPtr: number = 0;

  private constructor(module: GPACWasmModule) {
    this.module = module;
  }

  /**
   * Create a new MP4 reader from binary data.
   */
  static fromBuffer(
    data: ArrayBuffer,
    loaderOptions?: LoaderOptions
  ): Effect.Effect<MP4Reader, WasmLoadError | ContentLoadError> {
    return Effect.gen(function* () {
      const module = yield* loadGPACModule(loaderOptions);
      const reader = new MP4Reader(module);
      yield* reader.openFromBuffer(data);
      return reader;
    });
  }

  /**
   * Open MP4 data from a buffer.
   */
  private openFromBuffer(
    data: ArrayBuffer
  ): Effect.Effect<void, ContentLoadError> {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self: MP4Reader = this;
    return Effect.gen(function* () {
      const bytes = new Uint8Array(data);

      // Allocate memory for the file data
      self.dataPtr = self.module._malloc(bytes.length);
      if (!self.dataPtr) {
        return yield* Effect.fail(
          new ContentLoadError({
            message: "Failed to allocate memory for MP4 data",
            url: "memory",
          })
        );
      }

      // Copy data to WASM memory
      self.module.HEAPU8.set(bytes, self.dataPtr);

      // Create a memory path for GPAC
      // GPAC supports "gmem://" URLs for memory-based access
      const memPath = `gmem://${self.dataPtr}/${bytes.length}`;
      const pathBytes = self.module.lengthBytesUTF8(memPath) + 1;
      const pathPtr = self.module._malloc(pathBytes);
      self.module.stringToUTF8(memPath, pathPtr, pathBytes);

      try {
        // Open mode 0 = read-only
        self.filePtr = self.module._gf_isom_open(pathPtr, 0, 0);
        if (!self.filePtr) {
          return yield* Effect.fail(
            new ContentLoadError({
              message: "Failed to open MP4 data",
              url: "memory",
            })
          );
        }
      } finally {
        self.module._free(pathPtr);
      }
    });
  }

  /**
   * Get the number of tracks in the file.
   */
  getTrackCount(): number {
    if (!this.filePtr) return 0;
    return this.module._gf_isom_get_track_count(this.filePtr);
  }

  /**
   * Get information about all tracks.
   */
  getTracks(): TrackInfo[] {
    const tracks: TrackInfo[] = [];
    const count = this.getTrackCount();

    for (let i = 1; i <= count; i++) {
      const mediaType = this.module._gf_isom_get_media_type(this.filePtr, i);
      tracks.push({
        trackNumber: i,
        mediaType,
        mediaTypeName: this.mediaTypeToString(mediaType),
      });
    }

    return tracks;
  }

  /**
   * Find the BIFS scene track (if any).
   */
  findBifsTrack(): TrackInfo | null {
    const tracks = this.getTracks();
    return (
      tracks.find((t) => t.mediaType === GF_MediaType.GF_ISOM_MEDIA_SCENE) ??
      null
    );
  }

  /**
   * Get a sample from a track.
   */
  getSample(
    trackNumber: number,
    sampleNumber: number
  ): Effect.Effect<SampleData | null, ContentLoadError> {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self: MP4Reader = this;
    return Effect.gen(function* () {
      if (!self.filePtr) {
        return yield* Effect.fail(
          new ContentLoadError({
            message: "File not opened",
            url: "memory",
          })
        );
      }

      // Allocate space for the sample description index output
      const descIndexPtr = self.module._malloc(4);

      try {
        const samplePtr = self.module._gf_isom_get_sample(
          self.filePtr,
          trackNumber,
          sampleNumber,
          descIndexPtr
        );

        if (!samplePtr) {
          return null;
        }

        const descIndex = self.module.getValue(descIndexPtr, "i32");

        // GF_ISOSample structure layout:
        // - DTS: u64 (offset 0)
        // - CTS_Offset: s32 (offset 8)
        // - IsRAP: u8 (offset 12)
        // - data: u8* (offset 16 on 32-bit)
        // - dataLength: u32 (offset 20 on 32-bit)
        // Note: Actual offsets may vary by platform/alignment

        // For simplicity, we use ccall to get sample info
        // In a production build, we'd export dedicated accessor functions
        const dataPtr = self.module.getValue(samplePtr + 16, "i32");
        const dataLen = self.module.getValue(samplePtr + 20, "i32");

        // Copy sample data
        const data = new Uint8Array(dataLen);
        data.set(self.module.HEAPU8.subarray(dataPtr, dataPtr + dataLen));

        // Free the sample
        self.module._gf_isom_sample_del(samplePtr);

        return {
          trackNumber,
          sampleNumber,
          data,
          descIndex,
        };
      } finally {
        self.module._free(descIndexPtr);
      }
    });
  }

  /**
   * Convert media type to human-readable string.
   */
  private mediaTypeToString(type: number): string {
    switch (type) {
      case GF_MediaType.GF_ISOM_MEDIA_VISUAL:
        return "video";
      case GF_MediaType.GF_ISOM_MEDIA_AUDIO:
        return "audio";
      case GF_MediaType.GF_ISOM_MEDIA_SCENE:
        return "bifs";
      case GF_MediaType.GF_ISOM_MEDIA_OD:
        return "od";
      case GF_MediaType.GF_ISOM_MEDIA_TEXT:
        return "text";
      case GF_MediaType.GF_ISOM_MEDIA_HINT:
        return "hint";
      case GF_MediaType.GF_ISOM_MEDIA_META:
        return "meta";
      default:
        return `unknown(0x${type.toString(16)})`;
    }
  }

  /**
   * Close and release resources.
   */
  close(): void {
    if (this.filePtr) {
      this.module._gf_isom_close(this.filePtr);
      this.filePtr = 0;
    }
    if (this.dataPtr) {
      this.module._free(this.dataPtr);
      this.dataPtr = 0;
    }
  }
}
