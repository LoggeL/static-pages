#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
CXX="${CXX:-clang++}"
LD="${WASM_LD:-wasm-ld}"
if ! command -v "$LD" >/dev/null && command -v rustup >/dev/null; then
  RUSTC="$(rustup which rustc)"
  export DYLD_LIBRARY_PATH="$("$RUSTC" --print sysroot)/lib:${DYLD_LIBRARY_PATH:-}"
  LD="$("$RUSTC" --print sysroot)/lib/rustlib/$("$RUSTC" -vV | sed -n 's/^host: //p')/bin/gcc-ld/wasm-ld"
fi
obj="$(mktemp -t bruchwerk)"
trap 'rm -f "$obj"' EXIT
"$CXX" --target=wasm32 -std=c++17 -O3 -ffreestanding -fno-exceptions -fno-rtti -fno-builtin -nostdlib -Wall -Wextra -Werror -c engine/core.cpp -o "$obj"
"$LD" "$obj" --no-entry --export-memory --strip-all -z stack-size=131072 -o engine/bruchkern.wasm
chmod 644 engine/bruchkern.wasm
