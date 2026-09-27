#!/usr/bin/env bash
# Build a self-contained Windows installer (NSIS setup .exe) from Linux/WSL. It bundles the
# desktop app with whisper-cli (Vulkan GPU build), ffmpeg, yt-dlp and a Whisper model, so the
# installed app needs nothing else on the machine except Ollama for summaries.
# Speaker diarization (Python + pyannote) is not bundled.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORK_DIR="${ROOT_DIR}/build/windows"
DOWNLOAD_DIR="${WORK_DIR}/downloads"
DESKTOP_DIR="${ROOT_DIR}/apps/desktop"
# Mirrors the layout the pipeline resolves against its runtime root: bin/ and models/whisper/.
STAGE_DIR="${DESKTOP_DIR}/src-tauri/windows-runtime"
MODEL="${WHISPER_MODEL_FILE:-${ROOT_DIR}/models/whisper/ggml-large-v3-turbo.bin}"
TARGET=x86_64-pc-windows-msvc

# Pinned releases; the SHA-256 values are the digests GitHub publishes for each asset.
FFMPEG_VERSION=9.0.2
FFMPEG_URL="https://github.com/GyanD/codexffmpeg/releases/download/${FFMPEG_VERSION}/ffmpeg-${FFMPEG_VERSION}-essentials_build.zip"
FFMPEG_SHA256=60f467265b1e312373dbcd92200c2618a74850f98d3d078e94296bb3fa2047ba
YTDLP_VERSION=2026.08.19
YTDLP_URL="https://github.com/yt-dlp/yt-dlp/releases/download/${YTDLP_VERSION}/yt-dlp.exe"
YTDLP_SHA256=66674953fe251b89f4d08c5f0e35e0728679bd67ab3d7d05c0562af101dd3e7a

# An NSIS installer cannot exceed 2 GiB; stay clear of it so the failure is ours, not makensis'.
MAX_STAGED_BYTES=1900000000

# shellcheck source=windows-cross-env.sh
source "${ROOT_DIR}/scripts/windows-cross-env.sh"
require_tools clang-cl lld-link llvm-lib llvm-rc makensis cargo-xwin pnpm curl unzip sha256sum

if ! rustup target list --installed | grep -qx "${TARGET}"; then
  rustup target add "${TARGET}"
fi

if [[ ! -f "${MODEL}" ]]; then
  echo "Whisper model not found: ${MODEL} (set WHISPER_MODEL_FILE)" >&2
  exit 1
fi

if [[ ! -f "${WORK_DIR}/whisper-cli.exe" ]]; then
  bash "${ROOT_DIR}/scripts/build_whisper_windows_vulkan.sh"
fi

# Download once into the cache; refuse anything whose hash differs from the pinned one.
fetch() {
  local url="$1" sha256="$2" dest="$3"
  if [[ ! -f "${dest}" ]] || ! echo "${sha256}  ${dest}" | sha256sum --check --status; then
    curl -fL --retry 3 -o "${dest}.part" "${url}"
    if ! echo "${sha256}  ${dest}.part" | sha256sum --check --status; then
      rm -f "${dest}.part"
      echo "checksum mismatch for ${url}" >&2
      exit 1
    fi
    mv "${dest}.part" "${dest}"
  fi
}

mkdir -p "${DOWNLOAD_DIR}"
FFMPEG_ZIP="${DOWNLOAD_DIR}/ffmpeg-${FFMPEG_VERSION}-essentials_build.zip"
YTDLP_EXE="${DOWNLOAD_DIR}/yt-dlp-${YTDLP_VERSION}.exe"
fetch "${FFMPEG_URL}" "${FFMPEG_SHA256}" "${FFMPEG_ZIP}"
fetch "${YTDLP_URL}" "${YTDLP_SHA256}" "${YTDLP_EXE}"

rm -rf "${STAGE_DIR}"
mkdir -p "${STAGE_DIR}/bin" "${STAGE_DIR}/models/whisper"
cp "${WORK_DIR}/whisper-cli.exe" "${STAGE_DIR}/bin/whisper-cli.exe"
unzip -p "${FFMPEG_ZIP}" "ffmpeg-${FFMPEG_VERSION}-essentials_build/bin/ffmpeg.exe" \
  >"${STAGE_DIR}/bin/ffmpeg.exe"
cp "${YTDLP_EXE}" "${STAGE_DIR}/bin/yt-dlp.exe"
# A hard link avoids a second copy of a multi-gigabyte model when both paths share a filesystem.
ln -f "${MODEL}" "${STAGE_DIR}/models/whisper/$(basename "${MODEL}")" 2>/dev/null \
  || cp "${MODEL}" "${STAGE_DIR}/models/whisper/"

staged_bytes="$(du -sbL "${STAGE_DIR}" | cut -f1)"
if ((staged_bytes > MAX_STAGED_BYTES)); then
  echo "staged runtime is ${staged_bytes} bytes; an NSIS installer is limited to 2 GiB." >&2
  echo "Use a smaller Whisper model (WHISPER_MODEL_FILE)." >&2
  exit 1
fi

# Tauri never clears old bundles; drop them so the path printed below is this build's.
rm -f "${ROOT_DIR}/target/${TARGET}/release/bundle/nsis/"*-setup.exe

(
  cd "${DESKTOP_DIR}"
  pnpm install --frozen-lockfile
  pnpm tauri build --runner cargo-xwin --target "${TARGET}" --bundles nsis \
    --config src-tauri/tauri.windows-installer.conf.json
)

echo
echo "Installer:"
ls -1 "${ROOT_DIR}/target/${TARGET}/release/bundle/nsis/"*-setup.exe
