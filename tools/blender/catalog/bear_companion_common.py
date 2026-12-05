"""Small authoring helpers shared by the bear builder, dance and source checks."""
import hashlib
import json
import math
from pathlib import Path
import struct

import bmesh
import bpy
from mathutils import Matrix, Quaternion, Vector
import numpy as np

from build_catalog_t01 import reset, select, setup_render, world_mesh


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def write_json(path, payload):
    Path(path).write_text(json.dumps(payload, indent=2) + '\n')


def material(name, hex_color, roughness=.82):
    channels = [int(hex_color[index:index + 2], 16) / 255 for index in (1, 3, 5)]
    linear = [value / 12.92 if value <= .04045 else ((value + .055) / 1.055) ** 2.4
              for value in channels]
    result = bpy.data.materials.new(name)
    result.use_nodes = True
    result.diffuse_color = (*linear, 1)
    shader = result.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*linear, 1)
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = 0
    return result


def ellipsoid(name, center, radii, mat, segments=32, rings=20):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, location=center)
    obj = bpy.context.object
    obj.name = name
    obj.scale = radii
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.transform(obj.matrix_world)
    obj.matrix_world = Matrix.Identity(4)
    obj.data.materials.append(mat)
    for polygon in obj.data.polygons:
        polygon.use_smooth = True
    return obj


def tube(name, points, radius, mat):
    curve = bpy.data.curves.new(name, 'CURVE')
    curve.dimensions = '3D'
    curve.bevel_depth = radius
    curve.bevel_resolution = 2
    spline = curve.splines.new('POLY')
    spline.points.add(len(points) - 1)
    for point, coordinate in zip(spline.points, points):
        point.co = (*coordinate, 1)
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    select(obj)
    bpy.ops.object.convert(target='MESH')
    obj = bpy.context.object
    obj.data.materials.append(mat)
    for polygon in obj.data.polygons:
        polygon.use_smooth = True
    return obj


def bind_rigid(obj, arm, bone_name):
    group = obj.vertex_groups.new(name=bone_name)
    group.add(list(range(len(obj.data.vertices))), 1, 'REPLACE')
    modifier = obj.modifiers.new('Bear shared-rig attachment', 'ARMATURE')
    modifier.object = arm
    modifier.use_deform_preserve_volume = False
    obj.parent = arm
    obj.matrix_world = Matrix.Identity(4)


def world_rotation(bone, axis, degrees):
    local_axis = bone.bone.matrix_local.to_3x3().inverted() @ Vector(axis)
    bone.rotation_mode = 'QUATERNION'
    bone.rotation_quaternion = Quaternion(local_axis.normalized(), math.radians(degrees))


def add_world_rotation(bone, axis, degrees):
    if abs(degrees) < 1e-6:
        return
    local_axis = bone.bone.matrix_local.to_3x3().inverted() @ Vector(axis)
    bone.rotation_mode = 'QUATERNION'
    bone.rotation_quaternion = Quaternion(local_axis.normalized(), math.radians(degrees)) @ bone.rotation_quaternion


def rotate_world(arm, bone_name, world_axis, degrees):
    """Rotate a pose bone around an exact world axis in current posed space."""
    if abs(degrees) < 1e-6:
        return
    pb = arm.pose.bones[bone_name]
    cur_rot = pb.matrix.to_3x3().normalized()
    local_axis = cur_rot.inverted() @ Vector(world_axis).normalized()
    pb.rotation_mode = 'QUATERNION'
    pb.rotation_quaternion = pb.rotation_quaternion @ Quaternion(local_axis, math.radians(degrees))
    bpy.context.view_layer.update()


def rotate_local(arm, bone_name, local_axis, degrees):
    """Rotate a pose bone around its own local bone axis in current posed space."""
    if abs(degrees) < 1e-6:
        return
    pb = arm.pose.bones[bone_name]
    pb.rotation_mode = 'QUATERNION'
    pb.rotation_quaternion = pb.rotation_quaternion @ Quaternion(Vector(local_axis).normalized(), math.radians(degrees))
    bpy.context.view_layer.update()


def relaxed_pose(arm, degrees):
    reset(arm)
    for side, sign in [('Left', 1), ('Right', -1)]:
        world_rotation(arm.pose.bones[f'{side}Arm'], (0, 1, 0), sign * degrees)
    bpy.context.view_layer.update()


def triangles(obj):
    evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = evaluated.to_mesh()
    count = sum(len(polygon.vertices) - 2 for polygon in mesh.polygons)
    evaluated.to_mesh_clear()
    return count


def _skin_role(bone_name):
    if any(part in bone_name for part in ('Arm', 'Hand', 'Shoulder')):
        return 'arm'
    if any(part in bone_name for part in ('Head', 'neck', 'head')):
        return 'head'
    if any(part in bone_name for part in ('Spine', 'Hips', 'Leg', 'Foot', 'Toe')):
        return 'torso-leg'
    return 'other'


