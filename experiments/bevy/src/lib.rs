//! Spellhaven on Bevy, an experiment: the town on the HD stage with the mage walking and dashing, the same slice as the
//! bare-metal Rust experiment, built the Bevy way. The rules (the mage's walk and dodge, the town's collision, the sprite
//! ink) are that experiment's own modules, used as they are; the town's scenery is its capture of the real game.
//!
//! Three cameras draw each frame: the shadow picture (layer 2), the ink picture (layer 1) and the stage itself, which
//! Bevy then runs through the ink and depth-of-field pass (post.rs), its bloom and the last touches. Each pixel's distance
//! travels in the stage's alpha, because WebGL2 cannot read a depth texture.
//!
//! `run` starts it: `main.rs` on the web and on desktops, the `android` crate in the Android app.
mod post;
mod stage;

use bevy::{
    asset::{embedded_asset, RenderAssetUsages},
    camera::{visibility::{NoFrustumCulling, RenderLayers}, Hdr, RenderTarget},
    core_pipeline::{fullscreen_material::FullscreenMaterialPlugin, tonemapping::{DebandDither, Tonemapping}},
    image::{ImageSampler, ImageSamplerDescriptor},
    platform::time::Instant,
    post_process::bloom::{Bloom, BloomCompositeMode, BloomPrefilter},
    prelude::*,
    render::render_resource::{Extent3d, TextureDimension, TextureFormat},
    window::{PrimaryWindow, WindowResized},
};
use spellhaven_rs::{
    ink::ink_outline,
    mage::{step_mage, Event, Intent, Mage, State, DIRS, STEP_HZ},
    town::Town,
};
use stage::*;

const H: f32 = 384.0;
/// The mage's sheets as laid out on the second atlas: (left, top) of each inked sheet; frames start one pixel in.
const WALK_AT: (f32, f32) = (0.0, 0.0);
const DODGE_AT: (f32, f32) = (400.0, 0.0);
const IDLE_AT: (f32, f32) = (0.0, 530.0);
/// The rows of the walk and dodge sheets (mage.json).
const ROWS: [&str; 8] = ["south", "east", "north", "west", "south-east", "north-east", "north-west", "south-west"];
/// The sun at ten in the morning (shadows.ts lightAt, made longer as hdView.ts does).
const LEAN: f32 = -0.261_865_7 * 1.25;
const REACH: f32 = 0.143_090_1 * 1.5;
/// The 10:00 look (play.ts and hdView.ts at ten in the morning).
const AMBIENT: [f32; 3] = [1.03, 1.03, 1.03];
const FOG: [f32; 3] = [0.66, 0.8, 0.84];
/// Where the ink picture has nothing: farther than anything.
const FAR: f32 = 1.0e4;
/// The dash button and the auto-dash switch, in logical pixels from the bottom right and top right.
const DASH: (f32, f32, f32) = (28.0, 28.0, 96.0);
const AUTO: (f32, f32, f32, f32) = (8.0, 8.0, 116.0, 30.0);

static TOWN_BIN: &[u8] = spellhaven_rs::TOWN_BIN;
static ATLAS_PNG: &[u8] = include_bytes!("../../rust-wasm/baked/atlas-crop.png");
static GROUND_PNG: &[u8] = include_bytes!("../../rust-wasm/baked/ground.png");
static WALK_PNG: &[u8] = include_bytes!("../../../assets/characters/mage/walk.png");
static DODGE_PNG: &[u8] = include_bytes!("../../../assets/characters/mage/dodge.png");
static IDLE_PNG: &[u8] = include_bytes!("../../../assets/characters/mage/idle.png");

