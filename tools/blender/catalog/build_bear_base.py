"""Build and cache the static baked/decimated/morph-keyed bear base scene (`base-baked.blend`)."""
import argparse
import hashlib
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bear_companion_common import (
    add_fist_shape_keys,
    add_jaw_open_shape_key,
    decimate_and_normalize_skin,
    digest,
    reunwrap_and_bake_from_source,
    write_json,
)


def _feather_box_weight(val, inner_lo, inner_hi, outer_lo, outer_hi):
    if val <= outer_lo or val >= outer_hi:
        return 0.0
    if inner_lo <= val <= inner_hi:
        return 1.0
    if val < inner_lo:
        u = (val - outer_lo) / (inner_lo - outer_lo)
        return 0.5 - 0.5 * math.cos(math.pi * u)
    u = (outer_hi - val) / (outer_hi - inner_hi)
    return 0.5 - 0.5 * math.cos(math.pi * u)


def _replace_packed_image(mat, old_img, new_arr):
    w, h = old_img.size
    orig_name = old_img.name
    cs = old_img.colorspace_settings.name
    nodes = [
        node for node in mat.node_tree.nodes if node.type == 'TEX_IMAGE' and node.image == old_img
    ]
    new_img = bpy.data.images.new(name=f'{orig_name}_tmp', width=w, height=h, alpha=True)
    new_img.colorspace_settings.name = cs
    new_img.pixels.foreach_set(np.clip(new_arr, 0.0, 1.0).astype(np.float32).ravel())
    new_img.update()
    new_img.pack()
    for node in nodes:
        node.image = new_img
    bpy.data.images.remove(old_img)
    new_img.name = orig_name
    return new_img


def _rasterize_forehead_masks(mesh, arm, w, h, brow_min_y=43.8, clean_min_y=42.2):
    to_head = (arm.matrix_world @ arm.data.bones['Head'].matrix_local).inverted() @ mesh.matrix_world
    mesh.data.calc_loop_triangles()
    uv_layer = mesh.data.uv_layers.active.data
    brow_zone = np.zeros((h, w), dtype=bool)
    clean_forehead = np.zeros((h, w), dtype=bool)
    for tri in mesh.data.loop_triangles:
        pts = [to_head @ mesh.data.vertices[mesh.data.loops[li].vertex_index].co for li in tri.loops]
        if (
            max(p.z for p in pts) < 23.5
            or max(p.y for p in pts) < min(brow_min_y, clean_min_y) - 0.5
            or min(p.y for p in pts) > 64.5
            or min(abs(p.x) for p in pts) > 35.0
        ):
            continue
        uvs = [uv_layer[li].uv for li in tri.loops]
        u0, v0 = uvs[0].x, uvs[0].y
        pxs = [(uv.x - round(uv.x - u0)) * w for uv in uvs]
        pys = [(uv.y - round(uv.y - v0)) * h for uv in uvs]
        x0 = max(0, int(math.floor(min(pxs))) - 1)
        x1 = min(w - 1, int(math.ceil(max(pxs))) + 1)
        y0 = max(0, int(math.floor(min(pys))) - 1)
        y1 = min(h - 1, int(math.ceil(max(pys))) + 1)
        denom = (pys[1] - pys[2]) * (pxs[0] - pxs[2]) + (pxs[2] - pxs[1]) * (pys[0] - pys[2])
        if x1 < x0 or y1 < y0 or abs(denom) < 1e-6:
            continue
        gy, gx = np.mgrid[y0 : y1 + 1, x0 : x1 + 1]
        w0 = ((pys[1] - pys[2]) * (gx + 0.5 - pxs[2]) + (pxs[2] - pxs[1]) * (gy + 0.5 - pys[2])) / denom
        w1 = ((pys[2] - pys[0]) * (gx + 0.5 - pxs[2]) + (pxs[0] - pxs[2]) * (gy + 0.5 - pys[2])) / denom
        w2 = 1.0 - w0 - w1
        inside = (w0 >= -0.08) & (w1 >= -0.08) & (w2 >= -0.08)
        hx = w0 * pts[0].x + w1 * pts[1].x + w2 * pts[2].x
        hy = w0 * pts[0].y + w1 * pts[1].y + w2 * pts[2].y
        hz = w0 * pts[0].z + w1 * pts[1].z + w2 * pts[2].z
        brow_zone[y0 : y1 + 1, x0 : x1 + 1] |= (
            inside & (np.abs(hx) >= 7.8) & (np.abs(hx) <= 32.0) & (hy >= brow_min_y) & (hy <= 61.5) & (hz >= 24.0)
        )
        clean_forehead[y0 : y1 + 1, x0 : x1 + 1] |= (
            inside & (np.abs(hx) >= 4.5) & (np.abs(hx) <= 34.5) & (hy >= clean_min_y) & (hy <= 64.0) & (hz >= 23.0)
        )
    return brow_zone, clean_forehead


