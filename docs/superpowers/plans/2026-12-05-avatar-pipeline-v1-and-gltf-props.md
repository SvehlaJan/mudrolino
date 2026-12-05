# Avatar Pipeline Speedup & Single-Source glTF Props Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cut bear avatar authoring/verification cycles by 5–10× via cached base-mesh baking, incremental clip patching, parallel/tiered verification, and multi-angle close-up review grids (Option 1), while replacing ~1,800 lines of duplicated Python/TypeScript procedural prop geometry with a single-source Blender-authored `bear-props.glb` mounted on declarative virtual bone sockets (Option 2).

**Architecture:** Option 1 splits static mesh/bake/morph authoring (`build_bear_base.py` → `base-baked.blend`) from motion generation (`--base-blend`, `--patch-blend`, `--skip-renders`), adds `--clips`/`--substeps` sharding to the 120 Hz parity and BVH clearance verifiers behind a single-lock parallel runner (`verify_bear_pipeline.mjs`) and canonical revision orchestrator (`build_bear_revision.mjs`), and adds a 3-panel close-up review grid renderer (`render_clip_review_grid.py`). Option 2 moves all shared socket transforms, clip-activation schedules, and facial/prop constants into `src/avatar/companionPropsSpec.json`, exports all 7 props plus eyelids/brows/mouths once from `tools/blender/catalog/build_bear_props.py` into `src/avatar/companions/bear-props.glb` (loaded lazily via Vite `?url` inside `AvatarModel.tsx` and imported directly by `tools/blender/catalog/bear_accessories.py`), preserving the 24-bone `generatedBones` contract and 900 KB companion gzip budget untouched.

**Tech Stack:** Blender 5.2.2 LTS (`bpy`, Cycles, glTF 2.0 export), Python 3 (`unittest`/`json`), Node.js ESM (`tsx`, `@gltf-transform/core`, `gltf-validator`), React 19, TypeScript, Three.js / `@react-three/drei` (`useGLTF`), Vitest, Playwright.

**Spec:** Session retrospective & architectural plan agreed with Mr. Tinkleberry on 2026-12-05 (grounded in `docs/audits/2026-12-03-bear-v10-overhaul-review.md` and `docs/avatar-workflow.md`).

## Global Constraints

- Work in the primary checkout on a new feature branch (e.g., `feat/avatar-pipeline-v1-gltf-props`); never commit directly to `main`, never create a worktree without explicit approval, never open a PR unless asked.
- Spend `0` Meshy credits; keep `generatedBones` (24 bones) and `Bear_fixed_outfit` mesh contract unchanged so `celebration-v9`/`v10` GLBs and `publish_bear_companion.mjs` security checks remain 100% compatible.
- Never weaken `publish_bear_companion.mjs` security/hash checks (all 140 tests in `tools/avatar/publish_bear_companion.test.ts` must pass untouched).
- Keep Three.js and `bear-props.glb` strictly inside the lazy `AvatarScene` chunk (`npm run verify:bundle` passes) and excluded from Workbox offline precache (`src/pwa/pwaConfig.ts` `globPatterns` unchanged).
- Keep `src/avatar/companions/bear-props.glb` compact (`<= 80,000` raw bytes / `<= 30,000` gzip bytes, `0` glTF-Validator errors and `0` warnings) and keep companion `model.glb` `<= 900,000` gzip bytes with `<= 30 µm` 120 Hz parity and `0/0` BVH arm contacts.
- Serialize outer Blender runs through `python3 tools/avatar/blender_queue.py -- ...` (never nest `blender_queue.py`; pass `--python-exit-code 1` to every Blender invocation).
- Only inspect review PNGs resized to `<= 320px` width.
- Never leave `src/avatar/companions/bear-v1.json` or `bear-still.png` modified unless explicitly regenerating/re-publishing a new companion revision (this refactor ships `bear-props.glb` + pipeline tooling without needing a new Vercel Blob upload).

## Review Focus

1. **Incremental `--patch-blend` stale NLA / action slot residue:** Patching one clip into an existing `celebration.blend` must remove both the old `Action` and its matching `NLA` track/strip cleanly (and rebind `celebrate` as the active action at frame 0) so `celebration.glb` never exports duplicate or orphaned tracks.
2. **Parallel shard merge order & aggregate fidelity:** Sharding `verify_generated_bear_motion.py` and `audit_generated_bear_clearance.py` across worker processes must merge `clips` in deterministic alphabetical/celebrate-first order, preserve the full `169`-frame `celebrate` `frames` array, and fail closed if any single shard exits non-zero or has a mismatched `blend_sha256`.
3. **Graceful fallback when `propsTemplate` is absent or loading:** `syncCompanionAccessories()` may be called on a non-bear scene, an older test harness without `propsTemplate`, or before `bear-props.glb` finishes loading — it must never throw, must still drive `jaw_open`/`fist_left`/`fist_right` morphs safely, and must cleanly mount props once `propsTemplate` arrives without duplicating nodes.
4. **Shared GPU geometry/material lifecycle on clone & unmount:** Cloning `bear-props.glb` per mounted bear instance must never mutate the cached `useGLTF` template scene (visibility, scale, or parent links) and must keep per-instance visibility/transforms isolated between Studio and in-game slots.
5. **Blender vs Three.js coordinate parity for imported `bear-props.glb`:** Blender is Z-up and glTF/Three.js is Y-up, and Blender bone-parenting attaches to bone tail (`-bone.length` Y offset) while Three.js attaches to bone head — socket attachment helpers in `bear_accessories.py` and `companionAccessories.ts` must apply the exact coordinate/tail-offset bridge so both render identical prop poses (`0` head overlaps in Blender and WebGL).

---

## File Structure

