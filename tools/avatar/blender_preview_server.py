"""Persistent headless Blender preview & pose-query daemon over a private Unix socket.

Launch inside Blender:
    python3 tools/avatar/blender_queue.py -- \
      python3 tools/avatar/blender_cli.py tools/avatar/blender_preview_server.py \
      --blend assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-v10/celebration.blend \
      --idle-timeout 300

Security contract:
- Strictly read-only on the loaded `.blend` file (never writes back to disk).
- Private `0600` user-owned Unix domain socket created under `os.umask(0o177)`.
- Hard `1 MB` (`1_048_576` bytes) per-request payload limit.
- Strict typed command allowlist ONLY:
  `ping`, `inspect_pose`, `test_ik_pose`, `check_frame_clearance`, `render_grid`, `shutdown`.
"""
from __future__ import annotations

import argparse
from collections import Counter
import json
import math
import os
from pathlib import Path
import select
import signal
import socket
import stat
import sys
import tempfile
import time
from typing import Any, Callable, Sequence

import bpy
from mathutils import Matrix
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

_CATALOG_DIR = Path(__file__).resolve().parents[1] / 'blender/catalog'
if str(_CATALOG_DIR) not in sys.path:
    sys.path.insert(0, str(_CATALOG_DIR))

from bear_accessories import create_studio_accessories, set_active_studio_accessory
from bear_companion_common import digest, world_mesh
from bear_ik_rig import (
    _reset_armature_pose,
    measure_pose_summary,
    pose_foot_target,
    pose_hand_target,
    pose_head_look_at,
)
from bear_review_regions import (
    CLOSEUP_REGION_PRESETS,
    DEFAULT_REVIEW_WIDTH,
    FULL_BODY_PANELS,
    panel_dimensions,
    select_closeup_region,
)
from render_clip_review_grid import (
    _closeup_target_x,
    _load_design_clips,
    _render_panel_rgba,
    _resolve_clip_frames,
    _save_stitched_png,
    _setup_review_studio,
)

MAX_REQUEST_BYTES = 1_048_576
CLIENT_READ_TIMEOUT_S = 10.0
DEFAULT_IDLE_TIMEOUT_S = 300.0
ALLOWED_COMMANDS = frozenset({
    'ping',
    'inspect_pose',
    'test_ik_pose',
    'check_frame_clearance',
    'render_grid',
    'shutdown',
})


def default_socket_path() -> Path:
    return Path(tempfile.gettempdir()) / f'mudrolino-blender-preview-{os.getuid()}.sock'


def _require_finite_number(value: Any, name: str) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise ValueError(f'{name} must be a finite number')
    return float(value)


def _require_vec3(value: Any, name: str) -> tuple[float, float, float]:
    if not isinstance(value, (list, tuple)) or len(value) != 3:
        raise ValueError(f'{name} must be a 3-element numeric array')
    return (
        _require_finite_number(value[0], f'{name}[0]'),
        _require_finite_number(value[1], f'{name}[1]'),
        _require_finite_number(value[2], f'{name}[2]'),
    )


def _optional_vec3(value: Any, name: str) -> tuple[float, float, float] | None:
    if value is None:
        return None
    return _require_vec3(value, name)


