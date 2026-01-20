#!/bin/bash
# Build GPAC as WebAssembly module
# Requires: Emscripten SDK (emsdk)
#
# Usage:
#   ./build-wasm.sh           # Build WASM module
#   ./build-wasm.sh clean     # Clean build artifacts
#
# Output:
#   dist-wasm/gpac-core.js    - JavaScript loader
#   dist-wasm/gpac-core.wasm  - WebAssembly module

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check for Emscripten
check_emscripten() {
    if ! command -v emcc &> /dev/null; then
        echo -e "${RED}Error: emcc not found. Please install and activate Emscripten:${NC}"
        echo ""
        echo "  # Install emsdk"
        echo "  git clone https://github.com/emscripten-core/emsdk.git"
        echo "  cd emsdk && ./emsdk install latest && ./emsdk activate latest"
        echo "  source emsdk_env.sh"
        echo ""
        exit 1
    fi
    echo -e "${GREEN}Found Emscripten: $(emcc --version | head -1)${NC}"
}

clean_build() {
    echo -e "${YELLOW}Cleaning build artifacts...${NC}"
    make clean 2>/dev/null || true
    rm -rf dist-wasm
    rm -f config.h config.log config.mak gpac.pc
    echo -e "${GREEN}Clean complete${NC}"
}

build_wasm() {
    echo -e "${GREEN}Building GPAC WebAssembly module...${NC}"

    # Create output directory
    mkdir -p dist-wasm

    # Configure for Emscripten with minimal features for BIFS
    echo -e "${YELLOW}Configuring...${NC}"
    emconfigure ./configure \
        --emscripten \
        --em-type=js \
        --em-size=0 \
        --disable-svg \
        --disable-laser \
        --disable-x3d \
        --disable-streaming \
        --disable-network \
        --disable-crypto \
        --disable-3d \
        --disable-remotery \
        --disable-threads \
        --use-ffmpeg=no \
        --use-freetype=no \
        --use-jpeg=no \
        --use-png=no \
        --use-mad=no \
        --use-faad=no \
        --use-xvid=no \
        --use-vorbis=no \
        --use-theora=no \
        --use-ogg=no \
        --use-sdl=no \
        --use-zlib=no \
        --static-modules \
        --prefix="$SCRIPT_DIR/dist-wasm" \
        --extra-cflags="-O3 -DGPAC_DISABLE_LOG -DGPAC_HAS_QJS=0"

    # Patch config.mak to fully disable SDL (Emscripten mode enables it by default)
    echo -e "${YELLOW}Patching config to disable SDL...${NC}"
    sed -i.bak 's/^CONFIG_SDL=yes/CONFIG_SDL=no/' config.mak
    sed -i.bak 's/^sdl_cflags=.*/sdl_cflags=/' config.mak
    sed -i.bak 's/^sdl_ldflags=.*/sdl_ldflags=/' config.mak
    rm -f config.mak.bak

    # Build just the library (not apps)
    echo -e "${YELLOW}Compiling library...${NC}"
    emmake make lib -j$(nproc 2>/dev/null || sysctl -n hw.ncpu)

    # Create the final WASM module with exported functions
    echo -e "${YELLOW}Linking WASM module...${NC}"

    # Use the static library
    STATIC_LIB="bin/gcc/libgpac_static.a"

    if [ ! -f "$STATIC_LIB" ]; then
        echo -e "${RED}Error: Static library not found at $STATIC_LIB${NC}"
        exit 1
    fi

    # Compile WASM stubs (for symbols from stripped applications/)
    echo -e "${YELLOW}Compiling WASM stubs...${NC}"
    emcc -c src/wasm_stubs.c \
        -O3 \
        -I . \
        -I include \
        -DGPAC_HAVE_CONFIG_H \
        -DGPAC_DISABLE_LOG \
        -DGPAC_HAS_QJS=0 \
        -o dist-wasm/wasm_stubs.o

    # Link into final module (single-threaded, no filesystem)
    emcc "$STATIC_LIB" dist-wasm/wasm_stubs.o \
        -O3 \
        -sWASM=1 \
        -sMODULARIZE=1 \
        -sEXPORT_NAME="GPACCore" \
        -sALLOW_MEMORY_GROWTH=1 \
        -sMAXIMUM_MEMORY=256MB \
        -sNO_EXIT_RUNTIME=1 \
        -sFILESYSTEM=0 \
        -sENVIRONMENT='web,worker' \
        -sSINGLE_FILE=0 \
        -sEXPORTED_FUNCTIONS='["_malloc","_free","_gf_bifs_decoder_new","_gf_bifs_decoder_del","_gf_bifs_decoder_configure_stream","_gf_bifs_decode_au","_gf_sg_new","_gf_sg_del","_gf_sg_get_root_node","_gf_node_get_name","_gf_node_get_id","_gf_node_get_tag","_gf_node_get_field_count","_gf_node_get_field","_gf_isom_open","_gf_isom_close","_gf_isom_get_track_count","_gf_isom_get_media_type","_gf_isom_get_sample","_gf_isom_sample_del"]' \
        -sEXPORTED_RUNTIME_METHODS='["ccall","cwrap","getValue","setValue","UTF8ToString","stringToUTF8","lengthBytesUTF8"]' \
        -o dist-wasm/gpac-core.js

    # Check output
    if [ -f "dist-wasm/gpac-core.js" ] && [ -f "dist-wasm/gpac-core.wasm" ]; then
        JS_SIZE=$(du -h dist-wasm/gpac-core.js | cut -f1)
        WASM_SIZE=$(du -h dist-wasm/gpac-core.wasm | cut -f1)
        echo -e "${GREEN}Build complete!${NC}"
        echo ""
        echo "Output files:"
        echo "  dist-wasm/gpac-core.js   ($JS_SIZE)"
        echo "  dist-wasm/gpac-core.wasm ($WASM_SIZE)"
        echo ""
        echo "Usage in browser:"
        echo '  import GPACCore from "./gpac-core.js";'
        echo '  const gpac = await GPACCore();'
    else
        echo -e "${RED}Build failed: Output files not created${NC}"
        exit 1
    fi
}

# Main
case "${1:-build}" in
    clean)
        clean_build
        ;;
    build)
        check_emscripten
        build_wasm
        ;;
    *)
        echo "Usage: $0 [build|clean]"
        exit 1
        ;;
esac
