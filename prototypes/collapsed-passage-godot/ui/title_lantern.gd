extends Control
## 2D title scenery and the candle-to-opening transition.

signal snuffed

const PixelEffect := preload("res://ui/pixel_effect.gd")
const SCENERY := preload("res://art/locations/title-lantern.webp")
const WICK_UV := Vector2(0.7093, 0.3890)
const FLAME_SIZE := 3.0
const VOID := Color("#040305")
const GLOW := Color("#ff9440")
const EMBER := Color("#ff5f1a")
const EYE := Color("#f2e3b0")
const EYE_HALO := Color("#9c1d18")

const GUST_TIME := 0.42
const DARK_PAUSE := 0.38
const EYE_OPEN_TIME := 0.42
const EYE_HOLD_TIME := 0.62
const EYE_CLOSE_TIME := 0.3
const IDLE_EYE_HOLD := 1.15

static var _glow_texture: GradientTexture2D
static var _snuff_stream: AudioStreamWAV

var _art_rect := Rect2()
var _wick_screen := Vector2.ZERO
var _flame: AnimatedSprite2D
var _time := 0.0
var _noise := FastNoiseLite.new()
var _rng := RandomNumberGenerator.new()
var _brightness := 1.0
var _light_level := 1.0
var _flame_scale := 1.0
var _lean := 0.0
var _startle := 0.0
var _last_mouse := Vector2.INF
var _mouse_speed := Vector2.ZERO
var _ember := 0.0
var _smoke: Array = []
var _snuffing := false
var _snuff_time := 0.0
var _finished := false
var _eye_open := 0.0
var _eye_offset := Vector2(-200, -60)
var _eye_size := 1.0
var _eye_strength := 0.5
var _eye_clock := 0.0
var _eye_wait := 4.0
var _eye_active := false


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	accessibility_name = "어둠 속 나무 상자 위에서 등불이 흔들린다."
	_noise.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	_noise.frequency = 1.0
	_noise.seed = 911
	_rng.randomize()
	if _glow_texture == null:
		_glow_texture = _make_glow()
	_flame = PixelEffect.lantern_flame()
	_flame.name = "LanternFlame"
	add_child(_flame)
	_flame.play()
	resized.connect(_layout)
	_layout()


func startle() -> void:
	if not _snuffing:
		_startle = 1.0


func snuff() -> void:
	if _snuffing:
		return
	_snuffing = true
	_snuff_time = 0.0
	_eye_active = false
	_eye_open = 0.0


func finish() -> void:
	if _finished:
		return
	_finished = true
	snuffed.emit()


func _layout() -> void:
	var source := SCENERY.get_size()
	var scaled := source * maxf(size.x / source.x, size.y / source.y)
	_art_rect = Rect2((size - scaled) * 0.5, scaled)
	_wick_screen = (_art_rect.position + _art_rect.size * WICK_UV).round()
	_flame.position = _wick_screen
	_flame.scale = Vector2.ONE * FLAME_SIZE * _unit()
	queue_redraw()


func _process(delta: float) -> void:
	if _finished:
		return
	delta = minf(delta, 0.05)
	_time += delta
	var unit := _unit()
	var mouse := get_local_mouse_position()
	if _last_mouse.is_finite():
		_mouse_speed = _mouse_speed.lerp((mouse - _last_mouse) / maxf(delta, 0.001), minf(1.0, delta * 12.0))
	_last_mouse = mouse
	_startle = maxf(0.0, _startle - delta / 0.9)
	var gutter := _startle * _startle
	var crosswind := clampf((mouse.x - _wick_screen.x) / (480.0 * unit), -1.0, 1.0) * 0.65
	crosswind += clampf(_mouse_speed.x / (1800.0 * unit), -1.0, 1.0) * 0.4
	crosswind += gutter * _noise.get_noise_1d(_time * 22.0 + 21.0)
	if _snuffing:
		crosswind = 1.35
		_advance_snuff(delta)
	else:
		_advance_idle_eyes(delta)
	_lean = lerpf(_lean, clampf(crosswind, -1.35, 1.35), 1.0 - exp(-12.0 * delta))
	var flutter := _noise.get_noise_1d(_time * 25.0 + 10.0)
	var height := _flame_scale * (1.0 + gutter * (flutter * 0.15 - 0.3))
	_brightness = _light_level * (0.96 + 0.04 * _noise.get_noise_1d(_time * 9.0) - 0.20 * gutter)
	_flame.visible = height > 0.01
	_flame.rotation = _lean * 0.30
	_flame.scale = Vector2(1.0, maxf(0.01, height)) * FLAME_SIZE * unit
	_advance_smoke(delta)
	queue_redraw()




