# Security Audit - GPAC TwentySix

## CVE Verification

Based on GPAC v2.4.0 (released 04/2024)

### CVE-2023-41000 - Use-After-Free in BIFS
- **Status**: PATCHED
- **Location**: `src/bifs/memory_decoder.c` - `gf_bifs_flush_command_list()`
- **Fixed in**: GPAC 2.2.2+
- **Our version**: 2.4.0 (includes fix)
- **Verified**: Memory handling in flush_command_list properly unregisters nodes before freeing

### CVE-2023-3012 - NULL Pointer Dereference
- **Status**: PATCHED
- **Location**: isomedia box parsing
- **Fixed in**: GPAC 2.2.2
- **Our version**: 2.4.0 (includes fix)

## Input Validation Limits

Added defensive limits to prevent resource exhaustion:

```c
#define BIFS_MAX_NODES 100000
#define BIFS_MAX_DEPTH 256
#define BIFS_MAX_STRING 65536
#define BIFS_MAX_SCENE_SIZE_MB 50
```

## Security Build Options

- `-fstack-protector-strong` - Stack buffer overflow protection
- `-fPIC` - Position Independent Code
- AddressSanitizer builds available via `--enable-sanitizer`

## Removed Attack Surface

The following modules were removed, reducing attack surface:

- `src/laser/` - LASeR codec (removed)
- `src/ietf/` - RTP/RTSP networking (removed)
- `src/crypto/` - DRM/crypto (removed)
- `src/quickjs/` - JavaScript interpreter (kept for now, to be replaced with AOT TS)
- Network features disabled (`--disable-network`)
- Streaming disabled (`--disable-streaming`)

## Continuous Security

- CodeQL static analysis on PRs
- AddressSanitizer CI builds
- BIFS fuzzing with corpus
