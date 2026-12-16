#!/bin/sh
# Build the Rust slice into dist/index.html. Needs the wasm32 target, wasm-bindgen-cli 0.2.130 and binaryen's wasm-opt.
set -e
cd "$(dirname "$0")"
(cd crate && cargo build --release --target wasm32-unknown-unknown)
wasm-bindgen --target web --no-typescript --out-dir pkg crate/target/wasm32-unknown-unknown/release/spellhaven_rs.wasm
${WASM_OPT:-wasm-opt} -O3 --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext --enable-mutable-globals --enable-reference-types --enable-multivalue pkg/spellhaven_rs_bg.wasm -o pkg/opt.wasm
NODE_PATH=../../node_modules node web/build.mjs
