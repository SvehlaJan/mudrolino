---
name: blender-avatar-pipeline
description: Use when authoring, fitting, inspecting or exporting teo-learn avatar models in Blender, including generated/reference-based characters, catalog clothing, rigs and motion; ordinary React UI changes use the avatar area rules.
---

# Blender avatar pipeline

Read `docs/avatar-workflow.md` from the repository root first. It gives the shared
Codex/Claude handoff, active sources, next work and selfie texture contract.
Authoring evidence is local-only: follow `docs/local-archive.md` and run
`npm run archive:link` before catalog work. Preserve the independent immutable
snapshot; builders write only to the linked working tree.
For catalog authoring or fitting, then read `tools/blender/catalog/README.md`
and the affected piece's retrospective. Read `catalog-progress.json` for current
status; historical passing reports can be invalidated by a later audit.
For new characters, 2D-reference reconstruction, generated meshes or revised
motion, read `docs/avatar-authoring.md` before construction. It covers likeness,
imported units, raw weights, proof scopes and actual product playback.

## Execute and preserve evidence

Run from the intended checkout. `npm run avatar:blender -- --version` identifies
the chosen executable; set `BLENDER_BIN` for a side-by-side installation.
Use the shared queue for headless work:
`blender_cli.py` falls back to `~/.local/bin/blender` on Linux and **injects
`--` automatically** before script arguments — never pass a duplicate `--` after
`SCRIPT`:

```bash
python3 tools/avatar/blender_queue.py -- python3 tools/avatar/blender_cli.py SCRIPT [script arguments]
```

Wrap a sequential gate runner once through that queue; see the workflow for
process ownership and interruption behavior. The CLI uses factory startup and
propagates Python failures with
`--python-exit-code 1`. The catalog runners share this executable resolver.

Keep construction changes in a saved builder or revision script, `.blend`, GLB,
retrospective and source-bound reports. Preserve rejected studies that explain
a failure. A dev-viewer entry or an export-fidelity pass is not final acceptance.
Parallelize code/review work and serialize Blender import/export jobs through the
shared queue. If macOS Metal initialization fails
before Python starts in a sandbox, rerun the same command through the harness's
approved execution/permission mechanism.

MCP is optional for live scene inspection and visual edits. Availability depends
on the client's configured tools; current upstream supports Claude and Codex.
Use one client to own the live Blender scene at a time, save the construction
change as code, then verify through CLI and the actual Three.js viewer.

## Cheap screens before full sweeps

For a new character or motion, first save a proxy silhouette and an animated
export. Preserve each revision's parameter input beside its saved source before
changing a shared configuration file. Review proportions at <=320px, then sample the actual GLB in Three.js:
require distinct evaluated poses, intended clip name/duration, exported triangle
count, compressed bytes and normalized bone weights before a long fit sweep.
A clean validator, native render or clip entry does not prove moving runtime
geometry. The bear companion pipeline and measurements are in
`assets/avatar/catalog-a/companions/bear-v2/retrospective.md`; its
`tools/avatar/sample_generated_bear_runtime.mjs` demonstrates a 120Hz multi-clip skinning probe.

- With skinned export and `export_apply=False`, MASK modifiers can be ignored.
  Bake coverage on a disposable copy, retaining bone groups and the untouched
  authoring body. Compare rendered source/export surfaces after export.
- When deriving each new pose using depsgraph updates, keep its action inactive
  during calculation; existing curves otherwise overwrite the authored pose.
  Bind the intended action/slot immediately before inserting its keys, or write
  curves directly. Reopen and test the exported motion afterward.
- Weight limiting/normalization must filter groups to deformation bones. Coverage
  and other semantic groups are not bone weights; never normalize them together.

Contact and opening-visibility checks are independent. A zero-contact mask can
still cut a visible hole. Use a small bounded pose bracket to locate a fitting
failure, then sweep the saved revision through native and actual runtime poses.

## Blender invariants

- When editing canonical catalog bodies/garments, preserve shared topology and
  original vertex indices, metre scale, bind pose and normalized four-influence
  weights. Coverage masks use those indices. An independent new character gets
  its own anatomy and rig contract; fit its rig to the accepted shape.
- Assign bilateral attachments by anatomical position: world X >= 0 is character
  left; X < 0 is right. Imported viewer-perspective object names can be inverted.
- Create independent corrective keys with `from_mix=False`. Audit saved masters
  separately: changing a helper leaves their old keys intact. Verify opposite-side
  isolation first, then own-shell/detail attachment and full independent/outfit
  motion. Compare a newly found failure against the unchanged canonical source.
- Select export objects explicitly. Remove stale mesh data with
  `bpy.ops.outliner.orphans_purge(do_recursive=True)` before export; old mesh data
  can otherwise survive revisions and contaminate GLB material/surface parity.
- Clear background objects through `bpy.data.objects.remove(obj, do_unlink=True)`;
  context-dependent deletion can silently retain them.