def decimate_and_normalize_skin(mesh, arm, ratio=0.28, min_weight=1e-3, max_influences=4):
    """Weld split seam vertices, apply UV-delimited collapse decimation, and float32-normalize top-4 bone weights."""
    mesh.data.calc_loop_triangles()
    original_triangles = len(mesh.data.loop_triangles)
    original_vertices = len(mesh.data.vertices)

    # Weld coincident 3D seam vertices while keeping per-corner loop UVs intact on BMLoop.
    bm = bmesh.new()
    bm.from_mesh(mesh.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bm.to_mesh(mesh.data)
    bm.free()
    mesh.data.validate(clean_customdata=False)
    mesh.data.update()

    # Preserve eye-socket curvature in Head-local cm plus 1-ring mixed-role skinning seams
    # (arm <-> torso-leg underarm folds and arm <-> head collar seams) while keeping ears/paws/shoes smooth.
    preserve_group_name = '_bear_face_preserve'
    to_head = (
        (arm.matrix_world @ arm.data.bones['Head'].matrix_local).inverted() @ mesh.matrix_world
        if 'Head' in arm.data.bones
        else None
    )
    eye_preserve = set()
    crease_seed = set()
    for v in mesh.data.vertices:
        if to_head is not None:
            hp = to_head @ v.co
            if abs(hp.x) <= 24.0 and 30.0 <= hp.y <= 46.0 and hp.z >= 28.0:
                eye_preserve.add(v.index)
                continue
        elbow_w = (
            sum(
                g.weight
                for g in v.groups
                if g.weight > 1e-3
                and 'Arm' in mesh.vertex_groups[g.group].name
                and 'ForeArm' not in mesh.vertex_groups[g.group].name
                and 'Shoulder' not in mesh.vertex_groups[g.group].name
            ),
            sum(
                g.weight
                for g in v.groups
                if g.weight > 1e-3 and 'ForeArm' in mesh.vertex_groups[g.group].name
            ),
            sum(
                g.weight
                for g in v.groups
                if g.weight > 1e-3 and 'Hand' in mesh.vertex_groups[g.group].name
            ),
        )
        if (elbow_w[0] >= 0.20 and elbow_w[1] >= 0.20) or (elbow_w[1] >= 0.20 and elbow_w[2] >= 0.20):
            crease_seed.add(v.index)
            continue
        role_weights = {'arm': 0.0, 'head': 0.0, 'torso-leg': 0.0, 'other': 0.0}
        for g in v.groups:
            if g.weight > 1e-3:
                role_weights[_skin_role(mesh.vertex_groups[g.group].name)] += g.weight
        if role_weights['arm'] >= 0.25 and (role_weights['torso-leg'] >= 0.25 or role_weights['head'] >= 0.25):
            crease_seed.add(v.index)

    adjacency = {i: set() for i in range(len(mesh.data.vertices))}
    for poly in mesh.data.polygons:
        verts = list(poly.vertices)
        for vi in verts:
            adjacency[vi].update(verts)
    crease_expanded = set(crease_seed)
    for vi in list(crease_seed):
        crease_expanded.update(adjacency[vi])
    face_verts = sorted(eye_preserve | crease_expanded)

    if face_verts:
        vg_face = mesh.vertex_groups.new(name=preserve_group_name)
        vg_face.add(face_verts, 1.0, 'REPLACE')

    bpy.ops.object.select_all(action='DESELECT')
    mesh.select_set(True)
    bpy.context.view_layer.objects.active = mesh
    dec = mesh.modifiers.new(name='Bear_Decimate', type='DECIMATE')
    dec.decimate_type = 'COLLAPSE'
    dec.ratio = ratio
    dec.use_collapse_triangulate = True
    dec.delimit = {'UV'}
    if face_verts:
        dec.vertex_group = preserve_group_name
        dec.invert_vertex_group = True
    bpy.ops.object.modifier_move_to_index(modifier=dec.name, index=0)
    bpy.ops.object.modifier_apply(modifier=dec.name)
    if preserve_group_name in mesh.vertex_groups:
        mesh.vertex_groups.remove(mesh.vertex_groups[preserve_group_name])
    mesh.data.validate(clean_customdata=False)
    mesh.data.update()
    bpy.ops.outliner.orphans_purge(do_recursive=True)

    bone_names = {b.name for b in arm.data.bones}
    for vg in list(mesh.vertex_groups):
        if vg.name not in bone_names:
            mesh.vertex_groups.remove(vg)
    hem_stats = clean_tshirt_hem_weights(mesh, arm)
    fallback_group = next(vg.index for vg in mesh.vertex_groups if vg.name in bone_names)

    assignments = []
    max_weight_sum_error = 0.0
    for v in mesh.data.vertices:
        raw = [
            (g.group, float(g.weight))
            for g in v.groups
            if mesh.vertex_groups[g.group].name in bone_names and g.weight >= min_weight
        ]
        if not raw:
            raw = [
                (g.group, float(g.weight))
                for g in v.groups
                if mesh.vertex_groups[g.group].name in bone_names and g.weight > 0.0
            ]
        if not raw:
            raw = [(fallback_group, 1.0)]
        raw.sort(key=lambda item: (-item[1], item[0]))
        top = raw[:max_influences]
        total = math.fsum(w for _, w in top)
        f32 = [struct.unpack('f', struct.pack('f', w / total))[0] for _, w in top]
        f32[0] = struct.unpack('f', struct.pack('f', 1.0 - math.fsum(f32[1:])))[0]
        err = abs(math.fsum(f32) - 1.0)
        if err > max_weight_sum_error:
            max_weight_sum_error = err
        assignments.append((v.index, [(top[i][0], f32[i]) for i in range(len(top))]))

    all_indices = list(range(len(mesh.data.vertices)))
    for vg in mesh.vertex_groups:
        vg.remove(all_indices)
    for v_idx, pairs in assignments:
        for g_idx, w in pairs:
            mesh.vertex_groups[g_idx].add([v_idx], w, 'REPLACE')
    mesh.data.update()
    mesh.data.calc_loop_triangles()

    return {
        'ratio': ratio,
        'original_vertices': original_vertices,
        'original_triangles': original_triangles,
        'decimated_vertices': len(mesh.data.vertices),
        'decimated_triangles': len(mesh.data.loop_triangles),
        'max_weight_sum_error': max_weight_sum_error,
        'hem_weight_cleanup': hem_stats,
    }


def clean_tshirt_hem_weights(mesh, arm):
    """Transfer stray leg weights off the entire blue t-shirt hem onto Hips (80%) / Spine02 (20%)
    and smoothly blend the upper pants waistband beneath the hem onto Hips so jump/march never tear."""
    if not mesh.data.materials or not mesh.data.uv_layers.active:
        return {'transferred_vertices': 0, 'blended_waist_vertices': 0}
    mat = mesh.data.materials[0]
    tex_imgs = [node.image for node in mat.node_tree.nodes if node.type == 'TEX_IMAGE' and node.image]
    img_color = next(
        (im for im in tex_imgs if 'normal' not in im.name.lower() and 'metallic' not in im.name.lower()),
        None,
    )
    if img_color is None:
        return {'transferred_vertices': 0, 'blended_waist_vertices': 0}

    hips_vg = mesh.vertex_groups.get('Hips') or mesh.vertex_groups.new(name='Hips')
    spine_name = 'Spine02' if 'Spine02' in arm.data.bones else 'Spine'
    spine_vg = mesh.vertex_groups.get(spine_name) or mesh.vertex_groups.new(name=spine_name)
    leg_names = {'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg'}
    vg_by_idx = {vg.index: vg.name for vg in mesh.vertex_groups}

    vert_uv = {}
    uv_data = mesh.data.uv_layers.active.data
    for loop in mesh.data.loops:
        vert_uv.setdefault(loop.vertex_index, uv_data[loop.index].uv)

    w, h = img_color.size
    pixels = np.array(img_color.pixels[:], dtype=np.float32).reshape((h, w, 4))
    transferred = 0
    blended_waist = 0
    for v in mesh.data.vertices:
        wp = mesh.matrix_world @ v.co
        # Stay strictly below armpit/sleeves (z<=0.88) and above sneakers (z>=0.63).
        if not (0.63 <= wp.z <= 0.88 and abs(wp.x) <= 0.45):
            continue
        uv = vert_uv.get(v.index)
        if uv is None:
            continue
        ix = min(w - 1, max(0, int((uv.x % 1.0) * w)))
        iy = min(h - 1, max(0, int((uv.y % 1.0) * h)))
        rgb = pixels[iy, ix, :3]
        leg_entries = [
            (vg_by_idx.get(g.group), g.weight)
            for g in v.groups
            if vg_by_idx.get(g.group) in leg_names and g.weight > 0.0
        ]
        leg_total = sum(wt for _, wt in leg_entries)
        if leg_total <= 1e-6:
            continue

        is_shirt_blue = (rgb[2] > rgb[0] + 0.12 and rgb[2] > 0.42 and wp.z >= 0.68)
        if is_shirt_blue:
            for lname, _ in leg_entries:
                vg = mesh.vertex_groups.get(lname)
                if vg is not None:
                    try:
                        vg.remove([v.index])
                    except RuntimeError:
                        pass
            hips_vg.add([v.index], leg_total * 0.80, 'ADD')
            spine_vg.add([v.index], leg_total * 0.20, 'ADD')
            transferred += 1
        elif wp.z <= 0.76:
            # Smoothly bridge the upper pants waistband tucked directly beneath the shirt hem onto Hips
            # so flexing thighs in jump/march never shear or poke through the lower hem.
            t = max(0.0, min(1.0, (wp.z - 0.63) / 0.11))
            blend = (0.5 - 0.5 * math.cos(math.pi * t)) * 0.85
            if blend > 1e-3:
                for lname, wt in leg_entries:
                    vg = mesh.vertex_groups.get(lname)
                    if vg is not None:
                        vg.add([v.index], wt * (1.0 - blend), 'REPLACE')
                hips_vg.add([v.index], leg_total * blend, 'ADD')
                blended_waist += 1
    mesh.data.update()
    return {'transferred_vertices': transferred, 'blended_waist_vertices': blended_waist}


def _rasterize_uv_coverage(mesh, width, height):
    """Return boolean (H, W) mask of texels covered by target mesh's active UV triangles."""
    mesh.data.calc_loop_triangles()
    uv_layer = mesh.data.uv_layers.active.data
    covered = np.zeros((height, width), dtype=bool)
    for tri in mesh.data.loop_triangles:
        uvs = [uv_layer[li].uv for li in tri.loops]
        pxs = [u.x * width for u in uvs]
        pys = [u.y * height for u in uvs]
        x0 = max(0, int(math.floor(min(pxs))) - 1)
        x1 = min(width - 1, int(math.ceil(max(pxs))) + 1)
        y0 = max(0, int(math.floor(min(pys))) - 1)
        y1 = min(height - 1, int(math.ceil(max(pys))) + 1)
        denom = (pys[1] - pys[2]) * (pxs[0] - pxs[2]) + (pxs[2] - pxs[1]) * (pys[0] - pys[2])
        if x1 < x0 or y1 < y0 or abs(denom) < 1e-8:
            continue
        gy, gx = np.mgrid[y0 : y1 + 1, x0 : x1 + 1]
        w0 = ((pys[1] - pys[2]) * (gx + 0.5 - pxs[2]) + (pxs[2] - pxs[1]) * (gy + 0.5 - pys[2])) / denom
        w1 = ((pys[2] - pys[0]) * (gx + 0.5 - pxs[2]) + (pxs[0] - pxs[2]) * (gy + 0.5 - pys[2])) / denom
        w2 = 1.0 - w0 - w1
        covered[y0 : y1 + 1, x0 : x1 + 1] |= (w0 >= -0.02) & (w1 >= -0.02) & (w2 >= -0.02)
    return covered


def _inpaint_unhit_texels(img, covered_mask=None, fallback_rgb=(0.5, 0.5, 1.0), pad_passes=18):
    """Fill unhit texels inside UV triangles and pad edge colors outward across background voids."""
    w, h = img.size
    arr = np.array(img.pixels[:], dtype=np.float32).reshape((h, w, 4))
    rgb = arr[:, :, :3].copy()
    valid = (arr[:, :, 3] >= 0.5) & (rgb.max(axis=2) > 1e-3 if covered_mask is not None else np.ones((h, w), dtype=bool))
    if covered_mask is not None:
        # Restrict initial seeds strictly to covered texels (non-black if albedo/MR) so exterior blacks never seed.
        seed_ok = covered_mask & (arr[:, :, 3] >= 0.5)
        if fallback_rgb == (0.55, 0.37, 0.22):
            seed_ok &= rgb.max(axis=2) > 0.02
        elif fallback_rgb == (0.5, 0.5, 1.0):
            seed_ok &= rgb[:, :, 2] >= 0.6
        valid = seed_ok if seed_ok.any() else covered_mask.copy()
    if not valid.all():
        for _ in range(pad_passes):
            missing = ~valid
            if not missing.any():
                break
            acc = np.zeros_like(rgb)
            cnt = np.zeros((h, w, 1), dtype=np.float32)
            for dy, dx in [(-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)]:
                ys_dst = slice(max(0, dy), h + min(0, dy))
                ys_src = slice(max(0, -dy), h - max(0, dy))
                xs_dst = slice(max(0, dx), w + min(0, dx))
                xs_src = slice(max(0, -dx), w - max(0, dx))
                v_nb = valid[ys_src, xs_src].astype(np.float32)[..., None]
                acc[ys_dst, xs_dst] += rgb[ys_src, xs_src] * v_nb
                cnt[ys_dst, xs_dst] += v_nb
            fill = missing & (cnt[:, :, 0] > 0)
            if not fill.any():
                break
            rgb[fill] = acc[fill] / cnt[fill]
            valid[fill] = True
        still_missing = ~valid
        if still_missing.any():
            rgb[still_missing] = np.array(fallback_rgb, dtype=np.float32)
        arr[:, :, :3] = rgb
    arr[:, :, 3] = 1.0
    img.pixels.foreach_set(np.clip(arr, 0.0, 1.0).astype(np.float32).ravel())
    img.update()
    img.pack()


def reunwrap_and_bake_from_source(target_mesh, source_mesh, angle_limit_deg=66.0, island_margin=0.012):
    """Smart-project a clean UV layout on target_mesh and Cycles-bake albedo, normal, and MR maps from source_mesh."""
    if not source_mesh.data.materials:
        raise ValueError('source_mesh has no material to bake from')
    src_mat = source_mesh.data.materials[0]
    src_imgs = [n.image for n in src_mat.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image]
    src_color_img = next(
        im for im in src_imgs if 'normal' not in im.name.lower() and 'metallic' not in im.name.lower()
    )
    src_norm_img = next(im for im in src_imgs if 'normal' in im.name.lower())
    src_mr_img = next(im for im in src_imgs if 'metallic' in im.name.lower())

    for obj in (target_mesh, source_mesh):
        obj.hide_viewport = False
        obj.hide_render = False

    bpy.ops.object.select_all(action='DESELECT')
    target_mesh.select_set(True)
    bpy.context.view_layer.objects.active = target_mesh
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(angle_limit_deg), island_margin=island_margin)
    bpy.ops.object.mode_set(mode='OBJECT')

    # Rename source images briefly so new baked images take canonical names.
    for old_im in (src_color_img, src_norm_img, src_mr_img):
        old_im.name = f'__src_{old_im.name}'

    baked_color = bpy.data.images.new('texture_0', width=2048, height=2048, alpha=True)
    baked_color.colorspace_settings.name = 'sRGB'
    baked_norm = bpy.data.images.new('normal', width=512, height=512, alpha=True)
    baked_norm.colorspace_settings.name = 'Non-Color'
    baked_mr = bpy.data.images.new('texture_0_metallic_roughness', width=512, height=512, alpha=True)
    baked_mr.colorspace_settings.name = 'Non-Color'

    # Bake into an isolated unconnected material so Cycles never warns of circular dependencies.
    tmp_mat = bpy.data.materials.new('Bear_Tmp_Bake')
    tmp_mat.use_nodes = True
    tmp_tex = tmp_mat.node_tree.nodes.new('ShaderNodeTexImage')
    tmp_mat.node_tree.nodes.active = tmp_tex
    target_mesh.data.materials.clear()
    target_mesh.data.materials.append(tmp_mat)

    scene = bpy.context.scene
    prev_engine = scene.render.engine
    prev_samples = scene.cycles.samples
    prev_denoise = scene.cycles.use_denoising
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.use_denoising = False
    scene.render.bake.use_selected_to_active = True
    # Armature scale is 0.01 (mesh coordinates in cm), so 0.5..1.5 equals 5..15 mm in world space.
    scene.render.bake.cage_extrusion = 0.5
    scene.render.bake.max_ray_distance = 1.5
    scene.render.bake.margin_type = 'ADJACENT_FACES'
    scene.render.bake.use_clear = True

    snodes = src_mat.node_tree.nodes
    slinks = src_mat.node_tree.links
    sout = next(n for n in snodes if n.type == 'OUTPUT_MATERIAL')
    sbsdf = next(n for n in snodes if n.type == 'BSDF_PRINCIPLED')
    emit = snodes.new('ShaderNodeEmission')
    src_col_node = next(n for n in snodes if n.type == 'TEX_IMAGE' and n.image == src_color_img)
    src_mr_node = next(n for n in snodes if n.type == 'TEX_IMAGE' and n.image == src_mr_img)

    cov_2048 = _rasterize_uv_coverage(target_mesh, 2048, 2048)
    cov_512 = _rasterize_uv_coverage(target_mesh, 512, 512)

    try:
        bpy.ops.object.select_all(action='DESELECT')
        source_mesh.select_set(True)
        target_mesh.select_set(True)
        bpy.context.view_layer.objects.active = target_mesh

        # 1. Albedo (unlit sRGB emit transfer -> crisp exact colors; margin <= island_margin prevents cross-island bleed)
        scene.cycles.samples = 1
        tmp_tex.image = baked_color
        slinks.new(src_col_node.outputs['Color'], emit.inputs['Color'])
        slinks.new(emit.outputs['Emission'], sout.inputs['Surface'])
        scene.render.bake.margin = 4
        bpy.ops.object.bake(type='EMIT')
        _inpaint_unhit_texels(baked_color, covered_mask=cov_2048, fallback_rgb=(0.55, 0.37, 0.22), pad_passes=18)

        # 2. Metallic / Roughness packed RGB (G=Roughness, B=Metallic)
        scene.cycles.samples = 1
        tmp_tex.image = baked_mr
        slinks.new(src_mr_node.outputs['Color'], emit.inputs['Color'])
        scene.render.bake.margin = 2
        bpy.ops.object.bake(type='EMIT')
        _inpaint_unhit_texels(baked_mr, covered_mask=cov_512, fallback_rgb=(0.0, 0.78, 0.0), pad_passes=10)

        # 3. Tangent-space Normal map re-baked into new UV tangent frame
        scene.cycles.samples = 2
        tmp_tex.image = baked_norm
        slinks.new(sbsdf.outputs['BSDF'], sout.inputs['Surface'])
        scene.render.bake.margin = 2
        bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT')
        _inpaint_unhit_texels(baked_norm, covered_mask=cov_512, fallback_rgb=(0.5, 0.5, 1.0), pad_passes=10)
    finally:
        scene.render.engine = prev_engine
        scene.cycles.samples = prev_samples
        scene.cycles.use_denoising = prev_denoise

    bake_mat = bpy.data.materials.new('Bear_Baked_Mat')
    bake_mat.use_nodes = True
    bnodes = bake_mat.node_tree.nodes
    blinks = bake_mat.node_tree.links
    bnodes.clear()
    b_out = bnodes.new('ShaderNodeOutputMaterial')
    b_bsdf = bnodes.new('ShaderNodeBsdfPrincipled')
    blinks.new(b_bsdf.outputs['BSDF'], b_out.inputs['Surface'])

    t_col = bnodes.new('ShaderNodeTexImage')
    t_col.image = baked_color
    t_mr = bnodes.new('ShaderNodeTexImage')
    t_mr.image = baked_mr
    sep = bnodes.new('ShaderNodeSeparateColor')
    t_norm = bnodes.new('ShaderNodeTexImage')
    t_norm.image = baked_norm
    nmap = bnodes.new('ShaderNodeNormalMap')

    blinks.new(t_col.outputs['Color'], b_bsdf.inputs['Base Color'])
    blinks.new(t_mr.outputs['Color'], sep.inputs['Color'])
    blinks.new(sep.outputs['Green'], b_bsdf.inputs['Roughness'])
    blinks.new(sep.outputs['Blue'], b_bsdf.inputs['Metallic'])
    blinks.new(t_norm.outputs['Color'], nmap.inputs['Color'])
    blinks.new(nmap.outputs['Normal'], b_bsdf.inputs['Normal'])

    target_mesh.data.materials.clear()
    target_mesh.data.materials.append(bake_mat)
    bpy.data.materials.remove(tmp_mat, do_unlink=True)

    return {
        'uv_islands_margin': island_margin,
        'baked_images': [baked_color.name, baked_norm.name, baked_mr.name],
    }


