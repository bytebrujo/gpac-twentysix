# GPAC Fork & Hardening Plan

## Project: gpac-interactive

**Goal:** Fork GPAC, strip to BIFS core, harden security, ship production WASM player with authoring tools.

---

## Executive Summary

| Aspect          | Current GPAC       | Our Fork Target                      |
| --------------- | ------------------ | ------------------------------------ |
| Codebase        | ~500K LOC          | ~150K LOC (70% reduction)            |
| WASM size       | ~15MB              | <5MB core + lazy-loaded codecs       |
| Security        | CVEs found         | Internal audit + fuzzing             |
| Focus           | General multimedia | BIFS interactive video only          |
| JS Runtime      | QuickJS            | AOT-compiled TypeScript              |
| Rendering       | Software           | WebGL (Canvas2D fallback)            |
| Framework       | None               | SolidJS                              |
| Primary Use     | General            | Shoppable, storytelling, educational |

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        Content Pipeline                          │
├─────────────────────────────────────────────────────────────────┤
│  Visual Editor    →    Compiler Service    →    CDN Storage     │
│  (Standalone App)      (BIFS + AOT TS)          (Video + GIF)   │
└─────────────────────────────────────────────────────────────────┘
                                ↓
┌─────────────────────────────────────────────────────────────────┐
│                         Player Runtime                           │
├─────────────────────────────────────────────────────────────────┤
│  WASM Core        ←→   Scene Graph        ←→   WebGL Renderer   │
│  (BIFS Decoder)        (Streaming)              (+ Canvas2D)    │
│        ↑                    ↑                        ↑          │
│  Lazy Codecs          State Service            Video.js Adapter │
│  (H.264, etc)         (Client Prediction)                       │
└─────────────────────────────────────────────────────────────────┘
                                ↓
┌─────────────────────────────────────────────────────────────────┐
│                        Client SDKs                               │
├─────────────────────────────────────────────────────────────────┤
│  TypeScript API   →   SolidJS Component   →   iOS/Android Native│
└─────────────────────────────────────────────────────────────────┘
```

---

## Technical Decisions

### JavaScript/TypeScript Execution

| Decision | Choice |
|----------|--------|
| Runtime | AOT-compiled TypeScript (no QuickJS) |
| Compilation | Hybrid: build-time for production, JIT for dev preview |
| Restrictions | TypeScript with analyzable patterns only |
| Security | No runtime interpreter = no interpreter attack surface |

**Rationale:** QuickJS is a significant attack surface. AOT compilation to scene graph operations eliminates the interpreter entirely while maintaining interactivity.

### Video Decoding

| Decision | Choice |
|----------|--------|
| Strategy | Software decoder in WASM with lazy-loaded codec modules |
| Primary codec | H.264 (preloaded eagerly) |
| Additional codecs | Fetched on-demand based on content |
| Caching | Service worker caching after first use |
| Loading UX | Loading indicator during codec download |

**Rationale:** Software decoding gives full control across platforms. Lazy loading keeps initial bundle small while supporting multiple codecs.

### Rendering

| Decision | Choice |
|----------|--------|
| Primary | WebGL 2.0 |
| Fallback | Canvas2D for older browsers/devices |
| Player integration | WebGL texture sharing with Video.js |
| Adapter expansion | Video.js initially, others post-launch |

### Scene Graph

| Decision | Choice |
|----------|--------|
| Memory strategy | Streaming (load/unload based on playback position) |
| Look-ahead buffer | 30 seconds |
| Memory limit | 256MB WASM heap |
| BIFS features | Full 2D subset (all 2D nodes, transforms, sensors, scripts) |

### State Management

| Decision | Choice |
|----------|--------|
| Seek handling | Client-side prediction, server is source of truth |
| Offline | Full offline support (local state, queued analytics) |
| Cross-video | Videos are independent (no shared state) |

### Error Handling

| Decision | Choice |
|----------|--------|
| Malformed content | Silent degradation (skip broken interactions, continue video) |
| Player crash | Fallback to basic video without interactions |
| Format versioning | Always backwards compatible |

---

## Phase 1: Fork & Strip

### What to KEEP

```
src/bifs/           # BIFS encoder/decoder - THE CORE
src/scenegraph/     # Scene graph runtime
src/scene_manager/  # BT/XMT loaders
src/compositor/     # Rendering engine (WebGL target)
src/isomedia/       # MP4 read/write
src/odf/            # Object descriptors
src/utils/          # Core utilities
```

### What to REMOVE

```
src/laser/          # LASeR format
src/svg/            # SVG support
src/dash/           # DASH packaging
src/hls/            # HLS support
src/ietf/           # RTP/RTSP
src/crypto/         # DRM
src/filters/        # Most filters
src/quickjs/        # QuickJS (replaced with AOT TS)
modules/            # Legacy plugins
applications/       # Desktop apps
```

### Dependency Analysis Strategy

1. **Build flag audit** - Study GPAC's existing configure system to understand conditional compilation paths
2. **Static analysis** - Use include-what-you-use, cscope to map dependencies between modules
3. **Incremental removal** - Remove one module at a time, fix compile breaks, repeat
4. **Stub interfaces** - Where hard dependencies exist, create minimal stubs

### Build Script

```bash
#!/bin/bash
# configure-minimal.sh
./configure \
  --disable-svg \
  --disable-laser \
  --disable-x3d \
  --disable-streaming \
  --disable-ssl \
  --disable-pulseaudio \
  --disable-jack \
  --disable-alsa \
  --disable-oss \
  --disable-quickjs \
  --extra-cflags="-O2 -fstack-protector-strong" \
  --prefix=/opt/gpac-interactive
