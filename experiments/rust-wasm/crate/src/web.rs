//! The browser side: the fixed 60 Hz loop, keyboard and touch input, the mage on the stage, the frame timer.
use std::cell::RefCell;
use std::collections::HashSet;
use std::rc::Rc;
use wasm_bindgen::prelude::*;
use wasm_bindgen::JsCast;
use web_sys::{CanvasRenderingContext2d, HtmlCanvasElement, HtmlElement, HtmlImageElement, ImageData};

use crate::ink::ink_outline;
use crate::mage::{step_mage, Event, Intent, Mage, State, DIRS, STEP_HZ};
use crate::stage::{Cam, Look, Stage};
use crate::town::Town;

const H: f32 = 384.0;
const STEP_MS: f64 = 1000.0 / STEP_HZ;
/// The mage's sheets as laid out on the second atlas: (left, top) of each inked sheet; frames start one pixel in.
const WALK_AT: (f32, f32) = (0.0, 0.0);
const DODGE_AT: (f32, f32) = (400.0, 0.0);
const IDLE_AT: (f32, f32) = (0.0, 530.0);
/// The rows of the walk and dodge sheets (mage.json).
const ROWS: [&str; 8] = ["south", "east", "north", "west", "south-east", "north-east", "north-west", "south-west"];
/// The sun at ten in the morning (shadows.ts lightAt, made longer as hdView.ts does).
const LEAN: f32 = -0.261_865_7 * 1.25;
const REACH: f32 = 0.143_090_1 * 1.5;

fn doc() -> web_sys::Document { web_sys::window().unwrap().document().unwrap() }
fn el<T: JsCast>(id: &str) -> T { doc().get_element_by_id(id).unwrap_or_else(|| panic!("#{id}")).dyn_into().unwrap() }
fn now() -> f64 { web_sys::window().unwrap().performance().unwrap().now() }

#[derive(Default)]
struct Pointer { id: i32, ox: f64, oy: f64, x: f64, y: f64 }

struct App {
    town: Town, mage: Mage, stage: Stage, canvas: HtmlCanvasElement,
    view_w: f32, step: u64,
    keys: HashSet<String>, dodge_pressed: bool, auto_dash: bool,
    stick: Option<Pointer>,
    // the loop and the timer
    last: f64, owed: f64, stale: bool,
    t_since: f64, t_frames: u32, t_ms: f64, t_worst: f64, t_gap: f64, t_steps: u32, dodges: u32,
}

impl App {
    fn intent(&mut self) -> Intent {
        let k = |c: &[&str]| c.iter().any(|c| self.keys.contains(*c));
        let mut x = k(&["KeyD", "ArrowRight"]) as i8 - k(&["KeyA", "ArrowLeft"]) as i8;
        let mut y = k(&["KeyS", "ArrowDown"]) as i8 - k(&["KeyW", "ArrowUp"]) as i8;
        if let Some(p) = &self.stick {
            let (dx, dy) = (p.x - p.ox, p.y - p.oy);
            if dx.hypot(dy) > 14.0 {
                // the nearest of the eight ways (actors.ts dirToward)
                let turn = (dx.atan2(dy) / std::f64::consts::FRAC_PI_4).round() as i32;
                let d = turn.rem_euclid(8) as usize;
                let (vx, vy) = crate::mage::vec_of(d);
                x = vx.signum() as i8 * (vx.abs() > 0.1) as i8; y = vy.signum() as i8 * (vy.abs() > 0.1) as i8;
            }
        }
        let held = x != 0 || y != 0;
        let dodge = std::mem::take(&mut self.dodge_pressed) || (self.auto_dash && held && self.mage.dodge_cd == 0);
        Intent { x, y, dodge }
    }

    fn update(&mut self) {
        let i = self.intent();
        if step_mage(&self.town, &mut self.mage, i) == Some(Event::DodgeStart) { self.dodges += 1; }
        self.step += 1;
    }

    fn fit(&mut self) {
        let w = web_sys::window().unwrap();
        let (vw, vh) = (w.inner_width().unwrap().as_f64().unwrap(), w.inner_height().unwrap().as_f64().unwrap());
        let a = (vw / vh).clamp(4.0 / 3.0, 21.0 / 9.0);
        self.view_w = 2.0 * (H as f64 * a / 2.0).round() as f32;
        let s = (vw / self.view_w as f64).min(vh / H as f64);
        let (cw, ch) = ((self.view_w as f64 * s).floor(), (H as f64 * s).floor());
        let st = self.canvas.style();
        let _ = st.set_property("width", &format!("{cw}px"));
        let _ = st.set_property("height", &format!("{ch}px"));
        let dpr = w.device_pixel_ratio();
        // the stage draws at the screen's own resolution, up to 1600 rows, as main.ts does
        let k = (1600.0 / (ch * dpr)).min(1.0);
        self.canvas.set_width((cw * dpr * k).round().max(1.0) as u32);
        self.canvas.set_height((ch * dpr * k).round().max(1.0) as u32);
        self.stale = true;
    }

