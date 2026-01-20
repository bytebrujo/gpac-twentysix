import { Context, Effect, Layer, Ref } from "effect";
import { WasmLoadError } from "../errors/index.js";
import type { GPACWasmModule } from "../wasm/types.js";
import { loadGPACModule, type LoaderOptions } from "../wasm/loader.js";
export type { GPACWasmModule } from "../wasm/types.js";

/** Internal state of the WASM core */
interface WasmCoreState {
  module: GPACWasmModule | null;
  sceneGraph: number;
  bifsDecoder: number;
  initialized: boolean;
}

/** Options for initializing WASM core */
export interface WasmCoreOptions extends LoaderOptions {}

/** Service for managing the WASM core module */
export class WasmCore extends Context.Tag("WasmCore")<
  WasmCore,
  {
    /** Load and initialize the WASM module */
    readonly initialize: (options?: WasmCoreOptions) => Effect.Effect<void, WasmLoadError>;
    /** Check if WASM is initialized */
    readonly isInitialized: Effect.Effect<boolean>;
    /** Get the raw WASM module */
    readonly getModule: Effect.Effect<GPACWasmModule, WasmLoadError>;
    /** Get the scene graph pointer */
    readonly getSceneGraph: Effect.Effect<number, WasmLoadError>;
    /** Get the BIFS decoder pointer */
    readonly getBifsDecoder: Effect.Effect<number, WasmLoadError>;
    /** Cleanup resources */
    readonly cleanup: Effect.Effect<void>;
  }
>() {}

/** Create a live WasmCore service */
export const WasmCoreLive = Layer.effect(
  WasmCore,
  Effect.gen(function* () {
    const stateRef = yield* Ref.make<WasmCoreState>({
      module: null,
      sceneGraph: 0,
      bifsDecoder: 0,
      initialized: false,
    });

    return {
      initialize: (options?: WasmCoreOptions) =>
        Effect.gen(function* () {
          const state = yield* Ref.get(stateRef);
          if (state.initialized) return;

          // Load WASM module using the new loader
          const module = yield* loadGPACModule(options);

          // Create scene graph
          const sceneGraph = module._gf_sg_new();
          if (!sceneGraph) {
            return yield* Effect.fail(
              new WasmLoadError({ message: "Failed to create scene graph" })
            );
          }

          // Create BIFS decoder (isCommand = 0)
          const bifsDecoder = module._gf_bifs_decoder_new(sceneGraph, 0);
          if (!bifsDecoder) {
            module._gf_sg_del(sceneGraph);
            return yield* Effect.fail(
              new WasmLoadError({ message: "Failed to create BIFS decoder" })
            );
          }

          yield* Ref.set(stateRef, {
            module,
            sceneGraph,
            bifsDecoder,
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

      getSceneGraph: Effect.gen(function* () {
        const state = yield* Ref.get(stateRef);
        if (!state.sceneGraph) {
          return yield* Effect.fail(
            new WasmLoadError({ message: "Scene graph not initialized" })
          );
        }
        return state.sceneGraph;
      }),

      getBifsDecoder: Effect.gen(function* () {
        const state = yield* Ref.get(stateRef);
        if (!state.bifsDecoder) {
          return yield* Effect.fail(
            new WasmLoadError({ message: "BIFS decoder not initialized" })
          );
        }
        return state.bifsDecoder;
      }),

      cleanup: Effect.gen(function* () {
        const state = yield* Ref.get(stateRef);
        if (state.module) {
          if (state.bifsDecoder) {
            state.module._gf_bifs_decoder_del(state.bifsDecoder);
          }
          if (state.sceneGraph) {
            state.module._gf_sg_del(state.sceneGraph);
          }
        }
        yield* Ref.set(stateRef, {
          module: null,
          sceneGraph: 0,
          bifsDecoder: 0,
          initialized: false,
        });
      }),
    };
  })
);
