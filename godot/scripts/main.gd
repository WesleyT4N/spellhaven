## Spellhaven's town on a Godot stage: the HD-2D slice (ground, modelled buildings and trees, standing sprites, the
## mage walking and dodging). Everything is built from data/town.json, which godot/tools/export.ts writes from the
## TypeScript game, so the map, the models and the rules are the web game's own.
##
## Units: one Godot unit is one 32-pixel tile. The stage is stretched as the web game's is (src/engine/diorama.ts):
## depth by 1 / sin(PITCH) and height by 1 / cos(PITCH), so in the middle of the screen one map pixel along the
## ground and one pixel of height each cover one game pixel.
extends Node3D

const S := 1.0 / 32.0
const PITCH := 36.0
const FOV := 32.0
const VIEW_H := 384.0

var data: Dictionary
var rules: MageRules
var camera: Camera3D
var mage_mesh: Node3D
var mage_mats: Array[ShaderMaterial] = []
var hud: Hud

var _sin := sin(deg_to_rad(PITCH))
var _cos := cos(deg_to_rad(PITCH))
var _prev := Vector2.ZERO
var _cur := Vector2.ZERO
var _dodge_held := false
var _tex_cache := {}
var _card_shader := preload("res://shaders/card.gdshader")
var _card_shadow_shader := preload("res://shaders/card_shadow.gdshader")
var _model_shader := preload("res://shaders/model.gdshader")


## A map point (pixels right, pixels down the map, pixels up) on the stage.
func P(x: float, y: float, h: float) -> Vector3:
	return Vector3(x * S, h * S / _cos, y * S / _sin)


func _ready() -> void:
	data = JSON.parse_string(FileAccess.get_file_as_string("res://data/town.json"))
	rules = MageRules.new(data)
	_cur = Vector2(rules.x, rules.y)
	_prev = _cur
	_build_environment()
	_build_ground()
	for p in data.props:
		if p.kind == "model":
			_build_model(p)
		else:
			_build_card(p)
	_build_mage()
	_build_camera()
	hud = Hud.new()
	add_child(hud)


func _tex(path: String) -> Texture2D:
	if not _tex_cache.has(path):
		_tex_cache[path] = load(path)
	return _tex_cache[path]


func _build_environment() -> void:
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color(0.72, 0.82, 0.86)
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color(0.8, 0.84, 0.96)
	env.ambient_light_energy = 0.5
	env.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	env.tonemap_exposure = 1.0
	env.glow_enabled = true
	env.glow_intensity = 0.5
	env.glow_bloom = 0.08
	env.glow_hdr_threshold = 1.2
	env.fog_enabled = true
	env.fog_mode = Environment.FOG_MODE_DEPTH
	env.fog_light_color = Color(0.74, 0.83, 0.88)
	env.fog_depth_begin = 34.0
	env.fog_depth_end = 80.0
	env.fog_density = 0.55
	env.adjustment_enabled = true
	env.adjustment_saturation = 1.0
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)

	# the sun of a mid-morning: from the north-west and high, so shadows fall east and toward the viewer
	var sun := DirectionalLight3D.new()
	var travel := Vector3(0.35 * S, -1.0 * S / _cos, 0.55 * S / _sin).normalized()
	sun.look_at_from_position(Vector3.ZERO, travel, Vector3.UP if absf(travel.y) < 0.99 else Vector3.FORWARD)
	sun.light_color = Color(1.0, 0.95, 0.84)
	sun.light_energy = 0.3
	sun.shadow_enabled = true
	sun.shadow_bias = 0.03
	sun.shadow_normal_bias = 0.6
	sun.shadow_blur = 1.5
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	sun.directional_shadow_max_distance = 40.0
	add_child(sun)


func _quad_mesh(st: SurfaceTool, a: Vector3, b: Vector3, c: Vector3, d: Vector3, ua: Vector2, ub: Vector2, uc: Vector2, ud: Vector2, col := Color.WHITE) -> void:
	# a top left, b top right, c bottom left, d bottom right
	var n := (b - a).cross(c - a)
	if n.length() < 1e-9:
		n = (d - c).cross(a - c) if (d - c).cross(a - c).length() > 1e-9 else Vector3.UP
	n = n.normalized()
	if n.z + n.y < 0:
		n = -n
	for v in [[a, ua], [b, ub], [c, uc], [c, uc], [b, ub], [d, ud]]:
		st.set_normal(n)
		st.set_color(col)
		st.set_uv(v[1])
		st.add_vertex(v[0])