    fn draw(&mut self) {
        let m = &self.mage;
        let (tw, th) = (self.town.width() as f32, self.town.height() as f32);
        let cam_x = (m.x as f32 - self.view_w / 2.0).clamp(0.0, tw - self.view_w).round();
        let cam_y = (m.y as f32 - H / 2.0).clamp(0.0, th - H).round();
        let st = &mut self.stage;
        st.begin(Cam { x: cam_x, y: cam_y, view_w: self.view_w, view_h: H });
        // the mage: his clip for what he is doing, in the row for the way he faces (characterView.ts drawMage)
        let (mx, my) = (m.x.round() as f32, m.y.round() as f32);
        let foot = m.y as f32;
        let row = ROWS.iter().position(|r| *r == DIRS[m.dir]).unwrap() as f32;
        let (u, v, size, x, y) = match m.state {
            State::Idle => (IDLE_AT.0 + 1.0 + m.dir as f32 * 48.0, IDLE_AT.1 + 1.0, 48.0, mx - 32.0 + 8.0, my - 52.0 + 8.0),
            State::Walk => {
                let f = ((m.t as f64 * 10.0 / STEP_HZ).floor() as u32 % 6) as f32;
                (WALK_AT.0 + 1.0 + f * 64.0, WALK_AT.1 + 1.0 + row * 64.0, 64.0, mx - 32.0, my - 52.0)
            }
            State::Dodge => {
                let f = ((m.t as f64 * 17.0 / STEP_HZ).floor() as u32).min(3) as f32;
                (DODGE_AT.0 + 1.0 + f * 64.0, DODGE_AT.1 + 1.0 + row * 64.0, 64.0, mx - 32.0, my - 52.0)
            }
        };
        if m.state == State::Dodge {
            // a trail: two copies where he was a few steps ago, dissolved
            for (back, fade) in [(5.0, 0.8), (2.5, 0.6)] {
                let (bx, by) = (m.vx as f32 * back, m.vy as f32 * back);
                st.card(1.0, u, v, size, size, x - bx, y - by, foot - by, fade);
            }
        }
        st.card(1.0, u, v, size, size, x, y, foot, 0.0);
        st.shade(1.0, u, v, size, size, x, y, foot, LEAN, REACH);
        st.blob(mx, foot, 7.0);
        // motes of dust in the morning air, each keeping its own place in the world (hdView.ts end)
        let t = self.step as f32 / 60.0;
        let (cx, cy) = (cam_x + self.view_w / 2.0, cam_y + H / 2.0);
        let (bw, bh) = (760.0f32, 560.0f32);
        for i in 0..46 {
            let fi = i as f32;
            let a = (fi * 12.9898).sin() * 43758.5453; let b = (fi * 78.233).sin() * 12543.123;
            let (hx, hy) = (a - a.floor(), b - b.floor());
            let wx = hx * bw + (t * 0.21 + fi).sin() * 26.0 + t * 3.0; let wy = hy * bh + (t * 0.17 + fi * 1.7).cos() * 18.0;
            let x = cx - bw / 2.0 + ((wx - cx) % bw + bw) % bw; let y = cy - bh * 0.62 + ((wy - cy) % bh + bh) % bh;
            let hgt = 14.0 + ((i * 37) % 60) as f32 + (t * 0.5 + fi * 2.1).sin() * 6.0;
            let k = 0.5 + 0.5 * (t * 0.9 + fi).sin();
            st.glow(x, y, hgt, 1.6, 0.9 * k, 0.85 * k, 0.6 * k);
        }
        let look = Look {
            ambient: [1.03, 1.03, 1.03], fog: [0.66, 0.8, 0.84], shadow_tint: [0.6, 0.6, 0.84], shadow_alpha: 0.8,
            shaft: [1.0, 0.86, 0.6, 0.1], bloom: 0.55, dof_range: 120.0, dof_fall: 300.0, vignette: 0.28,
        };
        st.end(&look, t, (m.x as f32, m.y as f32));
    }

