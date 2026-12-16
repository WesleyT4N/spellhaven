//! The mage's walking and dodge step: a line-for-line port of the parts of src/game/mage.ts and src/game/actors.ts
//! the slice needs (no casting, eating, aim lock or mana). Pure rules: no browser, runs in a native test.
use crate::town::{Town, WALKER_HALF_D, WALKER_HALF_W};

pub const STEP_HZ: f64 = 60.0;
pub const WALK_SPEED: f64 = 96.0;
pub const ACCEL_STEPS: f64 = 6.0;
pub const STOP_STEPS: f64 = 7.0;
pub const DODGE_STEPS: u32 = 14;
pub const DODGE_SPEED: f64 = 400.0;
pub const DODGE_REST: u32 = 24;
const MOVE_PIECE: f64 = 2.0;

/// South first, then round by way of east, an eighth of a turn each (actors.ts DIRS).
pub const DIRS: [&str; 8] = ["south", "south-east", "east", "north-east", "north", "north-west", "west", "south-west"];

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum State { Idle, Walk, Dodge }

#[derive(Clone, Copy, Default, Debug)]
pub struct Intent { pub x: i8, pub y: i8, pub dodge: bool }

#[derive(Clone, Debug)]
pub struct Mage { pub x: f64, pub y: f64, pub vx: f64, pub vy: f64, pub dir: usize, pub state: State, pub t: u32, pub dodge_cd: u32 }

impl Mage {
    pub fn new(x: f64, y: f64) -> Self { Mage { x, y, vx: 0.0, vy: 0.0, dir: 0, state: State::Idle, t: 0, dodge_cd: 0 } }
}

/// The facing for a walk direction (screen axes: +x east, +y south).
pub fn dir_of(x: i8, y: i8) -> Option<usize> {
    Some(match (x.signum(), y.signum()) {
        (0, 0) => return None,
        (0, 1) => 0, (1, 1) => 1, (1, 0) => 2, (1, -1) => 3,
        (0, -1) => 4, (-1, -1) => 5, (-1, 0) => 6, _ => 7,
    })
}

/// A unit vector for a facing.
pub fn vec_of(dir: usize) -> (f64, f64) {
    const D: [(f64, f64); 8] = [(0., 1.), (1., 1.), (1., 0.), (1., -1.), (0., -1.), (-1., -1.), (-1., 0.), (-1., 1.)];
    let (x, y) = D[dir];
    let len = (x * x + y * y).sqrt();
    (x / len, y / len)
}

fn set_state(m: &mut Mage, s: State) { if m.state != s { m.state = s; m.t = 0; } }

/// Move by (dx, dy), one axis at a time, so he slides along walls (area.ts moveActor).
fn move_actor(town: &Town, m: &mut Mage, dx: f64, dy: f64) {
    if dx != 0.0 && town.can_stand(m.x + dx, m.y, WALKER_HALF_W, WALKER_HALF_D) { m.x += dx; }
    if dy != 0.0 && town.can_stand(m.x, m.y + dy, WALKER_HALF_W, WALKER_HALF_D) { m.y += dy; }
}

/// Move the mage by his velocity, in short pieces. An axis that hits something loses its speed.
fn move_mage(town: &Town, m: &mut Mage) {
    if m.vx == 0.0 && m.vy == 0.0 { return; }
    let n = (m.vx.abs().max(m.vy.abs()) / MOVE_PIECE).ceil() as u32;
    let (mut hit_x, mut hit_y) = (false, false);
    for _ in 0..n {
        let (x, y) = (m.x, m.y);
        let dx = if hit_x { 0.0 } else { m.vx / n as f64 };
        let dy = if hit_y { 0.0 } else { m.vy / n as f64 };
        move_actor(town, m, dx, dy);
        if m.vx != 0.0 && m.x == x { hit_x = true; }
        if m.vy != 0.0 && m.y == y { hit_y = true; }
    }
    if hit_x { m.vx = 0.0; }
    if hit_y { m.vy = 0.0; }
}

/// Ease the velocity toward the held direction at `top` px/s, or toward a stop, then move.
fn steer(town: &Town, m: &mut Mage, i: Intent, top: f64) {
    let dir = dir_of(i.x, i.y);
    let (mut tx, mut ty) = (0.0, 0.0);
    if let Some(d) = dir {
        m.dir = d;
        let (vx, vy) = vec_of(d);
        tx = vx * top / STEP_HZ; ty = vy * top / STEP_HZ;
    }
    let most = WALK_SPEED / STEP_HZ / if dir.is_some() { ACCEL_STEPS } else { STOP_STEPS };
    let (dx, dy) = (tx - m.vx, ty - m.vy);
    let gap = (dx * dx + dy * dy).sqrt();
    if gap <= most { m.vx = tx; m.vy = ty; } else { m.vx += dx / gap * most; m.vy += dy / gap * most; }
    move_mage(town, m);
}

pub fn dodge_speed(t: u32) -> f64 { (DODGE_SPEED + (WALK_SPEED - DODGE_SPEED) * t as f64 / (DODGE_STEPS - 1) as f64) / STEP_HZ }

fn dodge_step(town: &Town, m: &mut Mage) {
    let (vx, vy) = vec_of(m.dir);
    let s = dodge_speed(m.t);
    m.vx = vx * s; m.vy = vy * s;
    move_mage(town, m);
}

/// Events the view cares about.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Event { DodgeStart }

fn try_dodge(town: &Town, m: &mut Mage, i: Intent) -> bool {
    if !i.dodge || m.dodge_cd > 0 { return false; }
    if let Some(d) = dir_of(i.x, i.y) { m.dir = d; }
    m.state = State::Dodge; m.t = 0; m.dodge_cd = DODGE_STEPS + DODGE_REST;
    dodge_step(town, m);
    true
}

/// One step of the mage (mage.ts stepMage, without casting, eating, the lock or mana).
pub fn step_mage(town: &Town, m: &mut Mage, i: Intent) -> Option<Event> {
    m.t += 1;
    if m.dodge_cd > 0 { m.dodge_cd -= 1; }
    if m.state == State::Dodge {
        if m.t < DODGE_STEPS { dodge_step(town, m); return None; }
        m.state = State::Idle; m.t = 0;
    } else if try_dodge(town, m, i) { return Some(Event::DodgeStart); }
    set_state(m, if i.x != 0 || i.y != 0 { State::Walk } else { State::Idle });
    steer(town, m, i, WALK_SPEED);
    None
}