class ClearanceChecker:
    """Fast in-RAM BVH clearance auditor reusing the audit_generated_bear_clearance algorithm."""

    def __init__(self, arm, mesh) -> None:
        self.arm = arm
        self.mesh = mesh

        points = [mesh.matrix_world @ v.co for v in mesh.data.vertices]
        parents = list(range(len(points)))

        def find_root(idx: int) -> int:
            while parents[idx] != idx:
                parents[idx] = parents[parents[idx]]
                idx = parents[idx]
            return idx

        tree = KDTree(len(points))
        for idx, pt in enumerate(points):
            tree.insert(pt, idx)
        tree.balance()
        for idx, pt in enumerate(points):
            for _, other, _ in tree.find_range(pt, 0.00001):
                if other > idx:
                    parents[find_root(other)] = find_root(idx)

        ids = [find_root(idx) for idx in range(len(points))]
        mesh.data.calc_loop_triangles()
        self.faces = [tuple(tri.vertices) for tri in mesh.data.loop_triangles]
        self.welded = [{ids[idx] for idx in face} for face in self.faces]
        self.roles: list[str] = []
        for face in self.faces:
            weights: Counter[str] = Counter()
            for idx in face:
                for grp in mesh.data.vertices[idx].groups:
                    weights[mesh.vertex_groups[grp.group].name] += grp.weight
            bone = weights.most_common(1)[0][0] if weights else ''
            if any(part in bone for part in ('Arm', 'Hand', 'Shoulder')):
                self.roles.append('arm')
            elif any(part in bone for part in ('Head', 'neck', 'head')):
                self.roles.append('head')
            elif any(part in bone for part in ('Spine', 'Hips', 'Leg', 'Foot', 'Toe')):
                self.roles.append('torso-leg')
            else:
                self.roles.append('other')

        if arm.animation_data is not None:
            arm.animation_data.action = None
        for bone in arm.pose.bones:
            bone.matrix_basis = Matrix.Identity(4)
        bpy.context.view_layer.update()
        self.baseline = self._contacts()

    def _contacts(self) -> set[tuple[int, int]]:
        current = world_mesh(self.mesh)[0]
        bvh = BVHTree.FromPolygons(current, self.faces, all_triangles=True)
        return {
            (a, b)
            for a, b in bvh.overlap(bvh)
            if a < b and not (self.welded[a] & self.welded[b])
        }

    def check_current_pose(self) -> dict[str, int]:
        bpy.context.view_layer.update()
        current = self._contacts()
        added = current - self.baseline
        arm_torso = sum(
            1 for a, b in added if {self.roles[a], self.roles[b]} == {'arm', 'torso-leg'}
        )
        arm_head = sum(
            1 for a, b in added if {self.roles[a], self.roles[b]} == {'arm', 'head'}
        )
        return {
            'arm_torso_leg': arm_torso,
            'arm_head': arm_head,
            'new_pairs': len(added),
            'nonadjacent_contacts': len(current),
        }