def add_jaw_open_shape_key(mesh, arm):
    """Add a smooth lower-jaw/chin opening shape key ('jaw_open') in Head-local cm space."""
    if mesh.data.shape_keys is None or 'Basis' not in mesh.data.shape_keys.key_blocks:
        mesh.shape_key_add(name='Basis', from_mix=False)
    key_blocks = mesh.data.shape_keys.key_blocks
    if 'jaw_open' in key_blocks:
        mesh.shape_key_remove(key_blocks['jaw_open'])
    basis = key_blocks['Basis']
    jaw_open = mesh.shape_key_add(name='jaw_open', from_mix=False)
    jaw_open.value = 0.0
    jaw_open.slider_min = 0.0
    jaw_open.slider_max = 1.0

    head_bone = arm.data.bones['Head']
    head_mtx = arm.matrix_world @ head_bone.matrix_local
    head_inv = head_mtx.inverted()
    to_head_cm = head_inv @ mesh.matrix_world
    to_mesh = to_head_cm.inverted()

    head_vg = mesh.vertex_groups.get('Head')
    neck_vg = mesh.vertex_groups.get('neck')
    head_idx = head_vg.index if head_vg is not None else -1
    neck_idx = neck_vg.index if neck_vg is not None else -1

    pivot = Vector((0.0, 22.0, 18.0))

    def _cos_ramp(t):
        clamped = max(0.0, min(1.0, t))
        return 0.5 - 0.5 * math.cos(math.pi * clamped)

    affected_vertices = 0
    max_chin_drop_cm = 0.0
    for i, v in enumerate(mesh.data.vertices):
        head_neck_w = sum(g.weight for g in v.groups if g.group in (head_idx, neck_idx))
        if head_neck_w <= 0.05:
            jaw_open.data[i].co = basis.data[i].co.copy()
            continue

        p = to_head_cm @ basis.data[i].co
        mouth_y = 15.8 + 0.032 * (p.x * p.x)
        upper_y = mouth_y + 1.4
        lower_y = mouth_y - 3.6
        if p.y >= upper_y or p.y <= -2.0:
            smooth_y = 0.0
        elif p.y >= lower_y:
            smooth_y = _cos_ramp((upper_y - p.y) / (upper_y - lower_y))
        elif p.y >= 11.5:
            smooth_y = 1.0
        else:
            smooth_y = _cos_ramp((p.y + 2.0) / 13.5)

        smooth_z = _cos_ramp((p.z - 16.0) / (36.0 - 16.0))
        smooth_x = 1.0 - _cos_ramp((abs(p.x) - 6.0) / (28.0 - 6.0))
        smooth_hw = _cos_ramp((head_neck_w - 0.05) / 0.70)
        w = smooth_y * smooth_z * smooth_x * smooth_hw
        if w < 1e-4:
            jaw_open.data[i].co = basis.data[i].co.copy()
            continue

        rot = Quaternion((1.0, 0.0, 0.0), math.radians(11.0 * w))
        displaced = pivot + (rot @ (p - pivot))

        recess_top = mouth_y + 1.5
        recess_bot = 9.5
        if abs(p.x) < 10.5 and recess_bot < p.y < recess_top and p.z > 50.0:
            # Flat-bottomed pocket across |x|<5.5 so cheeks never clip the sides of Prop_Mouth_O
            rx = 1.0 if abs(p.x) <= 5.2 else _cos_ramp(1.0 - (abs(p.x) - 5.2) / 5.3)
            ry = 0.5 - 0.5 * math.cos(2.0 * math.pi * (p.y - recess_bot) / (recess_top - recess_bot))
            rz = _cos_ramp((p.z - 50.0) / 5.0)
            displaced.z -= 3.2 * (rx * ry * rz)

        jaw_open.data[i].co = to_mesh @ displaced
        affected_vertices += 1
        max_chin_drop_cm = max(max_chin_drop_cm, p.y - displaced.y)

    jaw_open.value = 0.0
    mesh.data.update()
    return {
        'affected_vertices': affected_vertices,
        'max_chin_drop_cm': round(max_chin_drop_cm, 3),
    }


