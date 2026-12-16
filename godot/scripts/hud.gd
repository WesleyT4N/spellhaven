## The screen over the stage: the walk stick (a touch that starts on the left half), the dodge button, the frame
## timer and an Auto dash switch for testing. Positions are in game pixels (384 tall), as in src/scenes/touch.ts.
class_name Hud
extends CanvasLayer

const DEAD := 6.0
const DODGE_R := 20.0

var auto_dash := false

var _ui: Control
var _label: Label
var _stick_id := -1
var _stick_from := Vector2.ZERO
var _stick_at := Vector2.ZERO
var _dodge_queued := false
var _dodge_lit := 0.0
var _touched := false
var _frames: Array[float] = []
var _worst := 0.0
var _last_us := 0


func _ready() -> void:
	_ui = Control.new()
	_ui.set_anchors_preset(Control.PRESET_FULL_RECT)
	_ui.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_ui.draw.connect(_draw_ui)
	add_child(_ui)
	_label = Label.new()
	_label.position = Vector2(6, 4)
	_label.add_theme_font_size_override("font_size", 10)
	_label.add_theme_color_override("font_color", Color(1, 1, 0.9))
	_label.add_theme_color_override("font_outline_color", Color(0.1, 0.08, 0.15))
	_label.add_theme_constant_override("outline_size", 3)
	add_child(_label)
	_last_us = Time.get_ticks_usec()


func _size() -> Vector2:
	return _ui.get_viewport_rect().size


func _dodge_at() -> Vector2:
	# where touch.ts puts the dodge button: on the outer arc round the cast button, at 187 degrees
	var s := _size()
	var c := Vector2(s.x - 54, s.y - 56)
	return c + Vector2(cos(deg_to_rad(187.0)), sin(deg_to_rad(187.0))) * 123.0


func _auto_rect() -> Rect2:
	return Rect2(_size().x - 86, 6, 80, 18)


func _input(e: InputEvent) -> void:
	if e is InputEventScreenTouch:
		_touched = true
		var at: Vector2 = _ui.get_global_transform_with_canvas().affine_inverse() * e.position
		if e.pressed:
			if _auto_rect().has_point(at):
				auto_dash = not auto_dash
			elif at.x < _size().x / 2.0 and _stick_id < 0:
				_stick_id = e.index
				_stick_from = at
				_stick_at = at
			elif at.distance_to(_dodge_at()) < DODGE_R + 10.0:
				_dodge_queued = true
				_dodge_lit = 0.12
		elif e.index == _stick_id:
			_stick_id = -1
	elif e is InputEventScreenDrag and e.index == _stick_id:
		_stick_at = _ui.get_global_transform_with_canvas().affine_inverse() * e.position
	elif e is InputEventKey and e.pressed and not e.echo and e.physical_keycode == KEY_T:
		auto_dash = not auto_dash


## The stick's direction, each axis -1, 0 or 1 (eight ways, as the web game's stick).
func stick_dir() -> Vector2:
	if _stick_id < 0:
		return Vector2.ZERO
	var d := _stick_at - _stick_from
	if d.length() < DEAD:
		return Vector2.ZERO
	var a := snappedf(d.angle(), PI / 4.0)
	return Vector2(roundf(cos(a)), roundf(sin(a)))


func take_dodge() -> bool:
	var q := _dodge_queued
	_dodge_queued = false
	return q


func _process(delta: float) -> void:
	var now := Time.get_ticks_usec()
	var gap := (now - _last_us) / 1000.0
	_last_us = now
	_frames.append(gap)
	_worst = maxf(_worst, gap)
	var total := 0.0
	for f in _frames:
		total += f
	if total >= 1000.0:
		var avg := total / _frames.size()
		_label.text = "Godot %s  %d fps  %.1f ms  gap %.0f  %s" % [RenderingServer.get_current_rendering_method(), roundi(1000.0 / avg), avg, _worst, "AUTO DASH" if auto_dash else ""]
		_frames.clear()
		_worst = 0.0
	_dodge_lit = maxf(0.0, _dodge_lit - delta)
	_ui.queue_redraw()


func _draw_ui() -> void:
	var r := _auto_rect()
	_ui.draw_rect(r, Color(0.12, 0.1, 0.2, 0.55))
	_ui.draw_string(ThemeDB.fallback_font, r.position + Vector2(6, 13), "Auto dash " + ("on" if auto_dash else "off"), HORIZONTAL_ALIGNMENT_LEFT, -1, 10)
	if not _touched:
		return
	var b := _dodge_at()
	_ui.draw_circle(b, DODGE_R, Color(0.95, 0.9, 0.75, 0.75 if _dodge_lit > 0 else 0.45))
	_ui.draw_arc(b, DODGE_R, 0, TAU, 32, Color(0.2, 0.15, 0.3, 0.8), 2.0)
	_ui.draw_string(ThemeDB.fallback_font, b + Vector2(-14, 4), "Dash", HORIZONTAL_ALIGNMENT_LEFT, -1, 10, Color(0.2, 0.15, 0.3))
	if _stick_id >= 0:
		_ui.draw_circle(_stick_from, 26.0, Color(1, 1, 1, 0.18))
		var d := (_stick_at - _stick_from).limit_length(26.0)
		_ui.draw_circle(_stick_from + d, 11.0, Color(1, 1, 1, 0.5))
