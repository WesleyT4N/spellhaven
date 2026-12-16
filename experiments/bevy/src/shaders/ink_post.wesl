// Ink and depth of field (diorama.ts FRAG_FINAL, first half). The ink: the outline of every model, drawn from its shape on
// the game's own pixel grid, from the ink picture (which way each pixel's face turns, how far it is, which model).
//   an outline - the pixel beside this one belongs to another model (or the ground) and this one is the farther
//   a fold     - the same model, but the pixel beside is much nearer (an eave over a wall, one clump over the next)
//   a crease   - the same model and the same distance, but the face turns sharply (a ridge, a corner)
// Sprites carry their own drawn outline and hide the line where they stand in front. Then the depth of field: sharp
// round what the camera looks at, soft far behind it and close in front of it.
import bevy_core_pipeline::fullscreen_vertex_shader::FullscreenVertexOutput;

struct Settings { view: vec4<f32>, ink: vec4<f32>, focus: vec4<f32> };
@group(0) @binding(0) var scene: texture_2d<f32>;
@group(0) @binding(1) var scene_s: sampler;
@group(0) @binding(2) var inks: texture_2d<f32>;
@group(0) @binding(3) var<uniform> settings: Settings;

fn depth_at(p: vec2<i32>) -> f32 {
    // the stage's materials write each pixel's distance from the camera into alpha
    return textureLoad(scene, p, 0).a;
}
fn ink(p: vec2<i32>) -> vec4<f32> {
    let size = vec2<i32>(textureDimensions(inks));
    return textureLoad(inks, clamp(p, vec2(0), size - 1), 0);
}
fn unoct(e: vec2<f32>) -> vec3<f32> {
    var n = vec3(e, 1.0 - abs(e.x) - abs(e.y));
    let t = max(-n.z, 0.0);
    n.x += select(t, -t, n.x >= 0.0);
    n.y += select(t, -t, n.y >= 0.0);
    return normalize(n);
}

@fragment
fn fragment(in: FullscreenVertexOutput) -> @location(0) vec4<f32> {
    let full = vec2<f32>(textureDimensions(scene));
    let game = vec2<f32>(textureDimensions(inks));
    let d = depth_at(vec2<i32>(in.uv * full));
    let g = vec2<i32>(floor(in.uv * game));
    let mi = ink(g);
    let di = mi.b;
    let ni = unoct(mi.rg);
    let slack = 2.6 + di * 0.004;
    var outline = 0.0; var fold = 0.0; var crease = 0.0;
    var beside = vec3(1.0);
    let steps = array<vec2<i32>, 4>(vec2(1, 0), vec2(0, 1), vec2(-1, 0), vec2(0, -1));
    for (var k = 0; k < 8; k++) {
        // the four pixels beside this one, then the four one further out: an outline is two pixels wide, the rest one
        let at = g + steps[k % 4] * select(2, 1, k < 4);
        let mk = ink(at);
        let dk = mk.b;
        let other = abs(mk.a - mi.a) > 0.002;
        let col = textureSampleLevel(scene, scene_s, (vec2<f32>(at) + 0.5) / game, 0.0).rgb;
        if other && dk < di { outline = 1.0; beside = min(beside, col); }
        else if k > 3 { continue; }
        else if !other && di - dk > slack { fold = max(fold, mix(0.25, 0.8, smoothstep(5.0, 22.0, di - dk))); beside = min(beside, col); }
        else if !other && k < 2 && abs(di - dk) < slack && dot(unoct(mk.rg), ni) < 0.7 { crease = 1.0; }
    }
    // the ink picture is at the game's size: a sprite in front is seen when the scene is nearer than the model there
    let seen = step(abs(d - ink(vec2<i32>(in.uv * game)).b), 1.25);
    var shown = textureSampleLevel(scene, scene_s, in.uv, 0.0).rgb;
    // the line is a dark shade of the darker side of it, so a dark roof is outlined as clearly as a pale wall
    let line = max(outline, fold);
    let ink_line = mix(shown * 0.45, min(beside, shown) * settings.ink.rgb, step(0.01, line));
    shown = mix(shown, ink_line, max(line * settings.ink.a, crease * 0.55) * seen);
    let off = d - settings.focus.x;
    let coc = clamp((abs(off) - settings.focus.y) / select(settings.focus.z * 0.7, settings.focus.z, off > 0.0), 0.0, 1.0);
    var c = shown;
    if coc > 0.0 {
        // a soft copy: twelve taps on a disc
        let r = settings.focus.w / full;
        var sum = shown;
        for (var i = 0; i < 12; i++) {
            let fi = f32(i);
            let a = fi * 2.39996;
            let rr = sqrt((fi + 0.5) / 12.0);
            sum += textureSampleLevel(scene, scene_s, in.uv + vec2(cos(a), sin(a)) * rr * r, 0.0).rgb;
        }
        c = mix(shown, sum / 13.0, coc);
    }
    // dev views (keys 1 to 3 in the page): the ink picture's distance, the depth prepass's distance, the model ids
    if settings.view.w > 3.5 { return vec4(c, 1.0); }
    if settings.view.w > 2.5 { return vec4(fract(mi.a * 17.0), fract(mi.a * 5.0), mi.a, 1.0); }
    if settings.view.w > 1.5 { return vec4(vec3(d / 1500.0), 1.0); }
    if settings.view.w > 0.5 { return vec4(vec3(di / 1500.0), 1.0); }
    return vec4(c, 1.0);
}