def add_fist_shape_keys(mesh, arm):
    """Author sparse `fist_left` and `fist_right` shape keys curling the paw fingers & thumb
    around a local-Z grip tunnel for march flagpole and wiggle maracas."""
    if not mesh.data.shape_keys:
        mesh.shape_key_add(name='Basis', from_mix=False)
    basis = mesh.data.shape_keys.key_blocks['Basis']

    def _cos_ramp(t):
        clamped = max(0.0, min(1.0, t))
        return 0.5 - 0.5 * math.cos(math.pi * clamped)

    stats = {}
    for side, key_name, palm_dir in [('Left', 'fist_left', 1.0), ('Right', 'fist_right', -1.0)]:
        bone_name = f'{side}Hand'
        hand_vg = mesh.vertex_groups.get(bone_name)
        bone = arm.data.bones.get(bone_name)
        if hand_vg is None or bone is None:
            stats[key_name] = {'affected_vertices': 0, 'max_curl_cm': 0.0}
            continue
        hand_idx = hand_vg.index
        to_hand = bone.matrix_local.inverted()
        to_mesh = bone.matrix_local

        existing = mesh.data.shape_keys.key_blocks.get(key_name)
        if existing is not None:
            mesh.shape_key_remove(existing)
        fist_key = mesh.shape_key_add(name=key_name, from_mix=False)

        # Curl sign around +local Z so +local Y fingers roll inward toward palm_dir * local X
        curl_sign = -palm_dir
        affected = 0
        max_disp = 0.0
        for i, v in enumerate(mesh.data.vertices):
            hw = sum(g.weight for g in v.groups if g.group == hand_idx)
            if hw <= 0.15:
                fist_key.data[i].co = basis.data[i].co.copy()
                continue
            smooth_hw = _cos_ramp((hw - 0.15) / 0.55)
            p = to_hand @ basis.data[i].co
            displaced = p.copy()

            # 1. Four-finger smooth chained MCP + PIP knuckle curl around the local-Z grip tunnel
            if p.y > 9.5 and p.z < 11.5:
                finger_mask = (1.0 - _cos_ramp((p.z - 5.5) / 6.0)) * smooth_hw
                w1 = _cos_ramp((p.y - 9.5) / 8.5) * finger_mask
                mcp_pivot = Vector((palm_dir * 5.0, 12.0, p.z))
                rot1 = Quaternion((0.0, 0.0, 1.0), math.radians(curl_sign * 74.0 * w1))
                if w1 > 1e-4:
                    displaced = mcp_pivot + (rot1 @ (displaced - mcp_pivot))
                w2 = _cos_ramp((p.y - 16.5) / 10.5) * finger_mask
                if w2 > 1e-4:
                    pip_rest = Vector((palm_dir * 4.5, 17.5, p.z))
                    pip_pivot = mcp_pivot + (rot1 @ (pip_rest - mcp_pivot))
                    rot2 = Quaternion((0.0, 0.0, 1.0), math.radians(curl_sign * 34.0 * w2))
                    displaced = pip_pivot + (rot2 @ (displaced - pip_pivot))

            # 2. Gentle thumb wrap over the front/side of the curled index finger (no web fold)
            if p.z > 6.5 and p.y > 4.0:
                thumb_mask = _cos_ramp((p.z - 6.5) / 5.5) * _cos_ramp((p.y - 4.0) / 6.0) * smooth_hw
                if thumb_mask > 1e-4:
                    thumb_pivot = Vector((palm_dir * 4.0, 10.5, 6.5))
                    rot_ty = Quaternion((0.0, 1.0, 0.0), math.radians(palm_dir * 32.0 * thumb_mask))
                    rot_tx = Quaternion((1.0, 0.0, 0.0), math.radians(-14.0 * thumb_mask))
                    displaced = thumb_pivot + (rot_tx @ (rot_ty @ (displaced - thumb_pivot)))

            disp_len = (displaced - p).length
            if disp_len < 0.08:
                fist_key.data[i].co = basis.data[i].co.copy()
            else:
                fist_key.data[i].co = to_mesh @ displaced
                affected += 1
                max_disp = max(max_disp, disp_len)

        fist_key.value = 0.0
        stats[key_name] = {'affected_vertices': affected, 'max_curl_cm': round(max_disp, 3)}

    mesh.data.update()
    return stats


