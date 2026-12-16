// The last touches (diorama.ts FRAG_FINAL, second half), after Bevy's bloom: shafts of light slanting in from the top
// left, bright light rolled off instead of clipped, a little more colour, a vignette. The game's colours are worked in
// the picture's own numbers, so they are turned to linear light at the end for the screen.
import bevy_core_pipeline::fullscreen_vertex_shader::FullscreenVertexOutput;

@group(0) @binding(0) var screen: texture_2d<f32>;
@group(0) @binding(1) var screen_s: sampler;
struct Grade { shaft: vec4<f32>, misc: vec4<f32> };
@group(0) @binding(2) var<uniform> grade: Grade;

fn to_linear(c: vec3<f32>) -> vec3<f32> {
    let lo = c / 12.92;
    let hi = pow((c + 0.055) / 1.055, vec3(2.4));
    return select(hi, lo, c <= vec3(0.04045));
}

@fragment
fn fragment(in: FullscreenVertexOutput) -> @location(0) vec4<f32> {
    let uv = in.uv;
    var c = textureSample(screen, screen_s, uv).rgb;
    let time = grade.misc.x;
    let p = vec2(uv.x + (1.0 - uv.y) * 0.45, uv.y);
    let beams = sin(p.x * 9.0 + time * 0.07) * 0.5 + sin(p.x * 23.0 - time * 0.11) * 0.3 + sin(p.x * 41.0 + time * 0.05) * 0.2;
    c += grade.shaft.rgb * grade.shaft.a * smoothstep(0.15, 1.0, beams) * smoothstep(0.0, 0.9, uv.y) * (1.0 - uv.x * 0.6);
    let x = max(c - 0.82, vec3(0.0));
    c = c - x + 0.18 * (1.0 - exp(-x * 3.5));
    let l = dot(c, vec3(0.3, 0.59, 0.11));
    c = mix(vec3(l), c, 1.08);
    let q = uv - 0.5;
    c *= 1.0 - grade.misc.y * smoothstep(0.25, 0.9, dot(q, q) * 2.0);
    return vec4(to_linear(max(c, vec3(0.0))), 1.0);
}
