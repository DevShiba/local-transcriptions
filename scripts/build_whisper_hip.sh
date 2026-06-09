#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WHISPER_DIR="${ROOT_DIR}/whisper.cpp-vulkan"
BUILD_DIR="${WHISPER_DIR}/build-linux-hip-clang"
ROCM_DIR="${ROCM_PATH:-/opt/rocm-7.2.0}"
GPU_TARGET="${AMDGPU_TARGETS:-gfx1201}"

cmake -S "${WHISPER_DIR}" -B "${BUILD_DIR}" -G Ninja \
  -DCMAKE_BUILD_TYPE=Release \
  -DGGML_HIP=ON \
  -DAMDGPU_TARGETS="${GPU_TARGET}" \
  -DCMAKE_HIP_ARCHITECTURES="${GPU_TARGET}" \
  -DCMAKE_C_COMPILER="${ROCM_DIR}/lib/llvm/bin/clang" \
  -DCMAKE_CXX_COMPILER="${ROCM_DIR}/lib/llvm/bin/clang++"

cmake --build "${BUILD_DIR}" -j
