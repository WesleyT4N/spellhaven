// The ink id pass (diorama.ts FRAG_ID): for every game pixel of the models and the ground, which way the face turns
// (octahedral, red and green), how far it is from the camera (blue) and which model it belongs to (alpha).
import bevy_pbr::render::mesh_view_bindings::globals;
import bevy_pbr::render::view_transformations::position_world_to_clip;

struct Params { plain: vec4<f32> };
@group(constants::MATERIAL_BIND_GROUP) @binding(0) var<uniform> params: Params;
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
    @location(0) map: vec3<f32>,
    @location(1) uv: vec2<f32>,
    @location(2) misc: vec4<f32>,
    @location(3) dist: f32,
};

@vertex
fn vertex(v: Vertex) -> VertexOutput {
    var p = v.map;
    p.x += v.misc.y * sin(globals.time * 1.4 + v.map.y * 0.05 + v.map.x * 0.031);
    var o: VertexOutput;
    o.clip = position_world_to_clip(vec3(p.x, p.z * SY, p.y * SX));
    o.map = p; o.uv = v.uv; o.misc = v.misc; o.dist = o.clip.w;
    return o;
}

fn tex_aa(t: texture_2d<f32>, s: sampler, px: vec2<f32>, w: vec2<f32>) -> vec4<f32> {
    let size = vec2<f32>(textureDimensions(t));
    let f = fract(px);
    let o = clamp((f - 1.0 + w * 0.5) / w, vec2(0.0), vec2(0.5)) + clamp((f - w * 0.5) / w, vec2(-0.5), vec2(0.0));
    return textureSampleGrad(t, s, (floor(px) + 0.5 + o) / size, vec2(0.0), vec2(0.0));
}
fn oct(n: vec3<f32>) -> vec2<f32> {
    let p = n.xy / (abs(n.x) + abs(n.y) + abs(n.z));
    if n.z >= 0.0 { return p; }
    return (1.0 - abs(p.yx)) * select(vec2(-1.0), vec2(1.0), p >= vec2(0.0));
}

@fragment
fn fragment(in: VertexOutput) -> @location(0) vec4<f32> {
    let n = normalize(cross(dpdx(in.map), dpdy(in.map)));
    if params.plain.x > 0.5 { return vec4(0.0, 0.0, in.dist, 0.0); }
    let w = fwidth(in.uv);
    let a = tex_aa(atlas0, atlas0_s, in.uv, w);
    let b = tex_aa(atlas1, atlas1_s, in.uv, w);
    let t = select(b, a, (floor(in.misc.x + 0.5) % 4.0) < 0.5);
    if t.a < 0.5 { discard; }
    return vec4(oct(n), in.dist, floor(floor(in.misc.x + 0.5) / 4.0) / 255.0);
}
