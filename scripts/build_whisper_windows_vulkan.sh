#!/usr/bin/env bash
# Cross-compile whisper-cli.exe for Windows from Linux/WSL with the Vulkan backend, which runs
# on AMD, NVIDIA and Intel GPUs through the regular graphics driver (no ROCm or CUDA needed).
# Output: build/windows/whisper-cli.exe (static, static CRT; needs only vulkan-1.dll, which
# every Windows GPU driver installs).
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORK_DIR="${ROOT_DIR}/build/windows"
SRC_DIR="${WORK_DIR}/whisper.cpp"
BUILD_DIR="${WORK_DIR}/whisper-build"
OUTPUT="${WORK_DIR}/whisper-cli.exe"

# The commit the Linux HIP build uses, so the whisper-cli flags the pipeline passes
# (-pp progress lines, -sns, -otxt/-osrt) behave identically on both platforms.
WHISPER_COMMIT="${WHISPER_COMMIT:-0ccd896f5b882628e1c077f9769735ef4ce52860}"

# shellcheck source=windows-cross-env.sh
source "${ROOT_DIR}/scripts/windows-cross-env.sh"

# Headers and the vulkan-1.lib import library come from the Windows Vulkan SDK.
WINDOWS_VULKAN_SDK="${WINDOWS_VULKAN_SDK:-$(find /mnt/c/VulkanSDK -mindepth 1 -maxdepth 1 -type d 2>/dev/null | sort -V | tail -1)}"

require_tools clang-cl lld-link llvm-lib glslc cmake ninja git cargo-xwin

if [[ ! -f "${WINDOWS_VULKAN_SDK}/Lib/vulkan-1.lib" ]]; then
  echo "Windows Vulkan SDK not found; install it on Windows or set WINDOWS_VULKAN_SDK" >&2
  exit 1
fi

if [[ ! -d "${XWIN_DIR}/crt" ]]; then
  # Downloads and splats the MSVC CRT + Windows SDK into XWIN_DIR.
  (cd "${ROOT_DIR}" && cargo xwin env --target x86_64-pc-windows-msvc >/dev/null)
fi

if [[ ! -d "${SRC_DIR}/.git" ]]; then
  git init -q "${SRC_DIR}"
  git -C "${SRC_DIR}" remote add origin https://github.com/ggml-org/whisper.cpp
fi
if [[ "$(git -C "${SRC_DIR}" rev-parse -q --verify HEAD || true)" != "${WHISPER_COMMIT}" ]]; then
  git -C "${SRC_DIR}" fetch -q --depth 1 origin "${WHISPER_COMMIT}"
  git -C "${SRC_DIR}" checkout -q --detach FETCH_HEAD
fi

# Cross builds cannot probe the build machine's CPU, so GGML_NATIVE is off and the x86
# extensions every AVX2-era CPU has are enabled explicitly; without them ggml falls back to
# plain SSE for the CPU-side work.
cmake -S "${SRC_DIR}" -B "${BUILD_DIR}" -G Ninja \
  -DCMAKE_TOOLCHAIN_FILE="${ROOT_DIR}/scripts/windows-msvc.toolchain.cmake" \
  -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_POLICY_DEFAULT_CMP0091=NEW \
  -DCMAKE_MSVC_RUNTIME_LIBRARY=MultiThreaded \
  -DBUILD_SHARED_LIBS=OFF \
  -DWHISPER_BUILD_TESTS=OFF \
  -DGGML_VULKAN=ON \
  -DGGML_OPENMP=OFF \
  -DGGML_NATIVE=OFF \
  -DGGML_AVX=ON -DGGML_AVX2=ON -DGGML_FMA=ON -DGGML_F16C=ON \
  -DVulkan_INCLUDE_DIR="${WINDOWS_VULKAN_SDK}/Include" \
  -DVulkan_LIBRARY="${WINDOWS_VULKAN_SDK}/Lib/vulkan-1.lib" \
  -DVulkan_GLSLC_EXECUTABLE="$(command -v glslc)"

cmake --build "${BUILD_DIR}" --target whisper-cli -j
cp "${BUILD_DIR}/bin/whisper-cli.exe" "${OUTPUT}"
echo "built ${OUTPUT}"
