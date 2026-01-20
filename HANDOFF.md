# Developer Handoff Document

**Project:** GPAC TwentySix - Interactive BIFS Video Platform
**Date:** 2026-01-20
**Status:** Phase 4 Complete, Ready for Phase 5+

---

## Quick Start

```bash
# Install dependencies
bun install

# Build all TypeScript packages
bun run build

# Run tests (45 tests, all passing)
bun test

# Start editor dev server (http://localhost:3000)
bun run dev:editor

# Start compiler service (http://localhost:3001)
bun run start:compiler
```

---

## What's Been Completed

### Phase 1-3: Core Infrastructure ✅

| Component | Location | Status |
|-----------|----------|--------|
| GPAC C source (stripped to BIFS core) | `packages/gpac-core/` | ✅ Complete |
| WASM build script | `packages/gpac-core/build-wasm.sh` | ✅ Complete |
| TypeScript Player SDK | `packages/player/` | ✅ Complete |
| SolidJS Component | `packages/solidjs/` | ✅ Complete |
| Canvas2D Renderer | `packages/player/src/renderer/` | ✅ Complete |

### Phase 4: Server-Side Tools + Editor MVP ✅

| Component | Location | Status |
|-----------|----------|--------|
| Shared Types (Zod schemas) | `packages/shared/` | ✅ Complete |
| AOT TypeScript Compiler | `packages/aot-compiler/` | ✅ Complete (18 tests) |
| Compiler REST Service | `packages/compiler/` | ✅ Complete |
| Visual Editor | `packages/editor/` | ✅ Complete |
| Docker Configuration | `Dockerfile`, `docker-compose.yml` | ✅ Complete |

---

## Package Architecture

```
packages/
├── gpac-core/           # C source - BIFS encoder/decoder, MP4 I/O
│   ├── src/bifs/        # BIFS codec (THE CORE)
│   ├── src/scenegraph/  # Scene graph runtime
│   ├── src/isomedia/    # MP4 read/write
│   └── build-wasm.sh    # Emscripten build → dist-wasm/
│
├── shared/              # @gpac-interactive/shared
│   └── src/schemas.ts   # Zod schemas: Hotspot, Marker, SceneOp, CompileRequest
│
├── player/              # @gpac-interactive/player
│   ├── src/core/        # GPACInteractivePlayer class
│   ├── src/wasm/        # WASM bindings (BifsDecoder, MP4Reader)
│   ├── src/renderer/    # Canvas2DRenderer
│   └── src/services/    # Effect services (WasmCore, CodecManager)
│
├── solidjs/             # @gpac-interactive/solidjs
│   └── src/             # BIFSPlayer.tsx component
│
├── aot-compiler/        # @gpac-interactive/aot-compiler
│   ├── src/analyzer.ts  # Forbidden pattern detection
│   └── src/compiler.ts  # TypeScript → SceneOp transformation
│
├── compiler/            # @gpac-interactive/compiler
│   ├── src/server.ts    # Bun.serve() REST API
│   ├── src/mp4box.ts    # MP4Box subprocess wrapper
│   └── src/preview.ts   # GIF preview generation
│
└── editor/              # @gpac-interactive/editor
    ├── src/App.tsx      # Main app
    ├── src/components/  # Toolbar, Canvas, Timeline, PropertiesPanel
    └── src/stores/      # SolidJS store for project state
```

---

## API Reference

### Compiler Service (port 3001)

```bash
# Health check
curl http://localhost:3001/api/health

# Validate BT source (requires MP4Box)
curl -X POST http://localhost:3001/api/validate \
  -H "Content-Type: application/json" \
  -d '{"source": "InitialObjectDescriptor { objectDescriptorID 1 }", "sourceFormat": "bt"}'

# Compile to MP4 (requires MP4Box)
curl -X POST http://localhost:3001/api/compile \
  -H "Content-Type: application/json" \
  -d '{
    "videoId": "my-video",
    "sceneSource": "...",
    "sourceFormat": "bt",
    "hotspots": [...],
    "markers": [...]
  }'
```

### Editor (port 3000)

- Visual hotspot editor with drag-to-create
- Timeline with marker support
- Properties panel for editing hotspot bounds/time ranges
- Compile button calls `/api/compile`

---

## What Needs to Be Done

### Immediate: Enable Full Compilation

The compiler service needs the native MP4Box binary:

```bash
# Build native GPAC (one-time)
bun run build:gpac

# Verify build
bun run test:gpac  # Should print MP4Box version
```

Then the `/api/compile` and `/api/validate` endpoints will work fully.

### Phase 5: Mobile SDKs (Per Spec)

| Task | Description | Reference |
|------|-------------|-----------|
| iOS SDK | Native Swift wrapper around GPAC core | `spec.md` lines 555-598 |
| Android SDK | Native Kotlin wrapper | `spec.md` lines 600-643 |
| CMake build | Cross-platform native build | `spec.md` lines 645-674 |

