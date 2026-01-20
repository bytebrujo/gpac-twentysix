#!/bin/bash
# Minimal GPAC configuration for BIFS-focused interactive MPEG-4 content
# Strips out: SVG, LaSer, X3D, streaming, crypto, DRM, most audio/video codecs

./configure \
  --static-bin \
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
  --extra-cflags="-O2 -fstack-protector-strong -fPIC" \
  --prefix="$(pwd)/dist" \
  "$@"
