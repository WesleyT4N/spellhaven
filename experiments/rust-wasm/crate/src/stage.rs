//! The HD stage, ported from src/engine/diorama.ts: a ground plane seen from a tilted camera, upright cards and
//! inked models on it, then shadows, depth of field, bloom and light shafts. The GLSL is the game's own, copied
//! word for word by bake/shaders.mjs. What differs from the TypeScript: the town's scenery is sent to the graphics
//! card once (it never changes), and only the mage and the motes are rebuilt each frame.
use std::collections::HashMap;
use wasm_bindgen::{JsCast, JsValue};
use web_sys::{HtmlCanvasElement, HtmlImageElement, WebGl2RenderingContext as GL, WebGlBuffer, WebGlFramebuffer, WebGlProgram,
    WebGlTexture, WebGlUniformLocation, WebGlVertexArrayObject};

use crate::town::{F, QUAD};

pub const PITCH: f32 = 36.0;
pub const FOV: f32 = 32.0;
const CORNERS: [usize; 6] = [0, 1, 2, 2, 1, 3];
const STILL: [f32; 4] = [0.0; 4];

pub struct Look {
    pub ambient: [f32; 3], pub fog: [f32; 3], pub shadow_tint: [f32; 3], pub shadow_alpha: f32,
    pub shaft: [f32; 4], pub bloom: f32, pub dof_range: f32, pub dof_fall: f32, pub vignette: f32,
}
#[derive(Clone, Copy)]
pub struct Cam { pub x: f32, pub y: f32, pub view_w: f32, pub view_h: f32 }

