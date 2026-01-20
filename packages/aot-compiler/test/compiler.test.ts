import { describe, expect, it } from "bun:test";
import { compile, analyzeSource } from "../src/index.js";

describe("AOT Compiler", () => {
  describe("analyzeSource", () => {
    it("should detect forbidden eval() usage", () => {
      const result = analyzeSource(`eval("code")`);
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === "FORBIDDEN_PATTERN")).toBe(true);
    });

    it("should detect forbidden setTimeout usage", () => {
      const result = analyzeSource(`setTimeout(() => {}, 1000)`);
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.message.includes("setTimeout"))).toBe(true);
    });

    it("should detect dynamic property access", () => {
      const result = analyzeSource(`const val = obj[propName];`);
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === "DYNAMIC_PROPERTY_ACCESS")).toBe(true);
    });

    it("should allow literal property access", () => {
      const result = analyzeSource(`const val = obj["opacity"];`);
      expect(result.valid).toBe(true);
    });

    it("should warn about closures", () => {
      const result = analyzeSource(`const fn = () => { return 42; };`);
      expect(result.valid).toBe(true);
      expect(result.warnings.some((w) => w.code === "CLOSURE_WARNING")).toBe(true);
    });

    it("should pass valid simple assignments", () => {
      const result = analyzeSource(`node.opacity = 0.5;`);
      expect(result.valid).toBe(true);
      expect(result.errors.length).toBe(0);
    });
  });

  describe("compile", () => {
    it("should compile simple property assignment", () => {
      const result = compile(`node.opacity = 0.5;`);
      expect(result.success).toBe(true);
      expect(result.operations.length).toBe(1);
      expect(result.operations[0]).toEqual({
        type: "setField",
        nodeId: "node",
        field: "opacity",
        value: 0.5,
      });
    });

    it("should compile boolean assignment", () => {
      const result = compile(`hotspot.visible = true;`);
      expect(result.success).toBe(true);
      expect(result.operations[0]).toEqual({
        type: "setField",
        nodeId: "hotspot",
        field: "visible",
        value: true,
      });
    });

    it("should compile string assignment", () => {
      const result = compile(`button.label = "Click me";`);
      expect(result.success).toBe(true);
      expect(result.operations[0]).toEqual({
        type: "setField",
        nodeId: "button",
        field: "label",
        value: "Click me",
      });
    });

    it("should compile point value assignment", () => {
      const result = compile(`sprite.position = { x: 100, y: 200 };`);
      expect(result.success).toBe(true);
      expect(result.operations[0]).toEqual({
        type: "setField",
        nodeId: "sprite",
        field: "position",
        value: { x: 100, y: 200 },
      });
    });

    it("should compile color value assignment", () => {
      const result = compile(`shape.color = { r: 255, g: 128, b: 0 };`);
      expect(result.success).toBe(true);
      expect(result.operations[0]).toEqual({
        type: "setField",
        nodeId: "shape",
        field: "color",
        value: { r: 255, g: 128, b: 0, a: undefined },
      });
    });

    it("should compile if statement", () => {
      const result = compile(`
        if (event.type === "click") {
          button.opacity = 1.0;
        }
      `);
      expect(result.success).toBe(true);
      expect(result.operations.length).toBe(1);
      expect(result.operations[0].type).toBe("conditional");

      const conditional = result.operations[0] as { type: "conditional"; thenOps: unknown[] };
      expect(conditional.thenOps.length).toBe(1);
    });

    it("should compile if-else statement", () => {
      const result = compile(`
        if (active) {
          node.opacity = 1.0;
        } else {
          node.opacity = 0.5;
        }
      `);
      expect(result.success).toBe(true);
      const op = result.operations[0] as {
        type: "conditional";
        thenOps: unknown[];
        elseOps?: unknown[];
      };
      expect(op.thenOps.length).toBe(1);
      expect(op.elseOps?.length).toBe(1);
    });

    it("should compile for-of loop", () => {
      const result = compile(`
        for (const h of hotspots) {
          h.visible = true;
        }
      `);
      expect(result.success).toBe(true);
      expect(result.operations[0].type).toBe("loop");

      const loop = result.operations[0] as {
        type: "loop";
        iteratorVar: string;
        collection: string;
      };
      expect(loop.iteratorVar).toBe("h");
      expect(loop.collection).toBe("hotspots");
    });

    it("should compile variable declaration with getField", () => {
      const result = compile(`const opacity = node.opacity;`);
      expect(result.success).toBe(true);
      expect(result.operations[0]).toEqual({
        type: "getField",
        nodeId: "node",
        field: "opacity",
        resultVar: "opacity",
      });
    });

    it("should compile negative numbers", () => {
      const result = compile(`node.x = -10;`);
      expect(result.success).toBe(true);
      expect(result.operations[0]).toEqual({
        type: "setField",
        nodeId: "node",
        field: "x",
        value: -10,
      });
    });

    it("should fail on forbidden patterns", () => {
      const result = compile(`eval("malicious");`);
      expect(result.success).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    it("should compile multiple statements", () => {
      const result = compile(`
        node1.opacity = 0.5;
        node2.visible = true;
        node3.label = "Hello";
      `);
      expect(result.success).toBe(true);
      expect(result.operations.length).toBe(3);
    });
  });
});
