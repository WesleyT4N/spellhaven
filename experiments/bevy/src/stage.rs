//! The HD stage as Bevy materials: the town's model faces and sprites, the ground, the ink picture, the shadow picture
//! and the motes. Each is a `Material` with its own WESL shader, ported from src/engine/diorama.ts. The scenery comes
//! from the bare-metal experiment's captured town (four corners a quad, nine numbers a corner).
use bevy::{
    asset::RenderAssetUsages,
    image::{ImageSampler, ImageSamplerDescriptor},
    mesh::{Indices, MeshVertexAttribute, MeshVertexBufferLayoutRef, PrimitiveTopology},
    pbr::{MaterialPipeline, MaterialPipelineKey},
    prelude::*,
    render::render_resource::{
        AsBindGroup, BlendComponent, BlendFactor, BlendOperation, BlendState, CompareFunction, Extent3d,
        RenderPipelineDescriptor, SpecializedMeshPipelineError, TextureDimension, TextureFormat, TextureUsages,
        VertexFormat,
    },
    shader::ShaderRef,
};
use spellhaven_rs::town::{F, QUAD};

pub const PITCH: f32 = 36.0;
pub const FOV: f32 = 32.0;
/// The stage is stretched so a map row keeps its height on screen: map (x, y, h) sits at (x, h * SY, y * SX).
pub fn sx() -> f32 { 1.0 / PITCH.to_radians().sin() }
pub fn sy() -> f32 { 1.0 / PITCH.to_radians().cos() }
pub fn world(x: f32, y: f32, h: f32) -> Vec3 { Vec3::new(x, h * sy(), y * sx()) }

pub const ATTRIBUTE_MAP: MeshVertexAttribute = MeshVertexAttribute::new("Map", 731_904_117, VertexFormat::Float32x3);
pub const ATTRIBUTE_MISC: MeshVertexAttribute = MeshVertexAttribute::new("Misc", 731_904_118, VertexFormat::Float32x4);

fn layout(descriptor: &mut RenderPipelineDescriptor, layout: &MeshVertexBufferLayoutRef) -> Result<(), SpecializedMeshPipelineError> {
    // the game draws both sides of every quad (its corners are not wound one way)
    descriptor.primitive.cull_mode = None;
    descriptor.vertex.buffers = vec![layout.0.get_layout(&[
        Mesh::ATTRIBUTE_POSITION.at_shader_location(0),
        ATTRIBUTE_MAP.at_shader_location(1),
        Mesh::ATTRIBUTE_UV_0.at_shader_location(2),
        ATTRIBUTE_MISC.at_shader_location(3),
    ])?];
    Ok(())
}

fn path(name: &str) -> ShaderRef { ShaderRef::Path(format!("embedded://spellhaven_bevy/shaders/{name}").into()) }

/// Model faces and standing sprites, lit and fogged (FRAG_CARD).
#[derive(Asset, TypePath, AsBindGroup, Clone)]
pub struct CardMaterial {
    #[uniform(0)] pub params: CardParams,
    #[texture(1)] #[sampler(2)] pub atlas0: Handle<Image>,
    #[texture(3)] #[sampler(4)] pub atlas1: Handle<Image>,
}
#[derive(Clone, Copy, Default, bevy::render::render_resource::ShaderType)]
pub struct CardParams { pub ambient: Vec4, pub fog: Vec4, pub area: Vec4 }

impl Material for CardMaterial {
    fn vertex_shader() -> ShaderRef { path("card.wesl") }
    fn fragment_shader() -> ShaderRef { path("card.wesl") }
    fn enable_prepass() -> bool { false }
    fn alpha_mode(&self) -> AlphaMode { AlphaMode::Mask(0.5) }
    fn enable_shadows() -> bool { false }
    fn specialize(_: &MaterialPipeline, d: &mut RenderPipelineDescriptor, l: &MeshVertexBufferLayoutRef, _: MaterialPipelineKey<Self>) -> Result<(), SpecializedMeshPipelineError> { layout(d, l) }
}

