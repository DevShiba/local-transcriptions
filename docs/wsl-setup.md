# WSL Setup

## Current Runtime

The active runtime is Linux-first inside WSL2:

- Ubuntu 24.04
- ROCm/HIP through `/dev/dxg`
- AMD Radeon RX 9070 XT
- `whisper.cpp` built for `gfx1201`
- `ggml-large-v3-turbo.bin`

The current `WHISPER_CLI` points to:

```text
whisper.cpp-vulkan/build-linux-hip-clang/bin/whisper-cli
```

## Required Tools

Check local tools:

```bash
ffmpeg -version
cmake --version
ninja --version
rocminfo
```

Then verify this project:

```bash
cargo run -p transcription-cli -- verify
```

## Build whisper.cpp

Fetch the upstream source if missing:

```bash
bash scripts/bootstrap_whisper_cpp.sh
```

Build the ROCm/HIP binary:

```bash
bash scripts/build_whisper_hip.sh
```

## Run Transcription

```bash
cargo run -p transcription-cli -- transcribe path/to/audio.mp3
```

Generated outputs are written under `data/runs/`.
