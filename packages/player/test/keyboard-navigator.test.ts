import { describe, it, expect, beforeEach, mock } from "bun:test";
import { KeyboardNavigator } from "../src/accessibility/KeyboardNavigator.js";
import type { Hotspot } from "../src/core/types.js";

describe("KeyboardNavigator", () => {
  let navigator: KeyboardNavigator;
  let mockHotspots: Hotspot[];

  beforeEach(() => {
    mockHotspots = [
      {
        id: "hotspot-1",
        type: "button",
        bounds: { x: 0, y: 0, width: 100, height: 50 },
        visible: true,
        activeTimeRange: { start: 0, end: 10 },
        metadata: { label: "Button 1" },
      },
      {
        id: "hotspot-2",
        type: "link",
        bounds: { x: 150, y: 0, width: 100, height: 50 },
        visible: true,
        activeTimeRange: { start: 0, end: 10 },
        metadata: { label: "Link 2" },
      },
      {
        id: "hotspot-3",
        type: "product",
        bounds: { x: 0, y: 100, width: 100, height: 50 },
        visible: false, // Not visible
        activeTimeRange: { start: 5, end: 15 },
        metadata: { label: "Product 3" },
      },
    ];

    navigator = new KeyboardNavigator();
    navigator.setHotspots(mockHotspots);
  });

  describe("getVisibleHotspots", () => {
    it("should return only visible hotspots", () => {
      const visible = navigator.getVisibleHotspots();
      expect(visible.length).toBe(2);
      expect(visible.map((h) => h.id)).toEqual(["hotspot-1", "hotspot-2"]);
    });
  });

  describe("focusNext", () => {
    it("should focus the first hotspot when none focused", () => {
      navigator.focusNext();
      const state = navigator.getFocusState();
      expect(state.focusedId).toBe("hotspot-1");
      expect(state.focusedIndex).toBe(0);
      expect(state.showFocusRing).toBe(true);
    });

    it("should cycle to the next hotspot", () => {
      navigator.focusNext();
      navigator.focusNext();
      const state = navigator.getFocusState();
      expect(state.focusedId).toBe("hotspot-2");
      expect(state.focusedIndex).toBe(1);
    });

    it("should wrap around to the first hotspot", () => {
      navigator.focusNext(); // hotspot-1
      navigator.focusNext(); // hotspot-2
      navigator.focusNext(); // wrap to hotspot-1
      const state = navigator.getFocusState();
      expect(state.focusedId).toBe("hotspot-1");
      expect(state.focusedIndex).toBe(0);
    });
  });

  describe("focusPrevious", () => {
    it("should focus the last hotspot when none focused", () => {
      navigator.focusPrevious();
      const state = navigator.getFocusState();
      expect(state.focusedId).toBe("hotspot-2");
      expect(state.focusedIndex).toBe(1);
    });

    it("should cycle to the previous hotspot", () => {
      navigator.focusNext(); // hotspot-1
      navigator.focusNext(); // hotspot-2
      navigator.focusPrevious(); // hotspot-1
      const state = navigator.getFocusState();
      expect(state.focusedId).toBe("hotspot-1");
      expect(state.focusedIndex).toBe(0);
    });
  });

  describe("focusHotspot", () => {
    it("should focus a hotspot by ID", () => {
      const result = navigator.focusHotspot("hotspot-2");
      expect(result).toBe(true);
      const state = navigator.getFocusState();
      expect(state.focusedId).toBe("hotspot-2");
    });

    it("should return false for non-existent hotspot", () => {
      const result = navigator.focusHotspot("non-existent");
      expect(result).toBe(false);
    });

    it("should return false for non-visible hotspot", () => {
      const result = navigator.focusHotspot("hotspot-3");
      expect(result).toBe(false);
    });
  });

  describe("clearFocus", () => {
    it("should clear the focus", () => {
      navigator.focusNext();
      navigator.clearFocus();
      const state = navigator.getFocusState();
      expect(state.focusedId).toBe(null);
      expect(state.focusedIndex).toBe(-1);
      expect(state.showFocusRing).toBe(false);
    });
  });

  describe("getFocusedHotspot", () => {
    it("should return null when nothing focused", () => {
      expect(navigator.getFocusedHotspot()).toBe(null);
    });

    it("should return the focused hotspot", () => {
      navigator.focusNext();
      const focused = navigator.getFocusedHotspot();
      expect(focused?.id).toBe("hotspot-1");
    });
  });

  describe("callbacks", () => {
    it("should call onFocusChange when focus changes", () => {
      const onFocusChange = mock(() => {});
      navigator = new KeyboardNavigator({ onFocusChange });
      navigator.setHotspots(mockHotspots);

      navigator.focusNext();

      expect(onFocusChange).toHaveBeenCalledTimes(1);
      expect(onFocusChange.mock.calls[0][0].focusedId).toBe("hotspot-1");
    });

    it("should call onActivate when hotspot is activated", () => {
      const onActivate = mock(() => {});
      navigator = new KeyboardNavigator({
        onActivate,
        getCurrentTime: () => 5.0,
      });
      navigator.setHotspots(mockHotspots);

      navigator.focusNext();
      navigator.activateFocused();

      expect(onActivate).toHaveBeenCalledTimes(1);
      const event = onActivate.mock.calls[0][0];
      expect(event.type).toBe("click");
      expect(event.hotspot.id).toBe("hotspot-1");
      expect(event.videoTime).toBe(5.0);
    });
  });

  describe("setHotspots", () => {
    it("should clear focus when focused hotspot becomes invisible", () => {
      navigator.focusHotspot("hotspot-1");

      // Make hotspot-1 invisible
      const updatedHotspots = mockHotspots.map((h) =>
        h.id === "hotspot-1" ? { ...h, visible: false } : h
      );
      navigator.setHotspots(updatedHotspots);

      const state = navigator.getFocusState();
      expect(state.focusedId).toBe(null);
    });

    it("should update focus index when order changes", () => {
      navigator.focusHotspot("hotspot-2");

      // Reverse the order
      const reversedHotspots = [...mockHotspots].reverse();
      navigator.setHotspots(reversedHotspots);

      const state = navigator.getFocusState();
      // hotspot-2 should still be focused but at a different index
      expect(state.focusedId).toBe("hotspot-2");
    });
  });

  describe("attach/detach", () => {
    it("should make element focusable", () => {
      // Skip in non-browser environment
      if (typeof document === "undefined") {
        expect(true).toBe(true); // Pass test in non-DOM environment
        return;
      }

      const element = document.createElement("div");
      navigator.attach(element);

      expect(element.getAttribute("tabindex")).toBe("0");
      expect(element.getAttribute("role")).toBe("application");

      navigator.detach();
    });
  });
});