pub fn run() {
    let mut app = App::new();
    app.add_plugins(DefaultPlugins.set(WindowPlugin {
        primary_window: Some(Window {
            title: "Spellhaven: Bevy experiment".into(),
            canvas: Some("#bevy".into()),
            fit_canvas_to_parent: true,
            prevent_default_event_handling: true,
            ..default()
        }),
        ..default()
    }));
    embedded_asset!(app, "shaders/card.wesl");
    embedded_asset!(app, "shaders/ground.wesl");
    embedded_asset!(app, "shaders/ink.wesl");
    embedded_asset!(app, "shaders/shadow.wesl");
    embedded_asset!(app, "shaders/glow.wesl");
    embedded_asset!(app, "shaders/ink_post.wesl");
    embedded_asset!(app, "shaders/grade.wesl");
    app.add_plugins((
        MaterialPlugin::<CardMaterial>::default(),
        MaterialPlugin::<GroundMaterial>::default(),
        MaterialPlugin::<InkMaterial>::default(),
        MaterialPlugin::<ShadowMaterial>::default(),
        MaterialPlugin::<GlowMaterial>::default(),
        post::InkPlugin,
        FullscreenMaterialPlugin::<post::Grade>::default(),
    ))
    .insert_resource(ClearColor(Color::LinearRgba(LinearRgba::new(FOG[0], FOG[1], FOG[2], FAR))))
    .insert_resource(Time::<Fixed>::from_hz(STEP_HZ))
    .add_systems(Startup, setup)
    .add_systems(FixedUpdate, step)
    .add_systems(Update, (input, fit, draw, timer).chain())
    .run();
}

#[derive(Resource)]
struct Play {
    town: Town,
    mage: Mage,
    steps: u64,
    dodge: bool,
    auto_dash: bool,
    stick: Option<(u64, Vec2)>,
    dodges: u32,
    debug: u8,
}

#[derive(Resource)]
struct Stage {
    view_w: u32,
    mage: Handle<Mesh>,
    mage_shadow: Handle<Mesh>,
    motes: Handle<Mesh>,
    ink: Handle<Image>,
    shadow: Handle<Image>,
    ground: Handle<GroundMaterial>,
    /// frames left in which to touch the ground's material, so its bind group takes the resized shadow picture
    refresh: u8,
    cards: Quads,
    shadows: Quads,
    glows: Quads,
}

#[derive(Component)]
struct MainCam;
#[derive(Component)]
struct SideCam;
#[derive(Component)]
struct TimerText;

#[derive(Resource, Default)]
struct Timer {
    since: f64,
    frames: u32,
    worst: f64,
    gap: f64,
    last: Option<Instant>,
}

/// An image's pixels, inked (ink.json: one pixel round the outside, tinted), one pixel bigger all round.
fn inked(png: &[u8]) -> (u32, u32, Vec<u8>) {
    let (w, h, px) = decode(png);
    let (iw, ih) = (w + 2, h + 2);
    let mut out = vec![0u8; (iw * ih * 4) as usize];
    for y in 0..h {
        let s = (y * w * 4) as usize;
        let d = (((y + 1) * iw + 1) * 4) as usize;
        out[d..d + (w * 4) as usize].copy_from_slice(&px[s..s + (w * 4) as usize]);
    }
    ink_outline(&mut out, iw as usize, ih as usize, [0x17, 0x12, 0x1c], false, 1.0);
    (iw, ih, out)
}

fn camera(view_w: f32) -> (Projection, Transform) {
    let f = 1.0 / (FOV.to_radians() / 2.0).tan();
    let d = H / 2.0 * f;
    let _ = view_w;
    (Projection::Perspective(PerspectiveProjection { fov: FOV.to_radians(), near: d * 0.3, far: d * 4.5, ..default() }), Transform::default())
}