struct Prog { p: WebGlProgram, u: HashMap<&'static str, Option<WebGlUniformLocation>> }
struct Target { fb: WebGlFramebuffer, tex: WebGlTexture, w: i32, h: i32 }
struct Scene { t: Target, depth: WebGlTexture, ink_depth: WebGlTexture, ink_id: WebGlTexture, ink_fb: WebGlFramebuffer }
/// A list of corners kept on the graphics card.
struct Fixed { vao: WebGlVertexArrayObject, count: i32 }

pub struct Stage {
    gl: GL,
    progs: HashMap<&'static str, Prog>, cur: &'static str,
    quad: WebGlVertexArrayObject, world_vao: WebGlVertexArrayObject, world_buf: WebGlBuffer, glow_vao: WebGlVertexArrayObject, glow_buf: WebGlBuffer,
    fixed_panels: Option<Fixed>, fixed_cards: Option<Fixed>, fixed_shadows: Option<Fixed>,
    tex: HashMap<&'static str, (WebGlTexture, i32, i32)>,
    scene: Option<Scene>, half: Vec<Target>, quarter: Vec<Target>, shadow: Vec<Target>,
    hdr: bool, w: i32, h: i32,
    cards: Vec<f32>, shadows: Vec<f32>, glows: Vec<f32>, one: Vec<f32>,
    vp: [f32; 16], cam: Cam, stretch: [f32; 2], near: f32, far: f32, up: [f32; 3],
}

fn mul(a: &[f32; 16], b: &[f32; 16]) -> [f32; 16] {
    let mut o = [0.0; 16];
    for c in 0..4 { for r in 0..4 { let mut s = 0.0; for k in 0..4 { s += a[k * 4 + r] * b[c * 4 + k]; } o[c * 4 + r] = s; } }
    o
}

fn quad_to(list: &mut Vec<f32>, p: [[f32; 3]; 4], uv: [[f32; 2]; 4], tex: f32, sway: [f32; 4], glow: f32, sh: f32) {
    for &i in &CORNERS {
        let (q, t) = (p[i], uv[i]);
        list.extend_from_slice(&[q[0], q[1], q[2], t[0], t[1], tex, sway[i], glow, sh]);
    }
}

/// Four corners a quad (the baked form) to the six the card draws.
fn six(four: &[f32]) -> Vec<f32> {
    let mut out = Vec::with_capacity(four.len() / 4 * 6);
    for q in four.chunks_exact(QUAD) { for &i in &CORNERS { out.extend_from_slice(&q[i * F..i * F + F]); } }
    out
}

impl Stage {
    pub fn make(canvas: &HtmlCanvasElement) -> Result<Stage, JsValue> {
        let opts = js_sys::Object::new();
        for (k, v) in [("alpha", false), ("antialias", false), ("depth", false), ("premultipliedAlpha", false)] {
            js_sys::Reflect::set(&opts, &k.into(), &v.into())?;
        }
        let gl: GL = canvas.get_context_with_context_options("webgl2", &opts)?.ok_or("no WebGL2")?.dyn_into()?;
        let hdr = gl.get_extension("EXT_color_buffer_float")?.is_some() || gl.get_extension("EXT_color_buffer_half_float")?.is_some();
        let mk_vao = |gl: &GL| gl.create_vertex_array().unwrap();
        let quad = mk_vao(&gl);
        gl.bind_vertex_array(Some(&quad));
        gl.bind_buffer(GL::ARRAY_BUFFER, gl.create_buffer().as_ref());
        let verts: [f32; 12] = [-1., -1., 1., -1., -1., 1., -1., 1., 1., -1., 1., 1.];
        unsafe { gl.buffer_data_with_array_buffer_view(GL::ARRAY_BUFFER, &js_sys::Float32Array::view(&verts), GL::STATIC_DRAW); }
        gl.enable_vertex_attrib_array(0); gl.vertex_attrib_pointer_with_i32(0, 2, GL::FLOAT, false, 0, 0);
        let world_buf = gl.create_buffer().unwrap();
        let world_vao = Self::world_layout(&gl, &world_buf);
        let glow_vao = mk_vao(&gl); let glow_buf = gl.create_buffer().unwrap();
        gl.bind_vertex_array(Some(&glow_vao)); gl.bind_buffer(GL::ARRAY_BUFFER, Some(&glow_buf));
        for i in 0..3 { gl.enable_vertex_attrib_array(i); gl.vertex_attrib_pointer_with_i32(i, 3, GL::FLOAT, false, 36, (i * 12) as i32); }
        gl.bind_vertex_array(None);
        gl.pixel_storei(GL::UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1);
        let mut st = Stage {
            gl, progs: HashMap::new(), cur: "", quad, world_vao, world_buf, glow_vao, glow_buf,
            fixed_panels: None, fixed_cards: None, fixed_shadows: None, tex: HashMap::new(),
            scene: None, half: vec![], quarter: vec![], shadow: vec![], hdr, w: 0, h: 0,
            cards: Vec::with_capacity(4096), shadows: Vec::with_capacity(4096), glows: Vec::with_capacity(8192), one: Vec::with_capacity(64),
            vp: [0.0; 16], cam: Cam { x: 0., y: 0., view_w: 640., view_h: 384. }, stretch: [1., 1.], near: 1., far: 2., up: [0., 1., 0.],
        };
        let world = ["aPos", "aUV", "aMisc"];
        let vw = include_str!("../shaders/vert_world.glsl");
        st.prog("ground", vw, include_str!("../shaders/frag_ground.glsl"), &world)?;
        st.prog("card", vw, include_str!("../shaders/frag_card.glsl"), &world)?;
        st.prog("shadow", vw, include_str!("../shaders/frag_shadow.glsl"), &world)?;
        st.prog("id", vw, include_str!("../shaders/frag_id.glsl"), &world)?;
        st.prog("glow", include_str!("../shaders/vert_glow.glsl"), include_str!("../shaders/frag_glow.glsl"), &["aPos", "aCorner", "aCol"])?;
        let vf = include_str!("../shaders/vert_full.glsl");
        st.prog("copy", vf, include_str!("../shaders/frag_copy.glsl"), &["aPos"])?;
        st.prog("blur", vf, include_str!("../shaders/frag_blur.glsl"), &["aPos"])?;
        st.prog("bright", vf, include_str!("../shaders/frag_bright.glsl"), &["aPos"])?;
        st.prog("final", vf, include_str!("../shaders/frag_final.glsl"), &["aPos"])?;
        // nothing plays over the slice's ground: an empty sheet
        st.raw("over", 1, 1, GL::RGBA as i32, GL::RGBA, &[0, 0, 0, 0]);
        Ok(st)
    }

    fn world_layout(gl: &GL, buf: &WebGlBuffer) -> WebGlVertexArrayObject {
        let vao = gl.create_vertex_array().unwrap();
        gl.bind_vertex_array(Some(&vao)); gl.bind_buffer(GL::ARRAY_BUFFER, Some(buf));
        let s = (F * 4) as i32;
        gl.enable_vertex_attrib_array(0); gl.vertex_attrib_pointer_with_i32(0, 3, GL::FLOAT, false, s, 0);
        gl.enable_vertex_attrib_array(1); gl.vertex_attrib_pointer_with_i32(1, 2, GL::FLOAT, false, s, 12);
        gl.enable_vertex_attrib_array(2); gl.vertex_attrib_pointer_with_i32(2, 4, GL::FLOAT, false, s, 20);
        gl.bind_vertex_array(None);
        vao
    }