```

---

## Phase 2: Security Hardening

### Known CVEs to Fix

| CVE            | Location                 | Status       |
| -------------- | ------------------------ | ------------ |
| CVE-2023-41000 | bifs/memory_decoder.c    | Verify patch |
| CVE-2023-3012  | isomedia/box_code_base.c | Verify patch |

### Security Approach

| Aspect | Strategy |
|--------|----------|
| Audit type | Internal only (CodeQL, ASAN, fuzzing) |
| External auditors | Not engaged |
| Bug bounty | Not planned |
| Upstream sync | Cherry-pick security patches as needed |

### Security CI Pipeline

```yaml
# .github/workflows/security.yml
jobs:
  codeql:
    # Static analysis on every PR
    runs-on: ubuntu-latest
    steps:
      - uses: github/codeql-action/init@v2
      - uses: github/codeql-action/analyze@v2

  asan:
    # AddressSanitizer builds
    runs-on: ubuntu-latest
    steps:
      - run: ./configure --enable-sanitizers
      - run: make test

  fuzz:
    # Continuous fuzzing (OSS-Fuzz integration)
    runs-on: ubuntu-latest
    steps:
      - run: ./scripts/fuzz-bifs.sh
```

### Input Validation

```c
// Add to bifs_codec.c
#define BIFS_MAX_NODES 100000
#define BIFS_MAX_DEPTH 256
#define BIFS_MAX_STRING 65536
#define BIFS_MAX_SCENE_SIZE_MB 50

// Reject malformed input before processing
static GF_Err validate_bifs_limits(GF_BifsDecoder *codec) {
    if (codec->node_count > BIFS_MAX_NODES) return GF_NON_COMPLIANT_BITSTREAM;
    if (codec->depth > BIFS_MAX_DEPTH) return GF_NON_COMPLIANT_BITSTREAM;
    return GF_OK;
}
```

---

## Phase 3: WASM Build

### Emscripten Build

```bash
#!/bin/bash
# build-wasm.sh

# Core player (< 5MB target)
emcc -O3 \
  -s WASM=1 \
  -s MODULARIZE=1 \
  -s EXPORT_NAME="GPACInteractiveCore" \
  -s ALLOW_MEMORY_GROWTH=1 \
  -s MAXIMUM_MEMORY=256MB \
  -s EXPORTED_FUNCTIONS='["_gf_bifs_decode","_gf_scene_graph_new","_gf_compositor_render"]' \
  -o dist/gpac-core.js

# Codec modules (lazy-loaded)
emcc -O3 -s WASM=1 -s SIDE_MODULE=1 \
  src/codecs/h264.c -o dist/codecs/h264.wasm

emcc -O3 -s WASM=1 -s SIDE_MODULE=1 \
  src/codecs/h265.c -o dist/codecs/h265.wasm
```

### Codec Loading Strategy

```typescript
// Lazy codec loader with preloading
class CodecManager {
  private loadedCodecs = new Map<string, WebAssembly.Module>();
  private loadingPromises = new Map<string, Promise<void>>();

  constructor() {
    // Eagerly preload H.264 on init
    this.preload('h264');

    // Register service worker for caching
    this.registerServiceWorker();
  }

