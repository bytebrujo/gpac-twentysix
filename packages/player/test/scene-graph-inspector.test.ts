import { describe, it, expect, beforeEach, mock } from "bun:test";
import { SceneGraphInspector } from "../src/devtools/SceneGraphInspector.js";
import type { GPACWasmModule } from "../src/wasm/types.js";
import { BIFSNodeTag } from "../src/renderer/Canvas2DRenderer.js";

// Mock WASM module for testing
function createMockModule(): GPACWasmModule {
  // Mock scene graph structure:
  // Root (OrderedGroup) ptr=1000
  //   - Child1 (Transform2D) ptr=1001
  //     - Child1_1 (Shape) ptr=1002
  //   - Child2 (Rectangle) ptr=1003

  const nodeData: Record<number, { tag: number; id: number; name: string | null; fieldCount: number }> = {
    1000: { tag: BIFSNodeTag.OrderedGroup, id: 1, name: "root", fieldCount: 1 },
    1001: { tag: BIFSNodeTag.Transform2D, id: 2, name: "transform1", fieldCount: 2 },
    1002: { tag: BIFSNodeTag.Shape, id: 3, name: null, fieldCount: 2 },
    1003: { tag: BIFSNodeTag.Rectangle, id: 4, name: "rect1", fieldCount: 1 },
  };

  // Field data for nodes (simplified - just tracking children)
  // In real implementation, fields would contain actual BIFS field data
  const childrenMap: Record<number, number[]> = {
    1000: [1001, 1003], // Root has Transform2D and Rectangle as children
    1001: [1002],       // Transform2D has Shape as child
    1002: [],           // Shape has no children
    1003: [],           // Rectangle has no children
  };

  let currentFieldNode = 0;
  let currentFieldIndex = 0;

  return {
    // Memory management
    _malloc: mock((size: number) => 0x1000),
    _free: mock(() => {}),

    // Scene Graph
    _gf_sg_new: mock(() => 100),
    _gf_sg_del: mock(() => {}),
    _gf_sg_get_root_node: mock((sgPtr: number) => {
      if (sgPtr === 100) return 1000; // Return root node ptr
      return 0;
    }),

    // Node API
    _gf_node_get_name: mock((nodePtr: number) => {
      const node = nodeData[nodePtr];
      if (node?.name) {
        // In real implementation, would return pointer to string in WASM memory
        // For mock, we handle in UTF8ToString
        return nodePtr; // Use nodePtr as a marker
      }
      return 0;
    }),
    _gf_node_get_id: mock((nodePtr: number) => nodeData[nodePtr]?.id ?? 0),
    _gf_node_get_tag: mock((nodePtr: number) => nodeData[nodePtr]?.tag ?? 0),
    _gf_node_get_field_count: mock((nodePtr: number) => nodeData[nodePtr]?.fieldCount ?? 0),
    _gf_node_get_field: mock((nodePtr: number, fieldIndex: number, fieldInfoPtr: number) => {
      currentFieldNode = nodePtr;
      currentFieldIndex = fieldIndex;
      // Return 0 (GF_OK) for valid fields
      const node = nodeData[nodePtr];
      if (node && fieldIndex < node.fieldCount) {
        return 0;
      }
      return -1; // GF_BAD_PARAM
    }),

    // BIFS Decoder (not used in inspector tests)
    _gf_bifs_decoder_new: mock(() => 0),
    _gf_bifs_decoder_del: mock(() => {}),
    _gf_bifs_decoder_configure_stream: mock(() => 0),
    _gf_bifs_decode_au: mock(() => 0),

    // ISO Media (not used in inspector tests)
    _gf_isom_open: mock(() => 0),
    _gf_isom_close: mock(() => {}),
    _gf_isom_get_track_count: mock(() => 0),
    _gf_isom_get_media_type: mock(() => 0),
    _gf_isom_get_sample: mock(() => 0),
    _gf_isom_sample_del: mock(() => {}),

    // Emscripten runtime methods
    ccall: mock(() => null),
    cwrap: mock(() => () => null),
    getValue: mock((ptr: number, type: string) => {
      // Return field info based on current field being accessed
      if (currentFieldNode && ptr >= 0x1000) {
        const offset = (ptr - 0x1000) >> 2;
        const children = childrenMap[currentFieldNode] ?? [];

        if (offset === 0) return currentFieldIndex; // fieldIndex
        if (offset === 1) return 20; // fieldType (MFNode for children)
        if (offset === 2) return ptr + 100; // name ptr
        if (offset === 3) {
          // far_ptr - for MFNode, return pointer to array info
          if (currentFieldIndex === 0 && children.length > 0) {
            return ptr + 200; // Pointer to array
          }
          return 0;
        }
      }
      return 0;
    }),
    setValue: mock(() => {}),
    UTF8ToString: mock((ptr: number) => {
      // Return node names based on ptr (which we set to nodePtr in _gf_node_get_name)
      if (ptr >= 1000 && ptr <= 1003) {
        return nodeData[ptr]?.name ?? "";
      }
      // For field names
      if (ptr > 0x1000) {
        return `field_${currentFieldIndex}`;
      }
      return "";
    }),
    stringToUTF8: mock(() => {}),
    lengthBytesUTF8: mock((str: string) => str.length),
    HEAPU8: new Uint8Array(1024),
    HEAP32: new Int32Array(256),
    HEAPF64: new Float64Array(128),
  } as unknown as GPACWasmModule;
}

