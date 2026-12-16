// A model's faces: each wears a piece of the prop's own sprite (outline taken off), darkened by the face's shade
// (vertex colour). Clear pixels are cut out, so ragged roof edges and tree tops keep their drawn silhouette.
shader_type spatial;
render_mode cull_disabled, specular_disabled;

uniform sampler2D tex : source_color, filter_nearest, repeat_disable;

#include "res://shaders/world.gdshaderinc"

void fragment() {
	vec4 c = texture(tex, UV);
	if (c.a < 0.5) discard;
	ALBEDO = c.rgb * COLOR.rgb;
	ROUGHNESS = 1.0;
}
