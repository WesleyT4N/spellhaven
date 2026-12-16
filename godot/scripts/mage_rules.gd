## The mage's walking and dodge step, ported from src/game/mage.ts (walk easing, the dodge's speed curve and rest)
## and src/game/area.ts (what he can stand on). Pure rules on plain numbers, stepped 60 times a second.
class_name MageRules
extends RefCounted

const STEP_HZ := 60.0
const MOVE_PIECE := 2.0
const HEAD_ROOM := 24.0
const FEET_W := 7.0
const FEET_D := 4.0

const DIRS := ["south", "south-east", "east", "north-east", "north", "north-west", "west", "south-west"]

var walk_speed: float
var accel_steps: float
var stop_steps: float
var dodge_steps: int
var dodge_speed: float
var dodge_rest: int

var x := 0.0
var y := 0.0
var vx := 0.0
var vy := 0.0
var dir := "south"
var state := "idle"
var t := 0
var dodge_cd := 0

var _w: float
var _h: float
var _cols: int
var _corners: Array
var _solids: Array


func _init(data: Dictionary) -> void:
	var r: Dictionary = data.mage.rules
	walk_speed = r.walkSpeed
	accel_steps = r.accelSteps
	stop_steps = r.stopSteps
	dodge_steps = int(r.dodgeSteps)
	dodge_speed = r.dodgeSpeed
	dodge_rest = int(r.dodgeRest)
	_w = data.w
	_h = data.h
	_cols = int(data.cols)
	_corners = data.corners
	_solids = data.solids
	x = data.start.x
	y = data.start.y


## The facing for a walk direction (screen axes: +x east, +y south), or "" for none.
static func dir_of(ix: float, iy: float) -> String:
	if ix == 0 and iy == 0:
		return ""
	var ns := "south" if iy > 0 else ("north" if iy < 0 else "")
	var ew := "east" if ix > 0 else ("west" if ix < 0 else "")
	if ns != "" and ew != "":
		return ns + "-" + ew
	return ns + ew


static func vec_of(d: String) -> Vector2:
	var v := Vector2((1 if d.contains("east") else (-1 if d.contains("west") else 0)), (1 if d.contains("south") else (-1 if d.contains("north") else 0)))
	return v.normalized()


func _water(px: float, py: float) -> bool:
	var cx := int(round(px / 32.0))
	var cy := int(round(py / 32.0))
	return _corners[cy * (_cols + 1) + cx] == "water"


func can_stand(px: float, py: float) -> bool:
	if px < FEET_W or py < HEAD_ROOM or px > _w - FEET_W or py > _h - FEET_D:
		return false
	if _water(px, py):
		return false
	for s in _solids:
		if absf(px - s.x) < s.halfW + FEET_W and py + FEET_D > s.y - s.up and py - FEET_D < s.y + s.down:
			return false
	return true


func _move() -> void:
	if vx == 0 and vy == 0:
		return
	var n := int(ceil(maxf(absf(vx), absf(vy)) / MOVE_PIECE))
	var hit_x := false
	var hit_y := false
	for i in n:
		var dx := 0.0 if hit_x else vx / n
		var dy := 0.0 if hit_y else vy / n
		if dx != 0 and can_stand(x + dx, y):
			x += dx
		elif dx != 0:
			hit_x = true
		if dy != 0 and can_stand(x, y + dy):
			y += dy
		elif dy != 0:
			hit_y = true
	if hit_x:
		vx = 0
	if hit_y:
		vy = 0


func _steer(ix: float, iy: float, top: float) -> void:
	var d := dir_of(ix, iy)
	var tx := 0.0
	var ty := 0.0
	if d != "":
		dir = d
		var v := vec_of(d)
		tx = v.x * top / STEP_HZ
		ty = v.y * top / STEP_HZ
	var most := walk_speed / STEP_HZ / (accel_steps if d != "" else stop_steps)
	var dx := tx - vx
	var dy := ty - vy
	var gap := sqrt(dx * dx + dy * dy)
	if gap <= most:
		vx = tx
		vy = ty
	else:
		vx += dx / gap * most
		vy += dy / gap * most
	_move()


func _dodge_step() -> void:
	var v := vec_of(dir)
	var speed := (dodge_speed + (walk_speed - dodge_speed) * t / float(dodge_steps - 1)) / STEP_HZ
	vx = v.x * speed
	vy = v.y * speed
	_move()


## One step. `ix`, `iy` are -1, 0 or 1; `dodge` is true on the step the button went down. Returns true when he dodged.
func step(ix: float, iy: float, dodge: bool) -> bool:
	t += 1
	if dodge_cd > 0:
		dodge_cd -= 1
	if state == "dodge":
		if t < dodge_steps:
			_dodge_step()
			return false
		state = "idle"
		t = 0
	elif dodge and dodge_cd == 0:
		var d := dir_of(ix, iy)
		if d != "":
			dir = d
		state = "dodge"
		t = 0
		dodge_cd = dodge_steps + dodge_rest
		_dodge_step()
		return true
	var s := "walk" if (ix != 0 or iy != 0) else "idle"
	if s != state:
		state = s
		t = 0
	_steer(ix, iy, walk_speed)
	return false