  async ensureCodec(codecId: string): Promise<void> {
    if (this.loadedCodecs.has(codecId)) return;

    if (!this.loadingPromises.has(codecId)) {
      this.loadingPromises.set(codecId, this.loadCodec(codecId));
    }

    return this.loadingPromises.get(codecId);
  }

  private async loadCodec(codecId: string): Promise<void> {
    const response = await fetch(`/codecs/${codecId}.wasm`);
    const module = await WebAssembly.compileStreaming(response);
    this.loadedCodecs.set(codecId, module);
  }
}
```

### TypeScript SDK

```typescript
// Core API - scene graph read access
interface GPACInteractivePlayer {
  // Lifecycle
  load(url: string): Promise<void>;
  destroy(): void;

  // Playback
  play(): void;
  pause(): void;
  seek(time: number): void;

  // Scene graph read access
  getHotspots(): Hotspot[];
  getHotspotAtPoint(x: number, y: number): Hotspot | null;
  getSceneGraphState(): SceneGraphSnapshot;

  // Events
  onInteraction(callback: (event: InteractionEvent) => void): void;
  onStateChange(callback: (state: PlayerState) => void): void;
  onError(callback: (error: PlayerError) => void): void;

  // Analytics
  getAnalytics(): InteractionAnalytics;
}

interface Hotspot {
  id: string;
  type: 'button' | 'link' | 'product' | 'custom';
  bounds: { x: number; y: number; width: number; height: number };
  visible: boolean;
  activeTimeRange: { start: number; end: number };
  metadata: Record<string, unknown>;
}

interface InteractionEvent {
  type: 'click' | 'hover' | 'focus';
  hotspot: Hotspot;
  timestamp: number;
  videoTime: number;
}
```

### SolidJS Component

```typescript
// SolidJS-only framework support
import { Component, createSignal, onCleanup, onMount } from 'solid-js';

interface BIFSPlayerProps {
  src: string;
  autoplay?: boolean;
  onInteraction?: (event: InteractionEvent) => void;
  onError?: (error: PlayerError) => void;
  class?: string;
}

export const BIFSPlayer: Component<BIFSPlayerProps> = (props) => {
  let containerRef: HTMLDivElement;
  const [player, setPlayer] = createSignal<GPACInteractivePlayer | null>(null);
  const [loading, setLoading] = createSignal(true);

  onMount(async () => {
    const instance = await GPACInteractive.create(containerRef);

    instance.onInteraction((e) => props.onInteraction?.(e));
    instance.onError((e) => {
      props.onError?.(e);
      // Fallback to basic video on crash
      if (e.fatal) {
        instance.fallbackToBasicVideo();
      }
    });

    await instance.load(props.src);
    setLoading(false);
    setPlayer(instance);

    if (props.autoplay) instance.play();
  });

  onCleanup(() => player()?.destroy());

  return (
    <div ref={containerRef!} class={props.class}>
      {loading() && <LoadingIndicator />}
    </div>
  );
};
```

### Video.js Adapter

```typescript
// WebGL texture sharing with Video.js
class VideoJSAdapter {
  private player: videojs.Player;
  private gl: WebGL2RenderingContext;
  private videoTexture: WebGLTexture;

  constructor(videoJsPlayer: videojs.Player, gpacRenderer: GPACRenderer) {
    this.player = videoJsPlayer;
    this.gl = gpacRenderer.getContext();
    this.videoTexture = this.gl.createTexture()!;

    // Use requestVideoFrameCallback for frame-accurate sync
    if ('requestVideoFrameCallback' in HTMLVideoElement.prototype) {
      this.setupFrameCallback();
    } else {
      this.setupRAFFallback();
    }
  }

  private setupFrameCallback() {
    const video = this.player.tech().el() as HTMLVideoElement;

    const onFrame = (now: DOMHighResTimeStamp, metadata: VideoFrameMetadata) => {
      this.updateTexture(video);
      this.gpacRenderer.compositeFrame(metadata.mediaTime);
      video.requestVideoFrameCallback(onFrame);
    };

    video.requestVideoFrameCallback(onFrame);
  }

