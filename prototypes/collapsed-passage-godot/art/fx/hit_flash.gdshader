shader_type canvas_item;

// Character tint beats adapted from pixelfx impacts/hit-flash (MIT).
uniform float elapsed = 0.0;

void fragment() {
	vec4 source = COLOR;
	if (elapsed < 0.058) {
		COLOR.rgb = mix(source.rgb, vec3(1.0, 0.985, 0.965), 0.92);
	} else {
		float luminance = dot(source.rgb, vec3(0.2126, 0.7152, 0.0722));
		vec3 red = mix(vec3(0.35, 0.045, 0.085), vec3(1.0, 0.49, 0.40), luminance);
		float strength = 0.88 * (1.0 - smoothstep(0.125, 0.36, elapsed));
		COLOR.rgb = mix(source.rgb, red, strength);
	}
	COLOR.a = source.a;
}