    fn frame(&mut self, t: f64) {
        let gap = t - self.last;
        self.owed += (t - self.last).min(100.0);
        self.last = t;
        let began = now();
        let mut steps = 0;
        while self.owed >= STEP_MS { self.update(); self.owed -= STEP_MS; steps += 1; }
        if steps > 0 || self.stale {
            self.draw();
            self.stale = false;
            let took = now() - began;
            self.t_frames += 1; self.t_ms += took; self.t_worst = self.t_worst.max(took);
        }
        self.t_gap = self.t_gap.max(gap); self.t_steps = self.t_steps.max(steps);
        if t - self.t_since >= 1000.0 {
            let text = format!("{} fps  {:.1} ms  worst {:.1}  gap {:.0}  steps {}  dodges {}",
                (self.t_frames as f64 * 1000.0 / (t - self.t_since)).round(), self.t_ms / self.t_frames.max(1) as f64, self.t_worst, self.t_gap, self.t_steps, self.dodges);
            el::<HtmlElement>("timer").set_text_content(Some(&text));
            self.t_since = t; self.t_frames = 0; self.t_ms = 0.0; self.t_worst = 0.0; self.t_gap = 0.0; self.t_steps = 0;
        }
    }
}

thread_local! { static APP: RefCell<Option<App>> = const { RefCell::new(None) }; }
fn with<R>(f: impl FnOnce(&mut App) -> R) -> Option<R> { APP.with(|a| a.borrow_mut().as_mut().map(f)) }

/// An image's pixels, inked (ink.json: one pixel round the outside, tinted), on a canvas one pixel bigger all round.
fn inked(img: &HtmlImageElement) -> Result<HtmlCanvasElement, JsValue> {
    let (w, h) = (img.natural_width() + 2, img.natural_height() + 2);
    let cv: HtmlCanvasElement = doc().create_element("canvas")?.dyn_into()?;
    cv.set_width(w); cv.set_height(h);
    let g: CanvasRenderingContext2d = cv.get_context("2d")?.unwrap().dyn_into()?;
    g.draw_image_with_html_image_element(img, 1.0, 1.0)?;
    let mut data = g.get_image_data(0.0, 0.0, w as f64, h as f64)?.data().0;
    ink_outline(&mut data, w as usize, h as usize, [0x17, 0x12, 0x1c], false, 1.0);
    g.put_image_data(&ImageData::new_with_u8_clamped_array_and_sh(wasm_bindgen::Clamped(&data), w, h)?, 0.0, 0.0)?;
    Ok(cv)
}

/// The ink pass over plain RGBA bytes, for the page's speed test against the TypeScript one.
#[wasm_bindgen]
pub fn ink_bench(rgba: &mut [u8], w: u32, h: u32) -> u32 { ink_outline(rgba, w as usize, h as usize, [0x17, 0x12, 0x1c], false, 1.0) as u32 }

#[wasm_bindgen]
pub fn set_auto_dash(on: bool) { with(|a| a.auto_dash = on); }

#[wasm_bindgen(start)]
pub fn start() -> Result<(), JsValue> {
    console_panic();
    let canvas: HtmlCanvasElement = el("stage");
    let town = Town::load(crate::TOWN_BIN);
    let mut stage = Stage::make(&canvas)?;
    stage.image("ground", &el("ground-png"));
    stage.image("atlas0", &el("atlas-png"));
    stage.grid(town.grid_w, town.grid_h, &town.water);
    stage.scenery(&town.panels, &town.cards, &town.shadows);
    // the mage's sheets, inked here as the game inks them at boot, side by side on the second atlas
    let sheet: HtmlCanvasElement = doc().create_element("canvas")?.dyn_into()?;
    sheet.set_width(1024); sheet.set_height(1024);
    let g: CanvasRenderingContext2d = sheet.get_context("2d")?.unwrap().dyn_into()?;
    for (id, at) in [("walk-png", WALK_AT), ("dodge-png", DODGE_AT), ("idle-png", IDLE_AT)] {
        g.draw_image_with_html_canvas_element(&inked(&el(id))?, at.0 as f64, at.1 as f64)?;
    }
    stage.canvas("atlas1", &sheet);
    let mage = Mage::new(town.start.0, town.start.1);
    let app = App { town, mage, stage, canvas, view_w: 640.0, step: 0, keys: HashSet::new(), dodge_pressed: false, auto_dash: false, stick: None,
        last: now(), owed: 0.0, stale: true, t_since: 0.0, t_frames: 0, t_ms: 0.0, t_worst: 0.0, t_gap: 0.0, t_steps: 0, dodges: 0 };
    APP.with(|a| *a.borrow_mut() = Some(app));
    with(|a| a.fit());
    listen()?;
    // the loop
    let f: Rc<RefCell<Option<Closure<dyn FnMut(f64)>>>> = Rc::new(RefCell::new(None));
    let g2 = f.clone();
    *g2.borrow_mut() = Some(Closure::new(move |t: f64| {
        with(|a| a.frame(t));
        let _ = web_sys::window().unwrap().request_animation_frame(f.borrow().as_ref().unwrap().as_ref().unchecked_ref());
    }));
    web_sys::window().unwrap().request_animation_frame(g2.borrow().as_ref().unwrap().as_ref().unchecked_ref())?;
    Ok(())
}