### Phase 1 — Option 1: Fast Incremental, Parallel & Multi-Angle Pipeline
- **Create:** `tools/blender/catalog/build_bear_base.py` — Imports Meshy `rigged.glb`, runs eyebrow cleanup, decimation + skin/hem weight cleanup, UV re-unwrap + bake, forehead pinhole cleanup, and `jaw_open`/`fist_left`/`fist_right` morph targets, writing `base-baked.blend` + `base-baked-report.json` with a deterministic input cache key.
- **Create:** `tools/avatar/bearBuildCache.mjs` + `tools/avatar/bearBuildCache.test.ts` — Pure helper computing the deterministic base-bake cache key (`rigged.glb`, `bear_companion_common.py`, `build_bear_base.py`, `decimateRatio`) and shard partitioning/merging for parallel verification reports.
- **Modify:** `tools/blender/catalog/build_generated_bear_celebration.py` — Adds `--base-blend`, `--patch-blend`, `--skip-renders`, and `--review-samples` flags while preserving full backward compatibility with the existing `--glb` full-build CLI.
- **Modify:** `tools/blender/catalog/verify_generated_bear_motion.py` & `tools/blender/catalog/audit_generated_bear_clearance.py` — Adds `--clips <csv>` and `--substeps <1|4>` (default `4` = 120 Hz) for fast dev probes and parallel sharding without changing the canonical 120 Hz output schema.
- **Create:** `tools/avatar/verify_bear_pipeline.mjs` — Outer single-lock orchestrator that shards read-only parity + BVH clearance verification across `min(4, cpus)` Blender workers and merges them into canonical `native-runtime-parity.json` and `arm-clearance-audit.json` (plus `--mode=fast` 30 Hz clip-subset mode).
- **Create:** `tools/blender/catalog/render_clip_review_grid.py` — Renders a `320px`-wide 3-panel peak review PNG (`front`, `3/4`, and clip-aware close-up: `head`/`hands`/`hem`) per requested clip in `<8 s/clip`.
- **Create:** `tools/avatar/build_bear_revision.mjs` — Canonical revision orchestrator writing directly inside `assets/avatar/catalog-a/companions/bear-v2/revisions/<revision>/` (cached base bake → incremental or full motion build → optimize → parallel verify → still render → close-up grid), eliminating `/tmp` staging path mismatches permanently.

### Phase 2 — Option 2: Single-Source-of-Truth glTF Props + Virtual Bone Sockets
- **Create:** `src/avatar/companionPropsSpec.json` — Single declarative JSON spec shared by Python and TypeScript: virtual bone sockets (`Socket_*` anchored on the 24 existing bones), prop-node-to-socket bindings, clip activation schedules, fade windows, and facial/prop constants.
- **Create:** `src/avatar/companionPropsSpec.ts` + `src/avatar/companionPropsSpec.test.ts` — Typed wrapper and schema validation tests pinning socket bones against `generatedBones` and clip names against `COMPANION_CLIP_NAMES`.
- **Create:** `tools/blender/catalog/build_bear_props.py` — Single authoritative Blender builder generating all 7 props (`Prop_SearchGlass`, `Prop_ThinkBulb` + `Prop_ThinkBulb_Rays`, `Prop_FlexMask`, `Prop_BowHat`, `Prop_MarchFlag`, `Prop_Maraca_L`, `Prop_Maraca_R`, `Prop_PerfectCrown`) and 6 facial pieces (`Prop_Eyelid_L/R`, `Prop_Brow_L/R`, `Prop_Mouth_Smile`, `Prop_Mouth_O`) and exporting `src/avatar/companions/bear-props.glb` + `assets/avatar/catalog-a/companions/bear-v2/props-report.json`.
- **Create:** `tools/avatar/verify_bear_props_glb.mjs` + `tools/avatar/bearPropsGlb.test.ts` — Validates `src/avatar/companions/bear-props.glb` via `gltf-validator` (`0` errors/`0` warnings), size budget (`<= 80 KB` raw / `<= 30 KB` gzip), and exact node-name parity with `companionPropsSpec.json`.
- **Modify:** `tools/blender/catalog/bear_accessories.py` — Replaces ~700 lines of procedural Blender mesh generation with importing `src/avatar/companions/bear-props.glb`, creating virtual socket `Empty` nodes from `companionPropsSpec.json`, and syncing pose/visibility/morphs.
- **Modify:** `src/avatar/companionAccessories.ts`, `src/avatar/companionAccessories.test.ts`, `src/avatar/AvatarModel.tsx` — Replaces ~850 lines of duplicated Three.js geometry/material builders with mounting cloned `bear-props.glb` nodes onto virtual socket `Group`s driven by `companionPropsSpec.json`; loads `bear-props.glb` lazily via Vite `?url` inside `AvatarModel.tsx`; tests against the real `bear-props.glb` via Three.js `GLTFLoader` in Node.
- **Modify:** `docs/avatar-workflow.md`, `.agents/skills/blender-avatar-pipeline/SKILL.md`, `ROADMAP.md` — Documents the fast incremental/parallel workflow and single-source `bear-props.glb` pipeline.

---

## Phase 1 — Option 1: Fast Incremental, Parallel & Multi-Angle Pipeline

### Task 1: Base Mesh/Bake Cache & Incremental Clip Patching

**Files:**
- Create: `tools/avatar/bearBuildCache.mjs`
- Test: `tools/avatar/bearBuildCache.test.ts`
- Create: `tools/blender/catalog/build_bear_base.py`
- Modify: `tools/blender/catalog/build_generated_bear_celebration.py:2128-2375`

**Interfaces:**
- Produces (`tools/avatar/bearBuildCache.mjs`):
  - `computeBaseBakeKey({ sourceGlbSha256: string, commonPySha256: string, baseBuilderSha256: string, decimateRatio: number }): string`
  - `isBaseBakeFresh(reportPath: string, expectedKey: string): boolean`
- Produces (`tools/blender/catalog/build_bear_base.py` CLI):
  - `--glb <path> --design <path> --output-dir <path>` → writes `base-baked.blend` and `base-baked-report.json` (containing `cache_key`, `input_sha256`, `decimation`, `bake`, `brow_cleanup`, `jaw_open`, `fist_keys`).
- Produces (`tools/blender/catalog/build_generated_bear_celebration.py` CLI extensions):
  - `--base-blend <path>`: opens `base-baked.blend` instead of re-importing/baking `rigged.glb`.
  - `--patch-blend <path>`: opens an existing `celebration.blend`, preserves untouched `Actions`/`NLA` tracks, replaces only `--only-clips`, removes stale matching NLA strips before re-creating them, resets active action to `celebrate` frame 0, saves, and exports `celebration.glb`.
  - `--skip-renders`: skips Cycles review PNG rendering after exporting `celebration.glb`.
  - `--review-samples <int>` (default `24`): overrides `scene.cycles.samples` for review PNGs.

- [ ] **Step 1: Write failing unit tests for base-bake cache key and freshness**

