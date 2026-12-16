# Bevy experiment

The same comparison slice as `../rust-wasm` (the town on the HD-2D stage, the mage walking and dashing), built on the Bevy 0.20 engine. It shares the Rust slice's rules and baked data through `spellhaven_rs` as a path dependency with `default-features = false`, and does not touch the game in `src/`.

## Build

Needs Rust 1.97 or later with the `wasm32-unknown-unknown` target, `wasm-bindgen-cli` 0.2.130 and binaryen's `wasm-opt` (the native release; the npm port is far too slow on a 20 MB module).

```sh
WASM_OPT=/path/to/binaryen/bin/wasm-opt ./build.sh
```

This writes two outputs:

| Output | What it is |
| --- | --- |
| `dist/index.html` | One file with the wasm inlined as base64 (about 27 MB). Used by `tools/compare3.mjs`. |
| `dist-web/index.html` + `dist-web/spellhaven_bevy.wasm` | A small page that fetches the wasm with a progress readout. This pair is what the preview page publishes. |

`node tools/compare3.mjs [--phone]` times the TypeScript dev build, the Rust slice and this slice the same way in headless Chromium.

## Android

`.github/workflows/bevy-apk.yml` (on the experiment branch only) builds two apps that install beside the real game:

| App | What it is |
| --- | --- |
| Spellhaven Bevy | The web build in the same WebView wrapper as the Rust and TS experiment apps, so the three compare fairly. |
| Spellhaven Bevy native | Bevy built for Android itself: Vulkan, no browser. `android/` holds a small crate whose `bevy_main` calls `run`, and a Gradle project with a NativeActivity that hides the system bars. Built with `cargo ndk -t arm64-v8a`. |

The app lives in `src/lib.rs` (`run`) so both `src/main.rs` and the Android crate can start it. WebGL2 is only turned on for wasm32.

## How it draws

Three cameras render each frame:

- A shadow camera paints blob and sprite shadows into a game-sized picture that the ground reads.
- An ink camera writes each pixel's normal, distance and model id.
- The main camera draws the scene and keeps each pixel's view distance in the alpha of its HDR target.

A render-graph pass after the main camera draws the outlines, folds and depth of field from those two pictures, before Bevy's bloom. A fullscreen material after bloom does the light shafts, colour grade and vignette.

The materials are in `src/stage.rs` and the shaders in `src/shaders/` (WESL).

## WebGL2 traps found here

- Depth textures cannot be read with `textureLoad` on WebGL2, and Bevy turns its own depth of field off there. So distance travels in the colour target's alpha instead of a depth prepass.
- A camera that renders into an image needs an HDR (`Rgba16Float`) target. A plain `Rgba8Unorm` image asks for view formats, which WebGL2 lacks.
- A material's bind group keeps the old texture after that texture is resized. `Assets::get_mut` alone does not mark the material changed; a write through the guard does, so `fit` touches the ground material for a few frames after each resize.
- The map's quads face both ways, so every material turns culling off.

## Controls

WASD or the arrows walk, Shift or Space dashes. On a touch screen, the left part of the screen is a stick and the round button dashes. "Auto dash" (T) dashes on its own. Keys 1 to 4 show the ink distance, scene distance, ink ids and the shadow picture; 0 goes back.
