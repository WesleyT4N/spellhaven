//! The ink pass (src/engine/ink.ts inkOutline): a one-pixel outline round a sprite's outside edge, tinted toward a
//! dark shade of the art beside it. Plain RGBA bytes in, so it runs natively too.

const TINT_REACH: i32 = 3;
const TINT_FLOOR: u8 = 40;
const TINT_DARKEN: f64 = 0.42;

pub fn ink_outline(rgba: &mut [u8], w: usize, h: usize, color: [u8; 3], corners: bool, tint: f64) -> usize {
    let drawn: Vec<u8> = (0..w * h).map(|i| (rgba[i * 4 + 3] > 0) as u8).collect();
    let at = |x: i32, y: i32| -> bool { x >= 0 && y >= 0 && (x as usize) < w && (y as usize) < h && drawn[y as usize * w + x as usize] == 1 };
    let tint = tint.clamp(0.0, 1.0);
    let mut n = 0;
    for y in 0..h as i32 {
        for x in 0..w as i32 {
            if at(x, y) { continue; }
            let beside = at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1);
            if !beside && !(corners && (at(x - 1, y - 1) || at(x + 1, y - 1) || at(x - 1, y + 1) || at(x + 1, y + 1))) { continue; }
            let (mut r, mut g, mut b) = (color[0] as f64, color[1] as f64, color[2] as f64);
            if tint > 0.0 {
                let (mut sr, mut sg, mut sb, mut k) = (0.0, 0.0, 0.0, 0.0);
                for dy in -TINT_REACH..=TINT_REACH {
                    for dx in -TINT_REACH..=TINT_REACH {
                        if !at(x + dx, y + dy) { continue; }
                        let j = ((y + dy) as usize * w + (x + dx) as usize) * 4;
                        if rgba[j].max(rgba[j + 1]).max(rgba[j + 2]) < TINT_FLOOR { continue; }
                        sr += rgba[j] as f64; sg += rgba[j + 1] as f64; sb += rgba[j + 2] as f64; k += 1.0;
                    }
                }
                if k > 0.0 {
                    // JS Math.round: halves go up
                    r = (r + (sr / k * TINT_DARKEN - r) * tint + 0.5).floor();
                    g = (g + (sg / k * TINT_DARKEN - g) * tint + 0.5).floor();
                    b = (b + (sb / k * TINT_DARKEN - b) * tint + 0.5).floor();
                }
            }
            let i = (y as usize * w + x as usize) * 4;
            rgba[i] = r as u8; rgba[i + 1] = g as u8; rgba[i + 2] = b as u8; rgba[i + 3] = 255;
            n += 1;
        }
    }
    n
}
