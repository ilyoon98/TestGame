extends Control

const PixelEffect := preload("res://ui/pixel_effect.gd")
# x/y: wick in the original artwork. z: flame height relative to image width.
const WICKS := {
	"prison-backdrop.webp": [Vector3(0.259, 0.366, 0.010), Vector3(0.939, 0.321, 0.018)],
	"infirmary.webp": [Vector3(0.242, 0.365, 0.009), Vector3(0.544, 0.271, 0.011), Vector3(0.970, 0.320, 0.019)],
	"lift.webp": [Vector3(0.226, 0.393, 0.011), Vector3(0.278, 0.429, 0.019),
		Vector3(0.741, 0.430, 0.019), Vector3(0.970, 0.320, 0.019)],
	"mystery-drain.webp": [Vector3(0.219, 0.347, 0.030), Vector3(0.494, 0.149, 0.030),
		Vector3(0.096, 0.163, 0.015), Vector3(0.140, 0.346, 0.009)],
	"mystery-cache.webp": [Vector3(0.275, 0.631, 0.035), Vector3(0.252, 0.119, 0.026), Vector3(0.205, 0.278, 0.011)],
}

var _source_size := Vector2.ZERO
var _wicks: Array = []
var _flames: Array[AnimatedSprite2D] = []
var _mask: GradientTexture2D
var _image_width := 0.0


static func supports(path: String) -> bool:
	return WICKS.has(path.get_file())


func setup(path: String, source_size: Vector2) -> void:
	name = "ArenaLanterns"
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	clip_contents = true
	_source_size = source_size
	_wicks = WICKS[path.get_file()]
	var falloff := Gradient.new()
	falloff.offsets = PackedFloat32Array([0.0, 0.46, 1.0])
	falloff.colors = PackedColorArray([Color.WHITE, Color.WHITE, Color(1, 1, 1, 0)])
	_mask = GradientTexture2D.new()
	_mask.gradient = falloff
	_mask.fill = GradientTexture2D.FILL_RADIAL
	_mask.fill_from = Vector2(0.5, 0.5)
	_mask.fill_to = Vector2(1.0, 0.5)
	for index in _wicks.size():
		var flame := PixelEffect.lantern_flame()
		flame.speed_scale = 0.9 + index * 0.08
		flame.frame = index * 17
		add_child(flame)
		flame.play()
		_flames.append(flame)
	resized.connect(_layout)
	_layout()


func _layout() -> void:
	var cover := _source_size * maxf(size.x / _source_size.x, size.y / _source_size.y)
	_image_width = cover.x
	var origin := (size - cover) / 2.0
	for index in _flames.size():
		var wick: Vector3 = _wicks[index]
		var flame := _flames[index]
		flame.position = (origin + Vector2(wick.x, wick.y) * cover).round()
		flame.scale = Vector2.ONE * wick.z * cover.x / 12.0
	queue_redraw()


func _draw() -> void:
	if _image_width <= 0.0:
		return
	for index in _flames.size():
		var height: float = _wicks[index].z * _image_width
		var extent := Vector2(1.15, 1.72) * height
		var center := _flames[index].position - Vector2(0, height * 0.51)
		# Suppress the painted flame while keeping its light on the glass and wall.
		draw_texture_rect(_mask, Rect2(center - extent * 0.5, extent), false, Color("#74411c"))
