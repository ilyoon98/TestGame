extends SceneTree

const Startup := preload("res://ui/startup.tscn")
const FieldUI := preload("res://ui/field_ui.gd")
const ActorPortrait := preload("res://ui/actor_portrait.gd")
var _failed := false


func _initialize() -> void:
	call_deferred("_check")


func _check() -> void:
	var effect := FieldUI.card_effect_text("머리·가슴 회복 · 가드 무시")
	var text := effect.get_parsed_text()
	_expect(text.contains("머리, 가슴") and text.contains("가드") and not text.contains("·"),
		"Imported card descriptions keep their terms without middle dots")
	effect.free()
	var data: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://data/threshold.json"))
	_check_defeat_bounds(data)
	var placements := {"bowBlock": [false, false, true], "incenseSmoke": [false, true, false],
		"executionArrow": [true, false, false], "openGap": [false, true, true],
		"battleKnot": [true, true, false], "strike": [true, true, true]}
	for card: Dictionary in data.cards:
		var face := load(FieldUI.CARD_UI + card.id + ".webp") as Texture2D
		_expect(face != null and face.get_size() == Vector2(FieldUI.CARD_ART_SIZE),
			"Missing baked card image for " + card.id)
		if placements.has(card.id):
			var tile := FieldUI.card_shell(card, data)
			var ranks := tile.find_child("CardRanks", true, false)
			_expect(ranks != null and ranks._filled == placements[card.id] and
				ranks.tooltip_text.contains("오른쪽이 전위"), "Incorrect card rank indicator for " + card.id)
			tile.free()
		if card.id == "irons":
			await _check_narrow_owner(card, data)
	# The raw 900-wide viewport is stricter than the scaled minimum desktop window.
	for dimensions in [Vector2i(900, 650), Vector2i(1100, 740), Vector2i(1316, 740)]:
		var viewport := SubViewport.new()
		viewport.size = dimensions
		root.add_child(viewport)
		var title := Startup.instantiate()
		viewport.add_child(title)
		await process_frame
		await process_frame
		var lantern := title.find_child("TitleLantern", true, false)
		var flame := lantern.find_child("LanternFlame", true, false) as AnimatedSprite2D
		_expect(flame != null and flame.is_playing() and flame.texture_filter == CanvasItem.TEXTURE_FILTER_NEAREST,
			"The 2D title plays a crisp flame at %s" % dimensions)
		_expect(lantern.find_children("*", "Node3D", true, false).is_empty(), "Title needs no 3D objects")
		for id in ["OpenRun", "OpenCodex", "OpenSettings"]:
			_check_button(title.find_child(id, true, false), dimensions.x, id)
		var corner := title.find_child("OpenQA", true, false) as Control
		_expect(Rect2(Vector2.ZERO, dimensions).encloses(corner.get_global_rect()), "QA corner button cut off at %s" % dimensions)
		title._show_menu("seed")
		title._toggle_qa(true)
		await process_frame
		await process_frame
		for id in ["StartRun", "RandomSeed", "SeedBack", "StartTraining", "CloseQA"]:
			_check_button(title.find_child(id, true, false), dimensions.x, id)
		var qa := title.find_child("QAPanel", true, false) as Control
		_expect(Rect2(Vector2.ZERO, dimensions).encloses(qa.get_global_rect()), "QA panel cut off at %s" % dimensions)

		title.view = "game"
		title.seed = "LAYOUT"
		title._render()
		await process_frame
		await process_frame
		var game: Control = title._display
		_check_button(game.find_child("BeginCombat", true, false), dimensions.x, "BeginCombat")
		for card in game.find_children("CardContent", "VBoxContainer", true, false):
			var tile := card.get_parent() as PanelContainer
			_expect(tile.size.x >= FieldUI.CARD_SIZE.x and tile.size.y >= FieldUI.CARD_SIZE.y,
				"Card under its minimum at %s" % dimensions)
			_expect(tile.get_global_rect().end.x <= dimensions.x, "Card cut off at %s" % dimensions)
			var art := card.get_node("CardArt") as Control
			var body := card.get_node("Details/CardBody") as Control
			var metadata := body.get_node("CardMetadata") as Control
			var timer := metadata.get_node("CooldownDial") as Control
			var owner := body.find_child("CardOwner", true, false) as Control
			var ranks := body.find_child("CardRanks", true, false) as Control
			_expect(art.get_global_rect().end.y <= body.get_global_rect().position.y and art.get_child_count() == 0,
				"The compact card keeps its artwork clear")
			_expect(metadata.get_global_rect().encloses(timer.get_global_rect()) and
				owner.get_global_rect().position.x >= ranks.get_global_rect().end.x and
				tile.get_global_rect().encloses(owner.get_global_rect()), "Card metadata fits below the art")

		game.find_child("OpenMinimap", true, false).pressed.emit()
		await process_frame
		await process_frame
		for room in game.find_children("Preview_*", "PanelContainer", true, false):
			_expect(room.size.x >= FieldUI.GLYPH_SIZE and room.get_global_rect().end.x <= dimensions.x,
				"Room symbol cut off at %s" % dimensions)
			_expect(not room.accessibility_name.is_empty(), "Room is missing its accessible label")
		viewport.free()
	_expect(FieldUI.card_columns(363, 4) == 2 and FieldUI.card_columns(361, 4) == 1,
		"Cards must wrap before falling below their minimum width")
	if not _failed:
		print("UI minimums, formation indicators, card wrapping and room labels passed")
	quit(1 if _failed else 0)


