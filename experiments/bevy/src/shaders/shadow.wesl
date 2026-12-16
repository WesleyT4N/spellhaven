// The shadows, seen from the camera (diorama.ts FRAG_SHADOW): a sprite's shape laid over by the sun, a soft oval under
// feet, a dark footprint under a model. Drawn with the brightest kept, so where two overlap it is no darker.
import bevy_pbr::render::view_transformations::position_world_to_clip;

@group(constants::MATERIAL_BIND_GROUP) @binding(1) var atlas0: texture_2d<f32>;
@group(constants::MATERIAL_BIND_GROUP) @binding(2) var atlas0_s: sampler;
@group(constants::MATERIAL_BIND_GROUP) @binding(3) var atlas1: texture_2d<f32>;
@group(constants::MATERIAL_BIND_GROUP) @binding(4) var atlas1_s: sampler;

const SX: f32 = 1.7013016;
const SY: f32 = 1.2360680;

struct Vertex {
    @location(0) position: vec3<f32>,
    @location(1) map: vec3<f32>,
    @location(2) uv: vec2<f32>,
    @location(3) misc: vec4<f32>,
};
struct VertexOutput {
    @builtin(position) clip: vec4<f32>,
    @location(0) uv: vec2<f32>,
    @location(1) misc: vec4<f32>,
};

@vertex
fn vertex(v: Vertex) -> VertexOutput {
    var o: VertexOutput;
    o.clip = position_world_to_clip(vec3(v.map.x, v.map.z * SY, v.map.y * SX));
    o.uv = v.uv; o.misc = v.misc;
    return o;
}

fn tex_aa(t: texture_2d<f32>, s: sampler, px: vec2<f32>, w: vec2<f32>) -> vec4<f32> {
    let size = vec2<f32>(textureDimensions(t));
    let f = fract(px);
    let o = clamp((f - 1.0 + w * 0.5) / w, vec2(0.0), vec2(0.5)) + clamp((f - w * 0.5) / w, vec2(-0.5), vec2(0.0));
    return textureSampleGrad(t, s, (floor(px) + 0.5 + o) / size, vec2(0.0), vec2(0.0));
}

@fragment
fn fragment(in: VertexOutput) -> @location(0) vec4<f32> {
    var s: f32;
    let w = fwidth(in.uv);
    let a = tex_aa(atlas0, atlas0_s, in.uv, w).a;
    let b = tex_aa(atlas1, atlas1_s, in.uv, w).a;
    if in.misc.x > 2.5 {
        let d = abs(in.uv);
        s = (1.0 - smoothstep(0.7, 1.0, d.x)) * (1.0 - smoothstep(0.55, 1.0, d.y)) * 0.8;
    } else if in.misc.x > 1.5 {
        s = smoothstep(1.0, 0.3, length(in.uv)) * 0.9;
    } else {
        s = select(b, a, in.misc.x < 0.5) * in.misc.w;
    }
    return vec4(s);
}