### Phase 6: Post-Launch Features (Per Spec)

| Feature | Priority | Reference |
|---------|----------|-----------|
| Additional player adapters (Shaka, hls.js) | 6a | `spec.md` line 682 |
| Scene graph inspector devtools | 6b | `spec.md` line 683 |
| React/Vue/Angular bindings | 6d | `spec.md` line 685 |
| WebGPU rendering | 6f | `spec.md` line 687 |

### Known Gaps / TODO

1. **WebGL Renderer** - Currently only Canvas2D is implemented. WebGL renderer referenced in spec not yet built.

2. **Video.js Adapter** - Spec describes Video.js integration (`spec.md` lines 390-429), not yet implemented.

3. **Editor Polish**:
   - Video file upload (currently URL-only)
   - Hotspot resize handles (UI exists but drag not wired)
   - Script editor panel for TypeScript interactions
   - Export/download compiled MP4

4. **Preview Generation** - GIF preview uses ffmpeg (falls back to placeholder if unavailable). Consider bundling ffmpeg or using pure-JS solution.

5. **Tests** - Editor has no tests yet. Consider adding Playwright E2E tests.

---

## Key Technical Decisions

### AOT Compiler Security Model

The AOT compiler (`packages/aot-compiler`) enforces security by rejecting dangerous patterns at compile time:

**Forbidden:**
- `eval()`, `new Function()`
- Dynamic property access: `node[propName]`
- `setTimeout`/`setInterval`

**Allowed:**
- Property assignments: `node.opacity = 0.5`
- Conditionals: `if (event.type === 'click') { ... }`
- For-of loops: `for (const h of hotspots) { ... }`

This eliminates the QuickJS interpreter attack surface entirely.

### Effect Library Pattern

The player uses Effect for typed errors and dependency injection:

```typescript
// Services are Context.Tag
export class WasmCore extends Context.Tag("WasmCore")<...>() {}

// Layers provide implementations
export const WasmCoreLive = Layer.effect(WasmCore, Effect.gen(function* () { ... }));

// For class methods with generators, use explicit self binding:
someMethod(): Effect.Effect<T, E> {
  const self: ClassName = this;  // Required
  return Effect.gen(function* () {
    // use 'self' instead of 'this'
  });
}
```

### Coordinate System

BIFS uses center origin with Y-up. Canvas2DRenderer transforms:
```typescript
ctx.translate(width/2, height/2);
ctx.scale(1, -1);
```

---

## Environment Setup

### Prerequisites

- **Bun** >= 1.0.0 (package manager + runtime)
- **Emscripten** (for WASM build): `source emsdk_env.sh`
- **ffmpeg** (optional, for GIF preview generation)

### Building WASM

```bash
cd packages/gpac-core
source /path/to/emsdk/emsdk_env.sh
./build-wasm.sh
```

Output: `packages/gpac-core/dist-wasm/gpac-core.js` + `.wasm`

### Docker Deployment

```bash
# Build and run full stack
bun run docker:compose

# Or individual services
docker build -t gpac-compiler .
docker run -p 3001:3001 gpac-compiler
```

---

## File Locations Reference

| What | Where |
|------|-------|
| Project spec | `spec.md` |
| Claude instructions | `CLAUDE.md` |
| Root package.json | `package.json` |
| GPAC configure script | `packages/gpac-core/configure-minimal.sh` |
| WASM build script | `packages/gpac-core/build-wasm.sh` |
| Player demo | `packages/player/demo/index.html` |
| Editor entry | `packages/editor/index.html` |
| Zod schemas | `packages/shared/src/schemas.ts` |
| AOT compiler | `packages/aot-compiler/src/compiler.ts` |
| REST server | `packages/compiler/src/server.ts` |

---

## Testing

```bash
# Run all tests
bun test

# Run specific package tests
bun test packages/aot-compiler/test/
bun test packages/player/test/

# Type checking
bun run typecheck
```

Current test count: **45 tests passing**

---

## Contacts / Resources

- **Spec Document:** `spec.md` (comprehensive architecture and decisions)
- **GitHub:** https://github.com/louispauls/gpac-twentysix
- **GPAC Upstream:** https://github.com/gpac/gpac (for security patches)

---

## Summary

Phase 4 is complete. The content creation pipeline (editor → compiler → MP4) is functional. Next developer should:

1. **Immediately:** Run `bun run build:gpac` to enable full compilation
2. **Short-term:** Polish editor UX, add video upload, wire resize handles
3. **Medium-term:** Implement WebGL renderer, Video.js adapter
4. **Long-term:** Mobile SDKs (Phase 5), additional framework bindings (Phase 6)

Good luck! 🚀