/// The ground plane (FRAG_GROUND).
#[derive(Asset, TypePath, AsBindGroup, Clone)]
pub struct GroundMaterial {
    #[uniform(0)] pub params: GroundParams,
    #[texture(1)] #[sampler(2)] pub ground: Handle<Image>,
    #[texture(3)] #[sampler(4)] pub water: Handle<Image>,
    #[texture(5)] #[sampler(6)] pub shadow: Handle<Image>,
}
#[derive(Clone, Copy, Default, bevy::render::render_resource::ShaderType)]
pub struct GroundParams { pub ambient: Vec4, pub fog: Vec4, pub shadow_tint: Vec4 }

impl Material for GroundMaterial {
    fn vertex_shader() -> ShaderRef { path("ground.wesl") }
    fn fragment_shader() -> ShaderRef { path("ground.wesl") }
    fn enable_prepass() -> bool { false }
    fn enable_shadows() -> bool { false }
    // the game's polygon offset: model faces lying on the ground win
    fn depth_bias(&self) -> f32 { -4.0 }
    fn specialize(_: &MaterialPipeline, d: &mut RenderPipelineDescriptor, l: &MeshVertexBufferLayoutRef, _: MaterialPipelineKey<Self>) -> Result<(), SpecializedMeshPipelineError> { layout(d, l) }
}

/// The ink picture: face direction, distance and model id for every game pixel of the models and the ground (FRAG_ID).
#[derive(Asset, TypePath, AsBindGroup, Clone)]
pub struct InkMaterial {
    #[uniform(0)] pub plain: Vec4,
    #[texture(1)] #[sampler(2)] pub atlas0: Handle<Image>,
    #[texture(3)] #[sampler(4)] pub atlas1: Handle<Image>,
}
impl Material for InkMaterial {
    fn vertex_shader() -> ShaderRef { path("ink.wesl") }
    fn fragment_shader() -> ShaderRef { path("ink.wesl") }
    fn enable_prepass() -> bool { false }
    fn enable_shadows() -> bool { false }
    fn depth_bias(&self) -> f32 { if self.plain.x > 0.5 { -4.0 } else { 0.0 } }
    fn specialize(_: &MaterialPipeline, d: &mut RenderPipelineDescriptor, l: &MeshVertexBufferLayoutRef, _: MaterialPipelineKey<Self>) -> Result<(), SpecializedMeshPipelineError> { layout(d, l) }
}

/// The shadow picture: shadows drawn with the brightest kept, no depth (FRAG_SHADOW with gl.MAX).
#[derive(Asset, TypePath, AsBindGroup, Clone)]
pub struct ShadowMaterial {
    #[uniform(0)] pub unused: Vec4,
    #[texture(1)] #[sampler(2)] pub atlas0: Handle<Image>,
    #[texture(3)] #[sampler(4)] pub atlas1: Handle<Image>,
}
impl Material for ShadowMaterial {
    fn vertex_shader() -> ShaderRef { path("shadow.wesl") }
    fn fragment_shader() -> ShaderRef { path("shadow.wesl") }
    fn enable_prepass() -> bool { false }
    fn enable_shadows() -> bool { false }
    fn specialize(_: &MaterialPipeline, d: &mut RenderPipelineDescriptor, l: &MeshVertexBufferLayoutRef, _: MaterialPipelineKey<Self>) -> Result<(), SpecializedMeshPipelineError> {
        layout(d, l)?;
        let max = BlendComponent { src_factor: BlendFactor::One, dst_factor: BlendFactor::One, operation: BlendOperation::Max };
        if let Some(f) = d.fragment.as_mut() {
            for t in f.targets.iter_mut().flatten() { t.blend = Some(BlendState { color: max, alpha: max }); }
        }
        if let Some(ds) = d.depth_stencil.as_mut() { ds.depth_write_enabled = Some(false); ds.depth_compare = Some(CompareFunction::Always); }
        Ok(())
    }
}