def export_model(path, arm, meshes, animation=False, animation_mode='ACTIVE_ACTIONS', force_sampling=True):
    """Explicit skinned roots, UVs and active/all actions; no cameras or old gaits."""
    # glTF export_apply=False deliberately preserves skinning, but ignores MASK.
    # Bake only the masks on a disposable body copy, with the armature disabled.
    temporary = []
    selected_meshes = []
    for source in meshes:
        if not any(mod.type == 'MASK' for mod in source.modifiers):
            selected_meshes.append(source)
            continue
        clone = source.copy()
        clone.data = source.data.copy()
        bpy.context.collection.objects.link(clone)
        clone.name = source.name + '_export'
        bpy.context.view_layer.objects.active = clone
        armatures = [mod for mod in clone.modifiers if mod.type == 'ARMATURE']
        for mod in armatures:
            mod.show_viewport = False
        for mod in list(clone.modifiers):
            if mod.type == 'MASK':
                bpy.ops.object.modifier_apply(modifier=mod.name)
        for mod in armatures:
            mod.show_viewport = True
        selected_meshes.append(clone)
        temporary.append(clone)
    bpy.ops.object.select_all(action='DESELECT')
    records = []
    for obj in [arm, *selected_meshes]:
        obj.select_set(True)
        if obj.type == 'MESH':
            records.append((obj, obj.parent, obj.matrix_world.copy()))
            obj.parent = None
            obj.matrix_world = records[-1][2]
    bpy.context.view_layer.objects.active = arm
    try:
        bpy.ops.export_scene.gltf(
            filepath=str(path), export_format='GLB', use_selection=True,
            export_apply=False, export_texcoords=True, export_image_format='AUTO',
            export_animations=animation, export_animation_mode=animation_mode,
            export_force_sampling=force_sampling, export_frame_range=(animation_mode != 'ACTIONS'), export_frame_step=1,
            export_nla_strips=False, export_bake_animation=False,
            export_nla_strips_merged_animation_name='celebrate',
            export_optimize_animation_size=False, export_def_bones=False,
            export_morph=True, export_morph_normal=False, export_morph_tangent=False,
        )
    finally:
        for obj, parent, matrix in records:
            obj.parent = parent
            obj.matrix_world = matrix
        for obj in temporary:
            bpy.data.objects.remove(obj, do_unlink=True)


