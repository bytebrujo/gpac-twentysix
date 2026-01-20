/**
 * TypeScript type definitions for the GPAC WASM module.
 * These match the C API functions exported from GPAC.
 */

/** Emscripten module runtime methods */
export interface EmscriptenRuntime {
  ccall: (
    name: string,
    returnType: string | null,
    argTypes: string[],
    args: unknown[]
  ) => unknown;
  cwrap: (
    name: string,
    returnType: string | null,
    argTypes: string[]
  ) => (...args: unknown[]) => unknown;
  getValue: (ptr: number, type: string) => number;
  setValue: (ptr: number, value: number, type: string) => void;
  UTF8ToString: (ptr: number, maxLength?: number) => string;
  stringToUTF8: (str: string, ptr: number, maxLength: number) => void;
  lengthBytesUTF8: (str: string) => number;
  HEAPU8: Uint8Array;
  HEAP32: Int32Array;
  HEAPF64: Float64Array;
}

/** Raw GPAC WASM module exports */
export interface GPACWasmExports {
  // Memory management
  _malloc: (size: number) => number;
  _free: (ptr: number) => void;

  // BIFS Decoder
  _gf_bifs_decoder_new: (
    sgPtr: number,
    isCommand: number
  ) => number; // Returns BifsDecoder*
  _gf_bifs_decoder_del: (decoderPtr: number) => void;
  _gf_bifs_decoder_configure_stream: (
    decoderPtr: number,
    esId: number,
    decoderConfigPtr: number,
    decoderConfigLen: number,
    objectType: number
  ) => number; // Returns GF_Err
  _gf_bifs_decode_au: (
    decoderPtr: number,
    esId: number,
    dataPtr: number,
    dataLen: number,
    au_time: number
  ) => number; // Returns GF_Err

  // Scene Graph
  _gf_sg_new: () => number; // Returns GF_SceneGraph*
  _gf_sg_del: (sgPtr: number) => void;
  _gf_sg_get_root_node: (sgPtr: number) => number; // Returns GF_Node*

  // Node API
  _gf_node_get_name: (nodePtr: number) => number; // Returns char*
  _gf_node_get_id: (nodePtr: number) => number; // Returns u32
  _gf_node_get_tag: (nodePtr: number) => number; // Returns u32
  _gf_node_get_field_count: (nodePtr: number) => number; // Returns u32
  _gf_node_get_field: (
    nodePtr: number,
    fieldIndex: number,
    fieldInfoPtr: number
  ) => number; // Returns GF_Err

  // ISO Media (MP4)
  _gf_isom_open: (
    filePathPtr: number,
    openMode: number,
    tmpDirPtr: number
  ) => number; // Returns GF_ISOFile*
  _gf_isom_close: (filePtr: number) => void;
  _gf_isom_get_track_count: (filePtr: number) => number;
  _gf_isom_get_media_type: (
    filePtr: number,
    trackNumber: number
  ) => number; // Returns media type FourCC
  _gf_isom_get_sample: (
    filePtr: number,
    trackNumber: number,
    sampleNumber: number,
    sampleDescIndexPtr: number
  ) => number; // Returns GF_ISOSample*
  _gf_isom_sample_del: (samplePtr: number) => void;
}

/** Combined GPAC WASM module interface */
export interface GPACWasmModule extends GPACWasmExports, EmscriptenRuntime {}

/** GPAC error codes (from gpac/tools.h) */
export enum GF_Err {
  GF_OK = 0,
  GF_BAD_PARAM = -1,
  GF_OUT_OF_MEM = -2,
  GF_IO_ERR = -3,
  GF_NOT_SUPPORTED = -4,
  GF_URL_ERROR = -5,
  GF_CORRUPTED_DATA = -6,
  GF_SG_UNKNOWN_NODE = -7,
  GF_NON_COMPLIANT_BITSTREAM = -8,
  GF_FILTER_NOT_FOUND = -9,
  GF_PROFILE_NOT_SUPPORTED = -10,
  GF_NOT_READY = -11,
  GF_SCRIPT_ERROR = -12,
  GF_BUFFER_TOO_SMALL = -13,
  GF_REQUIRES_NEW_INSTANCE = -14,
  GF_PENDING_PACKET = -15,
  GF_EOS = -16,
}

/** Media type four-character codes */
export enum GF_MediaType {
  GF_ISOM_MEDIA_VISUAL = 0x76696465, // 'vide'
  GF_ISOM_MEDIA_AUDIO = 0x736f756e, // 'soun'
  GF_ISOM_MEDIA_HINT = 0x68696e74, // 'hint'
  GF_ISOM_MEDIA_META = 0x6d657461, // 'meta'
  GF_ISOM_MEDIA_TEXT = 0x74657874, // 'text'
  GF_ISOM_MEDIA_SCENE = 0x62696673, // 'bifs'
  GF_ISOM_MEDIA_OD = 0x6f647364, // 'odsm'
}

/** BIFS node tags (subset of commonly used ones) */
export enum GF_BIFS_NodeTag {
  TAG_MPEG4_Shape = 1,
  TAG_MPEG4_Transform2D = 2,
  TAG_MPEG4_OrderedGroup = 3,
  TAG_MPEG4_Rectangle = 4,
  TAG_MPEG4_Circle = 5,
  TAG_MPEG4_Material2D = 6,
  TAG_MPEG4_ImageTexture = 7,
  TAG_MPEG4_MovieTexture = 8,
  TAG_MPEG4_TouchSensor = 9,
  TAG_MPEG4_Anchor = 10,
}

/** Field info structure (matches GF_FieldInfo) */
export interface GF_FieldInfo {
  fieldIndex: number;
  fieldType: number;
  name: string;
  far_ptr: number;
}