  private updateTexture(video: HTMLVideoElement) {
    this.gl.bindTexture(this.gl.TEXTURE_2D, this.videoTexture);
    this.gl.texImage2D(
      this.gl.TEXTURE_2D, 0, this.gl.RGBA,
      this.gl.RGBA, this.gl.UNSIGNED_BYTE, video
    );
  }
}
```

---

## Phase 4: Server-Side Tools + Editor MVP

### BIFS Compiler Service

```
POST /api/compile
{
  "video_id": "abc123",
  "interactions": {
    "hotspots": [...],
    "timeline_markers": [...]
  },
  "typescript_scripts": "..."
}

Response:
{
  "output_url": "https://cdn.example.com/abc123-interactive.mp4",
  "preview_gif_url": "https://cdn.example.com/abc123-preview.gif",
  "scene_graph_url": "https://cdn.example.com/abc123-scene.bin"
}
```

### AOT TypeScript Compiler

```typescript
// Compile TypeScript to scene graph operations at build time
interface AOTCompiler {
  compile(tsSource: string): CompiledSceneOps;
  validateRestrictions(tsSource: string): ValidationResult;
}

// Restricted TypeScript patterns allowed:
// ✓ Property assignments: node.opacity = 0.5
// ✓ Conditionals: if (event.type === 'click') { ... }
// ✓ Loops over known bounds: for (const hotspot of hotspots) { ... }
// ✓ Type-safe function calls: scene.getNode('btn1').setVisible(true)
//
// ✗ eval(), new Function()
// ✗ Dynamic property access: node[propName]
// ✗ setTimeout/setInterval (use TimeSensor instead)
// ✗ Closures capturing scene references
// ✗ Prototype manipulation
```

### Animated GIF Preview Generation

```typescript
// Eager generation at upload time
async function generatePreview(videoId: string, interactions: Interaction[]): Promise<string> {
  const keyMoments = findInteractiveMoments(interactions);
  const frames = await renderFramesWithHotspots(videoId, keyMoments);
  const gif = await encodeGIF(frames, { duration: 3000, loop: true });

  const url = await uploadToCDN(`${videoId}-preview.gif`, gif);
  return url;
}
```

### Visual Editor (Standalone Web App)

**Architecture:**
- Standalone web application at `editor.gpac-interactive.com`
- Marker-based timeline UI
- Real-time preview using JIT compilation

```typescript
// Editor core components
interface EditorState {
  video: VideoAsset;
  markers: TimelineMarker[];
  hotspots: HotspotDefinition[];
  preview: PreviewState;
}

interface TimelineMarker {
  id: string;
  timestamp: number;
  label: string;
  hotspots: string[]; // references to hotspot IDs
}

// Marker-based timeline UI
const TimelineEditor: Component<{ state: EditorState }> = (props) => {
  return (
    <div class="timeline">
      <VideoScrubber video={props.state.video} />
      <MarkerTrack
        markers={props.state.markers}
        onAddMarker={(time) => addMarker(time)}
        onSelectMarker={(id) => openHotspotEditor(id)}
      />
      <HotspotOverlay
        hotspots={props.state.hotspots}
        currentTime={currentTime()}
      />
    </div>
  );
};
```

### Docker Image

```dockerfile
FROM ubuntu:22.04 AS builder
RUN apt-get update && apt-get install -y \
    build-essential cmake git \
    libfreetype6-dev libjpeg-dev libpng-dev
COPY . /src
RUN cd /src && ./configure-minimal.sh && make -j$(nproc)

FROM ubuntu:22.04
RUN apt-get update && apt-get install -y \
    libfreetype6 libjpeg8 libpng16-16
COPY --from=builder /opt/gpac-interactive /opt/gpac-interactive
ENV PATH="/opt/gpac-interactive/bin:$PATH"
CMD ["gpac-compiler-service"]
```

---

## Phase 5: Mobile SDKs (Native Compilation)

### iOS SDK

```swift
import GPACInteractive

class InteractiveVideoView: UIView {
    private var player: GPACPlayer?

    var onInteraction: ((InteractionEvent) -> Void)?

    func load(url: URL) async throws {
        player = try await GPACPlayer(view: self)
        player?.delegate = self
        try await player?.load(url: url)
    }

    func play() { player?.play() }
    func pause() { player?.pause() }
    func seek(to time: TimeInterval) { player?.seek(to: time) }

    // Accessibility - keyboard navigation support
    override var canBecomeFocused: Bool { true }

    override func pressesBegan(_ presses: Set<UIPress>, with event: UIPressesEvent?) {
        for press in presses {
            if press.key?.keyCode == .keyboardTab {
                player?.focusNextHotspot()
            }
        }
    }
}

