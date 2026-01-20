#!/bin/bash
# BIFS Fuzzing Script
# Requires: AFL++ (afl-fuzz, afl-clang-fast)
#
# Usage:
#   ./fuzz/scripts/fuzz-bifs.sh [build|run|minimize]
#
# Example:
#   ./fuzz/scripts/fuzz-bifs.sh build   # Build with AFL instrumentation
#   ./fuzz/scripts/fuzz-bifs.sh run     # Start fuzzing
#   ./fuzz/scripts/fuzz-bifs.sh minimize # Minimize crash corpus

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
GPAC_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
FUZZ_DIR="$GPAC_DIR/fuzz"
CORPUS_DIR="$FUZZ_DIR/corpus"
OUTPUT_DIR="$FUZZ_DIR/output"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
NC='\033[0m' # No Color

build_afl() {
    echo -e "${GREEN}Building GPAC with AFL instrumentation...${NC}"
    cd "$GPAC_DIR"

    # Check for AFL compiler
    if ! command -v afl-clang-fast &> /dev/null; then
        echo -e "${RED}Error: afl-clang-fast not found. Install AFL++:${NC}"
        echo "  brew install afl++ (macOS)"
        echo "  apt install afl++ (Ubuntu)"
        exit 1
    fi

    make clean 2>/dev/null || true

    CC=afl-clang-fast CXX=afl-clang-fast++ ./configure \
        --disable-svg \
        --disable-laser \
        --disable-x3d \
        --disable-streaming \
        --disable-network \
        --disable-crypto \
        --use-ffmpeg=no \
        --prefix="$GPAC_DIR/dist-fuzz"

    make -j$(nproc 2>/dev/null || sysctl -n hw.ncpu)

    echo -e "${GREEN}AFL build complete!${NC}"
}

run_fuzz() {
    echo -e "${GREEN}Starting BIFS fuzzing...${NC}"

    if [ ! -f "$GPAC_DIR/bin/gcc/MP4Box" ]; then
        echo -e "${RED}Error: MP4Box not found. Run './fuzz/scripts/fuzz-bifs.sh build' first.${NC}"
        exit 1
    fi

    mkdir -p "$OUTPUT_DIR"

    # Check if corpus exists
    if [ ! -d "$CORPUS_DIR" ] || [ -z "$(ls -A $CORPUS_DIR)" ]; then
        echo -e "${RED}Error: No seed corpus found in $CORPUS_DIR${NC}"
        exit 1
    fi

    echo "Corpus: $CORPUS_DIR"
    echo "Output: $OUTPUT_DIR"
    echo ""
    echo "Press Ctrl+C to stop fuzzing"
    echo ""

    # Set library path
    export DYLD_LIBRARY_PATH="$GPAC_DIR/bin/gcc"
    export LD_LIBRARY_PATH="$GPAC_DIR/bin/gcc"

    # Run AFL
    # @@ is replaced with the test input file
    # -t 5000 = 5 second timeout
    # -m 256 = 256MB memory limit
    afl-fuzz \
        -i "$CORPUS_DIR" \
        -o "$OUTPUT_DIR" \
        -t 5000 \
        -m 256 \
        -- "$GPAC_DIR/bin/gcc/MP4Box" -mp4 @@ -out /dev/null
}

minimize_crashes() {
    echo -e "${GREEN}Minimizing crash corpus...${NC}"

    CRASHES_DIR="$OUTPUT_DIR/default/crashes"
    MINIMIZED_DIR="$OUTPUT_DIR/minimized"

    if [ ! -d "$CRASHES_DIR" ]; then
        echo "No crashes found in $CRASHES_DIR"
        exit 0
    fi

    mkdir -p "$MINIMIZED_DIR"

    export DYLD_LIBRARY_PATH="$GPAC_DIR/bin/gcc"
    export LD_LIBRARY_PATH="$GPAC_DIR/bin/gcc"

    for crash in "$CRASHES_DIR"/*; do
        if [ -f "$crash" ]; then
            name=$(basename "$crash")
            echo "Minimizing: $name"
            afl-tmin \
                -i "$crash" \
                -o "$MINIMIZED_DIR/$name" \
                -- "$GPAC_DIR/bin/gcc/MP4Box" -mp4 @@ -out /dev/null || true
        fi
    done

    echo -e "${GREEN}Minimized crashes saved to: $MINIMIZED_DIR${NC}"
}

case "${1:-run}" in
    build)
        build_afl
        ;;
    run)
        run_fuzz
        ;;
    minimize)
        minimize_crashes
        ;;
    *)
        echo "Usage: $0 [build|run|minimize]"
        exit 1
        ;;
esac
