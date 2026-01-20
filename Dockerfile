# Multi-stage build for GPAC Interactive Compiler Service
# Stage 1: Build GPAC from source
FROM ubuntu:22.04 AS gpac-builder

ENV DEBIAN_FRONTEND=noninteractive

# Install build dependencies
RUN apt-get update && apt-get install -y \
    build-essential \
    git \
    pkg-config \
    zlib1g-dev \
    libpng-dev \
    libjpeg-dev \
    && rm -rf /var/lib/apt/lists/*

# Copy GPAC source
WORKDIR /build
COPY packages/gpac-core ./gpac-core

# Build GPAC with minimal configuration
WORKDIR /build/gpac-core
# Clean any cached build artifacts from local builds
RUN rm -rf src/.deps src/.depend config.mak bin/ && \
    find . -name "*.dep" -delete && \
    find . -name "*.o" -delete && \
    find . -name "*.a" -delete && \
    find . -name "*.so" -delete && \
    chmod +x configure-minimal.sh && \
    ./configure-minimal.sh && \
    make -j$(nproc)

# Stage 2: Build TypeScript packages
FROM oven/bun:1 AS ts-builder

WORKDIR /app

# Copy all package.json files (workspace requires all packages)
COPY package.json bun.lock* ./
COPY packages/shared/package.json ./packages/shared/
COPY packages/player/package.json ./packages/player/
COPY packages/solidjs/package.json ./packages/solidjs/
COPY packages/aot-compiler/package.json ./packages/aot-compiler/
COPY packages/compiler/package.json ./packages/compiler/
COPY packages/editor/package.json ./packages/editor/

# Install dependencies
RUN bun install

# Copy source files
COPY packages/shared ./packages/shared
COPY packages/aot-compiler ./packages/aot-compiler
COPY packages/compiler ./packages/compiler
COPY tsconfig*.json ./

# Setup node_modules for each package
RUN rm -rf /app/packages/shared/node_modules && \
    rm -rf /app/packages/aot-compiler/node_modules && \
    rm -rf /app/packages/compiler/node_modules && \
    cp -r /app/node_modules /app/packages/shared/ && \
    cp -r /app/node_modules /app/packages/aot-compiler/ && \
    cp -r /app/node_modules /app/packages/compiler/

# Build TypeScript packages
RUN bun run build:shared

# Link shared to aot-compiler and compiler
RUN rm -rf /app/packages/aot-compiler/node_modules/@gpac-interactive/shared && \
    rm -rf /app/packages/compiler/node_modules/@gpac-interactive/shared && \
    mkdir -p /app/packages/aot-compiler/node_modules/@gpac-interactive && \
    mkdir -p /app/packages/compiler/node_modules/@gpac-interactive && \
    cp -r /app/packages/shared /app/packages/aot-compiler/node_modules/@gpac-interactive/ && \
    cp -r /app/packages/shared /app/packages/compiler/node_modules/@gpac-interactive/

RUN bun run build:aot-compiler

# Link aot-compiler to compiler
RUN rm -rf /app/packages/compiler/node_modules/@gpac-interactive/aot-compiler && \
    cp -r /app/packages/aot-compiler /app/packages/compiler/node_modules/@gpac-interactive/

RUN bun run build:compiler

# Stage 3: Runtime image
FROM ubuntu:22.04 AS runtime

ENV DEBIAN_FRONTEND=noninteractive

# Install runtime dependencies
RUN apt-get update && apt-get install -y \
    ca-certificates \
    libpng16-16 \
    libjpeg8 \
    zlib1g \
    ffmpeg \
    && rm -rf /var/lib/apt/lists/*

# Install Bun
RUN apt-get update && apt-get install -y curl unzip && \
    curl -fsSL https://bun.sh/install | bash && \
    rm -rf /var/lib/apt/lists/*

ENV PATH="/root/.bun/bin:${PATH}"

WORKDIR /app

# Copy built GPAC binaries
COPY --from=gpac-builder /build/gpac-core/bin/gcc/MP4Box /usr/local/bin/
COPY --from=gpac-builder /build/gpac-core/bin/gcc/libgpac.so* /usr/local/lib/
RUN ldconfig

# Copy Node modules and built packages
COPY --from=ts-builder /app/node_modules ./node_modules
COPY --from=ts-builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=ts-builder /app/packages/shared/package.json ./packages/shared/
COPY --from=ts-builder /app/packages/aot-compiler/dist ./packages/aot-compiler/dist
COPY --from=ts-builder /app/packages/aot-compiler/package.json ./packages/aot-compiler/
COPY --from=ts-builder /app/packages/compiler/dist ./packages/compiler/dist
COPY --from=ts-builder /app/packages/compiler/package.json ./packages/compiler/

# Copy root package.json
COPY package.json ./

# Create directories
RUN mkdir -p /app/output /app/temp

# Environment variables
ENV PORT=3001
ENV HOST=0.0.0.0
ENV OUTPUT_DIR=/app/output
ENV TEMP_DIR=/app/temp
ENV MP4BOX_PATH=/usr/local/bin/MP4Box
ENV BASE_URL=http://localhost:3001

# Expose port
EXPOSE 3001

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:3001/api/health || exit 1

# Run the compiler service
CMD ["bun", "run", "packages/compiler/dist/server.js"]