func _advance_snuff(delta: float) -> void:
	_snuff_time += delta
	var t := _snuff_time
	if t < GUST_TIME:
		var progress := t / GUST_TIME
		_flame_scale = (1.0 - progress * progress) * (0.8 + 0.2 * absf(_noise.get_noise_1d(_time * 33.0)))
		_light_level = lerpf(1.0, 0.3, progress) * (0.75 + 0.25 * absf(_noise.get_noise_1d(_time * 41.0)))
	else:
		if _flame_scale > 0.0:
			_flame_scale = 0.0
			_ember = 1.0
			_spawn_smoke()
		_light_level = maxf(0.0, _light_level - delta / 0.16)
		_ember = maxf(0.0, _ember - delta / 0.95)
	_eye_offset = Vector2(-150, -105)
	_eye_size = 1.3
	_eye_strength = 0.95
	_eye_open = _eye_curve(t - GUST_TIME - DARK_PAUSE, EYE_HOLD_TIME)
	if t >= GUST_TIME + DARK_PAUSE + EYE_OPEN_TIME + EYE_HOLD_TIME + EYE_CLOSE_TIME:
		finish()


func _advance_idle_eyes(delta: float) -> void:
	_eye_clock += delta
	if not _eye_active:
		if _eye_clock >= _eye_wait:
			_eye_active = true
			_eye_clock = 0.0
			var side := -1.0 if _rng.randf() < 0.6 else 1.0
			_eye_offset = Vector2(side * _rng.randf_range(175, 235), -_rng.randf_range(35, 85))
			_eye_size = _rng.randf_range(0.85, 1.0)
			_eye_strength = 0.5
		return
	_eye_open = _eye_curve(_eye_clock, IDLE_EYE_HOLD)
	if _eye_clock >= EYE_OPEN_TIME + IDLE_EYE_HOLD + EYE_CLOSE_TIME:
		_eye_active = false
		_eye_open = 0.0
		_eye_clock = 0.0
		_eye_wait = _rng.randf_range(8.0, 14.0)


func _eye_curve(elapsed: float, hold: float) -> float:
	if elapsed <= 0.0:
		return 0.0
	if elapsed < EYE_OPEN_TIME:
		return ease(elapsed / EYE_OPEN_TIME, 0.4)
	elapsed -= EYE_OPEN_TIME
	if elapsed < hold:
		return 1.0
	return 1.0 - ease(clampf((elapsed - hold) / EYE_CLOSE_TIME, 0.0, 1.0), 1.8)


func _spawn_smoke() -> void:
	for index in 10:
		_smoke.append({
			"p": Vector2(_rng.randf_range(-1.5, 1.5), 0.0),
			"v": Vector2(_rng.randf_range(4.0, 16.0), -_rng.randf_range(16.0, 30.0)),
			"age": -index * 0.045,
			"life": _rng.randf_range(1.0, 1.6),
			"r": _rng.randf_range(2.2, 3.8),
		})


func _advance_smoke(delta: float) -> void:
	for puff: Dictionary in _smoke:
		puff.age += delta
		if puff.age > 0.0:
			var drift: Vector2 = puff.v
			drift.x += 9.0 * delta
			puff.v = drift
			puff.p += drift * delta
			puff.r += 3.2 * delta
	_smoke = _smoke.filter(func(puff: Dictionary) -> bool: return puff.age < puff.life)


func _unit() -> float:
	return maxf(_art_rect.size.y, 1.0) / 740.0


func _draw() -> void:
	draw_rect(Rect2(Vector2.ZERO, size), VOID)
	if not _art_rect.has_area():
		return
	var unit := _unit()
	draw_texture_rect(SCENERY, _art_rect, false, Color(_brightness, _brightness, _brightness))
	_glow(_wick_screen + Vector2(0, -13 * unit), 73.0 * unit, Color(GLOW, 0.13 * _brightness))
	_draw_eyes(_wick_screen + _eye_offset * unit, unit * _eye_size)
	if _ember > 0.0:
		_glow(_wick_screen, 16.0 * unit, Color(EMBER, 0.45 * _ember))
		draw_circle(_wick_screen, 1.8 * unit, Color(EMBER, _ember))
	for puff: Dictionary in _smoke:
		if puff.age <= 0.0:
			continue
		var fade: float = 1.0 - puff.age / puff.life
		draw_circle(_wick_screen + puff.p * unit, puff.r * unit, Color(0.62, 0.56, 0.55, 0.2 * fade))




