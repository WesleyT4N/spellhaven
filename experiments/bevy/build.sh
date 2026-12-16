#!/bin/sh
# Build the Bevy slice into dist/index.html. Needs the wasm32 target, wasm-bindgen-cli 0.2.130 and binaryen's wasm-opt.
set -e
cd "$(dirname "$0")"
cargo build --target wasm32-unknown-unknown --profile web
wasm-bindgen --target web --no-typescript --out-dir pkg target/wasm32-unknown-unknown/web/spellhaven_bevy.wasm
${WASM_OPT:-wasm-opt} -Oz --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext --enable-mutable-globals --enable-reference-types --enable-multivalue pkg/spellhaven_bevy_bg.wasm -o pkg/opt.wasm
node web/build.mjs
