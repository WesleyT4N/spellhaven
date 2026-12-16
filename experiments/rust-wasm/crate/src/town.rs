//! The town as the slice knows it: its size, which corners are water, the ground solid props block, and the
//! scenery the stage draws (lists of corners captured from the real game, see bake/). Collision is area.ts canStand.

pub const TILE: f64 = 32.0;
pub const HEAD_ROOM: f64 = 24.0;
pub const WALKER_HALF_W: f64 = 7.0;
pub const WALKER_HALF_D: f64 = 4.0;
/// Floats a corner (x, y, h, u, v, tex, sway, glow, shade) and corners a quad.
pub const F: usize = 9;
pub const QUAD: usize = F * 4;

pub struct Solid { pub x: f64, pub y: f64, pub half_w: f64, pub up: f64, pub down: f64 }

pub struct Town {
    pub cols: u32, pub rows: u32, pub start: (f64, f64),
    pub grid_w: u32, pub grid_h: u32, pub water: Vec<u8>,
    pub solids: Vec<Solid>,
    /// Four corners a quad, F floats each: the models, the standing sprites, the shadows.
    pub panels: Vec<f32>, pub cards: Vec<f32>, pub shadows: Vec<f32>,
}

struct Reader<'a> { b: &'a [u8], at: usize }
impl Reader<'_> {
    fn u32(&mut self) -> u32 { let v = u32::from_le_bytes(self.b[self.at..self.at + 4].try_into().unwrap()); self.at += 4; v }
    fn f32(&mut self) -> f32 { f32::from_bits(self.u32()) }
    fn bytes(&mut self, n: usize) -> &[u8] { let s = &self.b[self.at..self.at + n]; self.at += n; s }
    fn quads(&mut self) -> Vec<f32> { let n = self.u32() as usize; (0..n * QUAD).map(|_| self.f32()).collect() }
}

impl Town {
    /// Read town.bin (raw deflate, see bake/pack.py).
    pub fn load(packed: &[u8]) -> Town {
        let raw = miniz_oxide::inflate::decompress_to_vec(packed).expect("town.bin");
        let mut r = Reader { b: &raw, at: 0 };
        let (cols, rows, sx, sy) = (r.u32(), r.u32(), r.u32(), r.u32());
        let (grid_w, grid_h) = (r.u32(), r.u32());
        let water = r.bytes((grid_w * grid_h) as usize).to_vec();
        let n = r.u32();
        let solids = (0..n).map(|_| Solid { x: r.f32() as f64, y: r.f32() as f64, half_w: r.f32() as f64, up: r.f32() as f64, down: r.f32() as f64 }).collect();
        let (panels, cards, shadows) = (r.quads(), r.quads(), r.quads());
        Town { cols, rows, start: (sx as f64, sy as f64), grid_w, grid_h, water, solids, panels, cards, shadows }
    }
    pub fn width(&self) -> f64 { self.cols as f64 * TILE }
    pub fn height(&self) -> f64 { self.rows as f64 * TILE }

    fn water_corner(&self, cx: i64, cy: i64) -> bool {
        if cx < 0 || cy < 0 || cx > self.cols as i64 || cy > self.rows as i64 { return false; }
        self.water[(cy * self.grid_w as i64 + cx) as usize] > 0
    }

    /// Can feet (half width, half depth) be centred at (x, y)? Map edge, water and solid props block.
    pub fn can_stand(&self, x: f64, y: f64, hw: f64, hd: f64) -> bool {
        if x < hw || y < HEAD_ROOM || x > self.width() - hw || y > self.height() - hd { return false; }
        // Math.round: halves go up
        if self.water_corner((x / TILE + 0.5).floor() as i64, (y / TILE + 0.5).floor() as i64) { return false; }
        for s in &self.solids {
            if (x - s.x).abs() < s.half_w + hw && y + hd > s.y - s.up && y - hd < s.y + s.down { return false; }
        }
        true
    }
}