fn setup(
    mut commands: Commands,
    mut meshes: ResMut<Assets<Mesh>>,
    mut images: ResMut<Assets<Image>>,
    mut cards: ResMut<Assets<CardMaterial>>,
    mut grounds: ResMut<Assets<GroundMaterial>>,
    mut inks: ResMut<Assets<InkMaterial>>,
    mut shadows: ResMut<Assets<ShadowMaterial>>,
    mut glows: ResMut<Assets<GlowMaterial>>,
    window: Single<&Window, With<PrimaryWindow>>,
) {
    let town = Town::load(TOWN_BIN);
    // the pictures
    let (w, h, pix) = decode(ATLAS_PNG);
    let atlas0 = images.add(picture(w, h, pix));
    let (w, h, pix) = decode(GROUND_PNG);
    let ground = images.add(picture(w, h, pix));
    let mut sheet = vec![0u8; 1024 * 1024 * 4];
    for (png, at) in [(WALK_PNG, WALK_AT), (DODGE_PNG, DODGE_AT), (IDLE_PNG, IDLE_AT)] {
        let (w, h, pix) = inked(png);
        for y in 0..h as usize {
            let d = ((at.1 as usize + y) * 1024 + at.0 as usize) * 4;
            sheet[d..d + w as usize * 4].copy_from_slice(&pix[y * w as usize * 4..(y + 1) * w as usize * 4]);
        }
    }
    let atlas1 = images.add(picture(1024, 1024, sheet));
    let mut water = Image::new(Extent3d { width: town.grid_w, height: town.grid_h, depth_or_array_layers: 1 }, TextureDimension::D2,
        town.water.clone(), TextureFormat::R8Unorm, RenderAssetUsages::RENDER_WORLD);
    water.sampler = ImageSampler::Descriptor(ImageSamplerDescriptor::linear());
    let water = images.add(water);
    let view_w = view_width(&window);
    let ink = images.add(target(view_w, H as u32, TextureFormat::Rgba16Float, false));
    let shadow = images.add(target(view_w, H as u32, TextureFormat::Rgba16Float, true));

    // the materials
    let area = Vec4::new(town.width() as f32, town.height() as f32, 0.0, 0.0);
    let card = cards.add(CardMaterial {
        params: CardParams { ambient: Vec3::from(AMBIENT).extend(0.0), fog: Vec3::from(FOG).extend(0.0), area },
        atlas0: atlas0.clone(), atlas1: atlas1.clone(),
    });
    let ground_mat = grounds.add(GroundMaterial {
        params: GroundParams { ambient: Vec3::from(AMBIENT).extend(0.0), fog: Vec3::from(FOG).extend(0.0), shadow_tint: Vec4::new(0.6, 0.6, 0.84, 0.8) },
        ground, water, shadow: shadow.clone(),
    });
    let ground_handle = ground_mat.clone();
    let ink_model = inks.add(InkMaterial { plain: Vec4::ZERO, atlas0: atlas0.clone(), atlas1: atlas1.clone() });
    let ink_plain = inks.add(InkMaterial { plain: Vec4::X, atlas0: atlas0.clone(), atlas1: atlas1.clone() });
    let shade = shadows.add(ShadowMaterial { unused: Vec4::ZERO, atlas0, atlas1 });
    let glow = glows.add(GlowMaterial { unused: Vec4::ZERO });

    // the scenery, sent once
    let panels = meshes.add(baked(&town.panels).mesh());
    let town_cards = meshes.add(baked(&town.cards).mesh());
    let town_shadows = meshes.add(baked(&town.shadows).mesh());
    let g = 2600.0;
    let (tw, th) = (town.width() as f32, town.height() as f32);
    let mut plane = Quads::default();
    plane.push([[-g, -g, 0.], [tw + g, -g, 0.], [-g, th + g / 2., 0.], [tw + g, th + g / 2., 0.]], [[0., 0.]; 4], 0., 0., 0.);
    let plane = meshes.add(plane.mesh());
    let main = RenderLayers::layer(0);
    let ink_layer = RenderLayers::layer(1);
    let shadow_layer = RenderLayers::layer(2);
    commands.spawn((Mesh3d(plane.clone()), MeshMaterial3d(ground_mat), main.clone(), NoFrustumCulling));
    commands.spawn((Mesh3d(panels.clone()), MeshMaterial3d(card.clone()), main.clone(), NoFrustumCulling));
    commands.spawn((Mesh3d(town_cards), MeshMaterial3d(card.clone()), main.clone(), NoFrustumCulling));
    commands.spawn((Mesh3d(plane), MeshMaterial3d(ink_plain), ink_layer.clone(), NoFrustumCulling));
    commands.spawn((Mesh3d(panels), MeshMaterial3d(ink_model), ink_layer.clone(), NoFrustumCulling));
    commands.spawn((Mesh3d(town_shadows), MeshMaterial3d(shade.clone()), shadow_layer.clone(), NoFrustumCulling));

    // what moves: the mage (and his trail), his shadow, the motes
    let mage = Mage::new(town.start.0, town.start.1);
    let mut q = Quads::default();
    q.card(1.0, 1.0, 1.0, 48.0, 48.0, mage.x as f32, mage.y as f32, mage.y as f32, 0.0);
    let mage_mesh = meshes.add(q.mesh());
    q.clear(); q.blob(mage.x as f32, mage.y as f32, 7.0);
    let mage_shadow = meshes.add(q.mesh());
    q.clear(); q.glow(0., 0., 0., 0., 0., 0., 0.);
    let motes = meshes.add(q.mesh());
    commands.spawn((Mesh3d(mage_mesh.clone()), MeshMaterial3d(card), main.clone(), NoFrustumCulling));
    commands.spawn((Mesh3d(mage_shadow.clone()), MeshMaterial3d(shade), shadow_layer.clone(), NoFrustumCulling));
    commands.spawn((Mesh3d(motes.clone()), MeshMaterial3d(glow), main, NoFrustumCulling));

    // the cameras
    let (proj, tf) = camera(view_w as f32);
    commands.spawn((
        Camera3d::default(),
        Camera { order: -2, clear_color: ClearColorConfig::Custom(Color::LinearRgba(LinearRgba::NONE)), ..default() },
        RenderTarget::Image(shadow.clone().into()),
        Hdr, Msaa::Off, Tonemapping::None, DebandDither::Disabled, shadow_layer, proj.clone(), tf, SideCam,
    ));
    commands.spawn((
        Camera3d::default(),
        Camera { order: -1, clear_color: ClearColorConfig::Custom(Color::LinearRgba(LinearRgba::new(0.0, 0.0, FAR, 0.0))), ..default() },
        RenderTarget::Image(ink.clone().into()),
        Hdr, Msaa::Off, Tonemapping::None, DebandDither::Disabled, ink_layer, proj.clone(), tf, SideCam,
    ));
    commands.spawn((
        Camera3d::default(),
        Camera { order: 0, ..default() },
        Hdr, Msaa::Off, Tonemapping::None, DebandDither::Disabled,
        Bloom {
            intensity: 0.15,
            prefilter: BloomPrefilter { threshold: 0.78, threshold_softness: 0.35 },
            composite_mode: BloomCompositeMode::Additive,
            ..Bloom::NATURAL
        },
        post::InkSettings { view: Vec4::ZERO, ink: Vec4::new(0.17, 0.14, 0.24, 1.0), focus: Vec4::ZERO },
        post::InkPicture(ink.clone()),
        post::Grade { shaft: Vec4::new(1.0, 0.86, 0.6, 0.1), misc: Vec4::new(0.0, 0.28, 0.0, 0.0) },
        proj, tf, MainCam,
    ));

    // the frame timer, the auto-dash switch, the dash button
    commands.spawn((
        Node { position_type: PositionType::Absolute, top: px(AUTO.0), left: px(8.0), padding: UiRect::axes(px(8.0), px(4.0)), ..default() },
        BackgroundColor(Color::srgba(0.08, 0.06, 0.12, 0.8)),
        children![(Text::new("starting"), TextFont { font_size: FontSize::Px(13.0), ..default() }, TextColor(Color::WHITE), TimerText)],
    ));
    commands.spawn((
        Node { position_type: PositionType::Absolute, top: px(AUTO.0), right: px(AUTO.1), width: px(AUTO.2), height: px(AUTO.3),
            justify_content: JustifyContent::Center, align_items: AlignItems::Center, ..default() },
        BackgroundColor(Color::srgba(0.08, 0.06, 0.12, 0.8)),
        AutoButton,
        children![(Text::new("Auto dash: off"), TextFont { font_size: FontSize::Px(13.0), ..default() }, TextColor(Color::WHITE))],
    ));
    commands.spawn((
        Node { position_type: PositionType::Absolute, bottom: px(DASH.0), right: px(DASH.1), width: px(DASH.2), height: px(DASH.2),
            justify_content: JustifyContent::Center, align_items: AlignItems::Center, border_radius: BorderRadius::MAX, ..default() },
        BackgroundColor(Color::srgba(0.36, 0.25, 0.6, 0.55)),
        children![(Text::new("Dash"), TextFont { font_size: FontSize::Px(18.0), ..default() }, TextColor(Color::WHITE))],
    ));

    commands.insert_resource(Play { town, mage, steps: 0, dodge: false, auto_dash: false, stick: None, dodges: 0, debug: 0 });
    commands.insert_resource(Stage { view_w, mage: mage_mesh, mage_shadow, motes, ink, shadow, ground: ground_handle, refresh: 30,
        cards: Quads::default(), shadows: Quads::default(), glows: Quads::default() });
    commands.insert_resource(Timer::default());
}