Create `tools/avatar/bearBuildCache.test.ts` testing:
1. `computeBaseBakeKey()` returns a 64-hex SHA-256 string that changes whenever `sourceGlbSha256`, `commonPySha256`, `baseBuilderSha256`, or `decimateRatio` changes, and stays identical for equal inputs.
2. `isBaseBakeFresh()` returns `true` only when `base-baked-report.json` AND sibling `base-baked.blend` both exist and `report.cache_key === expectedKey`, and `false` when missing, malformed JSON, or key-mismatched.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tools/avatar/bearBuildCache.test.ts`
Expected: FAIL (`Cannot find module './bearBuildCache.mjs'`).

- [ ] **Step 3: Implement `tools/avatar/bearBuildCache.mjs`**

Implement `computeBaseBakeKey(params)` (canonical JSON SHA-256) and `isBaseBakeFresh(reportPath, expectedKey)` (checking both `reportPath` and sibling `base-baked.blend`).

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tools/avatar/bearBuildCache.test.ts`
Expected: PASS (all cases green).

- [ ] **Step 5: Create `tools/blender/catalog/build_bear_base.py`**

Extract the static mesh/bake/morph setup from `build_generated_bear_celebration.py` lines 2138–2180 (`import_scene.gltf`, `clean_sculpted_eyebrows`, `decimate_and_normalize_skin`, `reunwrap_and_bake_from_source`, `clean_baked_forehead`, `add_jaw_open_shape_key`, `add_fist_shape_keys`, orphan purge) into `build_bear_base.py`. Save `base-baked.blend` and `base-baked-report.json` with `cache_key` matching `computeBaseBakeKey` (`sha256` of canonical JSON with sorted keys matching `bearBuildCache.mjs`).

- [ ] **Step 6: Extend `tools/blender/catalog/build_generated_bear_celebration.py`**