extension InteractiveVideoView: GPACPlayerDelegate {
    func player(_ player: GPACPlayer, didReceiveInteraction event: InteractionEvent) {
        onInteraction?(event)
    }

    func player(_ player: GPACPlayer, didFailWithError error: GPACError) {
        // Fallback to basic video
        player.fallbackToBasicVideo()
    }
}
```

### Android SDK

```kotlin
class InteractiveVideoView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null
) : SurfaceView(context, attrs) {

    private var player: GPACPlayer? = null
    var onInteraction: ((InteractionEvent) -> Unit)? = null

    suspend fun load(uri: Uri) {
        player = GPACPlayer(this).also { p ->
            p.setOnInteractionListener { event ->
                onInteraction?.invoke(event)
            }
            p.setOnErrorListener { error ->
                // Fallback to basic video
                p.fallbackToBasicVideo()
            }
            p.load(uri)
        }
    }

    fun play() = player?.play()
    fun pause() = player?.pause()
    fun seekTo(positionMs: Long) = player?.seekTo(positionMs)

    // Keyboard navigation for TV/accessibility
    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        return when (keyCode) {
            KeyEvent.KEYCODE_TAB -> {
                player?.focusNextHotspot()
                true
            }
            KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER -> {
                player?.activateFocusedHotspot()
                true
            }
            else -> super.onKeyDown(keyCode, event)
        }
    }
}
```

### Native Build Configuration

```cmake
# CMakeLists.txt for iOS/Android
cmake_minimum_required(VERSION 3.18)
project(GPACInteractive)

set(CMAKE_C_FLAGS "${CMAKE_C_FLAGS} -O2 -fstack-protector-strong")

# Shared core library
add_library(gpac-interactive SHARED
    src/bifs/bifs_codec.c
    src/scenegraph/scene_graph.c
    src/compositor/compositor.c
    src/isomedia/isom_read.c
    src/utils/utils.c
)

# Platform-specific
if(ANDROID)
    find_library(log-lib log)
    target_link_libraries(gpac-interactive ${log-lib})
elseif(IOS)
    set_target_properties(gpac-interactive PROPERTIES
        FRAMEWORK TRUE
        MACOSX_FRAMEWORK_IDENTIFIER com.gpac.interactive
    )
endif()
```

---

## Phase 6: Post-Launch Features

Features deferred to after Phase 1 public beta:

| Feature | Description | Phase |
|---------|-------------|-------|
| Additional player adapters | Shaka, hls.js, Plyr, JW Player | 6a |
| Scene graph inspector | Visual devtools for debugging | 6b |
| Full devtools panel | Timeline, profiler, browser extension | 6c |
| Multi-framework support | React, Vue, Angular bindings | 6d |
| Advanced accessibility | ARIA regions, audio descriptions | 6e |
| WebGPU rendering | Next-gen GPU acceleration | 6f |

---

## Release Plan

### Phase 1: Public Beta

**Scope:**
- Web player (WASM + WebGL)
- Compiler service
- Editor MVP (standalone app)
- SolidJS component
- TypeScript SDK (npm + CDN + ESM)
- API reference + Getting Started docs

**Not included:**
- Mobile SDKs (Phase 2)
- Additional player adapters
- Advanced devtools

### Timeline

```
Weeks 1-4:   Fork, dependency analysis, strip, minimal build
Weeks 5-8:   Security audit (internal), fuzzing, CVE verification
Weeks 9-14:  WASM build, codec lazy-loading, WebGL renderer
Weeks 15-18: Compiler service, AOT TS compiler, state service
Weeks 19-22: Editor MVP (marker-based timeline)
Weeks 23-26: Video.js adapter, SolidJS component, documentation
Weeks 27-28: Integration testing, public beta release
```

### Phase 2: Mobile + Stability

```
Weeks 29-34: iOS SDK (native compilation)
Weeks 35-40: Android SDK (native compilation)
Weeks 41-44: Production hardening, performance optimization
Week 45:     Production GA release
```

---

## Performance Targets

### Tiered Performance Budgets

| Device Tier | Target FPS | Scene Complexity |
|-------------|------------|------------------|
| High-end (desktop, flagship phones) | 60fps | Full scene graph |
| Mid-range (2-3 year old phones) | 30fps | Standard scenes |
| Low-end (budget devices) | 30fps | Simplified interactions |

### Adaptive Quality

```typescript
// Detect device capability and adjust
function getPerformanceTier(): 'high' | 'mid' | 'low' {
  const gpu = detectGPU();
  const memory = navigator.deviceMemory ?? 4;

  if (gpu.tier >= 3 && memory >= 8) return 'high';
  if (gpu.tier >= 2 && memory >= 4) return 'mid';
  return 'low';
}