#[derive(Component)]
struct AutoButton;

/// The game's width for this window: 384 rows tall, as wide as the window's shape.
fn view_width(w: &Window) -> u32 {
    let a = (w.width() / w.height().max(1.0)).clamp(0.5, 3.0);
    2 * ((H * a / 2.0).round() as u32).max(1)
}

/// Keep the pictures at the game's size when the window changes shape.
fn fit(mut resized: MessageReader<WindowResized>, window: Single<&Window, With<PrimaryWindow>>, mut stage: ResMut<Stage>, mut images: ResMut<Assets<Image>>,
    mut grounds: ResMut<Assets<GroundMaterial>>) {
    if stage.refresh > 0 {
        // a material keeps the texture view it was given: touch the ground's until it has the new shadow picture
        stage.refresh -= 1;
        // (only a write through the guard marks the asset changed)
        if let Some(mut g) = grounds.get_mut(&stage.ground) { g.params.shadow_tint.w += 0.0; }
    }
    if resized.read().last().is_none() { return; }
    let w = view_width(&window);
    if w == stage.view_w { return; }
    stage.view_w = w;
    for h in [stage.ink.clone(), stage.shadow.clone()] {
        if let Some(mut img) = images.get_mut(&h) { img.resize(Extent3d { width: w, height: H as u32, depth_or_array_layers: 1 }); }
    }
    stage.refresh = 30;
}

