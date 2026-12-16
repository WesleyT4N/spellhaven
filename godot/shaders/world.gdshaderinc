// Lighting shared by the ground, the models and the cards: a soft wrap so a face turned from the sun is shaded,
// never black, as the painted art expects. Shadows still come in through ATTENUATION.
void light() {
	float n = dot(NORMAL, LIGHT);
	float wrap = 0.55 + 0.45 * clamp(n, 0.0, 1.0);
	DIFFUSE_LIGHT += LIGHT_COLOR * ATTENUATION * wrap / PI;
}
