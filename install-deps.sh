#!/bin/bash
# Install system dependencies for Render.com
# This script installs yt-dlp and checks for ffmpeg

set -e

echo "=== Installing dependencies ==="

# Install yt-dlp
echo "Installing yt-dlp..."
mkdir -p bin

# Try to download latest yt-dlp binary
YT_DLP_URL="https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp"
if curl -sL --max-time 60 "$YT_DLP_URL" -o bin/yt-dlp; then
    chmod +x bin/yt-dlp
    echo "yt-dlp downloaded successfully"
    ./bin/yt-dlp --version
else
    echo "WARNING: Could not download yt-dlp binary, will try pip"
    pip3 install yt-dlp 2>/dev/null || pip install yt-dlp 2>/dev/null || echo "pip install failed"
fi

# Check for ffmpeg
echo "Checking ffmpeg..."
if command -v ffmpeg &> /dev/null; then
    echo "ffmpeg found: $(ffmpeg -version 2>&1 | head -1)"
else
    echo "WARNING: ffmpeg not found in PATH"
    echo "Will use @ffmpeg-installer/ffmpeg from npm"
fi

echo "=== Dependencies installed ==="
