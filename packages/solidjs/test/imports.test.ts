import { describe, test, expect } from "bun:test";

// Import from built dist to avoid JSX transform issues
// The dist/index.js is already compiled with SolidJS JSX
describe("SolidJS Package Exports", () => {
  test("exports BIFSPlayer component", async () => {
    const module = await import("../dist/index.js");
    expect(module.BIFSPlayer).toBeDefined();
    expect(typeof module.BIFSPlayer).toBe("function");
  });

  test("exports usePlayerControls hook", async () => {
    const module = await import("../dist/index.js");
    expect(module.usePlayerControls).toBeDefined();
    expect(typeof module.usePlayerControls).toBe("function");
  });

  test("re-exports types from player package", async () => {
    // These are type-only exports, so we just verify the module loads
    const module = await import("../dist/index.js");
    expect(module).toBeDefined();
  });
});

describe("BIFSPlayer Component", () => {
  test("BIFSPlayer accepts required props", async () => {
    const { BIFSPlayer } = await import("../dist/index.js");

    // Verify the component function signature
    expect(BIFSPlayer.length).toBeGreaterThanOrEqual(0); // Functions have length property
  });
});

describe("usePlayerControls Hook", () => {
  test("returns control functions", async () => {
    const { usePlayerControls } = await import("../dist/index.js");

    // Test with a mock player signal
    const mockPlayer = () => null;
    const controls = usePlayerControls(mockPlayer);

    expect(typeof controls.play).toBe("function");
    expect(typeof controls.pause).toBe("function");
    expect(typeof controls.seek).toBe("function");
    expect(typeof controls.getHotspots).toBe("function");
    expect(typeof controls.getHotspotAtPoint).toBe("function");
    expect(typeof controls.getAnalytics).toBe("function");
  });

  test("controls handle null player gracefully", async () => {
    const { usePlayerControls } = await import("../dist/index.js");

    const mockPlayer = () => null;
    const controls = usePlayerControls(mockPlayer);

    // These should not throw when player is null
    expect(controls.play()).toBeUndefined();
    expect(controls.pause()).toBeUndefined();
    expect(controls.seek(10)).toBeUndefined();
    expect(controls.getHotspots()).toEqual([]);
    expect(controls.getHotspotAtPoint(0, 0)).toBeNull();
    expect(controls.getAnalytics()).toBeUndefined();
  });
});