class BlenderPreviewDaemon:
    """Read-only in-RAM Blender pose/IK/clearance/grid preview service."""

    def __init__(self, blend_path: Path, design_path: Path | None = None) -> None:
        self.blend_path = blend_path.resolve()
        if not self.blend_path.is_file():
            raise FileNotFoundError(f'Blend file not found: {self.blend_path}')

        bpy.ops.wm.open_mainfile(filepath=str(self.blend_path))
        self.scene = bpy.context.scene
        self.arm = next((obj for obj in bpy.data.objects if obj.type == 'ARMATURE'), None)
        if self.arm is None:
            raise RuntimeError(f'No armature found in {self.blend_path}')
        self.mesh = bpy.data.objects.get('Bear_fixed_outfit') or next(
            (obj for obj in bpy.data.objects if obj.type == 'MESH'),
            None,
        )
        if self.mesh is None:
            raise RuntimeError(f'No mesh found in {self.blend_path}')

        self.design_clips = _load_design_clips(design_path)
        self.clearance = ClearanceChecker(self.arm, self.mesh)
        self.clips = sorted(action.name for action in bpy.data.actions)

        # Lazily initialized on first `render_grid` call to keep daemon startup minimal.
        self._studio_props = None
        self._review_camera = None
        self.shutdown_requested = False

        self._handlers: dict[str, Callable[[dict[str, Any]], dict[str, Any]]] = {
            'ping': self._handle_ping,
            'inspect_pose': self._handle_inspect_pose,
            'test_ik_pose': self._handle_test_ik_pose,
            'check_frame_clearance': self._handle_check_frame_clearance,
            'render_grid': self._handle_render_grid,
            'shutdown': self._handle_shutdown,
        }
        assert set(self._handlers.keys()) == set(ALLOWED_COMMANDS)

    def _bind_action_frame(self, clip_name: str, frame: float) -> Any:
        if not isinstance(clip_name, str) or clip_name not in bpy.data.actions:
            raise ValueError(f'Unknown clip action: {clip_name!r}')
        action = bpy.data.actions[clip_name]
        if self.arm.animation_data is None:
            self.arm.animation_data_create()
        self.arm.animation_data.action = action
        if hasattr(self.arm.animation_data, 'action_slot') and action.slots:
            self.arm.animation_data.action_slot = action.slots[0]
        frame_int = math.floor(frame)
        self.scene.frame_set(frame_int, subframe=float(frame) - frame_int)
        bpy.context.view_layer.update()
        return action

    def _ensure_review_studio(self, samples: int, panel_w: int, panel_h: int) -> None:
        if self._studio_props is None:
            self._studio_props = create_studio_accessories(self.arm)
        if self._review_camera is None:
            self._review_camera = _setup_review_studio(samples, panel_w, panel_h)
        else:
            self.scene.cycles.samples = samples
            self.scene.render.resolution_x = panel_w
            self.scene.render.resolution_y = panel_h

    def dispatch(self, request: Any) -> dict[str, Any]:
        if not isinstance(request, dict):
            return {'ok': False, 'error': 'Request must be a JSON object'}
        cmd = request.get('cmd')
        if not isinstance(cmd, str) or cmd not in ALLOWED_COMMANDS:
            return {'ok': False, 'error': f'Unknown command: {cmd!r}'}
        handler = self._handlers[cmd]
        try:
            return handler(request)
        except Exception as err:
            return {'ok': False, 'error': str(err)}

    def _handle_ping(self, _req: dict[str, Any]) -> dict[str, Any]:
        return {
            'ok': True,
            'blend': str(self.blend_path),
            'clips': self.clips,
            'pid': os.getpid(),
        }

    def _handle_inspect_pose(self, req: dict[str, Any]) -> dict[str, Any]:
        started = time.perf_counter()
        clip = req.get('clip')
        if not isinstance(clip, str) or clip not in bpy.data.actions:
            raise ValueError(f'Unknown clip action: {clip!r}')
        action = bpy.data.actions[clip]
        if req.get('frame') is None:
            peak_frame, _ = _resolve_clip_frames(clip, action, self.design_clips)
            frame = float(peak_frame)
        else:
            frame = _require_finite_number(req['frame'], 'frame')
        self._bind_action_frame(clip, frame)
        summary = measure_pose_summary(self.arm, self.mesh)
        return {
            'ok': True,
            'clip': clip,
            'frame': int(frame) if frame.is_integer() else frame,
            'summary': summary,
            'elapsed_ms': round((time.perf_counter() - started) * 1000.0, 2),
        }

    def _handle_check_frame_clearance(self, req: dict[str, Any]) -> dict[str, Any]:
        started = time.perf_counter()
        clip = req.get('clip')
        frame_val = req.get('frame')
        resolved_frame: int | float | None = None
        if clip is not None:
            if not isinstance(clip, str) or clip not in bpy.data.actions:
                raise ValueError(f'Unknown clip action: {clip!r}')
            action = bpy.data.actions[clip]
            if frame_val is None:
                peak_frame, _ = _resolve_clip_frames(clip, action, self.design_clips)
                frame = float(peak_frame)
            else:
                frame = _require_finite_number(frame_val, 'frame')
            self._bind_action_frame(clip, frame)
            resolved_frame = int(frame) if frame.is_integer() else frame
        clearance = self.clearance.check_current_pose()
        return {
            'ok': True,
            'clip': clip,
            'frame': resolved_frame,
            'clearance': clearance,
            'elapsed_ms': round((time.perf_counter() - started) * 1000.0, 2),
        }

    def _apply_hand_spec(self, side: str, spec: Any) -> dict[str, Any]:
        if not isinstance(spec, dict):
            raise ValueError(f'{side.lower()} hand spec must be a JSON object')
        raw_target = spec.get('target', spec.get('target_world'))
        target = _require_vec3(raw_target, f'{side.lower()}.target')
        default_pole = (0.8, 0.4, -0.5) if side == 'Left' else (-0.8, 0.4, -0.5)
        raw_pole = spec.get('elbowPole', spec.get('elbow_pole_hint', spec.get('pole')))
        pole = _require_vec3(raw_pole, f'{side.lower()}.elbowPole') if raw_pole is not None else default_pole
        palm = _optional_vec3(
            spec.get('palmNormal', spec.get('palm_normal_world')),
            f'{side.lower()}.palmNormal',
        )
        finger = _optional_vec3(
            spec.get('fingerDir', spec.get('finger_dir_world')),
            f'{side.lower()}.fingerDir',
        )
        weight = _require_finite_number(spec.get('weight', 1.0), f'{side.lower()}.weight')
        shoulder_follow = _require_finite_number(
            spec.get('shoulderFollow', spec.get('shoulder_follow', 0.25)),
            f'{side.lower()}.shoulderFollow',
        )
        twist_ratio = _require_finite_number(
            spec.get('twistRatio', spec.get('twist_ratio', 0.45)),
            f'{side.lower()}.twistRatio',
        )
        min_bend = _require_finite_number(
            spec.get('minBendDeg', spec.get('min_bend_deg', 5.0)),
            f'{side.lower()}.minBendDeg',
        )
        max_bend = _require_finite_number(
            spec.get('maxBendDeg', spec.get('max_bend_deg', 135.0)),
            f'{side.lower()}.maxBendDeg',
        )
        return pose_hand_target(
            self.arm,
            side,
            target_world=target,
            elbow_pole_hint=pole,
            palm_normal_world=palm,
            finger_dir_world=finger,
            weight=weight,
            shoulder_follow=shoulder_follow,
            twist_ratio=twist_ratio,
            min_bend_deg=min_bend,
            max_bend_deg=max_bend,
        )

    def _apply_foot_spec(self, side: str, spec: Any) -> dict[str, Any]:
        if not isinstance(spec, dict):
            raise ValueError(f'{side.lower()}Foot spec must be a JSON object')
        raw_target = spec.get('target', spec.get('target_world'))
        target = _require_vec3(raw_target, f'{side.lower()}Foot.target')
        default_pole = (0.15, -1.0, 0.1) if side == 'Left' else (-0.15, -1.0, 0.1)
        raw_pole = spec.get('kneePole', spec.get('knee_pole_hint', spec.get('pole')))
        pole = _require_vec3(raw_pole, f'{side.lower()}Foot.kneePole') if raw_pole is not None else default_pole
        weight = _require_finite_number(spec.get('weight', 1.0), f'{side.lower()}Foot.weight')
        return pose_foot_target(
            self.arm,
            side,
            target_world=target,
            knee_pole_hint=pole,
            weight=weight,
        )

    def _handle_test_ik_pose(self, req: dict[str, Any]) -> dict[str, Any]:
        started = time.perf_counter()
        _reset_armature_pose(self.arm)

        # Optional base clip pose when both `clip` and `frame` are explicitly supplied.
        clip = req.get('clip')
        if clip is not None and req.get('frame') is not None:
            frame = _require_finite_number(req['frame'], 'frame')
            self._bind_action_frame(clip, frame)
            if self.arm.animation_data is not None:
                self.arm.animation_data.action = None
            bpy.context.view_layer.update()

        ik_metrics: dict[str, Any] = {}
        if req.get('left') is not None:
            ik_metrics['left'] = self._apply_hand_spec('Left', req['left'])
        if req.get('right') is not None:
            ik_metrics['right'] = self._apply_hand_spec('Right', req['right'])
        if req.get('leftFoot') is not None:
            ik_metrics['leftFoot'] = self._apply_foot_spec('Left', req['leftFoot'])
        if req.get('rightFoot') is not None:
            ik_metrics['rightFoot'] = self._apply_foot_spec('Right', req['rightFoot'])

        head_spec = req.get('headLookAt', req.get('head_look_at'))
        if head_spec is not None:
            if isinstance(head_spec, dict):
                target = _require_vec3(
                    head_spec.get('target', head_spec.get('target_world')),
                    'headLookAt.target',
                )
                weight = _require_finite_number(head_spec.get('weight', 1.0), 'headLookAt.weight')
                max_yaw = _require_finite_number(
                    head_spec.get('maxYawDeg', head_spec.get('max_yaw_deg', 40.0)),
                    'headLookAt.maxYawDeg',
                )
                max_pitch = _require_finite_number(
                    head_spec.get('maxPitchDeg', head_spec.get('max_pitch_deg', 25.0)),
                    'headLookAt.maxPitchDeg',
                )
                ik_metrics['headLookAt'] = pose_head_look_at(
                    self.arm,
                    target,
                    weight=weight,
                    max_yaw_deg=max_yaw,
                    max_pitch_deg=max_pitch,
                )
            else:
                target = _require_vec3(head_spec, 'headLookAt')
                ik_metrics['headLookAt'] = pose_head_look_at(self.arm, target)

        summary = measure_pose_summary(self.arm, self.mesh)
        clearance = self.clearance.check_current_pose()
        return {
            'ok': True,
            'clip': clip,
            'ik': ik_metrics,
            'summary': summary,
            'clearance': clearance,
            'elapsed_ms': round((time.perf_counter() - started) * 1000.0, 2),
        }

    def _handle_render_grid(self, req: dict[str, Any]) -> dict[str, Any]:
        started = time.perf_counter()
        clip = req.get('clip')
        if not isinstance(clip, str) or clip not in bpy.data.actions:
            raise ValueError(f'Unknown clip action: {clip!r}')
        raw_out_dir = req.get('outputDir', req.get('output_dir'))
        if not isinstance(raw_out_dir, str) or not raw_out_dir.strip():
            raise ValueError('outputDir must be a non-empty path string')
        out_dir = Path(raw_out_dir).resolve()
        out_dir.mkdir(parents=True, exist_ok=True)

        samples_raw = req.get('samples', 4)
        if isinstance(samples_raw, bool) or not isinstance(samples_raw, int) or samples_raw < 1 or samples_raw > 128:
            raise ValueError('samples must be an integer in [1, 128]')
        width_raw = req.get('width', DEFAULT_REVIEW_WIDTH)
        if isinstance(width_raw, bool) or not isinstance(width_raw, int) or width_raw < 3:
            raise ValueError('width must be an integer >= 3')

        total_w, panel_w, panel_h = panel_dimensions(width_raw)
        self._ensure_review_studio(samples_raw, panel_w, panel_h)

        action = bpy.data.actions[clip]
        peak_frame, end_frame = _resolve_clip_frames(clip, action, self.design_clips)
        frame = float(peak_frame) if req.get('frame') is None else _require_finite_number(req['frame'], 'frame')
        normalized_progress = frame / end_frame if end_frame > 0 else 0.5

        try:
            self._bind_action_frame(clip, frame)
            set_active_studio_accessory(
                self._studio_props,
                clip,
                normalized_progress=normalized_progress,
                elapsed_seconds=0.0,
            )
            self._bind_action_frame(clip, frame)

            closeup_region = select_closeup_region(clip)
            closeup_target_x = _closeup_target_x(self.arm, closeup_region)
            panel_specs = [
                ('front', FULL_BODY_PANELS['front'], 'AUTO', 0.0),
                ('three-quarter', FULL_BODY_PANELS['three-quarter'], 'AUTO', 0.0),
                (closeup_region, CLOSEUP_REGION_PRESETS[closeup_region], 'HORIZONTAL', closeup_target_x),
            ]
            with tempfile.TemporaryDirectory(prefix='bear-preview-grid-') as tmp_dir_str:
                tmp_dir = Path(tmp_dir_str)
                panels = [
                    _render_panel_rgba(
                        self.scene,
                        self._review_camera,
                        preset,
                        tmp_dir / f'{clip}-{label}.png',
                        panel_w,
                        panel_h,
                        sensor_fit=sensor_fit,
                        target_x=target_x,
                    )
                    for label, preset, sensor_fit, target_x in panel_specs
                ]
                out_path = out_dir / f'{clip}-grid-320.png'
                out_w, out_h = _save_stitched_png(panels, out_path)
        finally:
            if self._studio_props is not None:
                set_active_studio_accessory(self._studio_props, None)

        return {
            'ok': True,
            'clip': clip,
            'frame': int(frame) if frame.is_integer() else frame,
            'closeup_region': closeup_region,
            'path': str(out_path),
            'sha256': digest(out_path),
            'width': out_w,
            'height': out_h,
            'samples': samples_raw,
            'elapsed_ms': round((time.perf_counter() - started) * 1000.0, 2),
        }

    def _handle_shutdown(self, _req: dict[str, Any]) -> dict[str, Any]:
        self.shutdown_requested = True
        return {'ok': True, 'shutting_down': True}