def _inpaint_forehead_region(
    mat, img_color, img_norm, img_mr, mask, clean_forehead, med_rgb, smooth_passes=55, norm_dilate=5
):
    w, h = img_color.size
    carr = np.array(img_color.pixels[:], dtype=np.float32).reshape((h, w, 4))
    out_rgb = carr[:, :, :3].copy()
    out_rgb[mask] = med_rgb
    for _ in range(smooth_passes):
        nb_sum = np.zeros_like(out_rgb)
        nb_cnt = np.zeros((h, w, 1), dtype=np.float32)
        for dy, dx in [(-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)]:
            ys_dst = slice(max(0, dy), h + min(0, dy))
            ys_src = slice(max(0, -dy), h - max(0, dy))
            xs_dst = slice(max(0, dx), w + min(0, dx))
            xs_src = slice(max(0, -dx), w - max(0, dx))
            w_n = clean_forehead[ys_src, xs_src].astype(np.float32)[..., None]
            nb_sum[ys_dst, xs_dst] += out_rgb[ys_src, xs_src] * w_n
            nb_cnt[ys_dst, xs_dst] += w_n
        upd = mask & (nb_cnt[:, :, 0] > 0)
        out_rgb[upd] = nb_sum[upd] / nb_cnt[upd]
    carr[:, :, :3] = out_rgb
    _replace_packed_image(mat, img_color, carr)

    norm_mask = mask.copy()
    for _ in range(norm_dilate):
        dil = norm_mask.copy()
        dil[1:, :] |= norm_mask[:-1, :]
        dil[:-1, :] |= norm_mask[1:, :]
        dil[:, 1:] |= norm_mask[:, :-1]
        dil[:, :-1] |= norm_mask[:, 1:]
        norm_mask = dil & clean_forehead

    if img_norm is not None:
        nw, nh = img_norm.size
        narr = np.array(img_norm.pixels[:], dtype=np.float32).reshape((nh, nw, 4))
        n_weight = np.where(norm_mask, 1.0, 0.0).astype(np.float32)
        if (nw, nh) != (w, h):
            # Downsample via max-block when normal map is smaller than albedo (e.g. 512 vs 2048)
            by = max(1, h // nh)
            bx = max(1, w // nw)
            if h >= nh and w >= nw and (h % nh == 0) and (w % nw == 0):
                n_weight = n_weight.reshape((nh, by, nw, bx)).max(axis=(1, 3))
            else:
                sy = max(1, nh // h)
                sx = max(1, nw // w)
                n_weight = np.repeat(np.repeat(n_weight, sy, axis=0), sx, axis=1)[:nh, :nw]
        inner = n_weight.copy()
        for _ in range(min(4, max(1, norm_dilate))):
            er = inner.copy()
            er[1:, :] = np.minimum(er[1:, :], inner[:-1, :])
            er[:-1, :] = np.minimum(er[:-1, :], inner[1:, :])
            er[:, 1:] = np.minimum(er[:, 1:], inner[:, :-1])
            er[:, :-1] = np.minimum(er[:, :-1], inner[:, 1:])
            inner = er
        feather = np.clip(0.5 * n_weight + 0.5 * inner, 0.0, 1.0)[..., None]
        narr[:, :, :3] = (1.0 - feather) * narr[:, :, :3] + feather * np.array([0.5, 0.5, 1.0], dtype=np.float32)
        _replace_packed_image(mat, img_norm, narr)

    if img_mr is not None:
        mr_w, mr_h = img_mr.size
        marr = np.array(img_mr.pixels[:], dtype=np.float32).reshape((mr_h, mr_w, 4))
        sy = max(1, mr_h // h)
        sx = max(1, mr_w // w)
        mr_mask = np.repeat(np.repeat(norm_mask, sy, axis=0), sx, axis=1)[:mr_h, :mr_w]
        mr_clean = np.repeat(np.repeat(clean_forehead & (~norm_mask), sy, axis=0), sx, axis=1)[:mr_h, :mr_w]
        if mr_clean.any() and mr_mask.any():
            marr[mr_mask, :3] = np.median(marr[mr_clean, :3], axis=0)
            _replace_packed_image(mat, img_mr, marr)


def clean_sculpted_eyebrows(mesh, arm):
    """Flatten Meshy's sculpted eyebrow ridges with a per-side quadric surface and inpaint texture maps."""
    to_head = (arm.matrix_world @ arm.data.bones['Head'].matrix_local).inverted() @ mesh.matrix_world
    from_head = to_head.inverted()

    vert_stats = {}
    for side_name, sign in [('left', 1.0), ('right', -1.0)]:
        fit_pts = []
        for v in mesh.data.vertices:
            p = to_head @ v.co
            ax = sign * p.x
            if p.z > 23.0 and 4.5 <= ax <= 34.0 and 41.8 <= p.y <= 64.5:
                in_bump = (8.8 <= ax <= 30.2) and (44.0 <= p.y <= 59.2)
                if not in_bump:
                    fit_pts.append((p.x, p.y, p.z))
        arr_p = np.asarray(fit_pts, dtype=np.float64)
        design_m = np.column_stack([
            np.ones(len(arr_p)),
            arr_p[:, 0],
            arr_p[:, 1],
            arr_p[:, 0] ** 2,
            arr_p[:, 0] * arr_p[:, 1],
            arr_p[:, 1] ** 2,
        ])
        coef, *_ = np.linalg.lstsq(design_m, arr_p[:, 2], rcond=None)
        max_delta = 0.0
        moved = 0
        for v in mesh.data.vertices:
            p = to_head @ v.co
            ax = sign * p.x
            if p.z > 24.5 and 7.8 <= ax <= 31.5 and 43.0 <= p.y <= 60.2:
                wx = _feather_box_weight(ax, 9.8, 28.8, 7.8, 31.5)
                wy = _feather_box_weight(p.y, 44.8, 58.2, 43.0, 60.2)
                w = wx * wy
                if w > 0.0:
                    z_fit = float(
                        coef[0]
                        + coef[1] * p.x
                        + coef[2] * p.y
                        + coef[3] * p.x * p.x
                        + coef[4] * p.x * p.y
                        + coef[5] * p.y * p.y
                    )
                    new_z = (1.0 - w) * p.z + w * z_fit
                    max_delta = max(max_delta, abs(p.z - new_z))
                    v.co = from_head @ Vector((p.x, p.y, new_z))
                    moved += 1
        vert_stats[side_name] = {'fit_pts': len(fit_pts), 'moved': moved, 'max_delta_cm': round(max_delta, 3)}
    mesh.data.update()

    mat = mesh.data.materials[0]
    tex_imgs = [node.image for node in mat.node_tree.nodes if node.type == 'TEX_IMAGE' and node.image]
    img_color = next(
        im for im in tex_imgs if 'normal' not in im.name.lower() and 'metallic' not in im.name.lower()
    )
    img_norm = next(im for im in tex_imgs if 'normal' in im.name.lower())
    img_mr = next(im for im in tex_imgs if 'metallic' in im.name.lower())

    w, h = img_color.size
    carr = np.array(img_color.pixels[:], dtype=np.float32).reshape((h, w, 4))
    brow_zone, clean_forehead = _rasterize_forehead_masks(mesh, arm, w, h)
    lum = 0.2126 * carr[:, :, 0] + 0.7152 * carr[:, :, 1] + 0.0722 * carr[:, :, 2]
    blue_spill = clean_forehead & (carr[:, :, 2] > carr[:, :, 0] + 0.02)
    dark_speck = clean_forehead & (lum < 0.46)
    mask = (brow_zone & (lum < 0.545)) | blue_spill | dark_speck
    for _ in range(16):
        dil = mask.copy()
        dil[1:, :] |= mask[:-1, :]
        dil[:-1, :] |= mask[1:, :]
        dil[:, 1:] |= mask[:, :-1]
        dil[:, :-1] |= mask[:, 1:]
        mask = dil & clean_forehead

    valid_ref = clean_forehead & (~mask) & (lum >= 0.46)
    if not valid_ref.any():
        valid_ref = clean_forehead & (~mask)
    med_rgb = np.median(carr[valid_ref, :3], axis=0)
    _inpaint_forehead_region(mat, img_color, img_norm, img_mr, mask, clean_forehead, med_rgb, smooth_passes=55, norm_dilate=5)
    return {'vertices': vert_stats, 'cleaned_texels': int(mask.sum())}


def clean_baked_forehead(mesh, arm):
    """Eliminate any residual post-bake ray/seam outlier texels on forehead albedo and normal maps."""
    mat = mesh.data.materials[0]
    tex_imgs = [node.image for node in mat.node_tree.nodes if node.type == 'TEX_IMAGE' and node.image]
    img_color = next(
        im for im in tex_imgs if 'normal' not in im.name.lower() and 'metallic' not in im.name.lower()
    )
    img_norm = next(im for im in tex_imgs if 'normal' in im.name.lower())
    w, h = img_color.size
    carr = np.array(img_color.pixels[:], dtype=np.float32).reshape((h, w, 4))
    _, clean_forehead = _rasterize_forehead_masks(mesh, arm, w, h, brow_min_y=45.0, clean_min_y=44.5)
    lum = 0.2126 * carr[:, :, 0] + 0.7152 * carr[:, :, 1] + 0.0722 * carr[:, :, 2]
    blue_ratio_high = carr[:, :, 2] > carr[:, :, 0] * 0.36
    mask = clean_forehead & ((lum < 0.47) | blue_ratio_high | (carr[:, :, 0] < 0.72) | (carr[:, :, 1] < 0.43))
    cleaned_color = 0
    if int(mask.sum()) > 0:
        for _ in range(3):
            dil = mask.copy()
            dil[1:, :] |= mask[:-1, :]
            dil[:-1, :] |= mask[1:, :]
            dil[:, 1:] |= mask[:, :-1]
            dil[:, :-1] |= mask[:, 1:]
            mask = dil & clean_forehead
        valid_ref = clean_forehead & (~mask)
        med_rgb = np.median(carr[valid_ref, :3], axis=0)
        _inpaint_forehead_region(mat, img_color, img_norm, None, mask, clean_forehead, med_rgb, smooth_passes=30, norm_dilate=3)
        cleaned_color = int(mask.sum())
        img_norm = next(
            node.image for node in mat.node_tree.nodes
            if node.type == 'TEX_IMAGE' and node.image and 'normal' in node.image.name.lower()
        )

    # Also flatten any tangent-space normal pinholes across the entire clean forehead
    nw, nh = img_norm.size
    _, norm_forehead = _rasterize_forehead_masks(mesh, arm, nw, nh, brow_min_y=45.5, clean_min_y=45.0)
    narr = np.array(img_norm.pixels[:], dtype=np.float32).reshape((nh, nw, 4))
    norm_bad = norm_forehead & (
        (narr[:, :, 2] < 0.90)
        | (np.abs(narr[:, :, 0] - 0.5) > 0.16)
        | (np.abs(narr[:, :, 1] - 0.5) > 0.16)
    )
    cleaned_norm = int(norm_bad.sum())
    if cleaned_norm > 0:
        nmask = norm_bad.copy()
        for _ in range(2):
            dil = nmask.copy()
            dil[1:, :] |= nmask[:-1, :]
            dil[:-1, :] |= nmask[1:, :]
            dil[:, 1:] |= nmask[:, :-1]
            dil[:, :-1] |= nmask[:, 1:]
            nmask = dil & norm_forehead
        narr[nmask, :3] = np.array([0.5, 0.5, 1.0], dtype=np.float32)
        _replace_packed_image(mat, img_norm, narr)
    return cleaned_color + cleaned_norm


def reset_pose(arm):
    arm.animation_data.action = None
    for bone in arm.pose.bones:
        bone.matrix_basis = Matrix.Identity(4)
        bone.rotation_mode = 'QUATERNION'
    bpy.context.view_layer.update()


def compute_base_bake_key(source_glb_sha256, common_py_sha256, base_builder_sha256, decimate_ratio):
    """Canonical SHA-256 cache key matching `computeBaseBakeKey` in `tools/avatar/bearBuildCache.mjs`."""
    canonical_json = json.dumps(
        {
            'baseBuilderSha256': str(base_builder_sha256),
            'commonPySha256': str(common_py_sha256),
            'decimateRatio': f'{float(decimate_ratio):.4f}',
            'sourceGlbSha256': str(source_glb_sha256),
        },
        sort_keys=True,
        separators=(',', ':'),
    )
    return hashlib.sha256(canonical_json.encode('utf-8')).hexdigest()


def build_bear_base_scene(glb_path, design):
    """Import rigged GLB and perform static eyebrow cleanup, decimation, baking, and morph keys."""
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    bpy.ops.import_scene.gltf(filepath=str(Path(glb_path).resolve()))
    bpy.context.preferences.filepaths.save_version = 0
    armatures = [obj for obj in bpy.data.objects if obj.type == 'ARMATURE']
    if len(armatures) != 1:
        raise ValueError('Expected one fitted armature')
    arm = armatures[0]
    meshes = [
        obj for obj in bpy.data.objects
        if obj.type == 'MESH' and any(mod.type == 'ARMATURE' and mod.object == arm for mod in obj.modifiers)
    ]
    if len(meshes) != 1:
        raise ValueError('Expected the fixed-outfit skinned bear surface')
    mesh = meshes[0]
    mesh.name = 'Bear_fixed_outfit'
    for bone in arm.pose.bones:
        bone.custom_shape = None
    for obj in list(bpy.data.objects):
        if obj not in [arm, mesh] and obj.type == 'MESH':
            bpy.data.objects.remove(obj, do_unlink=True)
    arm.animation_data_clear()
    arm.animation_data_create()
    for action in list(bpy.data.actions):
        bpy.data.actions.remove(action, do_unlink=True)
    reset_pose(arm)
    brow_clean_stats = clean_sculpted_eyebrows(mesh, arm)
    bake_src = mesh.copy()
    bake_src.data = mesh.data.copy()
    bake_src.name = 'Bear_bake_source'
    bpy.context.collection.objects.link(bake_src)
    decimate_ratio = float(design.get('decimateRatio', 0.28))
    decimate_stats = decimate_and_normalize_skin(mesh, arm, ratio=decimate_ratio)
    bake_stats = reunwrap_and_bake_from_source(mesh, bake_src)
    baked_forehead_cleaned_texels = clean_baked_forehead(mesh, arm)
    bake_stats['baked_forehead_cleaned_texels'] = baked_forehead_cleaned_texels
    jaw_open_stats = add_jaw_open_shape_key(mesh, arm)
    fist_keys_stats = add_fist_shape_keys(mesh, arm)
    bpy.data.objects.remove(bake_src, do_unlink=True)
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    return arm, mesh, {
        'brow_cleanup': brow_clean_stats,
        'decimation': decimate_stats,
        'bake': bake_stats,
        'jaw_open': jaw_open_stats,
        'fist_keys': fist_keys_stats,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--glb', required=True, type=Path)
    parser.add_argument('--design', required=True, type=Path)
    parser.add_argument('--output-dir', required=True, type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])

    args.output_dir.mkdir(parents=True, exist_ok=True)
    design = json.loads(args.design.read_text())
    decimate_ratio = float(design.get('decimateRatio', 0.28))

    arm, mesh, stats = build_bear_base_scene(args.glb, design)

    blend = args.output_dir / 'base-baked.blend'
    bpy.ops.wm.save_as_mainfile(filepath=str(blend.resolve()))

    script_path = Path(__file__).resolve()
    common_py_path = script_path.parent / 'bear_companion_common.py'
    source_glb_sha256 = digest(args.glb)
    common_py_sha256 = digest(common_py_path)
    base_builder_sha256 = digest(script_path)
    cache_key = compute_base_bake_key(
        source_glb_sha256=source_glb_sha256,
        common_py_sha256=common_py_sha256,
        base_builder_sha256=base_builder_sha256,
        decimate_ratio=decimate_ratio,
    )

    report = {
        'cache_key': cache_key,
        'input_glb': str(args.glb),
        'input_sha256': source_glb_sha256,
        'common_py_sha256': common_py_sha256,
        'base_builder_sha256': base_builder_sha256,
        'design_sha256': digest(args.design),
        'decimate_ratio': decimate_ratio,
        'blend': str(blend),
        'blend_sha256': digest(blend),
        'bone_names': sorted(b.name for b in arm.data.bones),
        'mesh_names': [mesh.name],
        'brow_cleanup': stats['brow_cleanup'],
        'decimation': stats['decimation'],
        'bake': stats['bake'],
        'jaw_open': stats['jaw_open'],
        'fist_keys': stats['fist_keys'],
        'blender_version': bpy.app.version_string,
    }
    report_path = args.output_dir / 'base-baked-report.json'
    write_json(report_path, report)
    print(json.dumps({'blend': str(blend), 'report': str(report_path), 'cache_key': cache_key}))


if __name__ == '__main__':
    main()