func _check_defeat_bounds(data: Dictionary) -> void:
	var portrait := ActorPortrait.new()
	portrait.size = Vector2(248, 183)
	portrait.setup(data.visuals.guard, data.wounds)
	var standing := portrait._visible_bounds(portrait._sprite)
	var idle_frame := portrait._sprite_rect()
	var idle_scale := idle_frame.size.x / portrait._sprite.get_width()
	portrait.show_pose("defeat")
	var fallen := portrait._visible_bounds(portrait._sprite)
	var fallen_frame := portrait._sprite_rect()
	var fallen_scale := fallen_frame.size.x / portrait._sprite.get_width()
	_expect(fallen.size.x * fallen_scale <= standing.size.y * idle_scale * 1.16,
		"Defeated guard stays proportional to their standing sprite")
	_expect(is_equal_approx(idle_frame.position.y + standing.end.y * idle_scale,
		fallen_frame.position.y + fallen.end.y * fallen_scale), "Defeated guard stays on the floor line")
	portrait.free()


func _check_narrow_owner(card: Dictionary, data: Dictionary) -> void:
	var viewport := SubViewport.new()
	viewport.size = Vector2i(int(FieldUI.CARD_SIZE.x), 280)
	root.add_child(viewport)
	var tile := FieldUI.card_shell(card, data)
	tile.theme = FieldUI.make_theme()
	viewport.add_child(tile)
	FieldUI.set_card_values(tile, card.name, 1, int(card.cooldown), false)
	await process_frame
	await process_frame
	var art := tile.find_child("CardArt", true, false) as Control
	var owner := art.find_child("CardOwner", true, false) as Control
	var timer := art.find_child("CooldownDial", true, false) as Control
	var ranks := art.find_child("CardRanks", true, false) as Control
	_expect(tile.size.x == FieldUI.CARD_SIZE.x and owner.accessibility_name == "개화한 수감자 전용" and
		art.get_global_rect().encloses(owner.get_global_rect()) and
		owner.get_global_rect().position.x >= timer.get_global_rect().end.x and
		owner.get_global_rect().end.y <= ranks.get_global_rect().position.y,
		"The longest owner label must fit on a minimum-width card")
	viewport.free()


func _check_button(button: Button, width: float, id: String) -> void:
	_expect(button.size.y >= FieldUI.ACTION_HEIGHT and button.get_global_rect().end.x <= width,
		"%s does not fit inside the %d-wide layout" % [id, width])


func _expect(result: bool, message: String) -> void:
	if not result:
		_failed = true
		push_error(message)
