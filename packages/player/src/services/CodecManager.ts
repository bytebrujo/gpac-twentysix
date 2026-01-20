import { Context, Effect, Layer, Ref } from "effect";
import { CodecLoadError } from "../errors/index.js";

/** Supported codec identifiers */
export type CodecId = "h264" | "h265" | "av1" | "vp9";

/** State of a codec module */
interface CodecState {
  loaded: boolean;
  loading: boolean;
  module: WebAssembly.Module | null;
}

/** Service for lazy-loading codec modules */
export class CodecManager extends Context.Tag("CodecManager")<
  CodecManager,
  {
    /** Preload a codec (non-blocking) */
    readonly preload: (codecId: CodecId) => Effect.Effect<void, never>;
    /** Ensure a codec is loaded (blocks until ready) */
    readonly ensureCodec: (codecId: CodecId) => Effect.Effect<void, CodecLoadError>;
    /** Check if a codec is loaded */
    readonly isLoaded: (codecId: CodecId) => Effect.Effect<boolean>;
    /** Get list of loaded codecs */
    readonly getLoadedCodecs: Effect.Effect<readonly CodecId[]>;
  }
>() {}

const DEFAULT_CODECS_URL = "/codecs";

/** Create a live CodecManager service */
export const CodecManagerLive = (codecsUrl: string = DEFAULT_CODECS_URL) =>
  Layer.effect(
    CodecManager,
    Effect.gen(function* () {
      const codecsRef = yield* Ref.make<Map<CodecId, CodecState>>(new Map());
      const loadingPromises = new Map<CodecId, Promise<void>>();

      const loadCodec = (codecId: CodecId): Effect.Effect<void, CodecLoadError> =>
        Effect.tryPromise({
          try: async () => {
            const url = `${codecsUrl}/${codecId}.wasm`;
            const response = await fetch(url);
            if (!response.ok) {
              throw new Error(`HTTP ${response.status}`);
            }
            const module = await WebAssembly.compileStreaming(response);

            // Update state
            const codecs = await Effect.runPromise(Ref.get(codecsRef));
            codecs.set(codecId, { loaded: true, loading: false, module });
            await Effect.runPromise(Ref.set(codecsRef, codecs));
          },
          catch: (error) =>
            new CodecLoadError({
              codecId,
              message: `Failed to load codec ${codecId}`,
              cause: error,
            }),
        });

      return {
        preload: (codecId: CodecId) =>
          Effect.gen(function* () {
            const codecs = yield* Ref.get(codecsRef);
            const state = codecs.get(codecId);

            if (state?.loaded || state?.loading) return;

            // Mark as loading
            codecs.set(codecId, { loaded: false, loading: true, module: null });
            yield* Ref.set(codecsRef, codecs);

            // Start loading in background (fire and forget)
            Effect.runPromise(
              loadCodec(codecId).pipe(
                Effect.catchAll(() => Effect.void)
              )
            );
          }),

        ensureCodec: (codecId: CodecId) =>
          Effect.gen(function* () {
            const codecs = yield* Ref.get(codecsRef);
            const state = codecs.get(codecId);

            if (state?.loaded) return;

            // If already loading, wait for it
            if (loadingPromises.has(codecId)) {
              yield* Effect.tryPromise({
                try: () => loadingPromises.get(codecId)!,
                catch: () =>
                  new CodecLoadError({
                    codecId,
                    message: `Failed to load codec ${codecId}`,
                  }),
              });
              return;
            }

            // Start loading
            codecs.set(codecId, { loaded: false, loading: true, module: null });
            yield* Ref.set(codecsRef, codecs);

            const promise = Effect.runPromise(loadCodec(codecId));
            loadingPromises.set(codecId, promise);

            yield* Effect.tryPromise({
              try: () => promise,
              catch: () =>
                new CodecLoadError({
                  codecId,
                  message: `Failed to load codec ${codecId}`,
                }),
            });

            loadingPromises.delete(codecId);
          }),

        isLoaded: (codecId: CodecId) =>
          Ref.get(codecsRef).pipe(
            Effect.map((codecs) => codecs.get(codecId)?.loaded ?? false)
          ),

        getLoadedCodecs: Ref.get(codecsRef).pipe(
          Effect.map((codecs) =>
            Array.from(codecs.entries())
              .filter(([, state]) => state.loaded)
              .map(([id]) => id)
          )
        ),
      };
    })
  );
