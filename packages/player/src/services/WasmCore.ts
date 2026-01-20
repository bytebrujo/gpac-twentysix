import { Context, Effect, Layer, Ref } from "effect";
import { WasmLoadError } from "../errors/index.js";

/** WASM module interface (matches Emscripten output) */
export interface GPACWasmModule {
  _gf_bifs_decode: (dataPtr: number, dataLen: number) => number;
  _gf_scene_graph_new: () => number;
  _gf_scene_graph_del: (sgPtr: number) => void;
  _gf_compositor_render: (sgPtr: number, width: number, height: number) => void;
  _malloc: (size: number) => number;
  _free: (ptr: number) => void;
  HEAPU8: Uint8Array;
}

/** Internal state of the WASM core */
interface WasmCoreState {
  module: GPACWasmModule | null;
  sceneGraph: number;
  initialized: boolean;
}

/** Service for managing the WASM core module */
export class WasmCore extends Context.Tag("WasmCore")<
  WasmCore,
  {
    /** Load and initialize the WASM module */
    readonly initialize: (wasmUrl?: string) => Effect.Effect<void, WasmLoadError>;
    /** Check if WASM is initialized */
    readonly isInitialized: Effect.Effect<boolean>;
    /** Get the raw WASM module */
    readonly getModule: Effect.Effect<GPACWasmModule, WasmLoadError>;
    /** Decode BIFS data */
    readonly decodeBifs: (data: Uint8Array) => Effect.Effect<number, WasmLoadError>;
    /** Render frame to canvas */
    readonly render: (width: number, height: number) => Effect.Effect<void, WasmLoadError>;
    /** Cleanup resources */
    readonly cleanup: Effect.Effect<void>;
  }
>() {}

const DEFAULT_WASM_URL = "/gpac-core.wasm";

/** Create a live WasmCore service */
export const WasmCoreLive = Layer.effect(
  WasmCore,
  Effect.gen(function* () {
    const stateRef = yield* Ref.make<WasmCoreState>({
      module: null,
      sceneGraph: 0,
      initialized: false,
    });

    const loadWasmModule = (url: string): Effect.Effect<GPACWasmModule, WasmLoadError> =>
      Effect.tryPromise({
        try: async () => {
          const response = await fetch(url);
          if (!response.ok) {
            throw new Error(`Failed to fetch WASM: ${response.status}`);
          }
          const wasmBytes = await response.arrayBuffer();

          // Load as Emscripten module
          // In real implementation, this would use the generated JS loader
          const module = await WebAssembly.instantiate(wasmBytes, {
            env: {
              memory: new WebAssembly.Memory({ initial: 256, maximum: 4096 }),
            },
          });

          return module.instance.exports as unknown as GPACWasmModule;
        },
        catch: (error) =>
          new WasmLoadError({
            message: `Failed to load WASM module from ${url}`,
            cause: error,
          }),
      });

    return {
      initialize: (wasmUrl?: string) =>
        Effect.gen(function* () {
          const state = yield* Ref.get(stateRef);
          if (state.initialized) return;

          const module = yield* loadWasmModule(wasmUrl ?? DEFAULT_WASM_URL);
          const sceneGraph = module._gf_scene_graph_new();

          yield* Ref.set(stateRef, {
            module,
            sceneGraph,
            initialized: true,
          });
        }),

      isInitialized: Ref.get(stateRef).pipe(Effect.map((s) => s.initialized)),

      getModule: Effect.gen(function* () {
        const state = yield* Ref.get(stateRef);
        if (!state.module) {
          return yield* Effect.fail(
            new WasmLoadError({ message: "WASM module not initialized" })
          );
        }
        return state.module;
      }),

      decodeBifs: (data: Uint8Array) =>
        Effect.gen(function* () {
          const state = yield* Ref.get(stateRef);
          if (!state.module) {
            return yield* Effect.fail(
              new WasmLoadError({ message: "WASM module not initialized" })
            );
          }

          const { module } = state;
          const dataPtr = module._malloc(data.length);
          module.HEAPU8.set(data, dataPtr);

          const result = module._gf_bifs_decode(dataPtr, data.length);
          module._free(dataPtr);

          return result;
        }),

      render: (width: number, height: number) =>
        Effect.gen(function* () {
          const state = yield* Ref.get(stateRef);
          if (!state.module) {
            return yield* Effect.fail(
              new WasmLoadError({ message: "WASM module not initialized" })
            );
          }

          state.module._gf_compositor_render(state.sceneGraph, width, height);
        }),

      cleanup: Effect.gen(function* () {
        const state = yield* Ref.get(stateRef);
        if (state.module && state.sceneGraph) {
          state.module._gf_scene_graph_del(state.sceneGraph);
        }
        yield* Ref.set(stateRef, {
          module: null,
          sceneGraph: 0,
          initialized: false,
        });
      }),
    };
  })
);
