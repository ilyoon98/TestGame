extends RefCounted

# pixelfx fire/campfire, fire/candle and pickups/coin-spin (patch-gg/pixelfx@5294518).
const CAMPFIRE := preload("res://art/fx/campfire.png")
const COIN := preload("res://art/fx/coin-spin.png")
const LANTERN_FLAME := preload("res://art/fx/lantern-flame.png")
static var _lantern_frames: SpriteFrames


static func campfire() -> AnimatedSprite2D:
	return _sprite(CAMPFIRE, Vector2i(128, 128), 90, Vector2(64, 112), true)


static func reward_coin() -> AnimatedSprite2D:
	return _sprite(COIN, Vector2i(56, 56), 48, Vector2(28, 31), false)


static func lantern_flame() -> AnimatedSprite2D:
	if _lantern_frames == null:
		_lantern_frames = _frames(LANTERN_FLAME, Vector2i(40, 36), 120, true)
	return _player(_lantern_frames, Vector2(20, 28))


static func _sprite(texture: Texture2D, cell: Vector2i, count: int, pivot: Vector2, loop: bool) -> AnimatedSprite2D:
	return _player(_frames(texture, cell, count, loop), pivot)


static func _frames(texture: Texture2D, cell: Vector2i, count: int, loop: bool) -> SpriteFrames:
	var clip := SpriteFrames.new()
	clip.set_animation_speed(&"default", 30.0)
	clip.set_animation_loop(&"default", loop)
	var columns := floori(float(texture.get_width()) / cell.x)
	for frame in count:
		var atlas := AtlasTexture.new()
		atlas.atlas = texture
		atlas.region = Rect2(Vector2i(frame % columns, floori(float(frame) / columns)) * cell, cell)
		atlas.filter_clip = true
		clip.add_frame(&"default", atlas)
	return clip


static func _player(clip: SpriteFrames, pivot: Vector2) -> AnimatedSprite2D:
	var sprite := AnimatedSprite2D.new()
	sprite.sprite_frames = clip
	sprite.centered = false
	sprite.offset = -pivot
	sprite.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	return sprite