- Imported actions may be layered. Read legacy fcurves or layers/strips/channel
  bags as appropriate. Assign a new action before writing with
  `action.fcurve_ensure_for_datablock(...)` and bind its slot:

  ```python
  armature.animation_data.action = action
  if hasattr(armature.animation_data, 'action_slot') and action.slots:
      armature.animation_data.action_slot = action.slots[0]
  ```

- For legacy Meshy clip cleanup, remove unrelated source actions and export with
  `export_animation_mode='ACTIVE_ACTIONS'`, `export_force_sampling=False`,
  `export_nla_strips=False`, `export_bake_animation=False`. Standalone generated
  motion GLBs need cleanup; use `tools/blender/export_clean_avatar_clip.py` and
  `docs/3d-avatar-knowledge-base.md` for that branch.
- **Multi-clip mascot authoring** (see `docs/avatar-workflow.md` for the active
  revision and clip inventory): pack all actions onto the single-mesh
  (`Bear_fixed_outfit`) `.blend`/`.glb` (`action.use_fake_user = True`, muted
  NLA tracks, `export_animation_mode='ACTIONS'`). Apply deterministic
  UV-seam/boundary-aware `DECIMATE` (`COLLAPSE`) before animation floor-sampling
  (pruning sub-`1e-3` weights and re-normalizing the 4 float32 weights per
  vertex within `1e-5`), then run `tools/avatar/optimize_generated_bear.mjs`
  (WebP textures, `NORMAL`/`TANGENT`/`TEXCOORD_*` quantization — never
  `WEIGHTS_0` — and static-track pruning to land `<= 900 KB` gzip with
  `<= 30 µm` 120 Hz parity). Author continuous loops (`idle`, `idle_breathe`) as
  `2π`-periodic harmonic motion so `pose(0) === pose(1)` with matching velocity.
- **Incremental bear revision orchestrator & tiered verification**:
  - Prefer `npm run avatar:bear:build` (`tools/avatar/build_bear_revision.mjs`) for bear revisions: it reuses the content-addressed base bake cache (`assets/avatar/catalog-a/companions/bear-v2/cache/base-baked/`), supports `--clips=...` incremental clip patching and `--split-packs` (`tools/avatar/split_bear_animation_packs.mjs`) for core + 3 lazy skeleton-only animation packs, and manages one outer `blender_queue.py` lock automatically.
  - Use `tools/avatar/verify_bear_pipeline.mjs` (inside a single outer `blender_queue.py` lock) for tiered/parallel 120 Hz parity and BVH clearance sweeps, and `tools/blender/catalog/render_clip_review_grid.py` for fast 3-panel `<= 320px` peak review grids (`front`, `three-quarter`, clip-aware close-up) before browser captures.
- **Analytical IK posing (`bear_ik_rig.py`) & persistent headless preview daemon (`blender_preview_server.py`)**:
  - Prefer `pose_hand_target`, `pose_foot_target`, `pose_head_look_at`, and `measure_pose_summary` from `tools/blender/catalog/bear_ik_rig.py` (backed by pure-Python `bear_ik_math.py`) for world-space hand/palm/foot/gaze posing instead of fragile per-bone Euler sweeps. Verify read-only against a `.blend` with `python3 tools/avatar/blender_queue.py -- python3 tools/avatar/blender_cli.py tools/blender/catalog/bear_ik_rig.py --verify-blend <path>`.
  - For rapid pose/IK iteration without repeated Blender cold starts, launch the strictly read-only daemon inside `blender_queue.py` (`python3 tools/avatar/blender_queue.py -- python3 tools/avatar/blender_cli.py tools/avatar/blender_preview_server.py --blend <path> --idle-timeout 300`) and query it via `node tools/avatar/blender_preview_client.mjs` (`ping`, `inspect_pose`, `test_ik_pose`, `check_frame_clearance`, `render_grid`, `shutdown`). It binds a `0600` user-only Unix socket with a `1 MB` payload cap, never mutates `.blend`, and unlinks its socket on `shutdown`, `SIGINT`/`SIGTERM`, or idle timeout.
- **Never rely on BVH/parity math alone for silhouettes**: clearance and parity
  still pass when poses look stiff or wide. Before asking for user review, audit
  kinematics (`tools/avatar/audit_bear_animation_quality.mjs`, target `0`
  warnings) and inspect rendered `<= 320px` Blender peak grids
  (`tools/blender/catalog/render_clip_review_grid.py`) and WebGL contact sheets
  (`tools/avatar/render_bear_contact_sheets.mjs`) against the mascot visual QA
  checklist in [references/bear-visual-qa.md](./references/bear-visual-qa.md)
  (handheld fist grips, palm orientations, elbow flexion, seated headgear on
  short-armed rigs, jaw-coupled open mouths, prop scale/continuity, peak-frame
  garment separation, and preschool motion pacing).
