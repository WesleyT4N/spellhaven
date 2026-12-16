//! Spellhaven in Rust, an experiment: the town on the HD stage with the mage walking and dashing, as a slice to
//! compare with the TypeScript game. `mage`, `town` and `ink` are pure and run natively (cargo test); `stage` and
//! the loop below need a browser.
pub mod ink;
pub mod mage;
pub mod town;
#[cfg(target_arch = "wasm32")]
mod stage;
#[cfg(target_arch = "wasm32")]
mod web;

pub static TOWN_BIN: &[u8] = include_bytes!("../../baked/town.bin");
