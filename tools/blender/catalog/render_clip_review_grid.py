"""Render fast 3-panel <=320px peak review grids (front, three-quarter, clip-aware close-up)."""
import argparse
import json
from pathlib import Path
import sys
import tempfile
import time

import bpy
from mathutils import Vector
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bear_accessories import create_studio_accessories, set_active_studio_accessory
from bear_companion_common import digest, material, write_json
from bear_review_regions import (
    CLOSEUP_REGION_PRESETS,
    DEFAULT_REVIEW_WIDTH,
    FULL_BODY_PANELS,
    panel_dimensions,
    select_closeup_region,
)
from build_catalog_t01 import setup_render

DEFAULT_MOTION_DESIGN = (
    Path(__file__).resolve().parents[3]
    / 'assets/avatar/catalog-a/companions/bear-v2/motion-design.json'
)


def _load_design_clips(design_path: Path | None) -> dict[str, dict]:
    if design_path is not None:
        if not design_path.exists():
            raise FileNotFoundError(f'Motion design file not found: {design_path}')
        payload = json.loads(design_path.read_text())
        return payload.get('clips', {})
    if DEFAULT_MOTION_DESIGN.exists():
        payload = json.loads(DEFAULT_MOTION_DESIGN.read_text())
        return payload.get('clips', {})
    return {}


def _resolve_clip_frames(clip_name: str, action, design_clips: dict[str, dict]) -> tuple[int, int]:
    meta = design_clips.get(clip_name, {})
    end_frame = int(meta['frames']) if 'frames' in meta else max(1, round(action.frame_range[1]))
    peak_frame = int(meta['peakFrame']) if 'peakFrame' in meta else round(end_frame / 2)
    return peak_frame, end_frame


def _setup_review_studio(samples: int, panel_w: int, panel_h: int):
    camera = setup_render()
    scene = bpy.context.scene
    scene.cycles.samples = samples
    scene.render.film_transparent = False
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.resolution_x = panel_w
    scene.render.resolution_y = panel_h
    scene.render.resolution_percentage = 100
    if scene.world.node_tree is None:
        scene.world.use_nodes = True
    bg_node = scene.world.node_tree.nodes.get('Background')
    if bg_node is not None:
        bg_node.inputs['Color'].default_value = (0.83, 0.79, 0.72, 1.0)
        bg_node.inputs['Strength'].default_value = 0.75
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0.0, 0.0, -0.001))
    bpy.context.object.data.materials.append(material('Review floor', '#EFE8DB', 0.9))
    camera.data.type = 'ORTHO'
    camera.data.sensor_fit = 'AUTO'
    return camera


def _closeup_target_x(arm, closeup_region: str) -> float:
    if closeup_region != 'hands':
        return 0.0
    left_pb = arm.pose.bones.get('LeftHand')
    right_pb = arm.pose.bones.get('RightHand')
    if left_pb is None or right_pb is None:
        return 0.0
    left = arm.matrix_world @ left_pb.head
    right = arm.matrix_world @ right_pb.head
    if abs(right.z - left.z) >= 0.15:
        active = right if right.z > left.z else left
        return max(-0.55, min(0.55, float(active.x) * 0.75))
    return max(-0.35, min(0.35, float(left.x + right.x) * 0.5))


def _render_panel_rgba(
    scene,
    camera,
    preset: dict,
    tmp_path: Path,
    panel_w: int,
    panel_h: int,
    *,
    sensor_fit: str = 'AUTO',
    target_x: float = 0.0,
) -> np.ndarray:
    target = Vector((target_x, 0.0, float(preset['target_z'])))
    camera.data.sensor_fit = sensor_fit
    camera.data.ortho_scale = float(preset['ortho_scale'])
    camera.location = target + Vector(preset['camera_offset'])
    camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = str(tmp_path.resolve())
    bpy.ops.render.render(write_still=True)

    loaded = bpy.data.images.load(str(tmp_path.resolve()), check_existing=False)
    try:
        buf = np.empty(panel_w * panel_h * 4, dtype=np.float32)
        loaded.pixels.foreach_get(buf)
        return buf.reshape((panel_h, panel_w, 4))
    finally:
        bpy.data.images.remove(loaded)