fn input(keys: Res<ButtonInput<KeyCode>>, touches: Res<Touches>, window: Single<&Window, With<PrimaryWindow>>, mut play: ResMut<Play>,
    mut auto_text: Query<&mut Text, (Without<TimerText>, Without<AutoText>)>, auto: Query<&Children, With<AutoButton>>) {
    if keys.any_just_pressed([KeyCode::ShiftLeft, KeyCode::ShiftRight, KeyCode::Space]) { play.dodge = true; }
    let (ww, wh) = (window.width(), window.height());
    let mut toggle = keys.just_pressed(KeyCode::KeyT);
    for (k, d) in [(KeyCode::Digit0, 0), (KeyCode::Digit1, 1), (KeyCode::Digit2, 2), (KeyCode::Digit3, 3), (KeyCode::Digit4, 4)] {
        if keys.just_pressed(k) { play.debug = d; }
    }
    for t in touches.iter_just_pressed() {
        let p = t.position();
        let dash_c = Vec2::new(ww - DASH.1 - DASH.2 / 2.0, wh - DASH.0 - DASH.2 / 2.0);
        if p.distance(dash_c) < DASH.2 * 0.6 { play.dodge = true; continue; }
        if p.x > ww - AUTO.1 - AUTO.2 && p.y < AUTO.0 + AUTO.3 + 6.0 { toggle = true; continue; }
        if p.x < ww * 0.55 && play.stick.is_none() { play.stick = Some((t.id(), p)); }
    }
    if let Some((id, _)) = play.stick {
        if touches.get_pressed(id).is_none() { play.stick = None; }
    }
    if toggle {
        play.auto_dash = !play.auto_dash;
        for children in &auto {
            for c in children.iter() {
                if let Ok(mut t) = auto_text.get_mut(c) { t.0 = format!("Auto dash: {}", if play.auto_dash { "on" } else { "off" }); }
            }
        }
    }
}
#[derive(Component)]
struct AutoText;