def _prepare_socket_path(socket_path: Path) -> None:
    socket_path.parent.mkdir(parents=True, exist_ok=True)
    try:
        info = os.lstat(socket_path)
    except FileNotFoundError:
        return
    if stat.S_ISLNK(info.st_mode) or not stat.S_ISSOCK(info.st_mode):
        raise RuntimeError(f'Refusing to replace non-socket path: {socket_path}')
    if info.st_uid != os.getuid():
        raise RuntimeError(f'Refusing to replace socket owned by another user: {socket_path}')
    socket_path.unlink()


def _read_request_line(conn: socket.socket) -> tuple[bytes | None, str | None]:
    """Read a single newline-delimited request capped strictly at MAX_REQUEST_BYTES."""
    conn.settimeout(CLIENT_READ_TIMEOUT_S)
    buf = bytearray()
    while True:
        try:
            chunk = conn.recv(65536)
        except socket.timeout:
            return None, 'Request read timed out'
        if not chunk:
            break
        nl = chunk.find(b'\n')
        if nl != -1:
            if len(buf) + nl > MAX_REQUEST_BYTES:
                return None, 'Request payload exceeds 1 MB limit'
            buf.extend(chunk[:nl])
            return bytes(buf), None
        buf.extend(chunk)
        if len(buf) > MAX_REQUEST_BYTES:
            return None, 'Request payload exceeds 1 MB limit'

    if not buf:
        return None, 'Empty request'
    if len(buf) > MAX_REQUEST_BYTES:
        return None, 'Request payload exceeds 1 MB limit'
    return bytes(buf), None


