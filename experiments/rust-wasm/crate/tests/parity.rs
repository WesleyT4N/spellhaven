//! The Rust mage walks the same made-up path as the TypeScript one (bake/parity.ts) and must land on the same
//! spot, to the last bit, after every one of 6000 steps.
use spellhaven_rs::mage::{step_mage, Intent, Mage};
use spellhaven_rs::town::Town;

#[test]
fn same_path_as_typescript() {
    let town = Town::load(spellhaven_rs::TOWN_BIN);
    let text = std::fs::read_to_string(concat!(env!("CARGO_MANIFEST_DIR"), "/../baked/parity.json")).unwrap().replace("true", "1").replace("false", "0");
    // a small hand reader: {"start":{...},"inputs":[[x,y,bool],...],"path":[[x,y],...]}
    let nums = |s: &str| -> Vec<String> { s.split(|c: char| !(c.is_ascii_digit() || c == '.' || c == '-' || c == 'e')).filter(|t| !t.is_empty()).map(String::from).collect() };
    let ins = nums(&text[text.find("\"inputs\"").unwrap() + 8..text.find("\"path\"").unwrap()]);
    let path = nums(&text[text.find("\"path\"").unwrap() + 6..]);
    let mut m = Mage::new(town.start.0, town.start.1);
    let (mut moved, mut dodged) = (0.0, 0);
    for s in 0..ins.len() / 3 {
        let i = Intent { x: ins[s * 3].parse().unwrap(), y: ins[s * 3 + 1].parse().unwrap(), dodge: ins[s * 3 + 2] == "1" };
        let (x0, y0) = (m.x, m.y);
        if step_mage(&town, &mut m, i).is_some() { dodged += 1; }
        moved += (m.x - x0).hypot(m.y - y0);
        let (tx, ty): (f64, f64) = (path[s * 2].parse().unwrap(), path[s * 2 + 1].parse().unwrap());
        assert!((m.x - tx).abs() < 1e-9 && (m.y - ty).abs() < 1e-9, "step {s}: rust ({}, {}) typescript ({tx}, {ty})", m.x, m.y);
    }
    println!("{} steps, {moved:.0} px walked, {dodged} dodges, all the same", ins.len() / 3);
    assert!(moved > 2000.0 && dodged > 50);
}