- **Single-source glTF props & facial nodes (`bear-props.glb` + `companionPropsSpec.json`)**:
  keep mascot GLBs pure single-mesh assets and author all shared prop & facial
  meshes once in `tools/blender/catalog/build_bear_props.py` →
  `src/avatar/companions/bear-props.glb` (verified by
  `tools/avatar/verify_bear_props_glb.mjs`), with socket coordinates and clip
  metadata in `src/avatar/companionPropsSpec.json`. Both Three.js runtime
  (`src/avatar/companionAccessories.ts`, cloning nodes per scene from the lazily
  loaded `bear-props.glb` template in `src/avatar/AvatarModel.tsx`) and Blender
  studio renders (`tools/blender/catalog/bear_accessories.py`, called only after
  `export_model()`) mount those exact `Prop_*` nodes onto the `9` virtual
  `Socket_*` groups guarded on `Bear_fixed_outfit`. In Blender,
  `parent_type = 'BONE'` places children at the bone tail `(0, bone.length, 0)`;
  offset socket location by `-bone_len` on local Y so `(0, 0, 0)` matches
  Three.js `bone.add()` at the bone head, verify props stay inside `[-0.95, +0.95]`
  NDC, keep `bear-props.glb` inside the lazy `AvatarScene` chunk (never precached
  in `sw.js`), and stop prior mixer actions cleanly so bone transforms never
  bleed across clips.
- **Wide-head, chubby-torso mascot rig laws** (`-Y` forward, `+X` left, `+Z` up,
  `sign = +1` Left / `-1` Right):
  - Audit both `{'arm', 'torso-leg'}` AND `{'arm', 'head'}` in BVH checks so
    paws/forearms never clip wide cheeks, muzzle, or ears.
  - **Relaxed arms need forearm drop too**: lowering `Arm` alone via world `Y`
    leaves a wide A-pose silhouette; pair upper-arm lowering with downward
    `ForeArm` rotation (e.g., `apply_relaxed_arm()` in
    `build_generated_bear_celebration.py`). Cap overhead `Arm` lift at `<= 81°`
    (`82.5°` clips the lower ear), getting extra reach from `ForeArm` +
    `Shoulder` or swinging forward (`-sign * forward_deg` on world `Z`) first.
    World `X` `(1, 0, 0)` rolls lateral arm shafts and pitches vertical bones.
  - Use a sustained **plateau envelope** (`plateau_envelope`) for held reaction
    poses rather than single-frame sine peaks.
  - Always apply multi-bone rotations in **current posed space** via
    `rotate_world(arm, bone_name, world_axis, degrees)` (converting `world_axis`
    through `pb.matrix.to_3x3().normalized().inverted()` + `view_layer.update()`)
    in strict parent-to-child order (`Hips` → `Spine*` → `Shoulder` → `Arm` →
    `ForeArm` → `Hand`), never rest-space `bone.bone.matrix_local`.
- **Preview refresh & Blob publication**: when rebuilding an active revision
  while a dev server runs, build into `/tmp/<revision>-build`, atomically swap
  with `web-v1/runtime-contract.json`, and run `npm run assets:manifest` before
  restarting local preview or publishing (otherwise `/__avatar_fixture/bear-v1.glb`
  returns `409 Conflict`). Before `publish_bear_companion.mjs`, render the still
  with explicit `--width 352 --height 400 --camera-distance 5.6` (script
  defaults to `320×368`), stage the 6 canonical proof JSONs directly under the
  candidate root (`technical.checks` must reference those top-level paths, never
  `revisions/...` or `artifacts/...`), and ensure `BLOB_READ_WRITE_TOKEN` points
  to a public Vercel Blob store.
- The garment exporter disables texture coordinates. Use the separate H02
  UV-preserving profile and canonical face fixture for textured heads. Reimport
  proof must match UVs with their rest-position/corner identity, including seams;
  matching a set of UV values alone can miss reassignment to the wrong corners.
- For a thick folded detail that collapses during surface projection, construct
  an ordered surface first, transfer actual underlying garment weights, then add
  thickness. Keep explicit detail roles and sewn/free anchor attributes. Attachment
  distance does not replace zero own-shell intersections.
- Preserve exposed anatomy by checking every removed incident face at garment
  openings. Validate independent masters against the assembled mesh, including
  transforms and active modifier/driver configuration. Textured outfits need UV
  corner/image proof for runtime-consumed `body.glb` as well as `outfit.glb`.
- Compare source/export skinning under equivalent bone poses. Blender scalar
  quaternion interpolation can differ from glTF quaternion SLERP between keys.
  Preserve canonical motion bytes, report that difference separately, and fit
  the actual runtime poses as well as the saved Blender actions.
- Check hair against dense gait and six head gestures, then review its complete
  silhouette. Preserve rejected geometry and source-bound reports.

## Completion

For a piece, follow the catalog runner and required additional gates in its
README. After changing feedback slot sizes, re-render the fallback still from the
proven source at least twice the largest CSS dimensions; upscaling old pixels
does not satisfy that requirement. Bind the still render separately so a
presentation-only export does not invalidate unchanged geometry proof.
For renderer/asset changes, read the browser-verification skill and
inspect desktop and phone; review images must be <= 320px wide. Preserve the
lazy renderer boundary described in `.claude/rules/avatar.md`.

Update progress, retrospective and ROADMAP with exact proof scope. Final style,
budgets, compatible combinations and real slot switching remain separate gates.
Meshy generation goes through its skill and the root credit-approval rule.