/// One fixed 60 Hz step of the mage, with the held direction and any dash pressed since the last step.
fn step(keys: Res<ButtonInput<KeyCode>>, touches: Res<Touches>, mut play: ResMut<Play>) {
    let k = |c: &[KeyCode]| keys.any_pressed(c.iter().copied());
    let mut x = k(&[KeyCode::KeyD, KeyCode::ArrowRight]) as i8 - k(&[KeyCode::KeyA, KeyCode::ArrowLeft]) as i8;
    let mut y = k(&[KeyCode::KeyS, KeyCode::ArrowDown]) as i8 - k(&[KeyCode::KeyW, KeyCode::ArrowUp]) as i8;
    if let Some((id, origin)) = play.stick {
        if let Some(t) = touches.get_pressed(id) {
            let d = t.position() - origin;
            if d.length() > 14.0 {
                // the nearest of the eight ways (actors.ts dirToward)
                let turn = ((d.x as f64).atan2(d.y as f64) / std::f64::consts::FRAC_PI_4).round() as i32;
                let (vx, vy) = spellhaven_rs::mage::vec_of(turn.rem_euclid(8) as usize);
                x = vx.signum() as i8 * (vx.abs() > 0.1) as i8;
                y = vy.signum() as i8 * (vy.abs() > 0.1) as i8;
            }
        }
    }
    let held = x != 0 || y != 0;
    let dodge = std::mem::take(&mut play.dodge) || (play.auto_dash && held && play.mage.dodge_cd == 0);
    let p = &mut *play;
    if step_mage(&p.town, &mut p.mage, Intent { x, y, dodge }) == Some(Event::DodgeStart) { p.dodges += 1; }
    p.steps += 1;
}

