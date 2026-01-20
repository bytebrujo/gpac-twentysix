import { describe, expect, it, beforeAll, afterAll } from "bun:test";
import { createServer } from "../src/server.js";

describe("Compiler Service", () => {
  const TEST_PORT = 3099;
  const BASE_URL = `http://localhost:${TEST_PORT}`;

  // Note: In a real test, we'd start/stop the server
  // For now, these are integration test examples

  describe("Health endpoint", () => {
    it("should return healthy status", async () => {
      // This test requires the server to be running
      // Skip if not in integration test mode
      if (!process.env.RUN_INTEGRATION_TESTS) {
        return;
      }

      const response = await fetch(`${BASE_URL}/api/health`);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.status).toBe("healthy");
      expect(data.version).toBe("0.1.0");
    });
  });

  describe("Compile endpoint", () => {
    it("should reject invalid requests", async () => {
      if (!process.env.RUN_INTEGRATION_TESTS) {
        return;
      }

      const response = await fetch(`${BASE_URL}/api/compile`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });

      expect(response.status).toBe(400);
    });

    it("should compile valid BT source", async () => {
      if (!process.env.RUN_INTEGRATION_TESTS) {
        return;
      }

      const response = await fetch(`${BASE_URL}/api/compile`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId: "test-video",
          sceneSource: `
            InitialObjectDescriptor {
              objectDescriptorID 1
              ODProfileLevelIndication 0xFF
              sceneProfileLevelIndication 0xFE
              audioProfileLevelIndication 0xFF
              visualProfileLevelIndication 0xFF
              graphicsProfileLevelIndication 0xFE
              esDescr [
                ES_Descriptor {
                  ES_ID 1
                  decConfigDescr DecoderConfigDescriptor {
                    streamType 3
                    decSpecificInfo BIFSConfig {
                      nodeIDbits 10
                      routeIDbits 10
                      PROTOIDbits 10
                      isCommandStream true
                    }
                  }
                }
              ]
            }
          `,
          sourceFormat: "bt",
        }),
      });

      const data = await response.json();
      // May fail if MP4Box is not installed, which is OK for unit tests
      expect(response.status).toBe(200);
    });
  });

  describe("Validate endpoint", () => {
    it("should validate BT source syntax", async () => {
      if (!process.env.RUN_INTEGRATION_TESTS) {
        return;
      }

      const response = await fetch(`${BASE_URL}/api/validate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: "InitialObjectDescriptor { objectDescriptorID 1 }",
          sourceFormat: "bt",
        }),
      });

      const data = await response.json();
      expect(response.status).toBe(200);
      expect(typeof data.valid).toBe("boolean");
    });
  });
});
