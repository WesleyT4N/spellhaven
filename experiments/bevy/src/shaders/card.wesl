// The models' faces and the standing sprites (diorama.ts FRAG_CARD, ported to WESL): pixel art drawn bigger than it is,
// lit by the ambient light, dissolved by `fade`, lost in the fog off the map.
import bevy_pbr::render::mesh_view_bindings::globals;
import bevy_pbr::render::view_transformations::position_world_to_clip;

struct Params { ambient: vec4<f32>, fog: vec4<f32>, area: vec4<f32> };
@group(constants::MATERIAL_BIND_GROUP) @binding(0) var<uniform> params: Params;
@group(constants::MATERIAL_BIND_GROUP) @binding(1) var atlas0: texture_2d<f32>;
@group(constants::MATERIAL_BIND_GROUP) @binding(2) var atlas0_s: sampler;
@group(constants::MATERIAL_BIND_GROUP) @binding(3) var atlas1: texture_2d<f32>;
@group(constants::MATERIAL_BIND_GROUP) @binding(4) var atlas1_s: sampler;

const SX: f32 = 1.7013016; // 1 / sin(36 degrees): the stage is stretched so map rows keep their height on screen
const SY: f32 = 1.2360680; // 1 / cos(36 degrees)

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
fn outside(m: vec2<f32>) -> f32 { return max(max(-m.x, m.x - params.area.x), max(-m.y, m.y - params.area.y)); }

@fragment
fn fragment(in: VertexOutput) -> @location(0) vec4<f32> {
    let w = fwidth(in.uv);
    let a = tex_aa(atlas0, atlas0_s, in.uv, w);
    let b = tex_aa(atlas1, atlas1_s, in.uv, w);
    let t = select(b, a, (floor(in.misc.x + 0.5) % 4.0) < 0.5);
    // no see-through pixels: the depth picture the ink and the depth of field read stays true
    if t.a < 0.5 { discard; }
    if in.misc.w > 0.0 && fract(dot(floor(in.clip.xy * 0.5), vec2(0.7548777, 0.5698403))) < in.misc.w { discard; }
    var light = params.ambient.rgb;
    // misc.z: 0 to 1 shines by itself; below 0 is a wall turned from the light; above 1 is a window lit from inside
    light = mix(light, max(light, vec3(1.0)) * 1.15, clamp(in.misc.z, 0.0, 1.0)) * (1.0 + min(in.misc.z, 0.0));
    let rgb = t.rgb / t.a;
    var col = rgb * light;
    let lit = max(in.misc.z - 1.0, 0.0);
    col += vec3(1.7, 1.05, 0.42) * lit * (0.3 + 0.7 * dot(rgb, vec3(0.3, 0.59, 0.11)));
    col = mix(col, params.fog.rgb, smoothstep(64.0, 520.0, outside(in.map.xy)));
    // alpha carries how far this pixel is, for the ink and the depth of field (WebGL2 cannot read Bevy's depth)
    return vec4(col, in.dist);
}