    fn prog(&mut self, name: &'static str, vs: &str, fs: &str, attribs: &[&str]) -> Result<(), JsValue> {
        let gl = &self.gl; let p = gl.create_program().unwrap();
        for (ty, src) in [(GL::VERTEX_SHADER, vs), (GL::FRAGMENT_SHADER, fs)] {
            let sh = gl.create_shader(ty).unwrap();
            gl.shader_source(&sh, src); gl.compile_shader(&sh);
            if !gl.get_shader_parameter(&sh, GL::COMPILE_STATUS).as_bool().unwrap_or(false) {
                return Err(format!("{name}: {}", gl.get_shader_info_log(&sh).unwrap_or_default()).into());
            }
            gl.attach_shader(&p, &sh);
        }
        for (i, a) in attribs.iter().enumerate() { gl.bind_attrib_location(&p, i as u32, a); }
        gl.link_program(&p);
        if !gl.get_program_parameter(&p, GL::LINK_STATUS).as_bool().unwrap_or(false) {
            return Err(format!("{name}: {}", gl.get_program_info_log(&p).unwrap_or_default()).into());
        }
        self.progs.insert(name, Prog { p, u: HashMap::new() });
        Ok(())
    }

    fn use_prog(&mut self, name: &'static str) { self.gl.use_program(Some(&self.progs[name].p)); self.cur = name; }
    fn u(&mut self, n: &'static str) -> Option<WebGlUniformLocation> {
        let gl = &self.gl; let pr = self.progs.get_mut(self.cur).unwrap();
        pr.u.entry(n).or_insert_with(|| gl.get_uniform_location(&pr.p, n)).clone()
    }

    fn params(&self) {
        let gl = &self.gl;
        gl.tex_parameteri(GL::TEXTURE_2D, GL::TEXTURE_MIN_FILTER, GL::LINEAR as i32);
        gl.tex_parameteri(GL::TEXTURE_2D, GL::TEXTURE_MAG_FILTER, GL::LINEAR as i32);
        gl.tex_parameteri(GL::TEXTURE_2D, GL::TEXTURE_WRAP_S, GL::CLAMP_TO_EDGE as i32);
        gl.tex_parameteri(GL::TEXTURE_2D, GL::TEXTURE_WRAP_T, GL::CLAMP_TO_EDGE as i32);
    }
    fn tex_for(&mut self, name: &'static str) -> WebGlTexture {
        let gl = &self.gl;
        let t = self.tex.entry(name).or_insert_with(|| (gl.create_texture().unwrap(), 1, 1)).0.clone();
        gl.bind_texture(GL::TEXTURE_2D, Some(&t));
        t
    }
    /// Hand over a picture under a name: 'ground', 'atlas0', 'atlas1'.
    pub fn image(&mut self, name: &'static str, img: &HtmlImageElement) {
        self.tex_for(name);
        let _ = self.gl.tex_image_2d_with_u32_and_u32_and_html_image_element(GL::TEXTURE_2D, 0, GL::RGBA as i32, GL::RGBA, GL::UNSIGNED_BYTE, img);
        self.params();
        self.tex.get_mut(name).unwrap().1 = img.natural_width() as i32;
        self.tex.get_mut(name).unwrap().2 = img.natural_height() as i32;
    }
    pub fn canvas(&mut self, name: &'static str, cv: &HtmlCanvasElement) {
        self.tex_for(name);
        let _ = self.gl.tex_image_2d_with_u32_and_u32_and_html_canvas_element(GL::TEXTURE_2D, 0, GL::RGBA as i32, GL::RGBA, GL::UNSIGNED_BYTE, cv);
        self.params();
        let e = self.tex.get_mut(name).unwrap(); e.1 = cv.width() as i32; e.2 = cv.height() as i32;
    }
    fn raw(&mut self, name: &'static str, w: i32, h: i32, internal: i32, format: u32, data: &[u8]) {
        self.tex_for(name);
        let gl = &self.gl;
        gl.pixel_storei(GL::UNPACK_ALIGNMENT, 1); gl.pixel_storei(GL::UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
        let _ = gl.tex_image_2d_with_i32_and_i32_and_i32_and_format_and_type_and_opt_u8_array(GL::TEXTURE_2D, 0, internal, w, h, 0, format, GL::UNSIGNED_BYTE, Some(data));
        gl.pixel_storei(GL::UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1);
        self.params();
        let e = self.tex.get_mut(name).unwrap(); e.1 = w; e.2 = h;
    }
    /// Which corners of the map are water, stretched smoothly over the area.
    pub fn grid(&mut self, w: u32, h: u32, data: &[u8]) { self.raw("water", w as i32, h as i32, GL::R8 as i32, GL::RED, data); }

    /// The scenery that never changes, sent once (four corners a quad, as baked).
    pub fn scenery(&mut self, panels: &[f32], cards: &[f32], shadows: &[f32]) {
        let mk = |gl: &GL, four: &[f32]| -> Option<Fixed> {
            if four.is_empty() { return None; }
            let data = six(four); let buf = gl.create_buffer().unwrap();
            let vao = Self::world_layout(gl, &buf);
            gl.bind_buffer(GL::ARRAY_BUFFER, Some(&buf));
            unsafe { gl.buffer_data_with_array_buffer_view(GL::ARRAY_BUFFER, &js_sys::Float32Array::view(&data), GL::STATIC_DRAW); }
            Some(Fixed { vao, count: (data.len() / F) as i32 })
        };
        self.fixed_panels = mk(&self.gl, panels); self.fixed_cards = mk(&self.gl, cards); self.fixed_shadows = mk(&self.gl, shadows);
    }

    fn target(&self, w: i32, h: i32, hdr: bool) -> Target {
        let gl = &self.gl; let tex = gl.create_texture().unwrap(); let fb = gl.create_framebuffer().unwrap();
        gl.bind_texture(GL::TEXTURE_2D, Some(&tex));
        let (i, t) = if hdr { (GL::RGBA16F, GL::HALF_FLOAT) } else { (GL::RGBA8, GL::UNSIGNED_BYTE) };
        let _ = gl.tex_image_2d_with_i32_and_i32_and_i32_and_format_and_type_and_opt_array_buffer_view(GL::TEXTURE_2D, 0, i as i32, w, h, 0, GL::RGBA, t, None);
        self.params();
        gl.bind_framebuffer(GL::FRAMEBUFFER, Some(&fb));
        gl.framebuffer_texture_2d(GL::FRAMEBUFFER, GL::COLOR_ATTACHMENT0, GL::TEXTURE_2D, Some(&tex), 0);
        Target { fb, tex, w, h }
    }
    fn nearest_tex(&self, internal: u32, format: u32, ty: u32, w: i32, h: i32) -> WebGlTexture {
        let gl = &self.gl; let t = gl.create_texture().unwrap();
        gl.bind_texture(GL::TEXTURE_2D, Some(&t));
        let _ = gl.tex_image_2d_with_i32_and_i32_and_i32_and_format_and_type_and_opt_array_buffer_view(GL::TEXTURE_2D, 0, internal as i32, w, h, 0, format, ty, None);
        for (k, v) in [(GL::TEXTURE_MIN_FILTER, GL::NEAREST), (GL::TEXTURE_MAG_FILTER, GL::NEAREST), (GL::TEXTURE_WRAP_S, GL::CLAMP_TO_EDGE), (GL::TEXTURE_WRAP_T, GL::CLAMP_TO_EDGE)] {
            gl.tex_parameteri(GL::TEXTURE_2D, k, v as i32);
        }
        t
    }
    fn free(&self, t: &Target) { self.gl.delete_framebuffer(Some(&t.fb)); self.gl.delete_texture(Some(&t.tex)); }

    fn resize(&mut self, w: i32, h: i32) {
        if w == self.w && h == self.h { return; }
        self.w = w; self.h = h;
        if let Some(s) = self.scene.take() {
            let gl = &self.gl;
            gl.delete_texture(Some(&s.depth)); gl.delete_texture(Some(&s.ink_depth)); gl.delete_texture(Some(&s.ink_id)); gl.delete_framebuffer(Some(&s.ink_fb));
            self.free(&s.t);
        }
        for t in self.half.drain(..).chain(self.quarter.drain(..)).chain(self.shadow.drain(..)).collect::<Vec<_>>() { self.free(&t); }
        let scene = self.target(w, h, self.hdr);
        let depth = self.nearest_tex(GL::DEPTH_COMPONENT24, GL::DEPTH_COMPONENT, GL::UNSIGNED_INT, w, h);
        let gl = self.gl.clone();
        gl.bind_framebuffer(GL::FRAMEBUFFER, Some(&scene.fb));
        gl.framebuffer_texture_2d(GL::FRAMEBUFFER, GL::DEPTH_ATTACHMENT, GL::TEXTURE_2D, Some(&depth), 0);
        if gl.check_framebuffer_status(GL::FRAMEBUFFER) != GL::FRAMEBUFFER_COMPLETE && self.hdr {
            // a card that cannot draw to the wide-range picture: fall back to the plain one
            self.hdr = false; self.w = 0; gl.delete_texture(Some(&depth)); self.free(&scene);
            return self.resize(w, h);
        }
        let ink_id = self.nearest_tex(GL::RGBA8, GL::RGBA, GL::UNSIGNED_BYTE, w, h);
        let ink_depth = self.nearest_tex(GL::DEPTH_COMPONENT24, GL::DEPTH_COMPONENT, GL::UNSIGNED_INT, w, h);
        let ink_fb = gl.create_framebuffer().unwrap();
        gl.bind_framebuffer(GL::FRAMEBUFFER, Some(&ink_fb));
        gl.framebuffer_texture_2d(GL::FRAMEBUFFER, GL::DEPTH_ATTACHMENT, GL::TEXTURE_2D, Some(&ink_depth), 0);
        gl.framebuffer_texture_2d(GL::FRAMEBUFFER, GL::COLOR_ATTACHMENT0, GL::TEXTURE_2D, Some(&ink_id), 0);
        self.scene = Some(Scene { t: scene, depth, ink_depth, ink_id, ink_fb });
        let (hw, hh, qw, qh) = ((w >> 1).max(1), (h >> 1).max(1), (w >> 2).max(1), (h >> 2).max(1));
        self.half = vec![self.target(hw, hh, self.hdr), self.target(hw, hh, self.hdr)];
        self.quarter = vec![self.target(qw, qh, self.hdr), self.target(qw, qh, self.hdr)];
        self.shadow = vec![self.target(hw, hh, false), self.target(hw, hh, false)];
    }

    /// Start a frame: the top-left corner of the flat game's view and its size, in game pixels.
    pub fn begin(&mut self, cam: Cam) {
        self.cam = cam;
        self.cards.clear(); self.shadows.clear(); self.glows.clear();
        let th = PITCH.to_radians(); let (sin, cos) = (th.sin(), th.cos());
        self.stretch = [1.0 / sin, 1.0 / cos];
        let f = 1.0 / (FOV.to_radians() / 2.0).tan(); let d = cam.view_h / 2.0 * f;
        let (near, far, aspect) = (d * 0.3, d * 4.5, cam.view_w / cam.view_h);
        self.near = near; self.far = far;
        let tx = cam.x + cam.view_w / 2.0; let tz = (cam.y + cam.view_h / 2.0) / sin;
        let (ex, ey, ez) = (tx, d * sin, tz + d * cos);
        let up = [0.0, cos, -sin]; let back = [0.0, sin, cos]; self.up = up;
        let view = [1., up[0], back[0], 0., 0., up[1], back[1], 0., 0., up[2], back[2], 0.,
            -ex, -(up[1] * ey + up[2] * ez), -(back[1] * ey + back[2] * ez), 1.];
        let proj = [f / aspect, 0., 0., 0., 0., f, 0., 0., 0., 0., (far + near) / (near - far), -1., 0., 0., 2. * far * near / (near - far), 0.];
        self.vp = mul(&proj, &view);
    }

    /// A card: the part of an atlas at (u, v), w by h, drawn with its top-left at (x, y), meeting the ground at `foot_y`.
    /// `fade` (0 to 1) dissolves it in a pattern of holes.
    pub fn card(&mut self, atlas: f32, u: f32, v: f32, w: f32, h: f32, x: f32, y: f32, foot_y: f32, fade: f32) {
        let up = (foot_y - y).clamp(0.0, h);
        if up > 0.0 { quad_to(&mut self.cards, [[x, foot_y, up], [x + w, foot_y, up], [x, foot_y, 0.], [x + w, foot_y, 0.]],
            [[u, v], [u + w, v], [u, v + up], [u + w, v + up]], atlas, STILL, 0.0, fade); }
        if up < h { quad_to(&mut self.cards, [[x, y + up, 0.4], [x + w, y + up, 0.4], [x, y + h, 0.4], [x + w, y + h, 0.4]],
            [[u, v + up], [u + w, v + up], [u, v + h], [u + w, v + h]], atlas, STILL, 0.0, fade); }
    }
    /// The shadow a card throws: its standing part, laid over by the light.
    pub fn shade(&mut self, atlas: f32, u: f32, v: f32, w: f32, h: f32, x: f32, y: f32, foot_y: f32, lean: f32, reach: f32) {
        let up = (foot_y - y).clamp(0.0, h);
        if up <= 0.0 { return; }
        quad_to(&mut self.shadows, [[x + up * lean, foot_y + up * reach, 0.], [x + w + up * lean, foot_y + up * reach, 0.], [x, foot_y, 0.], [x + w, foot_y, 0.]],
            [[u, v], [u + w, v], [u, v + up], [u + w, v + up]], atlas, STILL, 0.0, 1.0);
    }
    /// A soft dark oval on the ground under something's feet.
    pub fn blob(&mut self, x: f32, y: f32, half_w: f32) {
        let (rx, ry) = ((half_w * 1.7).max(8.0), (half_w * 0.9).max(4.5));
        quad_to(&mut self.shadows, [[x - rx, y - ry, 0.], [x + rx, y - ry, 0.], [x - rx, y + ry, 0.], [x + rx, y + ry, 0.]],
            [[-1., -1.], [1., -1.], [-1., 1.], [1., 1.]], 2.0, STILL, 0.0, 1.0);
    }
    /// A soft ball of light in the air.
    pub fn glow(&mut self, x: f32, y: f32, h: f32, size: f32, r: f32, g: f32, b: f32) {
        for &i in &CORNERS {
            self.glows.extend_from_slice(&[x, y, h, if i % 2 == 1 { 1. } else { -1. }, if i > 1 { 1. } else { -1. }, size, r, g, b]);
        }
    }

    fn bind(&self, unit: u32, name: &str) { self.gl.active_texture(GL::TEXTURE0 + unit); self.gl.bind_texture(GL::TEXTURE_2D, self.tex.get(name).map(|t| &t.0)); }
    fn bind_t(&self, unit: u32, t: &WebGlTexture) { self.gl.active_texture(GL::TEXTURE0 + unit); self.gl.bind_texture(GL::TEXTURE_2D, Some(t)); }
    fn size(&self, name: &str) -> [f32; 2] { self.tex.get(name).map(|t| [t.1 as f32, t.2 as f32]).unwrap_or([1., 1.]) }

    fn common(&mut self, name: &'static str, look: &Look, time: f32) {
        self.use_prog(name);
        let gl = self.gl.clone();
        let (vp, st, area, s0, s1) = (self.vp, self.stretch, self.size("ground"), self.size("atlas0"), self.size("atlas1"));
        gl.uniform_matrix4fv_with_f32_array(self.u("uVP").as_ref(), false, &vp);
        gl.uniform2f(self.u("uStretch").as_ref(), st[0], st[1]);
        gl.uniform1f(self.u("uTime").as_ref(), time);
        gl.uniform1i(self.u("uLightN").as_ref(), 0);
        gl.uniform3fv_with_f32_array(self.u("uAmbient").as_ref(), &look.ambient);
        gl.uniform3fv_with_f32_array(self.u("uFog").as_ref(), &look.fog);
        gl.uniform2f(self.u("uArea").as_ref(), area[0], area[1]);
        // nothing on the over sheet: put it far off the map
        gl.uniform4f(self.u("uOverRect").as_ref(), -1.0e6, -1.0e6, 1.0, 1.0);
        gl.uniform2fv_with_f32_array(self.u("uSize0").as_ref(), &s0);
        gl.uniform2fv_with_f32_array(self.u("uSize1").as_ref(), &s1);
        for (n, i) in [("uAtlas0", 0), ("uAtlas1", 1), ("uGround", 2), ("uOver", 3), ("uShadow", 4), ("uWater", 5)] { gl.uniform1i(self.u(n).as_ref(), i); }
    }
    fn draw_list(&self, data: &[f32]) {
        let gl = &self.gl;
        gl.bind_vertex_array(Some(&self.world_vao)); gl.bind_buffer(GL::ARRAY_BUFFER, Some(&self.world_buf));
        unsafe { gl.buffer_data_with_array_buffer_view(GL::ARRAY_BUFFER, &js_sys::Float32Array::view(data), GL::DYNAMIC_DRAW); }
        gl.draw_arrays(GL::TRIANGLES, 0, (data.len() / F) as i32);
    }
    fn draw_fixed(&self, f: &Option<Fixed>) {
        if let Some(f) = f { self.gl.bind_vertex_array(Some(&f.vao)); self.gl.draw_arrays(GL::TRIANGLES, 0, f.count); }
    }
    fn pass(&mut self, t: Option<usize>, which: u8, name: &'static str, src: &WebGlTexture) {
        let gl = self.gl.clone();
        let tg = match (which, t) { (0, Some(i)) => Some(&self.half[i]), (1, Some(i)) => Some(&self.quarter[i]), (2, Some(i)) => Some(&self.shadow[i]), _ => None };
        let (fb, w, h) = match tg { Some(t) => (Some(t.fb.clone()), t.w, t.h), None => (None, self.w, self.h) };
        gl.bind_framebuffer(GL::FRAMEBUFFER, fb.as_ref());
        gl.viewport(0, 0, w, h);
        self.use_prog(name);
        self.bind_t(0, src); gl.uniform1i(self.u("uTex").as_ref(), 0);
        gl.bind_vertex_array(Some(&self.quad));
    }
    fn fill(&self) { self.gl.draw_arrays(GL::TRIANGLES, 0, 6); }
    /// Blur a target (which: 0 half, 1 quarter, 2 shadow) into its twin and back.
    fn blur(&mut self, which: u8, step: f32) {
        let (a, b, w, h) = { let l = match which { 0 => &self.half, 1 => &self.quarter, _ => &self.shadow }; (l[0].tex.clone(), l[1].tex.clone(), l[0].w as f32, l[0].h as f32) };
        self.pass(Some(1), which, "blur", &a); let d = self.u("uDir"); self.gl.uniform2f(d.as_ref(), step / w, 0.0); self.fill();
        self.pass(Some(0), which, "blur", &b); let d = self.u("uDir"); self.gl.uniform2f(d.as_ref(), 0.0, step / h); self.fill();
    }

    /// Draw the frame onto the canvas.
    pub fn end(&mut self, look: &Look, time: f32, focus: (f32, f32)) {
        let gl = self.gl.clone();
        let canvas: HtmlCanvasElement = gl.canvas().unwrap().dyn_into().unwrap();
        self.resize(canvas.width() as i32, canvas.height() as i32);
        let cam = self.cam;
        let (mx, my) = (cam.x + cam.view_w / 2.0, cam.y + cam.view_h / 2.0);
        self.bind(0, "atlas0"); self.bind(1, "atlas1"); self.bind(2, "ground"); self.bind(3, "over"); self.bind(5, "water");
        gl.disable(GL::DEPTH_TEST); gl.disable(GL::BLEND);

        // 1. the shadows, seen from the camera, into a picture of their own, then softened
        let (s0fb, s0w, s0h, s0tex) = { let s = &self.shadow[0]; (s.fb.clone(), s.w, s.h, s.tex.clone()) };
        gl.bind_framebuffer(GL::FRAMEBUFFER, Some(&s0fb)); gl.viewport(0, 0, s0w, s0h);
        gl.clear_color(0., 0., 0., 0.); gl.clear(GL::COLOR_BUFFER_BIT);
        self.common("shadow", look, time);
        gl.enable(GL::BLEND); gl.blend_equation(GL::MAX); gl.blend_func(GL::ONE, GL::ONE);
        self.draw_fixed(&self.fixed_shadows);
        if !self.shadows.is_empty() { self.draw_list(&self.shadows); }
        gl.blend_equation(GL::FUNC_ADD); gl.disable(GL::BLEND);
        self.blur(2, 1.0);
        self.bind(0, "atlas0");

        // 2. the stage
        let (sfb, sw, sh, ink_fb) = { let s = self.scene.as_ref().unwrap(); (s.t.fb.clone(), s.t.w, s.t.h, s.ink_fb.clone()) };
        gl.bind_framebuffer(GL::FRAMEBUFFER, Some(&sfb)); gl.viewport(0, 0, sw, sh);
        gl.clear_color(look.fog[0], look.fog[1], look.fog[2], 1.); gl.clear_depth(1.); gl.depth_mask(true);
        gl.clear(GL::COLOR_BUFFER_BIT | GL::DEPTH_BUFFER_BIT);
        gl.enable(GL::DEPTH_TEST); gl.depth_func(GL::LEQUAL);
        self.common("ground", look, time);
        self.bind_t(4, &s0tex);
        gl.uniform2f(self.u("uRes").as_ref(), sw as f32, sh as f32);
        gl.uniform4f(self.u("uShadowTint").as_ref(), look.shadow_tint[0], look.shadow_tint[1], look.shadow_tint[2], look.shadow_alpha);
        gl.uniform1f(self.u("uVoid").as_ref(), 0.0);
        let g = 2600.0;
        let mut ground = std::mem::take(&mut self.one); ground.clear();
        quad_to(&mut ground, [[mx - g, my - g, 0.], [mx + g, my - g, 0.], [mx - g, my + g / 2., 0.], [mx + g, my + g / 2., 0.]], [[0., 0.]; 4], 0., STILL, 0., 0.);
        gl.enable(GL::POLYGON_OFFSET_FILL); gl.polygon_offset(1., 4.);
        self.draw_list(&ground);
        gl.disable(GL::POLYGON_OFFSET_FILL);
        self.common("card", look, time);
        gl.enable(GL::BLEND); gl.blend_func(GL::ONE, GL::ONE_MINUS_SRC_ALPHA);
        self.draw_fixed(&self.fixed_panels);
        gl.bind_framebuffer(GL::FRAMEBUFFER, Some(&ink_fb));
        gl.clear_color(0.5, 0.5, 1., 0.); gl.clear(GL::COLOR_BUFFER_BIT | GL::DEPTH_BUFFER_BIT);
        gl.disable(GL::BLEND);
        self.common("id", look, time);
        gl.uniform1f(self.u("uPlain").as_ref(), 0.);
        self.draw_fixed(&self.fixed_panels);
        gl.uniform1f(self.u("uPlain").as_ref(), 1.);
        gl.enable(GL::POLYGON_OFFSET_FILL);
        self.draw_list(&ground);
        gl.disable(GL::POLYGON_OFFSET_FILL);
        self.one = ground;
        gl.bind_framebuffer(GL::FRAMEBUFFER, Some(&sfb));
        self.common("card", look, time);
        gl.enable(GL::BLEND); gl.blend_func(GL::ONE, GL::ONE_MINUS_SRC_ALPHA);
        self.draw_fixed(&self.fixed_cards);
        if !self.cards.is_empty() { self.draw_list(&self.cards); }
        if !self.glows.is_empty() {
            self.use_prog("glow");
            let (vp, st, up) = (self.vp, self.stretch, self.up);
            gl.uniform_matrix4fv_with_f32_array(self.u("uVP").as_ref(), false, &vp);
            gl.uniform2f(self.u("uStretch").as_ref(), st[0], st[1]);
            gl.uniform3f(self.u("uRight").as_ref(), 1., 0., 0.); gl.uniform3f(self.u("uUp").as_ref(), up[0], up[1], up[2]);
            gl.depth_mask(false); gl.blend_func(GL::ONE, GL::ONE);
            gl.bind_vertex_array(Some(&self.glow_vao)); gl.bind_buffer(GL::ARRAY_BUFFER, Some(&self.glow_buf));
            unsafe { gl.buffer_data_with_array_buffer_view(GL::ARRAY_BUFFER, &js_sys::Float32Array::view(&self.glows), GL::DYNAMIC_DRAW); }
            gl.draw_arrays(GL::TRIANGLES, 0, (self.glows.len() / 9) as i32);
            gl.depth_mask(true);
        }
        gl.disable(GL::DEPTH_TEST); gl.disable(GL::BLEND);

        // 3. soft copies: one for what is out of focus, one of only the bright parts for the bloom
        let scene_tex = self.scene.as_ref().unwrap().t.tex.clone();
        self.pass(Some(0), 0, "copy", &scene_tex); self.fill();
        self.blur(0, 1.2);
        let h0 = self.half[0].tex.clone();
        self.pass(Some(0), 1, "bright", &h0); gl.uniform1f(self.u("uCut").as_ref(), 0.78); self.fill();
        self.blur(1, 1.0); self.blur(1, 2.2);

        // 4. put it together on the screen
        self.pass(None, 9, "final", &scene_tex);
        let q0 = self.quarter[0].tex.clone();
        let (d, idp, iid) = { let s = self.scene.as_ref().unwrap(); (s.depth.clone(), s.ink_depth.clone(), s.ink_id.clone()) };
        self.bind_t(1, &h0); self.bind_t(2, &q0); self.bind_t(3, &d); self.bind_t(4, &idp); self.bind_t(5, &iid);
        for (n, i) in [("uScene", 0), ("uBlur", 1), ("uBloom", 2), ("uDepth", 3), ("uInkDepth", 4), ("uInkId", 5)] { gl.uniform1i(self.u(n).as_ref(), i); }
        gl.uniform2f(self.u("uNearFar").as_ref(), self.near, self.far);
        gl.uniform2f(self.u("uPx").as_ref(), 1.0 / cam.view_w, 1.0 / cam.view_h);
        gl.uniform4f(self.u("uInk").as_ref(), 0.17, 0.14, 0.24, 1.);
        let vp = self.vp;
        gl.uniform3f(self.u("uFocus").as_ref(), vp[3] * focus.0 + vp[11] * focus.1 * self.stretch[0] + vp[15], look.dof_range, look.dof_fall);
        gl.uniform1f(self.u("uBloomK").as_ref(), look.bloom); gl.uniform1f(self.u("uTime").as_ref(), time);
        gl.uniform4fv_with_f32_array(self.u("uShaft").as_ref(), &look.shaft); gl.uniform1f(self.u("uVignette").as_ref(), look.vignette);
        self.fill();
        gl.bind_vertex_array(None);
    }
}
