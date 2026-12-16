//! The Android app's entry: Bevy's `bevy_main` turns `main` into the `android_main` that NativeActivity calls.
use bevy::prelude::bevy_main;

#[bevy_main]
fn main() {
    spellhaven_bevy::run();
}
