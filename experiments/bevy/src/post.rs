//! The stage's post-processing. Bevy gives the bloom; the ink outlines and the depth of field are a custom render
//! pass that reads the stage's distances (kept in alpha) and the ink picture; the last touches (light shafts, roll-off, vignette) are a
//! `FullscreenMaterial` after the bloom.
use bevy::{
    core_pipeline::{
        fullscreen_material::FullscreenMaterial,
        schedule::Core3d,
        tonemapping::tonemapping,
        Core3dSystems, FullscreenShader,
    },
    ecs::{schedule::ScheduleConfigs, system::BoxedSystem},
    post_process::bloom::bloom,
    prelude::*,
    render::{
        extract_component::{ComponentUniforms, DynamicUniformIndex, ExtractComponent, ExtractComponentPlugin, UniformComponentPlugin},
        render_asset::RenderAssets,
        render_resource::{
            binding_types::{sampler, texture_2d, uniform_buffer},
            *,
        },
        renderer::{RenderContext, RenderDevice, ViewQuery},
        texture::GpuImage,
        view::ViewTarget,
        RenderApp, RenderStartup,
    },
    shader::ShaderRef,
};

/// What the ink and depth of field need each frame, on the main camera.
#[derive(Component, Default, Clone, Copy, ExtractComponent, ShaderType)]
#[extract_app(RenderApp)]
pub struct InkSettings {
    /// near plane, game width, game height, unused
    pub view: Vec4,
    /// the ink colour and how strong the outline is
    pub ink: Vec4,
    /// distance in focus, sharp range, fall-off, blur radius in screen pixels
    pub focus: Vec4,
}

/// The ink picture the ink camera draws, read by the pass.
#[derive(Component, Clone, ExtractComponent)]
#[extract_app(RenderApp)]
pub struct InkPicture(pub Handle<Image>);

/// The last touches, after the bloom.
#[derive(Component, Default, Clone, Copy, ExtractComponent, ShaderType)]
#[extract_app(RenderApp)]
pub struct Grade {
    /// the shafts' colour and strength
    pub shaft: Vec4,
    /// time, vignette, unused, unused
    pub misc: Vec4,
}

impl FullscreenMaterial for Grade {
    fn fragment_shader() -> ShaderRef { ShaderRef::Path("embedded://spellhaven_bevy/shaders/grade.wesl".into()) }
    fn schedule_configs(system: ScheduleConfigs<BoxedSystem>) -> ScheduleConfigs<BoxedSystem> {
        system.in_set(Core3dSystems::PostProcess).after(bloom).before(tonemapping)
    }
}

pub struct InkPlugin;

impl Plugin for InkPlugin {
    fn build(&self, app: &mut App) {
        app.add_plugins((
            ExtractComponentPlugin::<InkSettings>::default(),
            UniformComponentPlugin::<InkSettings>::default(),
            ExtractComponentPlugin::<InkPicture>::default(),
        ));
        let Some(render_app) = app.get_sub_app_mut(RenderApp) else { return };
        render_app
            .add_systems(RenderStartup, init_pipeline)
            .add_systems(Core3d, ink_pass.in_set(Core3dSystems::PostProcess).before(bloom));
    }
}

#[derive(Resource)]
struct InkPipeline { layout: BindGroupLayoutDescriptor, sampler: Sampler, id: CachedRenderPipelineId }

fn init_pipeline(mut commands: Commands, device: Res<RenderDevice>, assets: Res<AssetServer>, fullscreen: Res<FullscreenShader>, cache: Res<PipelineCache>) {
    let layout = BindGroupLayoutDescriptor::new("ink_layout", &BindGroupLayoutEntries::sequential(ShaderStages::FRAGMENT, (
        texture_2d(TextureSampleType::Float { filterable: true }),
        sampler(SamplerBindingType::Filtering),
        texture_2d(TextureSampleType::Float { filterable: false }),
        uniform_buffer::<InkSettings>(true),
    )));
    let sampler = device.create_sampler(&SamplerDescriptor { mag_filter: FilterMode::Linear, min_filter: FilterMode::Linear, ..default() });
    let shader = assets.load("embedded://spellhaven_bevy/shaders/ink_post.wesl");
    let id = cache.queue_render_pipeline(RenderPipelineDescriptor {
        label: Some("ink_pipeline".into()),
        layout: vec![layout.clone()],
        vertex: fullscreen.to_vertex_state(),
        fragment: Some(FragmentState {
            shader,
            targets: vec![Some(ColorTargetState { format: TextureFormat::Rgba16Float, blend: None, write_mask: ColorWrites::ALL })],
            ..default()
        }),
        ..default()
    });
    commands.insert_resource(InkPipeline { layout, sampler, id });
}

fn ink_pass(
    view: ViewQuery<(&ViewTarget, &DynamicUniformIndex<InkSettings>, &InkPicture)>,
    pipeline: Option<Res<InkPipeline>>,
    cache: Res<PipelineCache>,
    uniforms: Res<ComponentUniforms<InkSettings>>,
    images: Res<RenderAssets<GpuImage>>,
    device: Res<RenderDevice>,
    mut ctx: RenderContext,
) {
    let Some(pipeline) = pipeline else { return };
    let Some(render) = cache.get_render_pipeline(pipeline.id) else { return };
    let (target, index, picture) = view.into_inner();
    let (Some(ink), Some(settings)) = (images.get(&picture.0), uniforms.uniforms().binding()) else { return };
    let post = target.post_process_write();
    let group = device.create_bind_group("ink_group", &cache.get_bind_group_layout(&pipeline.layout),
        &BindGroupEntries::sequential((post.source, &pipeline.sampler, &ink.texture_view, settings)));
    let mut pass = ctx.command_encoder().begin_render_pass(&RenderPassDescriptor {
        label: Some("ink_pass"),
        color_attachments: &[Some(RenderPassColorAttachment { view: post.destination, depth_slice: None, resolve_target: None, ops: Operations::default() })],
        depth_stencil_attachment: None,
        timestamp_writes: None,
        occlusion_query_set: None,
        multiview_mask: None,
    });
    pass.set_pipeline(render);
    pass.set_bind_group(0, &group, &[index.index()]);
    pass.draw(0..3, 0..1);
}