## Draws both eyes. The upper lid comes down from the top as `_eye_open` drops to zero.
func _draw_eyes(center: Vector2, unit: float) -> void:
	if _eye_open <= 0.01:
		return
	var strength := _eye_strength * minf(1.0, _eye_open * 2.0)
	_glow(center, 80.0 * unit, Color(EYE_HALO, 0.2 * strength))
	var width := 11.0 * unit
	var height := 3.8 * unit
	var lid := -height + (1.0 - _eye_open) * height * 2.0
	for side: float in [-1.0, 1.0]:
		var eye := center + Vector2(side * 20.0 * unit, 0)
		var tilt := Transform2D(-side * 0.24, eye)
		var almond := PackedVector2Array()
		for index in 24:
			var angle := TAU * index / 24.0
			almond.append(Vector2(cos(angle) * width, sin(angle) * height * (1.0 - 0.45 * cos(angle) * side)))
		var below_lid := PackedVector2Array([Vector2(-width * 2.0, lid), Vector2(width * 2.0, lid),
			Vector2(width * 2.0, height * 3.0), Vector2(-width * 2.0, height * 3.0)])
		var white := Geometry2D.intersect_polygons(almond, below_lid)
		if white.is_empty():
			continue
		_glow(eye, 18.0 * unit, Color(EYE, 0.25 * strength * _eye_open))
		for shape: PackedVector2Array in white:
			_fill(tilt * shape, Color(EYE, strength))
		var pupil := PackedVector2Array()
		for index in 12:
			var angle := TAU * index / 12.0
			pupil.append(Vector2(side * -1.5 * unit + 2.0 * unit, 0.4 * unit) + Vector2(cos(angle), sin(angle)) * 1.6 * unit)
		for shape: PackedVector2Array in white:
			for dot: PackedVector2Array in Geometry2D.intersect_polygons(pupil, shape):
				_fill(tilt * dot, Color(0.08, 0.02, 0.02, strength))
		var edge := Geometry2D.intersect_polyline_with_polygon(
			PackedVector2Array([Vector2(-width * 1.2, lid), Vector2(width * 1.2, lid)]), almond)
		for line: PackedVector2Array in edge:
			draw_polyline(tilt * line, Color(0.05, 0.02, 0.02, strength), maxf(1.0, 1.4 * unit))


func _fill(points: PackedVector2Array, color: Color) -> void:
	if points.size() >= 3 and not Geometry2D.triangulate_polygon(points).is_empty():
		draw_colored_polygon(points, color)


func _glow(center: Vector2, radius: float, color: Color) -> void:
	if color.a <= 0.002:
		return
	draw_texture_rect(_glow_texture, Rect2(center - Vector2(radius, radius), Vector2(radius, radius) * 2.0), false, color)


static func _make_glow() -> GradientTexture2D:
	var gradient := Gradient.new()
	gradient.offsets = PackedFloat32Array([0.0, 0.3, 1.0])
	gradient.colors = PackedColorArray([Color(1, 1, 1, 1), Color(1, 1, 1, 0.42), Color(1, 1, 1, 0)])
	var texture := GradientTexture2D.new()
	texture.gradient = gradient
	texture.fill = GradientTexture2D.FILL_RADIAL
	texture.fill_from = Vector2(0.5, 0.5)
	texture.fill_to = Vector2(1.0, 0.5)
	texture.width = 256
	texture.height = 256
	return texture


## A gust of wind followed by a low huff as the candle goes out, synthesized once.
static func snuff_stream() -> AudioStreamWAV:
	if _snuff_stream != null:
		return _snuff_stream
	var rate := 22050
	var count := int(rate * 0.95)
	var samples := PackedFloat32Array()
	samples.resize(count)
	var rng := RandomNumberGenerator.new()
	rng.seed = 0x51CE
	var low := 0.0
	var lower := 0.0
	var huff_low := 0.0
	var peak := 0.0
	for index in count:
		var t := float(index) / rate
		var white := rng.randf_range(-1.0, 1.0)
		var cutoff := 260.0 + 1500.0 * sin(PI * clampf(t / 0.5, 0.0, 1.0))
		var blend := 1.0 - exp(-TAU * cutoff / rate)
		low += (white - low) * blend
		lower += (low - lower) * blend
		var gust := (low - lower * 0.5) * 2.2 * smoothstep(0.0, 0.16, t) * (1.0 - smoothstep(0.22, 0.6, t))
		var huff := 0.0
		var since := t - GUST_TIME
		if since >= 0.0:
			huff_low += (white - huff_low) * 0.05
			var envelope := smoothstep(0.0, 0.012, since) * exp(-since * 11.0)
			huff = (huff_low * 3.0 + sin(TAU * (88.0 - 30.0 * since) * since) * 0.5) * envelope
		samples[index] = gust + huff
		peak = maxf(peak, absf(samples[index]))
	var data := PackedByteArray()
	data.resize(count * 2)
	var gain := 0.8 / maxf(peak, 0.0001)
	for index in count:
		data.encode_s16(index * 2, int(clampf(samples[index] * gain, -1.0, 1.0) * 32767.0))
	_snuff_stream = AudioStreamWAV.new()
	_snuff_stream.format = AudioStreamWAV.FORMAT_16_BITS
	_snuff_stream.mix_rate = rate
	_snuff_stream.stereo = false
	_snuff_stream.data = data
	return _snuff_stream
