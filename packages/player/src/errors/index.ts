import { Data } from "effect";

/** Error loading the WASM core module */
export class WasmLoadError extends Data.TaggedError("WasmLoadError")<{
  readonly message: string;
  readonly cause?: unknown;
}> {}

/** Error loading a codec module */
export class CodecLoadError extends Data.TaggedError("CodecLoadError")<{
  readonly codecId: string;
  readonly message: string;
  readonly cause?: unknown;
}> {}

/** Error decoding BIFS content */
export class BifsDecodeError extends Data.TaggedError("BifsDecodeError")<{
  readonly message: string;
  readonly offset?: number;
}> {}

/** Error loading video content */
export class ContentLoadError extends Data.TaggedError("ContentLoadError")<{
  readonly url: string;
  readonly message: string;
  readonly status?: number;
}> {}

/** Error during scene graph operations */
export class SceneGraphError extends Data.TaggedError("SceneGraphError")<{
  readonly operation: string;
  readonly message: string;
}> {}

/** Error during rendering */
export class RenderError extends Data.TaggedError("RenderError")<{
  readonly message: string;
  readonly cause?: unknown;
}> {}

/** Union of all player errors */
export type PlayerError =
  | WasmLoadError
  | CodecLoadError
  | BifsDecodeError
  | ContentLoadError
  | SceneGraphError
  | RenderError;