function configureForTier(tier: PerformanceTier): SceneConfig {
  switch (tier) {
    case 'high':
      return { maxNodes: 10000, targetFps: 60, effects: true };
    case 'mid':
      return { maxNodes: 5000, targetFps: 30, effects: true };
    case 'low':
      return { maxNodes: 1000, targetFps: 30, effects: false };
  }
}
```

---

## Browser Support

**Modern browsers only (last 2 years):**

| Browser | Minimum Version |
|---------|-----------------|
| Chrome | 90+ |
| Firefox | 90+ |
| Safari | 15+ |
| Edge | 90+ |

**Required APIs:**
- WebGL 2.0
- WebAssembly
- Service Workers
- requestVideoFrameCallback (with RAF fallback)

---

## Accessibility

### Keyboard Navigation

```typescript
// Focus management for hotspots
class KeyboardNavigator {
  private focusedIndex = -1;
  private hotspots: Hotspot[] = [];

  handleKeyDown(event: KeyboardEvent) {
    switch (event.key) {
      case 'Tab':
        event.preventDefault();
        this.focusNext(event.shiftKey);
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        this.activateFocused();
        break;
    }
  }

  private focusNext(reverse: boolean) {
    const visibleHotspots = this.hotspots.filter(h => h.visible);
    if (visibleHotspots.length === 0) return;

    this.focusedIndex = reverse
      ? (this.focusedIndex - 1 + visibleHotspots.length) % visibleHotspots.length
      : (this.focusedIndex + 1) % visibleHotspots.length;

    this.renderFocusRing(visibleHotspots[this.focusedIndex]);
  }
}
```

---

## Analytics

### Built-in + Extensible

```typescript
// Built-in anonymous performance metrics
interface BuiltInAnalytics {
  loadTime: number;
  averageFps: number;
  droppedFrames: number;
  codecLoadTimes: Record<string, number>;
  interactionCount: number;
}

// Plugin interface for custom analytics
interface AnalyticsPlugin {
  onInteraction(event: InteractionEvent): void;
  onPerformanceSample(metrics: PerformanceMetrics): void;
  flush(): Promise<void>;
}

// Usage
const player = await GPACInteractive.create(container, {
  analytics: {
    enabled: true,              // Anonymous perf metrics
    plugins: [myCustomPlugin],  // Custom analytics providers
  }
});
```

---

## QA Strategy

### Recorded Interaction Replay

```typescript
// Record user sessions for replay testing
interface RecordedSession {
  videoUrl: string;
  events: TimestampedEvent[];
  expectedStates: StateSnapshot[];
}

