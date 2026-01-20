import { describe, test, expect } from "bun:test";
import {
  GPACInteractivePlayer,
  WasmLoadError,
  CodecLoadError,
  BifsDecodeError,
  ContentLoadError,
  type Hotspot,
  type PlayerState,
  type InteractionEvent,
  type PlayerOptions,
} from "../src/index.js";

describe("Player Types", () => {
  test("PlayerState types are correct", () => {
    const idle: PlayerState = { _tag: "idle" };
    const loading: PlayerState = { _tag: "loading", progress: 50 };
    const ready: PlayerState = { _tag: "ready" };
    const playing: PlayerState = { _tag: "playing", currentTime: 10.5 };
    const paused: PlayerState = { _tag: "paused", currentTime: 10.5 };
    const error: PlayerState = { _tag: "error", error: "Something went wrong" };

    expect(idle._tag).toBe("idle");
    expect(loading._tag).toBe("loading");
    expect(loading.progress).toBe(50);
    expect(ready._tag).toBe("ready");
    expect(playing._tag).toBe("playing");
    expect(paused._tag).toBe("paused");
    expect(error._tag).toBe("error");
  });

  test("Hotspot type is correct", () => {
    const hotspot: Hotspot = {
      id: "hotspot-1",
      type: "product",
      bounds: { x: 100, y: 100, width: 50, height: 50 },
      visible: true,
      activeTimeRange: { start: 0, end: 30 },
      metadata: { productId: "abc123", price: 29.99 },
    };

    expect(hotspot.id).toBe("hotspot-1");
    expect(hotspot.type).toBe("product");
    expect(hotspot.bounds.width).toBe(50);
    expect(hotspot.visible).toBe(true);
  });

  test("InteractionEvent type is correct", () => {
    const hotspot: Hotspot = {
      id: "btn-1",
      type: "button",
      bounds: { x: 0, y: 0, width: 100, height: 40 },
      visible: true,
      activeTimeRange: { start: 0, end: 60 },
      metadata: {},
    };

    const event: InteractionEvent = {
      type: "click",
      hotspot,
      timestamp: Date.now(),
      videoTime: 15.5,
    };

    expect(event.type).toBe("click");
    expect(event.hotspot.id).toBe("btn-1");
    expect(event.videoTime).toBe(15.5);
  });
});

describe("Error Types", () => {
  test("WasmLoadError has correct structure", () => {
    const error = new WasmLoadError({
      message: "Failed to load WASM",
      cause: new Error("Network error"),
    });

    expect(error._tag).toBe("WasmLoadError");
    expect(error.message).toBe("Failed to load WASM");
    expect(error.cause).toBeInstanceOf(Error);
  });

  test("CodecLoadError has correct structure", () => {
    const error = new CodecLoadError({
      codecId: "h265",
      message: "Codec not supported",
    });

    expect(error._tag).toBe("CodecLoadError");
    expect(error.codecId).toBe("h265");
    expect(error.message).toBe("Codec not supported");
  });

  test("BifsDecodeError has correct structure", () => {
    const error = new BifsDecodeError({
      message: "Invalid BIFS data",
      offset: 1024,
    });

    expect(error._tag).toBe("BifsDecodeError");
    expect(error.message).toBe("Invalid BIFS data");
    expect(error.offset).toBe(1024);
  });

  test("ContentLoadError has correct structure", () => {
    const error = new ContentLoadError({
      url: "https://example.com/video.mp4",
      message: "Not found",
      status: 404,
    });

    expect(error._tag).toBe("ContentLoadError");
    expect(error.url).toBe("https://example.com/video.mp4");
    expect(error.status).toBe(404);
  });
});

describe("GPACInteractivePlayer", () => {
  test("GPACInteractivePlayer class exists", () => {
    expect(GPACInteractivePlayer).toBeDefined();
    expect(typeof GPACInteractivePlayer.create).toBe("function");
  });

  test("PlayerOptions type is correct", () => {
    // This is a type check - if it compiles, the type is correct
    const mockContainer = {} as HTMLElement;
    const options: PlayerOptions = {
      container: mockContainer,
      analytics: true,
      performanceTier: "high",
      wasmUrl: "/custom/gpac-core.wasm",
      codecsUrl: "/custom/codecs",
    };

    expect(options.container).toBe(mockContainer);
    expect(options.performanceTier).toBe("high");
  });
});