def _save_stitched_png(panels: list[np.ndarray], out_path: Path) -> tuple[int, int]:
    stitched = np.concatenate(panels, axis=1)
    height, width, _ = stitched.shape
    image = bpy.data.images.new(f'grid_{out_path.stem}', width=width, height=height, alpha=True)
    try:
        image.pixels.foreach_set(stitched.ravel())
        image.filepath_raw = str(out_path.resolve())
        image.file_format = 'PNG'
        image.save()
    finally:
        bpy.data.images.remove(image)
    return width, height


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--blend', type=Path, required=True)
    parser.add_argument('--clips', required=True, help='Comma-separated clip names to render')
    parser.add_argument('--output-dir', type=Path, required=True)
    parser.add_argument('--samples', type=int, default=8)
    parser.add_argument('--width', type=int, default=DEFAULT_REVIEW_WIDTH)
    parser.add_argument('--design', type=Path, default=None)
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])

    if args.samples < 1:
        raise ValueError('Samples must be >= 1')
    clip_names = [name.strip() for name in args.clips.split(',') if name.strip()]
    if not clip_names:
        raise ValueError('Provide at least one clip name via --clips')

    total_w, panel_w, panel_h = panel_dimensions(args.width)
    design_clips = _load_design_clips(args.design)
    source_hash = digest(args.blend)
    args.output_dir.mkdir(parents=True, exist_ok=True)

    started = time.monotonic()
    bpy.ops.wm.open_mainfile(filepath=str(args.blend.resolve()))
    arm = next(obj for obj in bpy.data.objects if obj.type == 'ARMATURE')
    scene = bpy.context.scene

    missing = [name for name in clip_names if name not in bpy.data.actions]
    if missing:
        raise ValueError(f'Unknown clip action(s) in {args.blend}: {", ".join(missing)}')

    studio_props = create_studio_accessories(arm)
    camera = _setup_review_studio(args.samples, panel_w, panel_h)

    clip_reports = []
    with tempfile.TemporaryDirectory(prefix='bear-review-grid-') as tmp_dir_str:
        tmp_dir = Path(tmp_dir_str)
        for clip_name in clip_names:
            clip_started = time.monotonic()
            action = bpy.data.actions[clip_name]
            peak_frame, end_frame = _resolve_clip_frames(clip_name, action, design_clips)
            normalized_progress = peak_frame / end_frame if end_frame > 0 else 0.5

            arm.animation_data.action = action
            if hasattr(arm.animation_data, 'action_slot') and action.slots:
                arm.animation_data.action_slot = action.slots[0]
            set_active_studio_accessory(
                studio_props,
                clip_name,
                normalized_progress=normalized_progress,
                elapsed_seconds=0.0,
            )
            scene.frame_set(peak_frame)
            bpy.context.view_layer.update()

            closeup_region = select_closeup_region(clip_name)
            closeup_target_x = _closeup_target_x(arm, closeup_region)
            panel_specs = [
                ('front', FULL_BODY_PANELS['front'], 'AUTO', 0.0),
                ('three-quarter', FULL_BODY_PANELS['three-quarter'], 'AUTO', 0.0),
                (closeup_region, CLOSEUP_REGION_PRESETS[closeup_region], 'HORIZONTAL', closeup_target_x),
            ]
            panels = [
                _render_panel_rgba(
                    scene,
                    camera,
                    preset,
                    tmp_dir / f'{clip_name}-{label}.png',
                    panel_w,
                    panel_h,
                    sensor_fit=sensor_fit,
                    target_x=target_x,
                )
                for label, preset, sensor_fit, target_x in panel_specs
            ]

            out_path = args.output_dir / f'{clip_name}-grid-320.png'
            out_w, out_h = _save_stitched_png(panels, out_path)
            assert out_w == total_w and out_w <= 320, f'Expected width {total_w} <= 320, got {out_w}'
            clip_reports.append({
                'clip': clip_name,
                'peak_frame': peak_frame,
                'end_frame': end_frame,
                'normalized_progress': round(normalized_progress, 4),
                'closeup_region': closeup_region,
                'panels': [label for label, _, _, _ in panel_specs],
                'path': str(out_path),
                'sha256': digest(out_path),
                'width': out_w,
                'height': out_h,
                'elapsed_seconds': round(time.monotonic() - clip_started, 3),
            })

    set_active_studio_accessory(studio_props, None)
    assert digest(args.blend) == source_hash, 'Rendering modified the source blend file'

    report = {
        'status': 'rendered',
        'source': str(args.blend),
        'source_sha256': source_hash,
        'renderer_sha256': digest(Path(__file__)),
        'regions_sha256': digest(Path(__file__).with_name('bear_review_regions.py')),
        'blender_version': bpy.app.version_string,
        'samples': args.samples,
        'requested_width': args.width,
        'width': total_w,
        'height': panel_h,
        'panel_width': panel_w,
        'panel_height': panel_h,
        'elapsed_seconds': round(time.monotonic() - started, 3),
        'clips': clip_reports,
    }
    write_json(args.output_dir / 'review-grid-report.json', report)
    print(json.dumps({
        'status': report['status'],
        'clips': [row['clip'] for row in clip_reports],
        'width': total_w,
        'height': panel_h,
        'elapsed_seconds': report['elapsed_seconds'],
    }))


if __name__ == '__main__':
    main()
