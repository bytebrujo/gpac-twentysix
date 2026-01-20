#!/bin/bash
# GPAC configuration with AddressSanitizer for security testing
# Usage: ./configure-asan.sh && make

./configure \
  --enable-sanitizer \
  --disable-svg \
  --disable-laser \
  --disable-x3d \
  --disable-streaming \
  --disable-network \
  --disable-crypto \
  --disable-x11 \
  --disable-x11-shm \
  --disable-x11-xv \
  --disable-route \
  --disable-dasher \
  --disable-dashin \
  --disable-cdcrypt \
  --disable-cecrypt \
  --disable-ghidmx \
  --disable-dvbx \
  --use-ssl=no \
  --use-platinum=no \
  --use-nghttp2=no \
  --use-alsa=no \
  --use-pulseaudio=no \
  --use-jack=no \
  --use-oss=no \
  --use-dvb4linux=no \
  --use-directfb=no \
  --use-freenect=no \
  --use-hid=no \
  --use-libcaca=no \
  --use-ffmpeg=no \
  --use-faad=no \
  --use-mad=no \
  --use-a52=no \
  --use-xvid=no \
  --use-theora=no \
  --use-vorbis=no \
  --use-ogg=no \
  --extra-cflags="-O1 -g -fno-omit-frame-pointer" \
  --prefix="$(pwd)/dist" \
  "$@"

echo ""
echo "ASAN build configured. Run with:"
echo "  ASAN_OPTIONS=detect_leaks=1:abort_on_error=1 ./bin/gcc/MP4Box ..."
