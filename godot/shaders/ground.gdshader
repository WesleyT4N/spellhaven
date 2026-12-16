// The ground: the town's baked picture on the map, plain grass tiled beyond its edge.
shader_type spatial;
render_mode specular_disabled;

uniform sampler2D tex : source_color, filter_nearest, repeat_enable;
uniform vec2 tiles = vec2(1.0, 1.0);

#include "res://shaders/world.gdshaderinc"

void fragment() {
	ALBEDO = texture(tex, UV * tiles).rgb;
	ROUGHNESS = 1.0;
}
