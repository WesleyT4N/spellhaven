// Motes of dust in the morning air (diorama.ts glow): soft balls of light turned to face the camera, added on.
import bevy_pbr::render::mesh_view_bindings::view;
import bevy_pbr::render::view_transformations::position_world_to_clip;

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
    @location(0) corner: vec2<f32>,
    @location(1) col: vec3<f32>,
};

@vertex
fn vertex(v: Vertex) -> VertexOutput {
    // uv is the corner (-1 to 1), misc is (size, red, green, blue)
    let right = view.world_from_view[0].xyz;
    let up = view.world_from_view[1].xyz;
    let p = vec3(v.map.x, v.map.z * SY, v.map.y * SX) + (right * v.uv.x + up * v.uv.y) * v.misc.x;
    var o: VertexOutput;
    o.clip = position_world_to_clip(p);
    o.corner = v.uv; o.col = v.misc.yzw;
    return o;
}

@fragment
fn fragment(in: VertexOutput) -> @location(0) vec4<f32> {
    let a = max(0.0, 1.0 - length(in.corner));
    return vec4(in.col * a * a, 0.0);
}