func _build_ground() -> void:
	var w: float = data.w
	var h: float = data.h
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	_quad_mesh(st, P(0, 0, 0), P(w, 0, 0), P(0, h, 0), P(w, h, 0), Vector2(0, 0), Vector2(1, 0), Vector2(0, 1), Vector2(1, 1))
	var mi := MeshInstance3D.new()
	mi.mesh = st.commit()
	var m := ShaderMaterial.new()
	m.shader = preload("res://shaders/ground.gdshader")
	m.set_shader_parameter("tex", _tex(data.ground))
	mi.material_override = m
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)

	# plain grass beyond the map's edge, a touch lower so it never fights the map
	var far := 1600.0
	var st2 := SurfaceTool.new()
	st2.begin(Mesh.PRIMITIVE_TRIANGLES)
	_quad_mesh(st2, P(-far, -far, -0.5), P(w + far, -far, -0.5), P(-far, h + far, -0.5), P(w + far, h + far, -0.5), Vector2(0, 0), Vector2(1, 0), Vector2(0, 1), Vector2(1, 1))
	var mi2 := MeshInstance3D.new()
	mi2.mesh = st2.commit()
	var m2 := ShaderMaterial.new()
	m2.shader = preload("res://shaders/ground.gdshader")
	m2.set_shader_parameter("tex", _tex(data.grass))
	m2.set_shader_parameter("tiles", Vector2((w + far * 2) / 32.0, (h + far * 2) / 32.0))
	mi2.material_override = m2
	mi2.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi2)


## A model: its faces, grouped by the picture they wear, each corner [X right of the foot, Y back, H up].
func _build_model(p: Dictionary) -> void:
	var by_tex := {}
	for f in p.faces:
		if not by_tex.has(f.tex):
			var st := SurfaceTool.new()
			st.begin(Mesh.PRIMITIVE_TRIANGLES)
			by_tex[f.tex] = [st, f.size]
		var st: SurfaceTool = by_tex[f.tex][0]
		var size: Array = by_tex[f.tex][1]
		var pts := []
		var uvs := []
		for i in 4:
			var q: Array = f.p[i]
			pts.append(P(p.x + q[0], p.y - q[1], q[2]))
			uvs.append(Vector2(f.uv[i][0] / size[0], f.uv[i][1] / size[1]))
		var k: float = f.shade
		_quad_mesh(st, pts[0], pts[1], pts[2], pts[3], uvs[0], uvs[1], uvs[2], uvs[3], Color(k, k, k))
	var mesh := ArrayMesh.new()
	var mats := []
	for tex in by_tex:
		var st: SurfaceTool = by_tex[tex][0]
		st.commit(mesh)
		var m := ShaderMaterial.new()
		m.shader = _model_shader
		m.set_shader_parameter("tex", _tex(tex))
		mats.append(m)
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	for i in mats.size():
		mi.set_surface_override_material(i, mats[i])
	add_child(mi)


## A card mesh w by h pixels with its foot at (fx, fy): rows above the foot stand up, rows below lie on the ground.
func _card_mesh(w: float, h: float, fx: float, fy: float) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var k := fy / h
	_quad_mesh(st, P(-fx, 0, fy), P(w - fx, 0, fy), P(-fx, 0, 0), P(w - fx, 0, 0), Vector2(0, 0), Vector2(1, 0), Vector2(0, k), Vector2(1, k))
	if h > fy:
		var lie := 0.4
		_quad_mesh(st, P(-fx, 0, lie), P(w - fx, 0, lie), P(-fx, h - fy, lie), P(w - fx, h - fy, lie), Vector2(0, k), Vector2(1, k), Vector2(0, 1), Vector2(1, 1))
	return st.commit()


## A card as two meshes: the one seen, drawn after the ink, and an opaque one that only throws the shadow.
func _card(mesh: ArrayMesh, tex: Texture2D) -> Node3D:
	var root := Node3D.new()
	var mats: Array[ShaderMaterial] = []
	for shadow in [false, true]:
		var mi := MeshInstance3D.new()
		mi.mesh = mesh
		var m := ShaderMaterial.new()
		m.shader = _card_shadow_shader if shadow else _card_shader
		m.render_priority = 10
		m.set_shader_parameter("tex", tex)
		mi.material_override = m
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_SHADOWS_ONLY if shadow else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		root.add_child(mi)
		mats.append(m)
	root.set_meta("mats", mats)
	add_child(root)
	return root


func _build_card(p: Dictionary) -> void:
	var pad: float = p.pad
	var c := _card(_card_mesh(p.w + pad * 2, p.h + pad * 2, p.foot.x + pad, p.foot.y + pad), _tex(p.tex))
	c.position = P(p.x, p.y, 0)


func _build_mage() -> void:
	var md: Dictionary = data.mage
	var c: float = md.cell
	mage_mesh = _card(_card_mesh(c, c, md.foot.x, md.foot.y), _tex(md.idle.tex))
	mage_mats.assign(mage_mesh.get_meta("mats"))


