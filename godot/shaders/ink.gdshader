// The ink: a full-screen pass drawn last. Where a pixel's neighbour, up to `px` game pixels away, is much nearer
// to the camera, this pixel is on the far side of an edge and gets a dark line, a deep shade of its own colour.
// It works from depth alone, so it inks every edge between things at different depths (models, and cards too).
// A soft vignette goes on here as well.
shader_type spatial;
render_mode unshaded, cull_disabled, depth_test_disabled, depth_draw_never, blend_mix, fog_disabled;

uniform sampler2D depth_tex : hint_depth_texture, filter_nearest;
uniform sampler2D screen_tex : hint_screen_texture, filter_nearest;
/** Screen pixels per game pixel. */
uniform float px = 2.0;
/** How much nearer a neighbour must be, as a share of this pixel's distance, to draw a line. */
uniform float jump = 0.035;
uniform float vignette = 0.22;

void vertex() {
	POSITION = vec4(VERTEX.xy, 1.0, 1.0);
}

float dist(vec2 uv, mat4 inv) {
	float d = texture(depth_tex, uv).x;
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	vec3 ndc = vec3(uv, d) * 2.0 - 1.0;
#else
	vec3 ndc = vec3(uv * 2.0 - 1.0, d);
#endif
	vec4 v = inv * vec4(ndc, 1.0);
	return -v.z / v.w;
}

void fragment() {
	vec2 step_uv = px / VIEWPORT_SIZE;
	// work on the game pixel grid, so lines are whole game pixels wide
	vec2 cell = (floor(SCREEN_UV / step_uv) + 0.5) * step_uv;
	float here = dist(cell, INV_PROJECTION_MATRIX);
	float nearest = here;
	for (int i = 1; i <= 2; i++) {
		float k = float(i);
		nearest = min(nearest, dist(cell + vec2(step_uv.x * k, 0.0), INV_PROJECTION_MATRIX));
		nearest = min(nearest, dist(cell - vec2(step_uv.x * k, 0.0), INV_PROJECTION_MATRIX));
		nearest = min(nearest, dist(cell + vec2(0.0, step_uv.y * k), INV_PROJECTION_MATRIX));
		nearest = min(nearest, dist(cell - vec2(0.0, step_uv.y * k), INV_PROJECTION_MATRIX));
	}
	vec3 c = texture(screen_tex, SCREEN_UV).rgb;
	float line = here - nearest > here * jump ? 1.0 : 0.0;
	vec2 q = SCREEN_UV - 0.5;
	float v = vignette * smoothstep(0.25, 0.9, dot(q, q) * 2.0);
	// only the lines and the vignette are drawn: everything else shows through untouched
	ALBEDO = line * c * 0.4;
	ALPHA = max(line, v);
}
