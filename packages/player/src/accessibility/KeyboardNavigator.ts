/**
 * Keyboard Navigation for BIFS Interactive Player
 *
 * Provides accessible keyboard navigation for hotspots:
 * - Tab/Shift+Tab to cycle through visible hotspots
 * - Enter/Space to activate focused hotspot
 * - Escape to clear focus
 * - Arrow keys for spatial navigation
 */

import type { Hotspot, InteractionEvent } from "../core/types.js";

/** Focus state for a hotspot */
export interface FocusState {
  /** Currently focused hotspot ID (null if none) */
  readonly focusedId: string | null;
  /** Index in the visible hotspots array */
  readonly focusedIndex: number;
  /** Whether focus ring should be visible */
  readonly showFocusRing: boolean;
}

/** Keyboard navigation options */
export interface KeyboardNavigatorOptions {
  /** Enable spatial navigation with arrow keys */
  spatialNavigation?: boolean;
  /** Callback when focus changes */
  onFocusChange?: (state: FocusState) => void;
  /** Callback when hotspot is activated */
  onActivate?: (event: InteractionEvent) => void;
  /** Get current video time */
  getCurrentTime?: () => number;
}

/**
 * Keyboard Navigator for hotspot accessibility
 *
 * @example
 * ```typescript
 * const navigator = new KeyboardNavigator({
 *   onFocusChange: (state) => renderer.setFocusedHotspot(state.focusedId),
 *   onActivate: (event) => handleInteraction(event),
 *   getCurrentTime: () => video.currentTime,
 * });
 *
 * // Update hotspots when they change
 * navigator.setHotspots(currentHotspots);
 *
 * // Attach to container element
 * navigator.attach(containerElement);
 * ```
 */
export class KeyboardNavigator {
  private hotspots: Hotspot[] = [];
  private focusedIndex = -1;
  private showFocusRing = false;
  private options: KeyboardNavigatorOptions;
  private attachedElement: HTMLElement | null = null;
  private boundHandleKeyDown: (e: KeyboardEvent) => void;
  private boundHandleFocusIn: () => void;
  private boundHandleFocusOut: () => void;

  constructor(options: KeyboardNavigatorOptions = {}) {
    this.options = options;
    this.boundHandleKeyDown = this.handleKeyDown.bind(this);
    this.boundHandleFocusIn = this.handleFocusIn.bind(this);
    this.boundHandleFocusOut = this.handleFocusOut.bind(this);
  }

  /**
   * Attach keyboard navigation to an element
   */
  attach(element: HTMLElement): void {
    if (this.attachedElement) {
      this.detach();
    }

    this.attachedElement = element;

    // Make element focusable if not already
    if (!element.hasAttribute("tabindex")) {
      element.setAttribute("tabindex", "0");
    }

    // Add ARIA attributes
    element.setAttribute("role", "application");
    element.setAttribute("aria-label", "Interactive video player");

    element.addEventListener("keydown", this.boundHandleKeyDown);
    element.addEventListener("focusin", this.boundHandleFocusIn);
    element.addEventListener("focusout", this.boundHandleFocusOut);
  }

  /**
   * Detach keyboard navigation
   */
  detach(): void {
    if (this.attachedElement) {
      this.attachedElement.removeEventListener("keydown", this.boundHandleKeyDown);
      this.attachedElement.removeEventListener("focusin", this.boundHandleFocusIn);
      this.attachedElement.removeEventListener("focusout", this.boundHandleFocusOut);
      this.attachedElement = null;
    }
  }

  /**
   * Update the list of hotspots
   */
  setHotspots(hotspots: Hotspot[]): void {
    // Capture the currently focused hotspot ID before updating
    const oldVisibleHotspots = this.getVisibleHotspots();
    const focusedId = this.focusedIndex >= 0 && this.focusedIndex < oldVisibleHotspots.length
      ? oldVisibleHotspots[this.focusedIndex].id
      : null;

    // Update hotspots
    this.hotspots = hotspots;

    // If we had a focused hotspot, check if it's still visible
    if (focusedId !== null) {
      const newVisibleHotspots = this.getVisibleHotspots();
      const newIndex = newVisibleHotspots.findIndex((h) => h.id === focusedId);

      if (newIndex < 0) {
        // Focused hotspot is no longer visible, clear focus
        this.clearFocus();
      } else if (newIndex !== this.focusedIndex) {
        // Update index if order changed
        this.focusedIndex = newIndex;
        this.notifyFocusChange();
      }
    }
  }