func _build_camera() -> void:
	camera = Camera3D.new()
	camera.fov = FOV
	camera.keep_aspect = Camera3D.KEEP_HEIGHT
	camera.rotation_degrees = Vector3(-PITCH, 0, 0)
	var attrs := CameraAttributesPractical.new()
	attrs.dof_blur_far_enabled = true
	attrs.dof_blur_far_distance = 30.0
	attrs.dof_blur_far_transition = 14.0
	attrs.dof_blur_amount = 0.06
	camera.attributes = attrs
	add_child(camera)
	camera.make_current()

	var ink := MeshInstance3D.new()
	var quad := QuadMesh.new()
	quad.size = Vector2(2, 2)
	ink.mesh = quad
	ink.extra_cull_margin = 16384
	ink.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var m := ShaderMaterial.new()
	m.shader = preload("res://shaders/ink.gdshader")
	m.render_priority = -10
	ink.material_override = m
	ink.set_meta("mat", m)
	camera.add_child(ink)
	camera.set_meta("ink", m)


func _physics_process(_delta: float) -> void:
	var ix := Input.get_axis("ui_left", "ui_right")
	var iy := Input.get_axis("ui_up", "ui_down")
	if Input.is_physical_key_pressed(KEY_A): ix = -1
	if Input.is_physical_key_pressed(KEY_D): ix = 1
	if Input.is_physical_key_pressed(KEY_W): iy = -1
	if Input.is_physical_key_pressed(KEY_S): iy = 1
	var stick := hud.stick_dir()
	if stick != Vector2.ZERO:
		ix = stick.x
		iy = stick.y
	ix = signf(ix)
	iy = signf(iy)
	var held := Input.is_physical_key_pressed(KEY_SPACE) or Input.is_physical_key_pressed(KEY_SHIFT)
	var dodge := (held and not _dodge_held) or hud.take_dodge()
	_dodge_held = held
	if hud.auto_dash and rules.dodge_cd == 0:
		dodge = true
	_prev = _cur
	rules.step(ix, iy, dodge)
	_cur = Vector2(rules.x, rules.y)


func _process(_delta: float) -> void:
	var f := Engine.get_physics_interpolation_fraction()
	var at := _prev.lerp(_cur, f)
	mage_mesh.position = P(at.x, at.y, 0)
	_pose_mage()
	_place_camera(at)
	var ink: ShaderMaterial = camera.get_meta("ink")
	ink.set_shader_parameter("px", get_viewport().get_visible_rect().size.y / VIEW_H * _content_scale())


func _content_scale() -> float:
	# canvas_items stretch: the 3D view renders at the window's own size
	var win := get_window()
	return float(win.size.y) / get_viewport().get_visible_rect().size.y


## The frame of the clip for what he is doing, in the row for the way he faces (characterView.ts).
func _pose_mage() -> void:
	var md: Dictionary = data.mage
	var c: float = md.cell
	var d := rules.dir
	var sheet: Dictionary
	var u := 0.0
	var v := 0.0
	if rules.state == "idle":
		sheet = md.idle
		var col: int = md.idle.columns.find(d)
		var ic: float = md.idle.cell
		u = col * ic - (c - ic) / 2.0
		v = -(c - ic) / 2.0
	else:
		sheet = md.walk if rules.state == "walk" else md.dodge
		var frames: int = sheet.frames
		var fr := int(floor(rules.t / (60.0 / float(sheet.fps))))
		fr = fr % frames if rules.state == "walk" else mini(fr, frames - 1)
		u = fr * c
		v = md.rows.find(d) * c
	var tex := _tex(sheet.tex)
	var pad: float = sheet.pad
	var tw := float(tex.get_width())
	var th := float(tex.get_height())
	for m in mage_mats:
		m.set_shader_parameter("tex", tex)
		m.set_shader_parameter("region", Vector4((u + pad) / tw, (v + pad) / th, c / tw, c / th))


## Follow the mage as the web game's camera does: centred on him, held inside the map.
func _place_camera(at: Vector2) -> void:
	var view := get_viewport().get_visible_rect().size
	var vw := view.x / view.y * VIEW_H
	var w: float = data.w
	var h: float = data.h
	var cx := clampf(at.x - vw / 2.0, 0.0, w - vw)
	var cy := clampf(at.y - VIEW_H / 2.0, 0.0, h - VIEW_H)
	var tx := cx + vw / 2.0
	var tz := (cy + VIEW_H / 2.0) / _sin
	var dist := VIEW_H / 2.0 / tan(deg_to_rad(FOV / 2.0))
	camera.position = Vector3(tx * S, dist * _sin * S, (tz + dist * _cos) * S)
	camera.near = dist * 0.3 * S
	camera.far = dist * 4.5 * S