fn console_panic() {
    std::panic::set_hook(Box::new(|p| { web_sys::console::error_1(&p.to_string().into()); }));
}

fn on<E: wasm_bindgen::convert::FromWasmAbi + 'static>(target: &web_sys::EventTarget, kind: &str, passive: bool, f: impl FnMut(E) + 'static) -> Result<(), JsValue> {
    let c = Closure::<dyn FnMut(E)>::new(f);
    let o = web_sys::AddEventListenerOptions::new();
    o.set_passive(passive);
    target.add_event_listener_with_callback_and_add_event_listener_options(kind, c.as_ref().unchecked_ref(), &o)?;
    c.forget();
    Ok(())
}

fn listen() -> Result<(), JsValue> {
    let w: web_sys::EventTarget = web_sys::window().unwrap().into();
    on(&w, "resize", true, |_: web_sys::Event| { with(|a| a.fit()); })?;
    on(&w, "keydown", false, |e: web_sys::KeyboardEvent| {
        let code = e.code();
        if code.starts_with("Shift") && !e.repeat() { with(|a| a.dodge_pressed = true); }
        if code.starts_with("Arrow") || code == "Space" { e.prevent_default(); }
        with(|a| { a.keys.insert(code); });
    })?;
    on(&w, "keyup", true, |e: web_sys::KeyboardEvent| { with(|a| { a.keys.remove(&e.code()); }); })?;
    on(&w, "blur", true, |_: web_sys::Event| { with(|a| a.keys.clear()); })?;
    // no synthetic mouse events, double-tap waits or scrolling from fingers on the game
    for kind in ["touchstart", "touchmove", "touchend", "touchcancel"] {
        on(&w, kind, false, |e: web_sys::TouchEvent| {
            let t: Option<web_sys::Element> = e.target().and_then(|t| t.dyn_into().ok());
            if t.map(|t| t.closest("button").ok().flatten().is_none()).unwrap_or(true) { e.prevent_default(); }
        })?;
    }
    let dash: web_sys::EventTarget = el::<HtmlElement>("dash").into();
    on(&dash, "pointerdown", false, |e: web_sys::PointerEvent| { e.prevent_default(); e.stop_propagation(); with(|a| a.dodge_pressed = true); })?;
    on(&w, "pointerdown", true, |e: web_sys::PointerEvent| {
        if e.pointer_type() == "mouse" { return; }
        let win = web_sys::window().unwrap();
        if e.client_x() as f64 > win.inner_width().unwrap().as_f64().unwrap() * 0.55 { return; }
        let (x, y) = (e.client_x() as f64, e.client_y() as f64);
        with(|a| a.stick = Some(Pointer { id: e.pointer_id(), ox: x, oy: y, x, y }));
        show_stick(Some((x, y, x, y)));
    })?;
    on(&w, "pointermove", true, |e: web_sys::PointerEvent| {
        let shown = with(|a| match &mut a.stick {
            Some(p) if p.id == e.pointer_id() => { p.x = e.client_x() as f64; p.y = e.client_y() as f64; Some((p.ox, p.oy, p.x, p.y)) }
            _ => None,
        }).flatten();
        if shown.is_some() { show_stick(shown); }
    })?;
    for kind in ["pointerup", "pointercancel"] {
        on(&w, kind, true, |e: web_sys::PointerEvent| {
            let ended = with(|a| if a.stick.as_ref().map(|p| p.id) == Some(e.pointer_id()) { a.stick = None; true } else { false }).unwrap_or(false);
            if ended { show_stick(None); }
        })?;
    }
    Ok(())
}

/// Where the walk stick is drawn: its base where the finger came down, its knob under the finger (at most 40px out).
fn show_stick(at: Option<(f64, f64, f64, f64)>) {
    let (base, knob): (HtmlElement, HtmlElement) = (el("stick"), el("knob"));
    match at {
        None => { let _ = base.style().set_property("display", "none"); }
        Some((ox, oy, x, y)) => {
            let (mut dx, mut dy) = (x - ox, y - oy);
            let l = dx.hypot(dy);
            if l > 40.0 { dx *= 40.0 / l; dy *= 40.0 / l; }
            let _ = base.style().set_property("display", "block");
            let _ = base.style().set_property("transform", &format!("translate({}px, {}px)", ox - 50.0, oy - 50.0));
            let _ = knob.style().set_property("transform", &format!("translate({}px, {}px)", dx + 30.0, dy + 30.0));
        }
    }
}