  /**
   * Get currently visible hotspots
   */
  getVisibleHotspots(): Hotspot[] {
    return this.hotspots.filter((h) => h.visible);
  }

  /**
   * Get the currently focused hotspot
   */
  getFocusedHotspot(): Hotspot | null {
    const visible = this.getVisibleHotspots();
    if (this.focusedIndex >= 0 && this.focusedIndex < visible.length) {
      return visible[this.focusedIndex];
    }
    return null;
  }

  /**
   * Get current focus state
   */
  getFocusState(): FocusState {
    const focused = this.getFocusedHotspot();
    return {
      focusedId: focused?.id ?? null,
      focusedIndex: this.focusedIndex,
      showFocusRing: this.showFocusRing,
    };
  }

  /**
   * Focus the next hotspot
   */
  focusNext(): void {
    const visible = this.getVisibleHotspots();
    if (visible.length === 0) return;

    this.showFocusRing = true;
    this.focusedIndex = (this.focusedIndex + 1) % visible.length;
    this.notifyFocusChange();
    this.announceHotspot(visible[this.focusedIndex]);
  }

  /**
   * Focus the previous hotspot
   */
  focusPrevious(): void {
    const visible = this.getVisibleHotspots();
    if (visible.length === 0) return;

    this.showFocusRing = true;
    this.focusedIndex =
      this.focusedIndex <= 0 ? visible.length - 1 : this.focusedIndex - 1;
    this.notifyFocusChange();
    this.announceHotspot(visible[this.focusedIndex]);
  }

  /**
   * Focus a specific hotspot by ID
   */
  focusHotspot(id: string): boolean {
    const visible = this.getVisibleHotspots();
    const index = visible.findIndex((h) => h.id === id);

    if (index >= 0) {
      this.showFocusRing = true;
      this.focusedIndex = index;
      this.notifyFocusChange();
      this.announceHotspot(visible[index]);
      return true;
    }
    return false;
  }

  /**
   * Clear focus
   */
  clearFocus(): void {
    if (this.focusedIndex >= 0 || this.showFocusRing) {
      this.focusedIndex = -1;
      this.showFocusRing = false;
      this.notifyFocusChange();
    }
  }

  /**
   * Activate the currently focused hotspot
   */
  activateFocused(): void {
    const hotspot = this.getFocusedHotspot();
    if (!hotspot) return;

    const event: InteractionEvent = {
      type: "click",
      hotspot,
      timestamp: Date.now(),
      videoTime: this.options.getCurrentTime?.() ?? 0,
    };

    this.options.onActivate?.(event);
  }

  /**
   * Handle keyboard events
   */
  private handleKeyDown(event: KeyboardEvent): void {
    switch (event.key) {
      case "Tab":
        event.preventDefault();
        if (event.shiftKey) {
          this.focusPrevious();
        } else {
          this.focusNext();
        }
        break;

      case "Enter":
      case " ":
        if (this.focusedIndex >= 0) {
          event.preventDefault();
          this.activateFocused();
        }
        break;

      case "Escape":
        this.clearFocus();
        break;

      case "ArrowUp":
      case "ArrowDown":
      case "ArrowLeft":
      case "ArrowRight":
        if (this.options.spatialNavigation) {
          event.preventDefault();
          this.handleArrowNavigation(event.key);
        }
        break;
    }
  }

