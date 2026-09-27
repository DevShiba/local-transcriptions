# Cross-compile for x86_64 Windows (MSVC ABI) from Linux with clang-cl + lld-link against an
# xwin sysroot (the MSVC CRT and Windows SDK that `cargo xwin` downloads and splats).
# XWIN_DIR is read from the environment because CMake re-reads this file inside try_compile
# projects, which do not inherit cache variables.
set(CMAKE_SYSTEM_NAME Windows)
set(CMAKE_SYSTEM_PROCESSOR AMD64)

if(NOT DEFINED ENV{XWIN_DIR} OR NOT IS_DIRECTORY "$ENV{XWIN_DIR}/crt")
  message(FATAL_ERROR "XWIN_DIR must point at an xwin sysroot (a directory with crt/ and sdk/)")
endif()
set(_xwin "$ENV{XWIN_DIR}")

set(CMAKE_C_COMPILER clang-cl)
set(CMAKE_CXX_COMPILER clang-cl)
set(CMAKE_LINKER lld-link)
set(CMAKE_AR llvm-lib)
set(CMAKE_RC_COMPILER llvm-rc)

set(_compile_flags "--target=x86_64-pc-windows-msvc -Wno-unused-command-line-argument \
/imsvc ${_xwin}/crt/include /imsvc ${_xwin}/sdk/include/ucrt \
/imsvc ${_xwin}/sdk/include/um /imsvc ${_xwin}/sdk/include/shared")
set(CMAKE_C_FLAGS_INIT "${_compile_flags}")
set(CMAKE_CXX_FLAGS_INIT "${_compile_flags} /EHsc")

# No mt.exe exists on Linux, so skip the embedded manifest step.
set(_link_flags "/manifest:no /libpath:${_xwin}/crt/lib/x86_64 \
/libpath:${_xwin}/sdk/lib/um/x86_64 /libpath:${_xwin}/sdk/lib/ucrt/x86_64")
set(CMAKE_EXE_LINKER_FLAGS_INIT "${_link_flags}")
set(CMAKE_SHARED_LINKER_FLAGS_INIT "${_link_flags}")
set(CMAKE_MODULE_LINKER_FLAGS_INIT "${_link_flags}")

set(CMAKE_FIND_ROOT_PATH_MODE_PROGRAM NEVER)
