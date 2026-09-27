# Sourced by the Windows cross-build scripts. Puts an LLVM toolchain (clang-cl, lld-link,
# llvm-lib, llvm-rc) on PATH and locates the MSVC sysroot that `cargo xwin` downloads.
# Override with LLVM_BIN and XWIN_DIR.

# The MSVC C++ headers xwin downloads reject Clang older than 19 (error STL1000), while
# Ubuntu 24.04's default LLVM is 18, so take the newest versioned LLVM that has clang-cl.
if [[ -z "${LLVM_BIN:-}" ]]; then
  for dir in $(find /usr/lib -maxdepth 2 -path '/usr/lib/llvm-*/bin' 2>/dev/null | sort -rV); do
    if [[ -x "${dir}/clang-cl" ]]; then
      LLVM_BIN="${dir}"
      break
    fi
  done
fi
if [[ -n "${LLVM_BIN:-}" ]]; then
  PATH="${LLVM_BIN}:${PATH}"
fi
export PATH
export XWIN_DIR="${XWIN_DIR:-${XDG_CACHE_HOME:-$HOME/.cache}/cargo-xwin/xwin}"

require_tools() {
  local missing=()
  for tool in "$@"; do
    command -v "${tool}" >/dev/null || missing+=("${tool}")
  done
  if ((${#missing[@]})); then
    echo "missing tools: ${missing[*]} (see README, 'Windows installer')" >&2
    exit 1
  fi

  local clang_major
  clang_major="$(clang-cl --version | sed -n 's/.*clang version \([0-9]*\).*/\1/p' | head -1)"
  if ((clang_major < 19)); then
    echo "clang-cl ${clang_major} is too old; the MSVC C++ headers need Clang 19+ (see README)" >&2
    exit 1
  fi
}