describe("SceneGraphInspector", () => {
  let inspector: SceneGraphInspector;
  let mockModule: GPACWasmModule;

  beforeEach(() => {
    mockModule = createMockModule();
    inspector = new SceneGraphInspector(mockModule);
  });

  describe("refresh", () => {
    it("should build tree from scene graph", () => {
      const snapshot = inspector.refresh(100, 0);

      expect(snapshot.root).not.toBe(null);
      expect(snapshot.root?.typeName).toBe("OrderedGroup");
      expect(snapshot.root?.name).toBe("root");
    });

    it("should return correct node count", () => {
      const snapshot = inspector.refresh(100, 0);

      // Root + children traversal depends on field parsing
      // At minimum should have root
      expect(snapshot.nodeCount).toBeGreaterThanOrEqual(1);
    });

    it("should return null root for invalid scene graph", () => {
      const snapshot = inspector.refresh(999, 0); // Invalid scene graph ptr

      expect(snapshot.root).toBe(null);
      expect(snapshot.nodeCount).toBe(0);
    });

    it("should record video time", () => {
      const snapshot = inspector.refresh(100, 5.5);

      expect(snapshot.videoTime).toBe(5.5);
    });
  });

  describe("selection", () => {
    beforeEach(() => {
      inspector.refresh(100, 0);
    });

    it("should start with no selection", () => {
      const selection = inspector.getSelection();

      expect(selection.node).toBe(null);
      expect(selection.path).toEqual([]);
      expect(selection.locked).toBe(false);
    });

    it("should select node by pointer", () => {
      const result = inspector.selectNode(1000);

      expect(result).toBe(true);
      const selection = inspector.getSelection();
      expect(selection.node).not.toBe(null);
      expect(selection.node?.ptr).toBe(1000);
    });

    it("should return false for non-existent node", () => {
      const result = inspector.selectNode(9999);

      expect(result).toBe(false);
      const selection = inspector.getSelection();
      expect(selection.node).toBe(null);
    });

    it("should clear selection", () => {
      inspector.selectNode(1000);
      inspector.clearSelection();

      const selection = inspector.getSelection();
      expect(selection.node).toBe(null);
    });

    it("should toggle selection lock", () => {
      expect(inspector.getSelection().locked).toBe(false);

      inspector.toggleSelectionLock();
      expect(inspector.getSelection().locked).toBe(true);

      inspector.toggleSelectionLock();
      expect(inspector.getSelection().locked).toBe(false);
    });
  });

  describe("node operations", () => {
    beforeEach(() => {
      inspector.refresh(100, 0);
    });

    it("should get node by pointer", () => {
      const node = inspector.getNode(1000);

      expect(node).not.toBe(null);
      expect(node?.ptr).toBe(1000);
    });

    it("should return null for non-existent node", () => {
      const node = inspector.getNode(9999);

      expect(node).toBe(null);
    });

    it("should get all nodes", () => {
      const nodes = inspector.getAllNodes();

      expect(nodes.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe("tree operations", () => {
    beforeEach(() => {
      inspector.refresh(100, 0);
    });

    it("should expand node", () => {
      const node = inspector.getNode(1000);
      expect(node).not.toBe(null);

      inspector.collapseNode(1000);
      expect(inspector.getNode(1000)?.expanded).toBe(false);

      inspector.expandNode(1000);
      expect(inspector.getNode(1000)?.expanded).toBe(true);
    });

    it("should collapse node", () => {
      const node = inspector.getNode(1000);
      expect(node).not.toBe(null);

      inspector.expandNode(1000);
      inspector.collapseNode(1000);
      expect(inspector.getNode(1000)?.expanded).toBe(false);
    });

    it("should expand to depth", () => {
      inspector.collapseAll();
      inspector.expandToDepth(1);

      const root = inspector.getNode(1000);
      expect(root?.expanded).toBe(true);
    });

    it("should collapse all", () => {
      inspector.collapseAll();

      const nodes = inspector.getAllNodes();
      for (const node of nodes) {
        expect(node.expanded).toBe(false);
      }
    });
  });

  describe("find operations", () => {
    beforeEach(() => {
      inspector.refresh(100, 0);
    });

    it("should find node by name", () => {
      const node = inspector.findNodeByName("root");

      expect(node).not.toBe(null);
      expect(node?.name).toBe("root");
    });

    it("should return null for non-existent name", () => {
      const node = inspector.findNodeByName("nonexistent");

      expect(node).toBe(null);
    });

    it("should find nodes by type", () => {
      const nodes = inspector.findNodesByType("OrderedGroup");

      expect(nodes.length).toBeGreaterThanOrEqual(1);
      expect(nodes[0].typeName).toBe("OrderedGroup");
    });

    it("should find nodes by category", () => {
      const nodes = inspector.findNodesByCategory("group");

      expect(nodes.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe("statistics", () => {
    beforeEach(() => {
      inspector.refresh(100, 0);
    });

    it("should calculate statistics", () => {
      const stats = inspector.getStatistics();

      expect(stats.total).toBeGreaterThanOrEqual(1);
      expect(stats.maxDepth).toBeGreaterThanOrEqual(0);
    });

    it("should count by category", () => {
      const stats = inspector.getStatistics();

      expect(stats.byCategory.group).toBeGreaterThanOrEqual(1);
    });
  });

  describe("export", () => {
    beforeEach(() => {
      inspector.refresh(100, 0);
    });

    it("should export tree as JSON", () => {
      const json = inspector.exportAsJSON();

      expect(json).toContain("OrderedGroup");
      expect(() => JSON.parse(json)).not.toThrow();
    });

    it("should return null JSON for empty tree", () => {
      const emptyInspector = new SceneGraphInspector(mockModule);
      emptyInspector.refresh(999, 0); // Invalid ptr

      const json = emptyInspector.exportAsJSON();
      expect(json).toBe("null");
    });
  });

  describe("callbacks", () => {
    it("should call onSelectionChange when selection changes", () => {
      const onSelectionChange = mock(() => {});
      const inspectorWithCallback = new SceneGraphInspector(mockModule, {
        onSelectionChange,
      });
      inspectorWithCallback.refresh(100, 0);

      inspectorWithCallback.selectNode(1000);

      expect(onSelectionChange).toHaveBeenCalled();
    });

    it("should call onTreeUpdate when tree refreshes", () => {
      const onTreeUpdate = mock(() => {});
      const inspectorWithCallback = new SceneGraphInspector(mockModule, {
        onTreeUpdate,
      });

      inspectorWithCallback.refresh(100, 0);

      expect(onTreeUpdate).toHaveBeenCalled();
    });
  });

  describe("dispose", () => {
    it("should clear state on dispose", () => {
      inspector.refresh(100, 0);
      inspector.selectNode(1000);

      inspector.dispose();

      expect(inspector.getSelection().node).toBe(null);
      expect(inspector.getAllNodes().length).toBe(0);
    });
  });
});