  /**
   * Handle spatial arrow key navigation
   */
  private handleArrowNavigation(
    key: "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight"
  ): void {
    const visible = this.getVisibleHotspots();
    if (visible.length === 0) return;

    const current = this.getFocusedHotspot();
    if (!current) {
      // If nothing focused, focus first hotspot
      this.focusedIndex = 0;
      this.showFocusRing = true;
      this.notifyFocusChange();
      return;
    }

    // Find nearest hotspot in the direction
    const currentCenter = {
      x: current.bounds.x + current.bounds.width / 2,
      y: current.bounds.y + current.bounds.height / 2,
    };

    let bestCandidate: { hotspot: Hotspot; index: number; distance: number } | null = null;

    for (let index = 0; index < visible.length; index++) {
      const hotspot = visible[index];
      if (hotspot.id === current.id) continue;

      const center = {
        x: hotspot.bounds.x + hotspot.bounds.width / 2,
        y: hotspot.bounds.y + hotspot.bounds.height / 2,
      };

      const dx = center.x - currentCenter.x;
      const dy = center.y - currentCenter.y;

      // Check if hotspot is in the correct direction
      let isInDirection = false;
      switch (key) {
        case "ArrowUp":
          isInDirection = dy < 0 && Math.abs(dy) > Math.abs(dx);
          break;
        case "ArrowDown":
          isInDirection = dy > 0 && Math.abs(dy) > Math.abs(dx);
          break;
        case "ArrowLeft":
          isInDirection = dx < 0 && Math.abs(dx) > Math.abs(dy);
          break;
        case "ArrowRight":
          isInDirection = dx > 0 && Math.abs(dx) > Math.abs(dy);
          break;
      }

      if (isInDirection) {
        const distance = Math.sqrt(dx * dx + dy * dy);
        if (!bestCandidate || distance < bestCandidate.distance) {
          bestCandidate = { hotspot, index, distance };
        }
      }
    }

    if (bestCandidate) {
      this.focusedIndex = bestCandidate.index;
      this.showFocusRing = true;
      this.notifyFocusChange();
      this.announceHotspot(bestCandidate.hotspot);
    }
  }

  /**
   * Handle focus entering the container
   */
  private handleFocusIn(): void {
    // Show focus ring when container receives focus
    if (this.focusedIndex < 0 && this.getVisibleHotspots().length > 0) {
      // Auto-focus first hotspot when container is focused
      this.focusNext();
    } else {
      this.showFocusRing = true;
      this.notifyFocusChange();
    }
  }

  /**
   * Handle focus leaving the container
   */
  private handleFocusOut(): void {
    // Hide focus ring when container loses focus
    this.showFocusRing = false;
    this.notifyFocusChange();
  }

  /**
   * Notify listeners of focus change
   */
  private notifyFocusChange(): void {
    this.options.onFocusChange?.(this.getFocusState());
  }

  /**
   * Announce hotspot for screen readers
   */
  private announceHotspot(hotspot: Hotspot): void {
    // Skip if document is not available (e.g., in Node.js/test environment)
    if (typeof document === "undefined") return;

    // Create live region announcement
    const announcement = this.getHotspotAnnouncement(hotspot);

    let announcer = document.getElementById("gpac-sr-announcer");
    if (!announcer) {
      announcer = document.createElement("div");
      announcer.id = "gpac-sr-announcer";
      announcer.setAttribute("aria-live", "polite");
      announcer.setAttribute("aria-atomic", "true");
      announcer.style.cssText =
        "position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); border: 0;";
      document.body.appendChild(announcer);
    }

    // Clear and set new announcement
    announcer.textContent = "";
    requestAnimationFrame(() => {
      announcer!.textContent = announcement;
    });
  }

  /**
   * Generate screen reader announcement for a hotspot
   */
  private getHotspotAnnouncement(hotspot: Hotspot): string {
    const typeLabels: Record<string, string> = {
      button: "Button",
      link: "Link",
      product: "Product",
      custom: "Interactive element",
    };

    const label = (hotspot.metadata.label as string) ?? typeLabels[hotspot.type] ?? "Hotspot";
    const description = hotspot.metadata.description as string | undefined;

    let announcement = label;
    if (description) {
      announcement += `, ${description}`;
    }

    const visible = this.getVisibleHotspots();
    const position = this.focusedIndex + 1;
    announcement += `. ${position} of ${visible.length}`;

    return announcement;
  }

  /**
   * Dispose of navigator resources
   */
  dispose(): void {
    this.detach();

    // Remove announcer element (if document is available)
    if (typeof document !== "undefined") {
      const announcer = document.getElementById("gpac-sr-announcer");
      if (announcer) {
        announcer.remove();
      }
    }
  }
}