async function replayAndVerify(session: RecordedSession): Promise<TestResult> {
  const player = await createTestPlayer(session.videoUrl);

  for (const event of session.events) {
    await player.seekTo(event.timestamp);
    player.dispatchEvent(event);

    const actualState = player.getState();
    const expectedState = session.expectedStates.find(s => s.timestamp === event.timestamp);

    if (!deepEqual(actualState, expectedState)) {
      return { pass: false, diff: computeDiff(actualState, expectedState) };
    }
  }

  return { pass: true };
}
```

---

## Resources

| Role                | FTE | Duration   | Phase |
| ------------------- | --- | ---------- | ----- |
| C/Systems Engineer  | 1.0 | 7 months   | 1-2   |
| Security Engineer   | 0.5 | 2 months   | 1     |
| TypeScript Engineer | 0.5 | 3 months   | 1     |
| Mobile Engineer     | 0.5 | 3 months   | 2     |
| Frontend (Editor)   | 0.5 | 2 months   | 1     |

**Ongoing maintenance: 0.5 FTE** (increased due to native mobile + server-side state)

---

## Success Metrics

### Phase 1 (Public Beta)
- [ ] BIFS encode/decode works correctly for full 2D subset
- [ ] Zero known CVEs in shipped code
- [ ] WASM core < 5MB
- [ ] 60fps on high-end devices, 30fps on mid-range
- [ ] Editor MVP functional for marker-based authoring
- [ ] Video.js adapter working

### Phase 2 (Production GA)
- [ ] iOS SDK approved by App Store
- [ ] Android SDK published to Maven Central
- [ ] 80%+ test coverage
- [ ] < 100ms seek latency with client-side prediction
- [ ] Full offline support verified

---

## Why This Matters

BIFS provides **native scene graph interactivity** - the hotspots, buttons, and markets are rendered _as part of the video frame_, not DOM elements layered on top. This gives:

1. **Frame-perfect sync** - interactions align exactly with video content
2. **True portability** - interactivity travels with the file
3. **Native feel** - no JavaScript jank, no overlay lag
4. **Offline support** - works without network once downloaded
5. **Cross-platform** - same BIFS content works web, iOS, Android

**Use cases enabled:**
- Shoppable video (click products to buy)
- Interactive storytelling (branching narratives)
- Educational content (clickable diagrams, embedded quizzes)
- Live event overlays (sports stats, concert info)

No overlay system can replicate this. The fork investment is worth it.

---

## Implementation Log

### Phase 4: Server-Side Tools + Editor MVP
**Completed:** 2026-01-20 at 14:15 UTC

#### Packages Created

| Package | Description | Status |
|---------|-------------|--------|
| `@gpac-interactive/shared` | Zod schemas for Hotspot, Marker, SceneOp, CompileRequest/Result | ✅ Complete |
| `@gpac-interactive/aot-compiler` | TypeScript → SceneOp compiler with security analysis | ✅ Complete (18 tests) |
| `@gpac-interactive/compiler` | REST API service (Bun.serve) with MP4Box subprocess | ✅ Complete |
| `@gpac-interactive/editor` | SolidJS visual editor with Vite | ✅ Complete |

#### API Endpoints Implemented

```
POST /api/compile    - BT/XMT + scripts → MP4
POST /api/validate   - Check source validity
POST /api/preview    - Generate GIF preview
GET  /api/health     - Service health check
```

#### Editor Features Verified

- [x] Toolbar with tool selection (select, pan, rectangle hotspot, circle hotspot, marker)
- [x] Canvas with drag-to-create hotspots
- [x] Properties panel showing hotspot details (ID, Type, Bounds, Time Range)
- [x] Timeline with hotspot time ranges
- [x] Zoom controls (tested to 144%)
- [x] Grid overlay toggle
- [x] Project name editing

#### AOT Compiler Security Constraints

Forbidden patterns (compile-time errors):
- `eval()`, `new Function()`
- Dynamic property access: `node[propName]`
- `setTimeout`/`setInterval`

Allowed patterns:
- Property assignments: `node.opacity = 0.5`
- Conditionals: `if (event.type === 'click') { ... }`
- For-of loops: `for (const h of hotspots) { ... }`

#### Docker Configuration

- `Dockerfile` - Multi-stage build for compiler service
- `Dockerfile.editor` - Editor build with nginx
- `docker-compose.yml` - Full stack orchestration
- `nginx.conf` - SPA routing + API proxy

#### Test Results

```
45 tests passing across 5 files
- packages/player: 27 tests
- packages/aot-compiler: 18 tests
```

#### Dependencies on Prior Phases

- Requires Phase 1-3 complete for full compilation (MP4Box binary from `bun run build:gpac`)
- Editor preview works without native build (UI-only testing)

#### Files Created

```
packages/
├── shared/
│   ├── src/schemas.ts       # Zod schemas + types
│   └── src/index.ts
├── aot-compiler/
│   ├── src/analyzer.ts      # Forbidden pattern detection
│   ├── src/compiler.ts      # TS → SceneOp transformation
│   ├── src/errors.ts
│   └── test/compiler.test.ts
├── compiler/
│   ├── src/server.ts        # Bun.serve() REST API
│   ├── src/mp4box.ts        # MP4Box subprocess wrapper
│   └── src/preview.ts       # GIF generation
└── editor/
    ├── src/App.tsx
    ├── src/components/      # Toolbar, Canvas, Timeline, PropertiesPanel
    ├── src/stores/project.ts
    └── vite.config.ts

Dockerfile
Dockerfile.editor
docker-compose.yml
nginx.conf
```

#### Next Steps

1. Build native GPAC: `bun run build:gpac`
2. Run compiler service: `bun run start:compiler`
3. Run editor: `bun run dev:editor`
4. Docker deployment: `bun run docker:compose`
