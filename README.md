# GPAC TwentySix

GPAC v2.4 fork stripped to BIFS core for interactive MPEG-4 content.

## Structure

```
gpac-twentysix/
├── packages/
│   ├── gpac-core/           # Stripped GPAC C source
│   ├── player/              # TypeScript SDK (Phase 3)
│   ├── solidjs/             # SolidJS component (Phase 3)
│   └── editor/              # Visual editor (Phase 4)
├── package.json             # Monorepo root
└── README.md
```

## Building

```bash
# Build GPAC core
npm run build:gpac

# Clean build
npm run clean:gpac
```

## Core Components (gpac-core)

- **bifs/** - BIFS encoder/decoder
- **scenegraph/** - Scene graph runtime
- **scene_manager/** - BT/XMT loaders
- **compositor/** - Rendering engine
- **isomedia/** - MP4 read/write
- **odf/** - Object descriptors
- **utils/** - Core utilities

## License

LGPL-2.1-or-later (inherited from GPAC)
