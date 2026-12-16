// The ground (diorama.ts FRAG_GROUND): the area's painted ground, water that ripples and glints, the shadows from the
// shadow picture, the light, and the fog off the map.
import bevy_pbr::render::mesh_view_bindings::{globals, view};
import bevy_pbr::render::view_transformations::position_world_to_clip;

struct Params { ambient: vec4<f32>, fog: vec4<f32>, shadow_tint: vec4<f32> };
@group(constants::MATERIAL_BIND_GROUP) @binding(0) var<uniform> params: Params;
@group(constants::MATERIAL_BIND_GROUP) @binding(1) var ground: texture_2d<f32>;
@group(constants::MATERIAL_BIND_GROUP) @binding(2) var ground_s: sampler;
@group(constants::MATERIAL_BIND_GROUP) @binding(3) var water: texture_2d<f32>;
@group(constants::MATERIAL_BIND_GROUP) @binding(4) var water_s: sampler;
@group(constants::MATERIAL_BIND_GROUP) @binding(5) var shadow: texture_2d<f32>;
@group(constants::MATERIAL_BIND_GROUP) @binding(6) var shadow_s: sampler;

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
    @location(1) dist: f32,
};

@vertex
fn vertex(v: Vertex) -> VertexOutput {
    var o: VertexOutput;
    o.clip = position_world_to_clip(vec3(v.map.x, v.map.z * SY, v.map.y * SX));
    o.map = v.map; o.dist = o.clip.w;
    return o;
}

fn tex_aa(t: texture_2d<f32>, s: sampler, px: vec2<f32>, w: vec2<f32>) -> vec4<f32> {
    let size = vec2<f32>(textureDimensions(t));
    let f = fract(px);
    let o = clamp((f - 1.0 + w * 0.5) / w, vec2(0.0), vec2(0.5)) + clamp((f - w * 0.5) / w, vec2(-0.5), vec2(0.0));
    return textureSampleGrad(t, s, (floor(px) + 0.5 + o) / size, vec2(0.0), vec2(0.0));
}
fn hash(p: vec2<f32>) -> f32 { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

@fragment
fn fragment(in: VertexOutput) -> @location(0) vec4<f32> {
    let area = vec2<f32>(textureDimensions(ground));
    let time = globals.time;
    let m = in.map.xy;
    let w0 = fwidth(m);
    let t = m / 32.0;
    let cells = area / 32.0;
    let wet = textureSampleGrad(water, water_s, (clamp(t, vec2(0.0), cells) + 0.5) / (cells + 1.0), vec2(0.0), vec2(0.0)).r;
    let wtr = smoothstep(0.6, 0.85, wet);
    // off the map the tile at the edge repeats, so grass stays grass and a road runs on
    var px = (clamp(floor(t), vec2(0.0), cells - 1.0) + fract(t)) * 32.0;
    px += wtr * 1.3 * vec2(sin(m.y * 0.23 + time * 1.3), cos(m.x * 0.19 + time * 1.1));
    var col = tex_aa(ground, ground_s, px, w0).rgb;
    // the sun on the water: a slow sheen and pin-point glints
    let glint = step(0.988, hash(floor(m / 2.0) + floor(time * 5.0) * 7.0));
    col += wtr * (0.07 * sin(m.x * 0.05 + m.y * 0.11 + time * 0.8) + 0.05 + glint * 0.9) * (0.35 + params.ambient.rgb);
    // the shadow picture is drawn at the game's own size: soften it a little where it is read
    let uv = (in.clip.xy - view.viewport.xy) / view.viewport.zw;
    let st = 1.0 / vec2<f32>(textureDimensions(shadow));
    var sh = textureSampleGrad(shadow, shadow_s, uv, vec2(0.0), vec2(0.0)).r * 0.4;
    sh += (textureSampleGrad(shadow, shadow_s, uv + vec2(st.x, 0.0), vec2(0.0), vec2(0.0)).r
        + textureSampleGrad(shadow, shadow_s, uv - vec2(st.x, 0.0), vec2(0.0), vec2(0.0)).r
        + textureSampleGrad(shadow, shadow_s, uv + vec2(0.0, st.y), vec2(0.0), vec2(0.0)).r
        + textureSampleGrad(shadow, shadow_s, uv - vec2(0.0, st.y), vec2(0.0), vec2(0.0)).r) * 0.15;
    let light = params.ambient.rgb * mix(vec3(1.0), params.shadow_tint.rgb, sh * params.shadow_tint.a);
    col *= light;
    let far = max(max(-m.x, m.x - area.x), max(-m.y, m.y - area.y));
    col = mix(col, params.fog.rgb, smoothstep(64.0, 520.0, far));
    if params.shadow_tint.w < 0.0 { return vec4(vec3(sh), in.dist); }
    return vec4(col, in.dist);
}
