// A card: a sprite standing up from its foot line (the rows below it lie on the ground). `region` picks the
// frame on a sheet in texture coordinates (offset, size); anything outside the sheet is clear. Cards are lit as if
// they faced up and toward the camera, so a sprite is never dark just because the sun is behind it.
//
// Cards are drawn in the transparent pass, after the ink pass (main.gd sets the render priorities), so the stage's
// ink never outlines them: sprites keep only their own drawn outline, as on the web stage. Their shadows come from
// a copy made with card_shadow.gdshader.
shader_type spatial;
render_mode cull_disabled, specular_disabled, blend_mix, depth_draw_always;

uniform sampler2D tex : source_color, filter_nearest, repeat_disable;
uniform vec4 region = vec4(0.0, 0.0, 1.0, 1.0);
uniform float flip = 0.0;

#include "res://shaders/world.gdshaderinc"

void vertex() {
	NORMAL = normalize((MODELVIEW_MATRIX * vec4(0.0, 0.8, 0.6, 0.0)).xyz);
}

void fragment() {
	vec2 u = UV;
	if (flip > 0.5) u.x = 1.0 - u.x;
	vec2 t = region.xy + u * region.zw;
	if (t.x < 0.0 || t.y < 0.0 || t.x > 1.0 || t.y > 1.0) discard;
	vec4 c = texture(tex, t);
	if (c.a < 0.5) discard;
	ALBEDO = c.rgb;
	ALPHA = 1.0;
	ROUGHNESS = 1.0;
	NORMAL = normalize((VIEW_MATRIX * vec4(0.0, 0.8, 0.6, 0.0)).xyz);
}