Add `--base-blend`, `--patch-blend`, `--skip-renders`, and `--review-samples` (default `24`):
- When `--base-blend` is provided: `bpy.ops.wm.open_mainfile` on `--base-blend`, read sibling `base-baked-report.json` stats if present, clear any stray actions/NLA, and proceed directly to clip building.
- When `--patch-blend` is provided: require `--only-clips`; `bpy.ops.wm.open_mainfile` on `--patch-blend`; for each clip in `only_clips`, remove existing `bpy.data.actions[clip]` and any `nla_track` with `track.name == clip` before re-authoring it (Review Focus #1); keep all other actions/NLA tracks intact; set `arm.animation_data.action = bpy.data.actions['celebrate']` at frame 0 before saving and exporting `celebration.glb`.
- Allow writing into `--output-dir` when `--patch-blend` is explicitly targeting a new output directory (keep non-empty directory guard unless `--overwrite` is not needed; always write to a clean output dir or staging file).
- When `--skip-renders` is passed: skip lines 2254–2333 and write `views: {}` in `celebration-report.json`.

- [ ] **Step 7: Verify end-to-end base cache + 1-clip patch speed & equivalence**

Run:
```bash
rm -rf /tmp/test-bear-base /tmp/test-bear-patch && \
python3 tools/avatar/blender_queue.py -- /home/skclaw/.local/bin/blender --background --python-exit-code 1 \
  --python tools/blender/catalog/build_bear_base.py -- \
  --glb assets/avatar/catalog-a/companions/bear-v2/revisions/meshy-rig-v1/rigged.glb \
  --design assets/avatar/catalog-a/companions/bear-v2/motion-design.json \
  --output-dir /tmp/test-bear-base && \
python3 tools/avatar/blender_queue.py -- /home/skclaw/.local/bin/blender --background --python-exit-code 1 \
  --python tools/blender/catalog/build_generated_bear_celebration.py -- \
  --glb assets/avatar/catalog-a/companions/bear-v2/revisions/meshy-rig-v1/rigged.glb \
  --design assets/avatar/catalog-a/companions/bear-v2/motion-design.json \
  --patch-blend assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-v10/celebration.blend \
  --only-clips=clap --skip-renders --output-dir /tmp/test-bear-patch && \
node tools/avatar/audit_bear_animation_quality.mjs --glb /tmp/test-bear-patch/celebration.glb
```
Expected: `base-baked.blend` builds cleanly; `--patch-blend --only-clips=clap --skip-renders` completes in `< 15s`, exports all `35` clips (not 1, not 36), `warningCount: 0`, and `celebrate` remains active at frame 0. Clean up `/tmp/test-bear-base` and `/tmp/test-bear-patch`.

- [ ] **Step 8: Commit**

```bash
git add tools/avatar/bearBuildCache.mjs tools/avatar/bearBuildCache.test.ts \
  tools/blender/catalog/build_bear_base.py tools/blender/catalog/build_generated_bear_celebration.py
git commit -m "perf(avatar): cache baked bear base mesh and support incremental clip patching"
```

---

### Task 2: Parallel & Tiered 120 Hz Verification (`verify_bear_pipeline.mjs`)

**Files:**
- Modify: `tools/avatar/bearBuildCache.mjs` (add shard partition + report merge pure functions)
- Modify: `tools/avatar/bearBuildCache.test.ts` (add shard partition & merge tests)
- Modify: `tools/blender/catalog/verify_generated_bear_motion.py:57-155`
- Modify: `tools/blender/catalog/audit_generated_bear_clearance.py:22-169`
- Create: `tools/avatar/verify_bear_pipeline.mjs`

**Interfaces:**
- Produces (`tools/avatar/bearBuildCache.mjs`):
  - `partitionClips(clipNames: string[], workerCount: number): string[][]` — round-robin balanced distribution keeping `celebrate` in shard 0.
  - `mergeParityShardReports(shards: ParityReport[]): ParityReport` — validates matching `blend_sha256`, `glb_sha256`, `samples_sha256`, `positions_sha256`, preserves `celebrate`'s 169 `frames`, sorts `clips` canonically (`celebrate` first, then alphabetical), aggregates `maximum_vertex_error_m`, `minimum_floor_m`, `total_sampled_frames`, and computes `status: 'passed' | 'failed'`.
  - `mergeClearanceShardReports(shards: ClearanceReport[]): ClearanceReport` — validates matching `blend_sha256` and `source_bind_contacts`, preserves `celebrate`'s `frames`, sorts `clips` canonically, aggregates `maximum_new_arm_torso_leg_pairs`, `maximum_new_arm_head_pairs`, `maximum_total_contacts`, `total_sampled_frames`, and computes `status`.
- Produces (`verify_generated_bear_motion.py` & `audit_generated_bear_clearance.py` CLI extensions):
  - `--clips <csv>` (optional; defaults to all clips)
  - `--substeps <1|4>` (default `4` = 120 Hz; `1` = 30 Hz fast dev probe)
- Produces (`tools/avatar/verify_bear_pipeline.mjs` CLI):
  - `--blend <path> --glb <path> --samples <path> --parity-report <path> --clearance-report <path> [--mode=release|fast] [--clips=<csv>] [--workers=<n>]`
  - Invoked **inside** a single outer `python3 tools/avatar/blender_queue.py -- node tools/avatar/verify_bear_pipeline.mjs ...` call; spawns `workers` read-only Blender subprocesses directly (no nested `blender_queue.py`), fails closed if any shard exits non-zero.

- [ ] **Step 1: Write failing unit tests for sharding and report merging**

Extend `tools/avatar/bearBuildCache.test.ts` with tests covering:
1. `partitionClips(35 clips, 4)` returns 4 non-empty balanced shards containing every clip exactly once with `'celebrate'` in shard 0.
2. `mergeParityShardReports()` produces canonical clip order, exact worst-case `maximum_vertex_error_m`, `minimum_floor_m`, `total_sampled_frames`, preserves `celebrate` `frames`, sets `status: 'failed'` if any shard exceeds `3e-5` m error, and throws on mismatched `blend_sha256` or missing `celebrate` (Review Focus #2).
3. `mergeClearanceShardReports()` aggregates `maximum_new_arm_torso_leg_pairs`, `maximum_new_arm_head_pairs`, `maximum_total_contacts`, fails if any shard has `> 0` arm contacts, and throws on mismatched `blend_sha256` (Review Focus #2).

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tools/avatar/bearBuildCache.test.ts`
Expected: FAIL (`partitionClips` / `mergeParityShardReports` / `mergeClearanceShardReports` not exported).

- [ ] **Step 3: Implement sharding & merge helpers in `tools/avatar/bearBuildCache.mjs`**

Add `partitionClips`, `mergeParityShardReports`, and `mergeClearanceShardReports` with strict `blend_sha256` / `glb_sha256` / `positions_sha256` checks and exact field preservation matching `publish_bear_companion.mjs`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tools/avatar/bearBuildCache.test.ts`
Expected: PASS.

- [ ] **Step 5: Add `--clips` and `--substeps` to `verify_generated_bear_motion.py` and `audit_generated_bear_clearance.py`**

- In `verify_generated_bear_motion.py`: add `--clips` (default `''`) and `--substeps` (`choices=[1, 4]`, default `4`). When `--substeps 1`, evaluate only integer frames (`frame % 1 == 0`) while still seeking the corresponding byte offsets in `positions.bin` (`stride * 4` per skipped frame). When `--clips` is provided, filter `clip_entries` to those clips (still initializing KDTree correspondence on the first evaluated frame of the first entry); shards that omit `'celebrate'` emit `primary_frames = []` and `frame_count = 0` so `mergeParityShardReports()` cleanly takes `frames` and `frame_count = 169` from shard 0.
- In `audit_generated_bear_clearance.py`: add `--clips` (default `''`) and `--substeps` (`choices=[1, 4]`, default `4`). Step `frame = index / args.substeps` for `range(end_frame * args.substeps + 1)`; shards that omit `'celebrate'` emit `celebrate_rows = []` and `frame_count = 0` for `mergeClearanceShardReports()`. Keep default behavior (`--clips '' --substeps 4`) 100% identical to current canonical 120 Hz output.

- [ ] **Step 6: Create `tools/avatar/verify_bear_pipeline.mjs`**

Read `samples.json` clip list, compute shards via `partitionClips(clips, workers)` (`workers = min(4, availableParallelism)`), spawn read-only Blender workers for parity shards and clearance shards via `child_process.spawn` with `--python-exit-code 1` (failing immediately if any worker exits non-zero), merge outputs via `mergeParityShardReports` and `mergeClearanceShardReports`, and write canonical `--parity-report` and `--clearance-report`. Support `--mode=fast` (`--substeps 1`, optional `--clips`).

- [ ] **Step 7: Verify parallel runner on `celebration-v10` (fast 30 Hz + full 120 Hz parity with existing reports)**

Run:
```bash
python3 tools/avatar/blender_queue.py -- node tools/avatar/verify_bear_pipeline.mjs \
  --blend assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-v10/celebration.blend \
  --glb assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-v10/web-v1/model.glb \
  --samples assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-v10/web-v1/runtime-samples/samples.json \
  --parity-report /tmp/test-fast-parity.json \
  --clearance-report /tmp/test-fast-clearance.json \
  --mode=fast --clips=celebrate,clap,jump,listen,march,wiggle
```
Expected: Completes in `< 30s`, outputs `status: "passed"`, `0/0` arm contacts, `maximum_vertex_error_m <= 3e-5`. Then verify 120 Hz `--mode=release` on `--clips=celebrate,clap` produces identical `frame_count: 169` and exact `publish_bear_companion.mjs`-compatible keys. Clean up `/tmp/test-fast-*.json`.

- [ ] **Step 8: Commit**

```bash
git add tools/avatar/bearBuildCache.mjs tools/avatar/bearBuildCache.test.ts \
  tools/blender/catalog/verify_generated_bear_motion.py \
  tools/blender/catalog/audit_generated_bear_clearance.py \
  tools/avatar/verify_bear_pipeline.mjs
git commit -m "perf(avatar): add tiered and parallelized parity and clearance verification"
```

---

### Task 3: Multi-Angle & Close-Up Peak Review Grid (`render_clip_review_grid.py`)

**Files:**
- Create: `tools/blender/catalog/bear_review_regions.py` (pure Python, zero `bpy` import)
- Create: `tools/blender/catalog/render_clip_review_grid.py`
- Test: `tools/avatar/bearReviewGrid.test.ts`

**Interfaces:**
- Produces (`tools/blender/catalog/bear_review_regions.py`):
  - `select_closeup_region(clip_name: str) -> Literal['head', 'hands', 'hem', 'front_upper']`
  - `clamp_review_width(width: int) -> int` (clamps `<= 320`, divisible by 3)
  - CLI `python3 tools/blender/catalog/bear_review_regions.py --describe` prints JSON mapping for Node/Vitest verification without launching Blender.
- Produces (`tools/blender/catalog/render_clip_review_grid.py` CLI):
  - `--blend <path> --clips <csv> --output-dir <path> [--samples <int, default 8>] [--width <int, default 318>]`
  - For each clip, renders 3 peak-frame panels (`front`, `three-quarter`, and `select_closeup_region(clip)` close-up) and composites them side-by-side into `<clip>-grid-320.png` (exact width `<= 320px`, using `numpy` + `bpy.data.images` — zero new deps) plus `review-grid-report.json`.

- [ ] **Step 1: Write failing test for close-up target mapping and PNG width guard**

Create `tools/avatar/bearReviewGrid.test.ts` invoking `python3 tools/blender/catalog/bear_review_regions.py --describe` and asserting:
- `clap`, `march`, `wiggle`, `high_five`, `search`, `wave` map to `'hands'`; `listen`, `rule_surprise`, `perfect_crown`, `think`, `bow`, `flex`, `sleepy_yawn`, `peekaboo` map to `'head'`; `jump`, `walk`, `finale` map to `'hem'`; unknown clips default to `'front_upper'`.
- `clamp_review_width(640) <= 320` and `clamp_review_width(318) === 318`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tools/avatar/bearReviewGrid.test.ts`
Expected: FAIL (`bear_review_regions.py` not found).

- [ ] **Step 3: Implement `tools/blender/catalog/bear_review_regions.py` and `tools/blender/catalog/render_clip_review_grid.py`**

Implement camera framing presets (`front`, `three-quarter`, plus tight ortho close-up cameras for `head` (`target z=1.55, ortho_scale=1.05`), `hands` (`target z=1.08, ortho_scale=1.25`), `hem` (`target z=0.72, ortho_scale=1.15`), `front_upper` (`target z=1.25, ortho_scale=1.55`)), attach studio accessories via `create_studio_accessories`/`set_active_studio_accessory`, render each panel at `106×136` (`samples=8`), stitch horizontally into a single `318×136` (`<= 320px`) PNG using `numpy` + `bpy.data.images.new()`, and write `review-grid-report.json`.

- [ ] **Step 4: Run test & smoke-render 2 clips on `celebration-v10`**

Run:
```bash
npx vitest run tools/avatar/bearReviewGrid.test.ts && \
rm -rf /tmp/test-review-grid && \
python3 tools/avatar/blender_queue.py -- /home/skclaw/.local/bin/blender --background --python-exit-code 1 \
  --python tools/blender/catalog/render_clip_review_grid.py -- \
  --blend assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-v10/celebration.blend \
  --clips=clap,march --output-dir /tmp/test-review-grid
```
Expected: Unit test PASS; renders `/tmp/test-review-grid/clap-grid-320.png` and `march-grid-320.png` (`318×136`, `<= 320px`) in `< 15s` total. Inspect both `<= 320px` PNGs via `read_file` to confirm clear front + 3/4 + close-up framing, then remove `/tmp/test-review-grid`.

- [ ] **Step 5: Commit**

```bash
git add tools/blender/catalog/bear_review_regions.py tools/blender/catalog/render_clip_review_grid.py tools/avatar/bearReviewGrid.test.ts
git commit -m "feat(avatar): add multi-angle and close-up 320px peak review grid renderer"
```

---

### Task 4: Canonical Revision Orchestrator (`build_bear_revision.mjs`)

**Files:**
- Create: `tools/avatar/build_bear_revision.mjs`
- Modify: `package.json` (add `"avatar:bear:build": "node tools/avatar/build_bear_revision.mjs"`)
- Test: `tools/avatar/bearBuildCache.test.ts` (add CLI plan/dry-run unit test)

**Interfaces:**
- Consumes: `computeBaseBakeKey`, `isBaseBakeFresh` (`tools/avatar/bearBuildCache.mjs`), `build_bear_base.py`, `build_generated_bear_celebration.py`, `optimize_generated_bear.mjs`, `sample_generated_bear_runtime.mjs`, `verify_bear_pipeline.mjs`, `render_bear_still.py`, `render_clip_review_grid.py`.
- Produces (`tools/avatar/build_bear_revision.mjs` CLI):
  - `--revision <name>` (e.g., `celebration-v11`), `--mode=fast|release` (default `fast`), `[--clips=<csv>]`, `[--patch-from=<prev-revision>]`, `[--workers=<n>]`, `[--dry-run]`
  - Always writes inside canonical `assets/avatar/catalog-a/companions/bear-v2/revisions/<revision>/` (and shared cache `assets/avatar/catalog-a/companions/bear-v2/cache/base-baked/`) so every generated report passes `publish_bear_companion.mjs` on the first try without `/tmp` path drift.
  - `--dry-run` prints the exact JSON step plan (cache hit vs miss, commands, canonical paths) without invoking Blender.

- [ ] **Step 1: Write failing test for `build_bear_revision.mjs --dry-run`**

Add a test in `tools/avatar/bearBuildCache.test.ts` invoking `node tools/avatar/build_bear_revision.mjs --revision=celebration-test --mode=fast --clips=clap --dry-run` and asserting:
- Exit code `0`, valid JSON plan output.
- All output paths start with `assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-test/`.
- Rejects path-traversal revision names (`../evil`, `/tmp/foo`) with non-zero exit.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tools/avatar/bearBuildCache.test.ts`
Expected: FAIL (`build_bear_revision.mjs` not found).

- [ ] **Step 3: Implement `tools/avatar/build_bear_revision.mjs` and add npm script**

Validate `--revision` against `/^[a-z0-9][a-z0-9-]*$/`. Compute base cache key; include `build_bear_base.py` step only when `!isBaseBakeFresh(...)`. Chain motion build (`--base-blend` or `--patch-blend`), `optimize_generated_bear.mjs`, `runtime-contract.json` hash binding, `sample_generated_bear_runtime.mjs`, `verify_bear_pipeline.mjs`, `audit_bear_animation_quality.mjs`, and (in `release` mode) `render_bear_still.py` (`--camera-distance 5.85`) or (in `fast` mode) `render_clip_review_grid.py`. Wrap the Blender steps under a single outer `blender_queue.py` invocation (never nested).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tools/avatar/bearBuildCache.test.ts tools/avatar/publish_bear_companion.test.ts`
Expected: PASS (`bearBuildCache.test.ts` + all `140/140` `publish_bear_companion.test.ts` green).

- [ ] **Step 5: Commit**

```bash
git add tools/avatar/build_bear_revision.mjs tools/avatar/bearBuildCache.test.ts package.json
git commit -m "feat(avatar): add canonical incremental bear revision build orchestrator"
```

---

## Phase 2 — Option 2: Single-Source-of-Truth glTF Props + Virtual Bone Sockets

### Task 5: Shared Declarative Socket & Prop Spec (`companionPropsSpec.json`)

**Files:**
- Create: `src/avatar/companionPropsSpec.json`
- Create: `src/avatar/companionPropsSpec.ts`
- Test: `src/avatar/companionPropsSpec.test.ts`

**Interfaces:**
- Produces (`src/avatar/companionPropsSpec.json` — read by both TypeScript and Python):
  - `schemaVersion: 1`
  - `sockets`: map of `SocketName` → `{ parentBone: 'Head' | 'RightHand' | 'LeftHand', position: [number, number, number], rotationEulerXYZ: [number, number, number] }` covering:
    - `Socket_HeadCrown` (`Head`, `[0, 74.2, 1.0]`, `[-0.08, 0, 0]`)
    - `Socket_HeadHat` (`Head`, `[0, 72.8, 0.4]`, `[-0.05, 0, 0]`)
    - `Socket_HeadBulb` (`Head`, `[0, 84.5, 4.0]`, `[0, 0, 0]`)
    - `Socket_HeadMask` (`Head`, `[0, 36.2, 36.0]`, `[0, 0, 0]`)
    - `Socket_HeadFace` (`Head`, `[0, 0, 0]`, `[0, 0, 0]`) — anchor for eyelids, brows, and mouth shells
    - `Socket_RightSearch` (`RightHand`, `[-6.0, 22.0, 6.0]`, `[0, 0, 0]`)
    - `Socket_RightFlagGrip` (`RightHand`, `[-5.2, 13.5, -14.0]`, `[0, 0, 0]`)
    - `Socket_RightMaracaGrip` (`RightHand`, `[-5.2, 13.5, -10.0]`, `[0, 0, 0]`)
    - `Socket_LeftMaracaGrip` (`LeftHand`, `[5.2, 13.5, -10.0]`, `[0, 0, 0]`)
  - `props`: array of `{ id, nodeName, socket, clips, fadeIn, fadeOut, behavior }` for all 8 clip props (`searchGlass`, `thinkBulb`, `flexMask`, `bowHat`, `marchFlag`, `wiggleLeftMaraca`, `wiggleRightMaraca`, `perfectCrown`).
  - `facialNodes`: exact node names in `bear-props.glb` (`Prop_Eyelid_L`, `Prop_Eyelid_R`, `Prop_Brow_L`, `Prop_Brow_R`, `Prop_Mouth_Smile`, `Prop_Mouth_O` — each authored around its own local `(0, 0, 0)` pivot so runtime rotation/scale pivots cleanly) and shared socket-relative offsets/constants (`eyelidLeftOffset`, `eyelidRightOffset`, `eyelidOpenRotX`, `eyelidClosedRotX`, `eyelidLeftYawRad`, `eyelidRightYawRad`, `browLeftOffset`, `browRightOffset`, `browBaseRotZ`, `browRestSlopeRad`, `browLeftYawRad`, `browRightYawRad`, `mouthPivotY`).
- Produces (`src/avatar/companionPropsSpec.ts`):
  - `COMPANION_PROPS_SPEC: CompanionPropsSpec`
  - `validateCompanionPropsSpec(spec: unknown): CompanionPropsSpec`

- [ ] **Step 1: Write failing tests for `companionPropsSpec`**

Create `src/avatar/companionPropsSpec.test.ts` verifying:
1. Every socket `parentBone` is in the 24-bone `generatedBones` set (`Head`, `RightHand`, `LeftHand`).
2. Every prop `socket` exists in `spec.sockets`, every `nodeName` is unique, and every `clip` in `prop.clips` exists in `COMPANION_CLIP_NAMES` (`src/avatar/avatarFrameloop.ts`).
3. All 6 facial node names are unique and non-empty.
4. `validateCompanionPropsSpec()` throws on unknown socket reference or duplicate `nodeName`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/avatar/companionPropsSpec.test.ts`
Expected: FAIL (`Cannot find module './companionPropsSpec'`).

- [ ] **Step 3: Create `src/avatar/companionPropsSpec.json` and `src/avatar/companionPropsSpec.ts`**

Copy the exact verified `celebration-v10` socket coordinates, prop clip bindings, and facial constants from `src/avatar/companionAccessories.ts` / `tools/blender/catalog/bear_accessories.py` into `companionPropsSpec.json`, and implement `validateCompanionPropsSpec()` in `companionPropsSpec.ts`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/avatar/companionPropsSpec.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/avatar/companionPropsSpec.json src/avatar/companionPropsSpec.ts src/avatar/companionPropsSpec.test.ts
git commit -m "feat(avatar): add shared declarative socket and prop spec for Blender and Three.js"
```

---

### Task 6: Single-Source Blender Prop Pack Builder (`bear-props.glb`)

**Files:**
- Create: `tools/blender/catalog/build_bear_props.py`
- Create: `src/avatar/companions/bear-props.glb` (generated output)
- Create: `tools/avatar/verify_bear_props_glb.mjs`
- Test: `tools/avatar/bearPropsGlb.test.ts`

**Interfaces:**
- Consumes: `src/avatar/companionPropsSpec.json`
- Produces:
  - `src/avatar/companions/bear-props.glb`: single Y-up glTF 2.0 binary containing all 8 prop root nodes (`Prop_SearchGlass`, `Prop_ThinkBulb` with child `Prop_ThinkBulb_Rays`, `Prop_FlexMask`, `Prop_BowHat`, `Prop_MarchFlag`, `Prop_Maraca_L`, `Prop_Maraca_R`, `Prop_PerfectCrown`) and all 6 facial nodes (`Prop_Eyelid_L`, `Prop_Eyelid_R`, `Prop_Brow_L`, `Prop_Brow_R`, `Prop_Mouth_Smile`, `Prop_Mouth_O`) authored in local socket space (centimetre scale matching bear bone local units: `1.0` unit = `1 cm` in bone space, or exact `0.01` scale verified against `Bear_fixed_outfit` armature scale — document and assert exact scale factor in `verify_bear_props_glb.mjs`!).
  - `tools/avatar/verify_bear_props_glb.mjs`: verifies `gltf-validator` (`0` errors, `0` warnings), raw bytes `<= 80,000`, gzip bytes `<= 30,000`, and that every `nodeName` in `companionPropsSpec.json` (`props`, `Prop_ThinkBulb_Rays`, and `facialNodes`) exists in `bear-props.glb` with non-empty geometry and valid bounding boxes.

- [ ] **Step 1: Write failing validator test `tools/avatar/bearPropsGlb.test.ts`**

Write tests asserting `verifyBearPropsGlb('src/avatar/companions/bear-props.glb')` returns `{ status: 'passed', errors: 0, warnings: 0, missingNodes: [] }` with `bytes <= 80_000` and `gzipBytes <= 30_000`, and rejects a GLB missing a required node name.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tools/avatar/bearPropsGlb.test.ts`
Expected: FAIL (`verify_bear_props_glb.mjs` / `bear-props.glb` missing).

- [ ] **Step 3: Implement `tools/avatar/verify_bear_props_glb.mjs`**

Export `verifyBearPropsGlb(glbPath)` using `@gltf-transform/core` (`NodeIO`) + `gltf-validator` + `zlib.gzipSync` and reading `src/avatar/companionPropsSpec.json` to assert every expected node exists and has non-zero primitives/vertices. Also support CLI execution (`node tools/avatar/verify_bear_props_glb.mjs`).

- [ ] **Step 4: Implement `tools/blender/catalog/build_bear_props.py` and generate `src/avatar/companions/bear-props.glb`**

Move the authoritative Blender geometry & PBR material builders currently in `tools/blender/catalog/bear_accessories.py` (`build_magnifying_glass`, `build_lightbulb` with child `Prop_ThinkBulb_Rays`, `build_superhero_mask` + strap, `build_top_hat`, `build_pennant_flag`, `build_maraca` L/R, `build_perfect_crown`, `build_eyelid` L/R, `build_brow` L/R, `build_mouth_smile`, `build_mouth_o`) into `build_bear_props.py`. Keep every prop root at origin `(0, 0, 0)` in its local socket frame (in exact bear bone-space units, verified against `companionPropsSpec.json`), apply transforms cleanly, export `src/avatar/companions/bear-props.glb` (with `export_yup=True` standard glTF), and write `assets/avatar/catalog-a/companions/bear-v2/props-report.json`.

- [ ] **Step 5: Generate and validate `src/avatar/companions/bear-props.glb`**

Run:
```bash
python3 tools/avatar/blender_queue.py -- /home/skclaw/.local/bin/blender --background --python-exit-code 1 \
  --python tools/blender/catalog/build_bear_props.py -- \
  --spec src/avatar/companionPropsSpec.json \
  --output src/avatar/companions/bear-props.glb \
  --report assets/avatar/catalog-a/companions/bear-v2/props-report.json && \
npx vitest run tools/avatar/bearPropsGlb.test.ts
```
Expected: `bear-props.glb` builds cleanly (`<= 80 KB` raw / `<= 30 KB` gzip, `0` glTF errors, `0` warnings) and `bearPropsGlb.test.ts` PASSES.

- [ ] **Step 6: Commit**

```bash
git add tools/blender/catalog/build_bear_props.py tools/avatar/verify_bear_props_glb.mjs \
  tools/avatar/bearPropsGlb.test.ts src/avatar/companions/bear-props.glb
git commit -m "feat(avatar): generate single-source bear-props.glb pack from Blender"
```

---

### Task 7: Refactor Blender Studio Accessories (`bear_accessories.py`) to Import `bear-props.glb`

**Files:**
- Modify: `tools/blender/catalog/bear_accessories.py` (shrink from ~900 lines → ~220 lines)

**Interfaces:**
- Consumes: `src/avatar/companionPropsSpec.json`, `src/avatar/companions/bear-props.glb`
- Produces: Identical public Blender studio API (`create_studio_accessories(arm, include_facial=True)`, `set_active_studio_accessory(props, clip_name, normalized_progress=None, elapsed_seconds=0.0)`, `attach_bear_accessories`, `sync_bear_accessories`) so `build_generated_bear_celebration.py`, `render_bear_still.py`, and `render_clip_review_grid.py` require zero caller changes.

- [ ] **Step 1: Refactor `tools/blender/catalog/bear_accessories.py` to import `bear-props.glb` and mount on virtual sockets**

- Load `src/avatar/companionPropsSpec.json` via `json.loads`.
- In `attach_bear_accessories(arm, include_facial=True)`:
  1. Instantiate one Blender `Empty` per socket in `spec['sockets']`, bone-parented to `socket['parentBone']` with tail-compensation `(pos[0], -bone.length + pos[1], pos[2])` and `rotation_euler` (Review Focus #5).
  2. Import `src/avatar/companions/bear-props.glb` once via `bpy.ops.import_scene.gltf`, isolate imported objects, parent each named prop/facial node to its socket `Empty` at identity local transform, and set `hide_viewport = hide_render = True`.
- Keep the pure pose math (`compute_prop_scale`, `compute_bow_hat_pose`, `compute_mouth_pose`, `compute_blink_amount`, `compute_brow_pose`) and `sync_bear_accessories()` driving visibility, `thinkBulb` bob/ray rotation, `bowHat` pose, eyelids/brows/mouth swap, and `jaw_open`/`fist_left`/`fist_right` shape keys.

- [ ] **Step 2: Render close-up review grids for all prop & facial clips and verify visually**

Run:
```bash
rm -rf /tmp/test-blender-gltf-props && \
python3 tools/avatar/blender_queue.py -- /home/skclaw/.local/bin/blender --background --python-exit-code 1 \
  --python tools/blender/catalog/render_clip_review_grid.py -- \
  --blend assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-v10/celebration.blend \
  --clips=flex,bow,march,wiggle,perfect_crown,think,search,rule_surprise \
  --output-dir /tmp/test-blender-gltf-props
```
Expected: All 8 `318×136` (`<= 320px`) multi-angle grids render with exit code `0`. Visually inspect every grid via `read_file` to verify zero axis-flip, zero scale mismatch, zero clipping, and identical visual quality to `celebration-v10`. Remove `/tmp/test-blender-gltf-props`.

- [ ] **Step 3: Commit**

```bash
git add tools/blender/catalog/bear_accessories.py
git commit -m "refactor(avatar): load studio accessories from single-source bear-props.glb"
```

---

### Task 8: Refactor Three.js Runtime (`companionAccessories.ts` + `AvatarModel.tsx`) & End-to-End Verification

**Files:**
- Modify: `src/avatar/companionAccessories.ts` (shrink from ~1,390 lines → ~380 lines)
- Modify: `src/avatar/companionAccessories.test.ts`
- Modify: `src/avatar/AvatarModel.tsx`
- Modify: `docs/avatar-workflow.md`, `.agents/skills/blender-avatar-pipeline/SKILL.md`, `ROADMAP.md`

**Interfaces:**
- Consumes: `src/avatar/companionPropsSpec.ts`, `src/avatar/companions/bear-props.glb?url` (loaded lazily via `useGLTF` inside `AvatarModel.tsx`).
- Produces (`src/avatar/companionAccessories.ts`):
  - `CompanionAccessorySyncOptions` extended with optional `propsTemplate?: Object3D | null`.
  - `syncCompanionAccessories(scene, clipName, normalizedProgress, elapsedSeconds, options)`:
    - Mounts virtual socket `Group`s (`Socket_*`) onto `Head`, `RightHand`, `LeftHand` once per scene from `COMPANION_PROPS_SPEC.sockets`.
    - When `options.propsTemplate` is provided and props are not yet attached, clones each named node from `propsTemplate` (`node.clone(true)`) without mutating `propsTemplate` (Review Focus #4), mounts it under its socket `Group`, and sets initial visibility `false`.
    - When `options.propsTemplate` is absent/null, skips prop mesh mounting gracefully without throwing while still actuating `jaw_open`, `fist_left`, `fist_right` morph targets (Review Focus #3).
    - Removes all ~850 lines of duplicated procedural `BufferGeometry` / material builders (`buildSuperheroMaskGeometry`, `buildMaskStrapGeometry`, `buildWavyPennantGeometry`, `buildScallopedCrownGeometry`, `buildCurvedMouthShellGeometry`, `createMagnifyingGlass`, `createLightbulb`, `createTopHat`, `createPennantFlag`, `createMaraca`, `createPerfectCrown`, `createEyelid`, `createBrow`, `createMouthGroup`).

- [ ] **Step 1: Update `src/avatar/companionAccessories.test.ts` to test real `bear-props.glb` mounting, clone isolation, and graceful fallback**

Add/update tests in `src/avatar/companionAccessories.test.ts`:
1. Load actual `src/avatar/companions/bear-props.glb` once in `beforeAll` via Three.js `GLTFLoader` in Node (zero mocks!).
2. Verify mounting all 8 props + 6 facial nodes onto virtual socket `Group`s (`Socket_*`), verifying visibility/scale/rotation across `search`, `think`, `flex`, `bow`, `march`, `wiggle`, `perfect_crown`, `rule_surprise`, and `idle`.
3. Verify clone isolation: mounting into two separate bear scenes leaves `propsTemplate` untouched and toggling `march` on scene A does not show `Prop_MarchFlag` on scene B (Review Focus #4).
4. Verify graceful fallback: calling `syncCompanionAccessories` without `propsTemplate` does not throw and still drives `jaw_open`, `fist_left`, `fist_right` morph targets (Review Focus #3).

- [ ] **Step 2: Run test to verify new assertions fail before refactor**

Run: `npx vitest run src/avatar/companionAccessories.test.ts`
Expected: FAIL (`Socket_*` / `propsTemplate` mounting not yet implemented).

- [ ] **Step 3: Refactor `src/avatar/companionAccessories.ts` and wire `bear-props.glb?url` in `src/avatar/AvatarModel.tsx`**

- Refactor `companionAccessories.ts` to build socket `Group`s from `COMPANION_PROPS_SPEC` and clone prop/facial nodes from `propsTemplate`, keeping all pure pose functions (`computePropScale`, `computeBowHatPose`, `computeMouthPose`, `computeBlinkAmount`, `computeBrowPose`, `computeFistPose`) exported identically.
- In `src/avatar/AvatarModel.tsx`: import `bearPropsGlbUrl from './companions/bear-props.glb?url'`, load it with `useGLTF(bearPropsGlbUrl)` alongside the bear model (inside the existing lazy `AvatarScene` chunk), and pass `{ propsTemplate: propsGltf.scene }` into `syncCompanionAccessories(...)` (plus preload `useGLTF.preload(bearPropsGlbUrl)` only when companion is initialized inside `AvatarScene`).

- [ ] **Step 4: Run unit tests, lint, build, and bundle boundary check**

Run:
```bash
npx vitest run src/avatar/companionAccessories.test.ts src/avatar/companionPropsSpec.test.ts tools/avatar/bearPropsGlb.test.ts && \
npm run test:unit && \
npm run lint && \
npm run verify:pure && \
npm run build && \
npm run verify:bundle
```
Expected: All unit tests pass, `0` lint errors, `verify:pure` exits `0`, `verify:bundle` outputs `✓ production bundle boundaries passed` (confirming `AvatarScene` stays lazy and `dist/assets/bear-props-*.glb` is not in `sw.js` precache).

- [ ] **Step 5: Verify WebGL rendering parity (isolated `:3003` + `320px` contact sheets + E2E)**

Start an isolated Vite dev server on `127.0.0.1:3003` (`DISABLE_HMR=true VITE_AVATAR_LOCAL_COMPANION=true VITE_AVATAR_POC_ENABLED=true`), then run:
1. `node tools/avatar/verify_bear_runtime.mjs --base=http://127.0.0.1:3003 --model=assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-v10/web-v1/model.glb --output-dir=/tmp/test-gltf-props-browser` (`status: "passed"`, `30/30`, `0` console/page/network errors).
2. `npx tsx tools/avatar/render_bear_contact_sheets.mjs --base=http://127.0.0.1:3003 --model=assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-v10/web-v1/model.glb --output-dir=artifacts/verification/bear-companion/contact-sheets-gltf-props --clips=flex,bow,march,wiggle,perfect_crown,think,search,rule_surprise --views=front,three-quarter` and visually inspect all `<= 320px` strips via `read_file` to verify 1:1 parity with Blender grids!
3. Stop `:3003` cleanly.
4. Run `npm run test:e2e:dev` and `npm run test:e2e:production-guards`.

- [ ] **Step 6: Update workflow docs, skill, `ROADMAP.md`, and manifest, then commit**

Update `docs/avatar-workflow.md`, `.agents/skills/blender-avatar-pipeline/SKILL.md`, and `ROADMAP.md` (documenting `build_bear_revision.mjs`, `verify_bear_pipeline.mjs`, `render_clip_review_grid.py`, and single-source `bear-props.glb` + `companionPropsSpec.json`), run `npm run assets:manifest && npm run assets:verify` (`{"missing":0,"changed":0,"unlisted":0,"links":0}`), and commit:
```bash
git add src/avatar/companionAccessories.ts src/avatar/companionAccessories.test.ts \
  src/avatar/AvatarModel.tsx docs/avatar-workflow.md \
  .agents/skills/blender-avatar-pipeline/SKILL.md ROADMAP.md assets/avatar/asset-manifest.json
git commit -m "refactor(avatar): mount single-source bear-props.glb on virtual sockets in Three.js"
```
