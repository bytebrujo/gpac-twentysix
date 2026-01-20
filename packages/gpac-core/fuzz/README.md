# BIFS Fuzzing

Fuzzing setup for the BIFS decoder using AFL++.

## Prerequisites

Install AFL++:
```bash
# macOS
brew install afl++

# Ubuntu/Debian
apt install afl++
```

## Usage

### Build with AFL instrumentation
```bash
./fuzz/scripts/fuzz-bifs.sh build
```

### Run fuzzing
```bash
./fuzz/scripts/fuzz-bifs.sh run
```

### Minimize crash files
```bash
./fuzz/scripts/fuzz-bifs.sh minimize
```

## Directory Structure

```
fuzz/
├── corpus/          # Seed input files (BIFS .bt files)
├── output/          # AFL output (crashes, hangs, queue)
│   └── default/
│       ├── crashes/ # Crash-inducing inputs
│       ├── hangs/   # Timeout-inducing inputs
│       └── queue/   # Interesting inputs found
└── scripts/
    └── fuzz-bifs.sh # Main fuzzing script
```

## Corpus

The seed corpus contains BIFS test files from the GPAC testsuite:
- 2D backgrounds
- 2D interactivity (touch sensors)
- 2D painting (materials)
- 2D positioning (transforms)
- 2D shapes
- 3D lighting

## Analyzing Crashes

When a crash is found:

1. Minimize the crash file:
   ```bash
   ./fuzz/scripts/fuzz-bifs.sh minimize
   ```

2. Reproduce with ASAN:
   ```bash
   ./configure-asan.sh && make
   ASAN_OPTIONS=detect_leaks=1 ./bin/gcc/MP4Box -mp4 fuzz/output/minimized/crash_file -out /dev/null
   ```

3. Get stack trace and report