/// Motes of light: added on, never hiding anything.
#[derive(Asset, TypePath, AsBindGroup, Clone)]
pub struct GlowMaterial {
    #[uniform(0)] pub unused: Vec4,
}
impl Material for GlowMaterial {
    fn vertex_shader() -> ShaderRef { path("glow.wesl") }
    fn fragment_shader() -> ShaderRef { path("glow.wesl") }
    fn alpha_mode(&self) -> AlphaMode { AlphaMode::Add }
    fn enable_prepass() -> bool { false }
    fn enable_shadows() -> bool { false }
    fn specialize(_: &MaterialPipeline, d: &mut RenderPipelineDescriptor, l: &MeshVertexBufferLayoutRef, _: MaterialPipelineKey<Self>) -> Result<(), SpecializedMeshPipelineError> {
        layout(d, l)?;
        let add = BlendComponent { src_factor: BlendFactor::One, dst_factor: BlendFactor::One, operation: BlendOperation::Add };
        if let Some(f) = d.fragment.as_mut() {
            for t in f.targets.iter_mut().flatten() { t.blend = Some(BlendState { color: add, alpha: add }); }
        }
        Ok(())
    }
}

/// Quads as the stage keeps them: corners of (x, y, h, u, v, tex, sway, glow, shade).
#[derive(Default)]
pub struct Quads(pub Vec<f32>);

impl Quads {
    pub fn clear(&mut self) { self.0.clear(); }
    /// Four corners: top-left, top-right, bottom-left, bottom-right, as diorama.ts orders them.
    pub fn push(&mut self, p: [[f32; 3]; 4], uv: [[f32; 2]; 4], tex: f32, glow: f32, shade: f32) {
        for i in 0..4 { self.0.extend_from_slice(&[p[i][0], p[i][1], p[i][2], uv[i][0], uv[i][1], tex, 0.0, glow, shade]); }
    }
    /// A card: the part of an atlas at (u, v), w by h, drawn with its top-left at (x, y), meeting the ground at `foot_y`.
    pub fn card(&mut self, atlas: f32, u: f32, v: f32, w: f32, h: f32, x: f32, y: f32, foot_y: f32, fade: f32) {
        let up = (foot_y - y).clamp(0.0, h);
        if up > 0.0 {
            self.push([[x, foot_y, up], [x + w, foot_y, up], [x, foot_y, 0.], [x + w, foot_y, 0.]],
                [[u, v], [u + w, v], [u, v + up], [u + w, v + up]], atlas, 0.0, fade);
        }
        if up < h {
            self.push([[x, y + up, 0.4], [x + w, y + up, 0.4], [x, y + h, 0.4], [x + w, y + h, 0.4]],
                [[u, v + up], [u + w, v + up], [u, v + h], [u + w, v + h]], atlas, 0.0, fade);
        }
    }
    /// The shadow a card throws: its standing part, laid over by the light.
    pub fn shade(&mut self, atlas: f32, u: f32, v: f32, w: f32, h: f32, x: f32, y: f32, foot_y: f32, lean: f32, reach: f32) {
        let up = (foot_y - y).clamp(0.0, h);
        if up <= 0.0 { return; }
        self.push([[x + up * lean, foot_y + up * reach, 0.], [x + w + up * lean, foot_y + up * reach, 0.], [x, foot_y, 0.], [x + w, foot_y, 0.]],
            [[u, v], [u + w, v], [u, v + up], [u + w, v + up]], atlas, 0.0, 1.0);
    }
    /// A soft dark oval on the ground under something's feet.
    pub fn blob(&mut self, x: f32, y: f32, half_w: f32) {
        let (rx, ry) = ((half_w * 1.7).max(8.0), (half_w * 0.9).max(4.5));
        self.push([[x - rx, y - ry, 0.], [x + rx, y - ry, 0.], [x - rx, y + ry, 0.], [x + rx, y + ry, 0.]],
            [[-1., -1.], [1., -1.], [-1., 1.], [1., 1.]], 2.0, 0.0, 1.0);
    }
    /// A mote: its place, its corners (-1 to 1) in uv, and (size, red, green, blue) in misc.
    pub fn glow(&mut self, x: f32, y: f32, h: f32, size: f32, r: f32, g: f32, b: f32) {
        for (cu, cv) in [(-1., 1.), (1., 1.), (-1., -1.), (1., -1.)] {
            self.0.extend_from_slice(&[x, y, h, cu, cv, size, r, g, b]);
        }
    }