/// Put the mage, his shadow, the motes and the cameras where they are this frame.
fn draw(
    play: Res<Play>,
    mut grounds: ResMut<Assets<GroundMaterial>>,
    mut stage: ResMut<Stage>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut cams: Query<&mut Transform, Or<(With<MainCam>, With<SideCam>)>>,
    mut settings: Single<(&mut post::InkSettings, &mut post::Grade), With<MainCam>>,
    window: Single<&Window, With<PrimaryWindow>>,
) {
    // dev view (key 4): the shadow picture on the ground
    if play.is_changed() {
        let want = if play.debug == 4 { -0.8 } else { 0.8 };
        if grounds.get(&stage.ground).is_some_and(|g| g.params.shadow_tint.w != want) {
            if let Some(mut g) = grounds.get_mut(&stage.ground) { g.params.shadow_tint.w = want; }
        }
    }
    let m = &play.mage;
    let view_w = stage.view_w as f32;
    let (tw, th) = (play.town.width() as f32, play.town.height() as f32);
    let cam_x = (m.x as f32 - view_w / 2.0).clamp(0.0, (tw - view_w).max(0.0)).round();
    let cam_y = (m.y as f32 - H / 2.0).clamp(0.0, th - H).round();
    // the camera: tilted PITCH degrees, looking at the middle of the flat game's view (diorama.ts begin)
    let (sin, cos) = PITCH.to_radians().sin_cos();
    let d = H / 2.0 / (FOV.to_radians() / 2.0).tan();
    let (tx, tz) = (cam_x + view_w / 2.0, (cam_y + H / 2.0) / sin);
    let eye = Vec3::new(tx, d * sin, tz + d * cos);
    let rot = Quat::from_rotation_x(-PITCH.to_radians());
    for mut t in &mut cams { *t = Transform::from_translation(eye).with_rotation(rot); }

    // the mage: his clip for what he is doing, in the row for the way he faces (characterView.ts drawMage)
    let st = &mut *stage;
    st.cards.clear(); st.shadows.clear(); st.glows.clear();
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
            st.cards.card(1.0, u, v, size, size, x - bx, y - by, foot - by, fade);
        }
    }
    st.cards.card(1.0, u, v, size, size, x, y, foot, 0.0);
    st.shadows.shade(1.0, u, v, size, size, x, y, foot, LEAN, REACH);
    st.shadows.blob(mx, foot, 7.0);
    // motes of dust in the morning air, each keeping its own place in the world (hdView.ts end)
    let t = play.steps as f32 / 60.0;
    let (cx, cy) = (cam_x + view_w / 2.0, cam_y + H / 2.0);
    let (bw, bh) = (760.0f32, 560.0f32);
    for i in 0..46 {
        let fi = i as f32;
        let a = (fi * 12.9898).sin() * 43758.5453;
        let b = (fi * 78.233).sin() * 12543.123;
        let (hx, hy) = (a - a.floor(), b - b.floor());
        let wx = hx * bw + (t * 0.21 + fi).sin() * 26.0 + t * 3.0;
        let wy = hy * bh + (t * 0.17 + fi * 1.7).cos() * 18.0;
        let x = cx - bw / 2.0 + ((wx - cx) % bw + bw) % bw;
        let y = cy - bh * 0.62 + ((wy - cy) % bh + bh) % bh;
        let hgt = 14.0 + ((i * 37) % 60) as f32 + (t * 0.5 + fi * 2.1).sin() * 6.0;
        let k = 0.5 + 0.5 * (t * 0.9 + fi).sin();
        st.glows.glow(x, y, hgt, 1.6, 0.9 * k, 0.85 * k, 0.6 * k);
    }
    if let Some(mesh) = meshes.get_mut(&st.mage) { st.cards.fill(&mut mesh.into_inner()); }
    if let Some(mesh) = meshes.get_mut(&st.mage_shadow) { st.shadows.fill(&mut mesh.into_inner()); }
    if let Some(mesh) = meshes.get_mut(&st.motes) { st.glows.fill(&mut mesh.into_inner()); }

    // the ink and the depth of field: sharp round the mage's feet
    let forward = rot * Vec3::NEG_Z;
    let focus = (world(m.x as f32, m.y as f32, 0.0) - eye).dot(forward);
    let blur = 3.0 * (window.physical_height() as f32 / 768.0).max(0.75);
    let (ref mut ink, ref mut grade) = *settings;
    ink.view = Vec4::new(d * 0.3, view_w, H, play.debug as f32);
    ink.focus = Vec4::new(focus, 120.0, 300.0, blur);
    grade.misc.x = t;
}

fn timer(time: Res<Time<Real>>, play: Res<Play>, mut tm: ResMut<Timer>, mut text: Single<&mut Text, With<TimerText>>) {
    let now = Instant::now();
    if let Some(last) = tm.last {
        let gap = now.duration_since(last).as_secs_f64() * 1000.0;
        tm.gap = tm.gap.max(gap);
        tm.worst = tm.worst.max(gap);
    }
    tm.last = Some(now);
    tm.frames += 1;
    let t = time.elapsed_secs_f64();
    if t - tm.since >= 1.0 {
        text.0 = format!("{} fps  gap {:.0} ms  dashes {}", (tm.frames as f64 / (t - tm.since)).round(), tm.gap, play.dodges);
        tm.since = t; tm.frames = 0; tm.gap = 0.0; tm.worst = 0.0;
    }
}