def _send_json_response(conn: socket.socket, payload: dict[str, Any]) -> None:
    encoded = (json.dumps(payload, separators=(',', ':')) + '\n').encode('utf-8')
    try:
        conn.sendall(encoded)
    except OSError:
        pass


def serve_forever(
    daemon: BlenderPreviewDaemon,
    socket_path: Path,
    idle_timeout: float = DEFAULT_IDLE_TIMEOUT_S,
) -> int:
    _prepare_socket_path(socket_path)
    server_sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
    stop_state = {'stop': False}

    def _handle_signal(_signum: int, _frame: Any) -> None:
        stop_state['stop'] = True

    previous_handlers = {
        sig: signal.signal(sig, _handle_signal)
        for sig in (signal.SIGINT, signal.SIGTERM)
    }

    bound = False
    try:
        old_umask = os.umask(0o177)
        try:
            server_sock.bind(str(socket_path))
            bound = True
        finally:
            os.umask(old_umask)
        os.chmod(socket_path, 0o600)
        server_sock.listen(8)
        server_sock.setblocking(False)

        print(
            json.dumps({
                'event': 'ready',
                'socket': str(socket_path),
                'blend': str(daemon.blend_path),
                'clips': daemon.clips,
                'pid': os.getpid(),
            }),
            flush=True,
        )

        last_activity = time.monotonic()
        while not stop_state['stop'] and not daemon.shutdown_requested:
            if idle_timeout > 0:
                remaining = idle_timeout - (time.monotonic() - last_activity)
                if remaining <= 0:
                    break
                poll_s = min(0.5, remaining)
            else:
                poll_s = 0.5

            try:
                readable, _, _ = select.select([server_sock], [], [], poll_s)
            except InterruptedError:
                continue
            if not readable:
                continue

            try:
                conn, _ = server_sock.accept()
            except BlockingIOError:
                continue

            last_activity = time.monotonic()
            with conn:
                raw_line, read_error = _read_request_line(conn)
                if read_error is not None:
                    _send_json_response(conn, {'ok': False, 'error': read_error})
                    continue
                assert raw_line is not None
                try:
                    request = json.loads(raw_line.decode('utf-8'))
                except (UnicodeDecodeError, json.JSONDecodeError) as err:
                    _send_json_response(conn, {'ok': False, 'error': f'Invalid JSON request: {err}'})
                    continue

                response = daemon.dispatch(request)
                _send_json_response(conn, response)
                last_activity = time.monotonic()
    finally:
        for sig, handler in previous_handlers.items():
            if handler is not None:
                signal.signal(sig, handler)
        try:
            server_sock.close()
        except OSError:
            pass
        if bound:
            try:
                socket_path.unlink(missing_ok=True)
            except OSError:
                pass
    return 0


def main(argv: Sequence[str] | None = None) -> int:
    if argv is None:
        raw = sys.argv
        argv = raw[raw.index('--') + 1:] if '--' in raw else raw[1:]

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--blend', type=Path, required=True, help='Path to .blend file (opened read-only)')
    parser.add_argument(
        '--socket',
        type=Path,
        default=default_socket_path(),
        help='Private 0600 Unix domain socket path',
    )
    parser.add_argument(
        '--idle-timeout',
        type=float,
        default=DEFAULT_IDLE_TIMEOUT_S,
        help='Idle timeout in seconds before auto-shutdown (default: 300; <= 0 disables)',
    )
    parser.add_argument(
        '--design',
        type=Path,
        default=None,
        help='Optional motion-design.json path for peak frame lookup',
    )
    args = parser.parse_args(argv)

    daemon = BlenderPreviewDaemon(args.blend, design_path=args.design)
    return serve_forever(daemon, args.socket, idle_timeout=args.idle_timeout)


if __name__ == '__main__':
    raise SystemExit(main())