    /// Write the quads into a mesh's attributes.
    pub fn fill(&self, mesh: &mut Mesh) {
        let n = self.0.len() / F;
        let (mut pos, mut map, mut uv, mut misc) = (Vec::with_capacity(n), Vec::with_capacity(n), Vec::with_capacity(n), Vec::with_capacity(n));
        for c in self.0.chunks_exact(F) {
            pos.push(world(c[0], c[1], c[2]).to_array());
            map.push([c[0], c[1], c[2]]);
            uv.push([c[3], c[4]]);
            misc.push([c[5], c[6], c[7], c[8]]);
        }
        let mut idx = Vec::with_capacity(n / 4 * 6);
        for q in 0..(n / 4) as u32 { let b = q * 4; idx.extend_from_slice(&[b, b + 1, b + 2, b + 2, b + 1, b + 3]); }
        mesh.insert_attribute(Mesh::ATTRIBUTE_POSITION, pos);
        mesh.insert_attribute(ATTRIBUTE_MAP, map);
        mesh.insert_attribute(Mesh::ATTRIBUTE_UV_0, uv);
        mesh.insert_attribute(ATTRIBUTE_MISC, misc);
        mesh.insert_indices(Indices::U32(idx));
    }
    pub fn mesh(&self) -> Mesh {
        let mut m = Mesh::new(PrimitiveTopology::TriangleList, RenderAssetUsages::default());
        self.fill(&mut m);
        m
    }
}

/// The captured lists are already four corners a quad.
pub fn baked(four: &[f32]) -> Quads { debug_assert!(four.len() % QUAD == 0); Quads(four.to_vec()) }

/// An image the stage samples, its colours left as they are (the game works in the picture's own numbers), alpha
/// premultiplied as the game uploads it, smoothly filtered (the shaders keep texels hard themselves).
pub fn picture(w: u32, h: u32, mut rgba: Vec<u8>) -> Image {
    for p in rgba.chunks_exact_mut(4) {
        let a = p[3] as u32;
        for c in &mut p[..3] { *c = ((*c as u32 * a + 127) / 255) as u8; }
    }
    let mut img = Image::new(Extent3d { width: w, height: h, depth_or_array_layers: 1 }, TextureDimension::D2, rgba,
        TextureFormat::Rgba8Unorm, RenderAssetUsages::RENDER_WORLD);
    img.sampler = ImageSampler::Descriptor(ImageSamplerDescriptor::linear());
    img
}

/// A PNG's pixels as RGBA bytes.
pub fn decode(png: &[u8]) -> (u32, u32, Vec<u8>) {
    let img = Image::from_buffer(png, bevy::image::ImageType::Extension("png"), bevy::image::CompressedImageFormats::NONE, false,
        ImageSampler::Default, RenderAssetUsages::MAIN_WORLD).expect("png");
    let (w, h) = (img.width(), img.height());
    let data = img.data.expect("pixels");
    (w, h, data)
}

/// A picture the stage draws into: game size, read back by the ground or the ink.
pub fn target(w: u32, h: u32, format: TextureFormat, linear: bool) -> Image {
    let mut img = Image::new_target_texture(w, h, format, None);
    img.texture_descriptor.usage |= TextureUsages::TEXTURE_BINDING;
    img.sampler = ImageSampler::Descriptor(if linear { ImageSamplerDescriptor::linear() } else { ImageSamplerDescriptor::nearest() });
    img
}