def render_reviews(output_dir, center_z=1.07, views=None, still=True, samples=8):
    output_dir = Path(output_dir)
    camera = setup_render()
    scene = bpy.context.scene
    scene.cycles.samples = samples
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    camera.data.ortho_scale = 2.50
    target = Vector((0, 0, center_z))
    paths = {}
    for label, offset in views or [
        ('front', (0, -5, .10)), ('side', (-5, 0, .10)),
        ('back', (0, 5, .10)), ('three-quarter', (-2.2, -5, .15)),
    ]:
        camera.location = target + Vector(offset)
        camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler()
        path = output_dir / f'{label}-review.png'
        scene.render.filepath = str(path.resolve())
        bpy.ops.render.render(write_still=True)
        paths[label] = str(path)
    if still:
        # Match AvatarModel's 2.7 m normalization and the product camera exactly.
        points = [point for obj in bpy.data.objects if obj.type == 'MESH' for point in world_mesh(obj)[0]]
        minimum_z, maximum_z = min(point.z for point in points), max(point.z for point in points)
        scale = 2.7 / (maximum_z - minimum_z)
        center_x = (min(point.x for point in points) + max(point.x for point in points)) / 2
        center_y = (min(point.y for point in points) + max(point.y for point in points)) / 2
        target = Vector((center_x, center_y, minimum_z + 1.25 / scale))
        camera.data.type = 'PERSP'
        camera.data.sensor_fit = 'VERTICAL'
        camera.data.lens = camera.data.sensor_height / (2 * math.tan(math.radians(17)))
        camera.location = Vector((center_x, center_y - 5.2 / scale, minimum_z + 1.35 / scale))
        camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler()
        scene.render.resolution_x = 320
        scene.render.resolution_y = 368
        path = output_dir / 'bear-still.png'
        scene.render.filepath = str(path.resolve())
        bpy.ops.render.render(write_still=True)
        paths['still'] = str(path)
    return paths
