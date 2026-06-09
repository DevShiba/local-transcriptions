#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TARGET_DIR="${ROOT_DIR}/whisper.cpp-vulkan"

if [[ -d "${TARGET_DIR}/.git" ]]; then
  echo "whisper.cpp checkout already exists: ${TARGET_DIR}"
  exit 0
fi

if [[ -e "${TARGET_DIR}" ]]; then
  echo "Refusing to overwrite existing non-git path: ${TARGET_DIR}" >&2
  exit 1
fi

git clone https://github.com/ggml-org/whisper.cpp "${TARGET_DIR}"
