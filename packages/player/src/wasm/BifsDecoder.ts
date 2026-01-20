/**
 * High-level BIFS decoder that wraps the GPAC WASM module.
 */

import { Effect } from "effect";
import { BifsDecodeError, WasmLoadError } from "../errors/index.js";
import type { GPACWasmModule } from "./types.js";
import { GF_Err } from "./types.js";
import { loadGPACModule, type LoaderOptions } from "./loader.js";

/** Decoded scene node representation */
export interface SceneNode {
  id: number;
  tag: number;
  name: string | null;
  children: SceneNode[];
  fields: NodeField[];
}

/** Node field value */
export interface NodeField {
  index: number;
  type: number;
  name: string;
  value: unknown;
}

/** BIFS decoder configuration */
export interface BifsDecoderConfig {
  /** Elementary stream ID */
  esId: number;
  /** Decoder config data (from MP4 decoder specific info) */
  decoderConfig?: Uint8Array;
  /** Object type indication */
  objectType?: number;
}

/**
 * BIFS Decoder class.
 * Provides high-level access to BIFS decoding functionality.
 */
export class BifsDecoder {
  private module: GPACWasmModule;
  private sceneGraphPtr: number = 0;
  private decoderPtr: number = 0;
  private _configured: boolean = false;

  private constructor(module: GPACWasmModule) {
    this.module = module;
  }

  /**
   * Create a new BIFS decoder instance.
   */
  static create(
    loaderOptions?: LoaderOptions
  ): Effect.Effect<BifsDecoder, WasmLoadError> {
    return Effect.gen(function* () {
      const module = yield* loadGPACModule(loaderOptions);
      const decoder = new BifsDecoder(module);
      decoder.initialize();
      return decoder;
    });
  }

  /**
   * Initialize the scene graph and decoder.
   */
  private initialize(): void {
    // Create scene graph
    this.sceneGraphPtr = this.module._gf_sg_new();
    if (!this.sceneGraphPtr) {
      throw new Error("Failed to create scene graph");
    }

    // Create BIFS decoder (not command mode)
    this.decoderPtr = this.module._gf_bifs_decoder_new(this.sceneGraphPtr, 0);
    if (!this.decoderPtr) {
      this.module._gf_sg_del(this.sceneGraphPtr);
      throw new Error("Failed to create BIFS decoder");
    }
  }

  /**
   * Configure the decoder stream.
   */
  configure(config: BifsDecoderConfig): Effect.Effect<void, BifsDecodeError> {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self: BifsDecoder = this;
    return Effect.gen(function* () {
      const { esId, decoderConfig, objectType = 1 } = config;

      let configPtr = 0;
      let configLen = 0;

      if (decoderConfig && decoderConfig.length > 0) {
        configPtr = self.module._malloc(decoderConfig.length);
        self.module.HEAPU8.set(decoderConfig, configPtr);
        configLen = decoderConfig.length;
      }

      try {
        const err = self.module._gf_bifs_decoder_configure_stream(
          self.decoderPtr,
          esId,
          configPtr,
          configLen,
          objectType
        );

        if (err !== GF_Err.GF_OK) {
          return yield* Effect.fail(
            new BifsDecodeError({
              message: `Failed to configure BIFS decoder: error ${err}`,
            })
          );
        }

        self._configured = true;
      } finally {
        if (configPtr) {
          self.module._free(configPtr);
        }
      }
    });
  }

  /**
   * Check if decoder is configured.
   */
  get configured(): boolean {
    return this._configured;
  }

  /**
   * Decode a BIFS access unit (frame).
   */
  decodeAU(
    data: Uint8Array,
    esId: number,
    timestamp: number = 0
  ): Effect.Effect<void, BifsDecodeError> {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self: BifsDecoder = this;
    return Effect.gen(function* () {
      if (!self._configured) {
        return yield* Effect.fail(
          new BifsDecodeError({
            message: "Decoder not configured. Call configure() first.",
          })
        );
      }

      const dataPtr = self.module._malloc(data.length);
      self.module.HEAPU8.set(data, dataPtr);

      try {
        const err = self.module._gf_bifs_decode_au(
          self.decoderPtr,
          esId,
          dataPtr,
          data.length,
          timestamp
        );

        if (err !== GF_Err.GF_OK) {
          return yield* Effect.fail(
            new BifsDecodeError({
              message: `BIFS decode failed: error ${err}`,
            })
          );
        }
      } finally {
        self.module._free(dataPtr);
      }
    });
  }

  /**
   * Get the root node of the decoded scene.
   */
  getRootNode(): SceneNode | null {
    const rootPtr = this.module._gf_sg_get_root_node(this.sceneGraphPtr);
    if (!rootPtr) {
      return null;
    }
    return this.nodeToJS(rootPtr);
  }

  /**
   * Convert a GPAC node pointer to a JavaScript object.
   */
  private nodeToJS(nodePtr: number): SceneNode {
    const id = this.module._gf_node_get_id(nodePtr);
    const tag = this.module._gf_node_get_tag(nodePtr);
    const namePtr = this.module._gf_node_get_name(nodePtr);
    const name = namePtr ? this.module.UTF8ToString(namePtr) : null;
    const fieldCount = this.module._gf_node_get_field_count(nodePtr);

    const fields: NodeField[] = [];
    const children: SceneNode[] = [];

    // Note: Full field parsing would require allocating GF_FieldInfo struct
    // and parsing based on field type. This is a simplified version.
    for (let i = 0; i < fieldCount; i++) {
      // In a full implementation, we would:
      // 1. Allocate GF_FieldInfo struct
      // 2. Call gf_node_get_field
      // 3. Parse field based on type
      // For now, we just record the field index
      fields.push({
        index: i,
        type: 0,
        name: `field_${i}`,
        value: null,
      });
    }

    return {
      id,
      tag,
      name,
      children,
      fields,
    };
  }

  /**
   * Get raw scene graph pointer (for advanced use).
   */
  getSceneGraphPtr(): number {
    return this.sceneGraphPtr;
  }

  /**
   * Cleanup and release resources.
   */
  destroy(): void {
    if (this.decoderPtr) {
      this.module._gf_bifs_decoder_del(this.decoderPtr);
      this.decoderPtr = 0;
    }
    if (this.sceneGraphPtr) {
      this.module._gf_sg_del(this.sceneGraphPtr);
      this.sceneGraphPtr = 0;
    }
    this._configured = false;
  }
}
