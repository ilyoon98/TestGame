extends Control

const HIT_FLASH := preload("res://art/fx/hit_flash.gdshader")
const HIT_FLASH_SECONDS := 0.36

var pose := "idle"
var sprite_path := ""
var _actor_visual: Dictionary
var _wound_art: Dictionary
var _conditions: Dictionary = {}
var _shown_anchors: Dictionary
var _textures: Dictionary = {}
var _opaque_bounds: Dictionary = {}
var _sprite: Texture2D
var _flash_material: ShaderMaterial
var _flash_left := 0.0
var _flash_duration := 0.0


func setup(visual: Dictionary, wounds: Dictionary) -> void:
	_actor_visual = visual
	_wound_art = wounds
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	resized.connect(queue_redraw)
	_update_frame()


func set_conditions(conditions: Dictionary) -> void:
	if conditions == _conditions:
		return
	_conditions = conditions
	_update_frame()


func condition_at(part: String) -> String:
	return _conditions.get(part, "healthy")


func show_pose(value: String) -> void:
	if value == "idle" or _actor_visual.poses.has(value):
		pose = value
		_update_frame()


func play_hit_flash(available_time: float) -> void:
	if _flash_material == null:
		_flash_material = ShaderMaterial.new()
		_flash_material.shader = HIT_FLASH
	_flash_duration = clampf(available_time, 0.02, HIT_FLASH_SECONDS)
	_flash_left = _flash_duration
	_flash_material.set_shader_parameter(&"elapsed", 0.0)
	material = _flash_material


func advance_hit_flash(delta: float) -> void:
	if _flash_left <= 0.0:
		return
	_flash_left -= delta
	if _flash_left <= 0.0:
		clear_hit_flash()
		return
	var elapsed := HIT_FLASH_SECONDS * (1.0 - _flash_left / _flash_duration)
	_flash_material.set_shader_parameter(&"elapsed", elapsed)


func clear_hit_flash() -> void:
	if _flash_material != null and material == _flash_material:
		material = null
	_flash_left = 0.0


func anchor_at(part: String) -> Vector2:
	var point: Array = _shown_anchors[part]
	return point_at(Vector2(point[0], point[1]) / 100.0)


func point_at(fraction: Vector2) -> Vector2:
	var frame := _sprite_rect()
	return get_global_rect().position + frame.position + frame.size * fraction


func _update_frame() -> void:
	var arms_lost: bool = _conditions.get("arms") == "lost"
	var legs_lost: bool = _conditions.get("legs") == "lost"
	var default_path: String = _actor_visual.idle if pose == "idle" else _actor_visual.poses[pose]
	sprite_path = _actor_visual.armLoss.get(pose, default_path) if arms_lost else default_path
	_shown_anchors = _actor_visual.anchors.get(pose, _actor_visual.anchors.idle)
	if legs_lost and pose != "defeat":
		var variants: Dictionary = _actor_visual.kneeling.get("armsAndLegs" if arms_lost else "legsOnly", {})
		var pose_name := "attack" if pose == "release" else "idle" if pose == "heal" else pose
		var variant: Dictionary = variants.get(pose_name, variants.get("idle", {}))
		if not variant.is_empty():
			sprite_path = variant.src
			_shown_anchors = variant.anchors
	_sprite = _texture(sprite_path)
	queue_redraw()


func _sprite_rect() -> Rect2:
	var frame := _fit_texture(_sprite)
	if pose != "defeat":
		return frame
	var fallen := _visible_bounds(_sprite)
	var standing := _texture(_actor_visual.idle)
	var standing_bounds := _visible_bounds(standing)
	if not fallen.has_area() or not standing_bounds.has_area():
		return frame
	var standing_frame := _fit_texture(standing)
	var standing_scale := standing_frame.size.x / standing.get_width()
	var standing_height := standing_bounds.size.y * standing_scale
	var limit := minf(size.x * 0.76, standing_height * 1.15)
	var scale_factor := minf(frame.size.x / _sprite.get_width(), limit / fallen.size.x)
	var planted := standing_frame.position + Vector2(standing_bounds.get_center().x, standing_bounds.end.y) * standing_scale
	var pivot := Vector2(fallen.get_center().x, fallen.end.y)
	return Rect2(planted - pivot * scale_factor, _sprite.get_size() * scale_factor)


func _fit_texture(texture: Texture2D) -> Rect2:
	var raw := texture.get_size()
	var drawn := raw * minf(size.x / raw.x, size.y / raw.y)
	return Rect2((size - drawn) / 2.0, drawn)


func _visible_bounds(texture: Texture2D) -> Rect2:
	var path := texture.resource_path
	if not _opaque_bounds.has(path):
		var image := texture.get_image()
		_opaque_bounds[path] = Rect2(image.get_used_rect()) if image != null else Rect2()
	return _opaque_bounds[path]


func _texture(path: String) -> Texture2D:
	if not _textures.has(path):
		_textures[path] = load("res://" + path)
	return _textures[path]


func _draw() -> void:
	if _sprite == null:
		return
	var frame := _sprite_rect()
	draw_texture_rect(_sprite, frame, false)
	if _wound_art.is_empty():
		return
	for part: String in _conditions:
		var level: String = _conditions[part]
		var appearance: Array = _wound_art.appearance.get(level, {}).get(part, [])
		if appearance.is_empty():
			continue
		var point: Array = _shown_anchors[part]
		var center := frame.position + frame.size * Vector2(point[0], point[1]) / 100.0
		if appearance[0] == null:
			var radius := frame.size.x * float(appearance[1]) * 0.022
			draw_line(center - Vector2(radius, radius), center + Vector2(radius, radius), Color("#e8aa90"), 1.4, true)
			draw_line(center + Vector2(-radius, radius), center + Vector2(radius, -radius), Color("#e8aa90"), 1.4, true)
			continue
		var decal := _texture(_wound_art.decals[appearance[0]])
		var decal_size := decal.get_size() * ((frame.size.x * float(appearance[1]) / 100.0) / decal.get_width())
		draw_texture_rect(decal, Rect2(center - decal_size / 2.0, decal_size), false, Color(0.86, 0.78, 0.78, 0.88))
	if _conditions.get("eyes") == "lost":
		_draw_eye_wrap(frame)


func _draw_eye_wrap(frame: Rect2) -> void:
	var fitted: Array = _wound_art.eyeWraps.get(sprite_path, [])
	if fitted.is_empty():
		return
	var center := frame.position + frame.size * Vector2(fitted[0], fitted[1]) / 100.0
	var extent := Vector2(frame.size.x * float(fitted[3]) / 100.0, frame.size.y * (0.0325 if pose == "defeat" else 0.0455))
	draw_set_transform(center, deg_to_rad(fitted[2]))
	var contour := PackedVector2Array([
		extent * Vector2(-0.50, -0.27), extent * Vector2(-0.28, -0.50), extent * Vector2(0.15, -0.44),
		extent * Vector2(0.50, -0.34), extent * Vector2(0.48, 0.36), extent * Vector2(0.16, 0.48),
		extent * Vector2(-0.28, 0.50), extent * Vector2(-0.50, 0.29),
	])
	draw_colored_polygon(contour, Color("#57434d"))
	draw_line(extent * Vector2(-0.42, -0.25), extent * Vector2(0.44, -0.18), Color("#947681"), 1.0, true)
	draw_line(extent * Vector2(-0.41, 0.18), extent * Vector2(0.39, 0.26), Color("#735966"), 1.0, true)
	draw_set_transform(Vector2.ZERO)
