# Lazy-Loaded Animation Packs & Analytical IK Rig Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Split the monolithic 899 KB bear GLB into a sharper, faster-loading core `model.glb` (`<= 550 KB` gzip, 6 startup clips) plus 3 lazy-loaded geometry-free animation packs (`anim-prompts.glb`, `anim-games.glb`, `anim-rewards.glb`) with zero offline/fallback regressions (Option 3), and replace blind Euler FK hand-tuning with an analytical 2-bone IK + palm-normal solver and a sub-second headless Blender preview/query daemon (Option 4).

**Architecture:** Option 3 adds a deterministic glTF splitter (`split_bear_animation_packs.mjs`) using `@gltf-transform/core` that retains exact float32 animation tracks across a core `model.glb` (unlocking `768×768` WebP `q=76` albedo + `256×256` normal maps) and 3 skeleton-only pack GLBs served via `localCompanionServer.ts` in dev and optional `animationPacks` entries in `bear-v1.json` in production. Runtime loading lives in `companionModelLoader.ts` outside R3F Suspense (never firing `window.reportError`), dynamically registering clips inside `AvatarModel.tsx` while seamlessly falling back via `CLIP_FALLBACKS` during fetches or offline play. Option 4 introduces pure-Python analytical 2-bone limb IK with anatomical clamp + 50/50 forearm/wrist twist distribution (`bear_ik_math.py`), a Blender armature wrapper (`bear_ik_rig.py`: `pose_hand_target`, `pose_foot_target`, `pose_head_look_at`), proof refactoring of `pose_clap`/`pose_listen`/`pose_high_five`, and a private user-only Unix-socket headless Blender daemon (`blender_preview_server.py` + `blender_preview_client.mjs`) answering typed pose-inspection, single-frame BVH clearance, and `<= 320px` render queries in `< 2 s`.

**Tech Stack:** Blender 5.2.2 LTS (`bpy`, Cycles, `mathutils.bvhtree`), Python 3 (`unittest`, `socket`, `json`), Node.js ESM (`@gltf-transform/core`, `gltf-validator`, `tsx`), React 19, TypeScript, Three.js / R3F (`GLTFLoader`, `AnimationMixer`), Vitest, Playwright.

**Spec:** Session retrospective & architectural roadmap agreed with Mr. Tinkleberry on 2026-12-05 (building directly on Options 1 + 2 completed on `feat/avatar-pipeline-v1-gltf-props`).

## Global Constraints

- Work on a dedicated feature branch (`feat/avatar-lazy-packs-and-ik-rig`) in the primary checkout after `feat/avatar-pipeline-v1-gltf-props` is finalized/merged; never commit directly to `main`, never create a worktree without explicit approval, never open a PR unless asked.
- Spend `0` Meshy credits; preserve the exact 24-bone `generatedBones` skeleton, `Bear_fixed_outfit` mesh name, and `jaw_open`/`fist_left`/`fist_right` morph targets.
- Keep `src/avatar/companions/bear-v1.json` backward-compatible: `animationPacks` is strictly optional so monolithic GLBs (`v9`/`v10`) and all `140` existing `publish_bear_companion.test.ts` cases continue passing untouched.
- Never load `anim-*.glb` via R3F `useGLTF`/Suspense (Fiber dispatches `window.reportError` even for boundary-caught errors); load packs through `companionModelLoader.ts` with silent `CLIP_FALLBACKS` degradation on failure/offline.
- Keep Three.js, `bear-props.glb`, and `anim-*.glb` strictly outside the main bundle (`npm run verify:bundle` passes) and excluded from `dist/sw.js` Workbox precache (`src/pwa/pwaConfig.ts` unchanged).
- Keep core `model.glb` `<= 550,000` gzip bytes and each `anim-*.glb` pack `<= 220,000` gzip bytes (`0` glTF-Validator errors and `0` warnings), while maintaining `<= 30 µm` 120 Hz vertex parity and `0/0` BVH arm contacts across all 35 clips.
- Serialize all Blender batch builds through `python3 tools/avatar/blender_queue.py -- ...` with `--python-exit-code 1`; bind `blender_preview_server.py` strictly to a `0600` user-owned Unix domain socket inside `tempfile.gettempdir()` (never TCP `0.0.0.0`) with an idle auto-shutdown timeout.
- Only inspect review PNGs resized to `<= 320px` width.

## Review Focus

1. **Mid-playback clip-pack arrival without action restart or flicker:** When `anim-rewards.glb` resolves while `AvatarModel.tsx` is mid-way through a fallback clip (e.g., `celebrate` standing in for `perfect_crown`), registering the newly arrived `AnimationClip[]` on the active `AnimationMixer` must never reset `idle_breathe` or recreate the `AnimationMixer` (which would snap the skeleton to T-pose for 1 frame).
2. **Track sanitization parity between base GLB and lazy pack GLBs:** Lazy pack clips must pass through the exact same `sanitizeAnimationClips(clips, hipsAnchor, preserveHipsPosition)` filter (`quaternion` + `Hips.position`) as base clips so Hips root anchoring never drifts when switching from a base clip to a pack clip.
3. **Offline / 404 / corrupt animation pack resilience:** If `anim-prompts.glb` fails to download (offline, 404, or truncated bytes), `loadCompanionAnimationPack()` must resolve `[]` without throwing, log a single concise warning, and let `resolveCompanionClipName()` seamlessly play the 4-hop fallback clip already inside core `model.glb` with zero `pageerror` or Sentry reports.
4. **IK singularity, over-extension & twist wraparound:** When `target_world` is farther than `upper_len + lower_len` (full reach) or closer than `|upper_len - lower_len| + margin`, `solve_two_bone_ik()` must smoothly clamp distance inside `[min_reach, max_reach]` (never `math.acos` domain error or NaN), keep elbow bend within `[5°, 135°]`, and choose shortest-arc quaternion signs across consecutive frames so linear glTF keyframe interpolation never flips 360°.
5. **Headless preview daemon orphan & lock hygiene:** `blender_preview_server.py` must clean up its Unix socket on `SIGINT`/`SIGTERM`/idle timeout, reject oversized payloads (`> 1 MB`), refuse arbitrary Python `eval`/`exec` (bounded typed commands only), and never mutate the source `.blend` file on disk.

---

## File Structure

### Phase 1 — Option 3: Separate Base Model + Lazy-Loaded Animation Packs
- **Create:** `src/avatar/companionAnimationPacks.ts` + `src/avatar/companionAnimationPacks.test.ts` — Pure shared mapping of all 35 `COMPANION_CLIP_NAMES` into `core` (6 clips in `model.glb`) and 3 lazy packs (`prompts`: 10, `games`: 9, `rewards`: 10), plus `getAnimationPackForClip(clipName)` and completeness validation.
- **Create:** `tools/avatar/split_bear_animation_packs.mjs` + `tools/avatar/splitBearAnimationPacks.test.ts` — Splits an optimized 35-clip GLB into core `model.glb` (keeping mesh, rig, morphs, crisp textures, and `core` clips) + 3 geometry-free `anim-prompts.glb`, `anim-games.glb`, `anim-rewards.glb` packs; validates each output via `gltf-validator` (`0` errors/`0` warnings) and writes `packs-manifest.json` with exact bytes/gzip/SHA-256/clips.
- **Modify:** `tools/avatar/optimize_generated_bear.mjs` — Adds `--split-packs` flag (default `false` for backward compatibility; when enabled, upgrades texture recipe to `768×768` WebP `q=76` albedo + `256×256` normal + `128×128` MR and invokes `split_bear_animation_packs.mjs`, asserting core `<= 550 KB` gzip and each pack `<= 220 KB` gzip).
- **Modify:** `src/avatar/companionConfig.ts` + `src/avatar/companionConfig.test.ts` — Extends `CompanionManifest` / `CompanionConfig` with optional `animationPacks?: Record<AnimationPackId, CompanionAnimationPackEntry>` (HTTPS URL + 64-hex SHA-256 + positive bytes + clips array); adds local fixture pack URLs (`/__avatar_fixture/anim-<pack>.glb`) when `fixtureEnabled` is true and packs are configured.
- **Modify:** `tools/avatar/localCompanionServer.ts` + `tools/avatar/localCompanionServer.test.ts` — Serves `/__avatar_fixture/anim-<pack>.glb` from `web-v1/anim-<pack>.glb` guarded by `asset-manifest.json` SHA-256 (returning 404 cleanly if the current local revision is monolithic without packs).
- **Modify:** `src/avatar/companionModelLoader.ts` + `src/avatar/companionModelLoader.test.ts` — Adds `createCompanionAnimationPackLoader`, `loadCompanionAnimationPack(url)`, and `getCachedCompanionAnimationPack(url)` outside R3F Suspense, resolving `[]` cleanly on fetch/parse error.
- **Modify:** `src/avatar/AvatarModel.tsx` — Dynamically registers lazily loaded pack `AnimationClip[]` onto the existing `AnimationMixer` (preserving running actions without flicker, passing clips through `sanitizeAnimationClips`), requests the owning pack when an unloaded clip is requested, and pre-warms `prompts`/`rewards` without blocking rendering.
- **Modify:** `tools/avatar/sample_generated_bear_runtime.mjs`, `tools/avatar/build_bear_revision.mjs`, `tools/avatar/publish_bear_companion.mjs`, `tools/avatar/publish_bear_companion.test.ts` — Support verifying split core + pack GLBs at 120 Hz and optionally uploading immutable `avatars/bear-v1/packs/<pack>-<sha256>.glb` blobs when `animationPacks` are present in `optimization-report.json`.

### Phase 2 — Option 4: Analytical IK Control Rig + High-Level Posing API + Headless Preview Daemon
- **Create:** `tools/blender/catalog/bear_ik_math.py` + `tools/avatar/bearIkMath.test.ts` — Pure Python (zero `bpy`) analytical 2-bone limb IK solver with anatomical elbow/knee bend clamps, pole-vector plane orientation, 50/50 forearm/wrist twist distribution, palm-normal + finger-direction wrist alignment, and head look-at quaternion solver, exposed via `--self-test` / JSON CLI for Vitest.
- **Create:** `tools/blender/catalog/bear_ik_rig.py` — Blender armature adapter consuming `bear_ik_math.py`: `pose_hand_target(arm, side, target_world, elbow_pole_hint, palm_normal_world, finger_dir_world, weight=1.0)`, `pose_foot_target(...)`, `pose_head_look_at(...)`, and `measure_pose_summary(arm, mesh)` (returns exact hand positions, palm normals, head/torso clearances, and floor height).
- **Modify:** `tools/blender/catalog/build_generated_bear_celebration.py` — Refactors `pose_clap`, `pose_listen`, and `pose_high_five` to use `pose_hand_target` from `bear_ik_rig.py`, verified via `--patch-blend`, `verify_bear_pipeline.mjs`, and `render_clip_review_grid.py` (`0/0` BVH contacts, `<= 30 µm` parity, crisp `<= 320px` close-up grids).
- **Create:** `tools/avatar/blender_preview_server.py`, `tools/avatar/blender_preview_client.mjs`, `tools/avatar/blenderPreviewServer.test.ts` — Loopback-only `0600` Unix-socket headless Blender daemon holding `celebration.blend` + `bear-props.glb` in RAM and serving bounded typed JSON-RPC commands (`ping`, `inspect_pose`, `test_ik_pose`, `check_frame_clearance`, `render_grid`, `shutdown`) with `< 2 s` turnaround and idle auto-shutdown.
- **Modify:** `docs/avatar-workflow.md`, `.agents/skills/blender-avatar-pipeline/SKILL.md`, `ROADMAP.md` — Documents split animation packs, the IK posing API, and the fast headless preview daemon.

---

## Phase 1 — Option 3: Separate Base Model + Lazy-Loaded Animation Packs

### Task 1: Declarative Pack Partitioning & GLB Pack Splitter (`split_bear_animation_packs.mjs`)

**Files:**
- Create: `src/avatar/companionAnimationPacks.ts`
- Test: `src/avatar/companionAnimationPacks.test.ts`
- Create: `tools/avatar/split_bear_animation_packs.mjs`
- Modify: `tools/avatar/optimize_generated_bear.mjs`
- Test: `tools/avatar/splitBearAnimationPacks.test.ts`

**Interfaces:**
- Produces (`src/avatar/companionAnimationPacks.ts`):
  - `export type CompanionAnimationPackId = 'prompts' | 'games' | 'rewards';`
  - `export const CORE_COMPANION_CLIPS: readonly CompanionClipName[]` (`['celebrate', 'idle', 'idle_breathe', 'wave', 'jump', 'tickle_giggle']`)
  - `export const COMPANION_ANIMATION_PACK_CLIPS: Record<CompanionAnimationPackId, readonly CompanionClipName[]>` (partitioning the remaining 29 clips with zero overlap and 100% coverage of `COMPANION_CLIP_NAMES`)
  - `export function getAnimationPackForClip(clipName: string): CompanionAnimationPackId | 'core' | null`
- Produces (`tools/avatar/split_bear_animation_packs.mjs`):
  - `export async function splitBearAnimationPacks({ inputGlb, outputDir, maxCoreGzipBytes = 550_000, maxPackGzipBytes = 220_000 }): Promise<SplitPacksReport>`
  - Writes `model.glb` (core clips + full mesh/rig/morphs/textures), `anim-prompts.glb`, `anim-games.glb`, `anim-rewards.glb` (geometry/material/texture/skin-free, 24 skeleton nodes + float32 tracks only), and `packs-manifest.json`; validates every GLB with `gltf-validator` (`0` errors, `0` warnings).
- Produces (`tools/avatar/optimize_generated_bear.mjs` extension):
  - Optional `--split-packs` CLI flag: upgrades texture sizing to `768×768` WebP `q=76` albedo + `256×256` normal + `128×128` MR, runs `splitBearAnimationPacks`, and records `animationPacks` metadata in `optimization-report.json`.

- [ ] **Step 1: Write failing unit tests for pack partitioning (`src/avatar/companionAnimationPacks.test.ts`)**

Assert:
1. Union of `CORE_COMPANION_CLIPS` + all 3 `COMPANION_ANIMATION_PACK_CLIPS` equals `COMPANION_CLIP_NAMES` (all 35 clips, zero duplicates, zero omissions).
2. `getAnimationPackForClip('celebrate') === 'core'`, `'listen' === 'prompts'`, `'rule_surprise' === 'games'`, `'march' === 'rewards'`, `'unknown' === null`.
3. Every clip's 4-hop fallback chain in `resolveCompanionClipName()` resolves cleanly to a clip in `CORE_COMPANION_CLIPS` when no lazy packs are loaded yet (Review Focus #3).

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/avatar/companionAnimationPacks.test.ts`
Expected: FAIL (`Cannot find module './companionAnimationPacks'`).

- [ ] **Step 3: Implement `src/avatar/companionAnimationPacks.ts` and verify tests pass**

Run: `npx vitest run src/avatar/companionAnimationPacks.test.ts`
Expected: PASS.

- [ ] **Step 4: Write failing splitter tests (`tools/avatar/splitBearAnimationPacks.test.ts`)**

Test `splitBearAnimationPacks()` on `assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-v10/web-v1/model.glb` into a temp directory, asserting:
- Core `model.glb` has `6` animations (`CORE_COMPANION_CLIPS`), `Bear_fixed_outfit` mesh with `jaw_open`/`fist_left`/`fist_right` morph targets, `0` glTF errors/warnings, and `gzipBytes <= 550_000`.
- Each `anim-<pack>.glb` has `0` meshes, `0` textures, `0` materials, exact expected clip list, `0` glTF errors/warnings, and `gzipBytes <= 220_000`.
- Union of clips across core + 3 packs equals all `35` clips and every animation sampler retains `FLOAT32` output precision.

- [ ] **Step 5: Run test to verify it fails**

Run: `npx vitest run tools/avatar/splitBearAnimationPacks.test.ts`
Expected: FAIL (`split_bear_animation_packs.mjs` missing).

- [ ] **Step 6: Implement `tools/avatar/split_bear_animation_packs.mjs` and add `--split-packs` to `tools/avatar/optimize_generated_bear.mjs`**

Use `@gltf-transform/core` (`NodeIO` + `prune()`) to clone the source document for core (disposing non-core animations) and for each pack (disposing meshes, skins, materials, textures, and non-pack animations, keeping only the 24 skeleton nodes + pack animations, then `prune()` + deduplicating timestamp accessors). Validate every output with `gltf-validator`.

- [ ] **Step 7: Run tests and verify split budgets**

Run: `npx vitest run src/avatar/companionAnimationPacks.test.ts tools/avatar/splitBearAnimationPacks.test.ts`
Expected: PASS (all budgets met, `0` glTF errors/warnings).

- [ ] **Step 8: Commit**

```bash
git add src/avatar/companionAnimationPacks.ts src/avatar/companionAnimationPacks.test.ts \
  tools/avatar/split_bear_animation_packs.mjs tools/avatar/splitBearAnimationPacks.test.ts \
  tools/avatar/optimize_generated_bear.mjs
git commit -m "feat(avatar): add animation pack partitioning and glTF pack splitter"
```

---

### Task 2: Lazy Pack Manifest Schema, Dev Server Routes & Non-Suspending Pack Loader

**Files:**
- Modify: `src/avatar/companionConfig.ts`
- Test: `src/avatar/companionConfig.test.ts` (or create if absent — check existing tests first)
- Modify: `tools/avatar/localCompanionServer.ts`
- Modify: `tools/avatar/localCompanionServer.test.ts`
- Modify: `src/avatar/companionModelLoader.ts`
- Modify: `src/avatar/companionModelLoader.test.ts`

**Interfaces:**
- Consumes: `CompanionAnimationPackId`, `COMPANION_ANIMATION_PACK_CLIPS` (`src/avatar/companionAnimationPacks.ts`).
- Produces (`src/avatar/companionConfig.ts`):
  - `export interface CompanionAnimationPackConfig { url: string; sha256?: string; bytes?: number; clips: readonly string[]; }`
  - `CompanionConfig.animationPacks?: Partial<Record<CompanionAnimationPackId, CompanionAnimationPackConfig>>`
  - `LOCAL_COMPANION_ANIM_PACK_URL(packId: CompanionAnimationPackId): string` (`/__avatar_fixture/anim-${packId}.glb`)
  - `resolveCompanionConfig()` validates optional `animationPacks` (HTTPS URL, 64-hex SHA-256, positive integer bytes, non-empty string clips); rejects malformed entries while staying 100% backward-compatible when `animationPacks` is omitted.
- Produces (`tools/avatar/localCompanionServer.ts`):
  - Serves `GET`/`HEAD` `/__avatar_fixture/anim-(prompts|games|rewards).glb` from `web-v1/anim-<pack>.glb` verified against `asset-manifest.json` SHA-256 (returns `404` cleanly if that pack file does not exist in the current local revision).
- Produces (`src/avatar/companionModelLoader.ts`):
  - `createCompanionAnimationPackLoader(load, onError?)`, `loadCompanionAnimationPack(url): Promise<AnimationClip[]>`, `getCachedCompanionAnimationPack(url): AnimationClip[] | undefined` — caches inflight/resolved clips outside R3F Suspense, degrades silently to `[]` on failure with a single warning (Review Focus #3).

- [ ] **Step 1: Write failing unit tests across config, local server, and pack loader**

Add tests verifying:
1. `resolveCompanionConfig()` accepts legacy manifests without `animationPacks`, accepts valid HTTPS `animationPacks`, and rejects non-HTTPS URLs or invalid SHA-256 inside `animationPacks`.
2. `localCompanionServer` serves manifest-verified `/__avatar_fixture/anim-prompts.glb` with `Cache-Control: no-store` and `model/gltf-binary`, refuses hash mismatch (`409`), and returns `404` cleanly when a pack file is absent.
3. `createCompanionAnimationPackLoader` deduplicates concurrent requests, returns cached clips synchronously via `getLoaded()`, and resolves `[]` without rejecting on fetch/parse error (calling `onError` once).

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/avatar/companionModelLoader.test.ts tools/avatar/localCompanionServer.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement config extension, dev server pack routes, and `loadCompanionAnimationPack`**

Implement changes in `src/avatar/companionConfig.ts`, `tools/avatar/localCompanionServer.ts`, and `src/avatar/companionModelLoader.ts`.

- [ ] **Step 4: Run tests and lint to verify green**

Run: `npx vitest run src/avatar/companionModelLoader.test.ts tools/avatar/localCompanionServer.test.ts src/avatar/companionConfig.test.ts && npm run lint`
Expected: PASS, 0 lint errors.

- [ ] **Step 5: Commit**

```bash
git add src/avatar/companionConfig.ts src/avatar/companionConfig.test.ts \
  tools/avatar/localCompanionServer.ts tools/avatar/localCompanionServer.test.ts \
  src/avatar/companionModelLoader.ts src/avatar/companionModelLoader.test.ts
git commit -m "feat(avatar): add lazy animation pack config, dev route, and non-suspending loader"
```

---

### Task 3: Dynamic Clip Merging & Flicker-Free Lazy Prewarming in `AvatarModel.tsx`

**Files:**
- Modify: `src/avatar/AvatarModel.tsx`
- Modify: `src/avatar/AvatarScene.tsx` (pass `animationPacks` from `CompanionConfig` when present)
- Create: `src/avatar/companionPackRegistry.ts`
- Test: `src/avatar/companionPackRegistry.test.ts`

**Interfaces:**
- Consumes: `getAnimationPackForClip` (`companionAnimationPacks.ts`), `loadCompanionAnimationPack`, `getCachedCompanionAnimationPack` (`companionModelLoader.ts`), `CompanionConfig.animationPacks` (`companionConfig.ts`).
- Produces (`src/avatar/companionPackRegistry.ts`):
  - Pure helper `mergeSanitizedAnimationClips(existingClips: AnimationClip[], incomingClips: AnimationClip[], sanitize: (clips: AnimationClip[]) => AnimationClip[]): { merged: AnimationClip[]; addedNames: string[] }` (deduplicates by `clip.name`, preserves existing clip references so `AnimationMixer` actions are NEVER reset or interrupted — Review Focus #1 & #2).
  - Pure helper `selectPackToFetch(requestedClip: string | null | undefined, availableNames: readonly string[], configuredPacks?: CompanionConfig['animationPacks']): { packId: CompanionAnimationPackId; url: string } | null`.

- [ ] **Step 1: Write failing unit tests for `companionPackRegistry.ts`**

Test:
1. `mergeSanitizedAnimationClips` sanitizes incoming clips via the supplied callback (Review Focus #2), skips duplicate names already in `existingClips`, and preserves exact object identity of every clip already in `existingClips` (so running `AnimationAction`s never restart — Review Focus #1).
2. `selectPackToFetch` returns `null` if `requestedClip` is already available or in `'core'` or `configuredPacks` is absent; returns `{ packId, url }` when `requestedClip` belongs to an unloaded configured pack.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/avatar/companionPackRegistry.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `companionPackRegistry.ts` and wire dynamic pack loading into `AvatarModel.tsx` / `AvatarScene.tsx`**

In `AvatarModel.tsx`:
- Keep one stable `AnimationMixer` per mounted `scene` (do NOT pass a changing array reference to `useAnimations` if that would dispose/recreate the mixer — bind clips incrementally via `mixer.clipAction(clip)` in an action map keyed by `clip.name`, OR preserve `actionsRef` across clip additions!).
- When `selectPackToFetch(animationName, availableNames, animationPacks)` returns a pack:
  - Immediately play the 4-hop fallback clip via `resolveCompanionClipName()` while fetching in `useEffect` via `loadCompanionAnimationPack(url)`.
  - Once resolved, merge via `mergeSanitizedAnimationClips`, update `availableNames`, call `onAnimationsChange`, and if the same `animationName` is still requested and not yet settled, smoothly cross-fade (`0.18s`) into the newly arrived clip (or repaint via `advance()` if `frameloop === 'never'`).
- On offline/404 failure, `loadCompanionAnimationPack` resolves `[]` and the fallback clip continues with zero console errors or `window.reportError`.

- [ ] **Step 4: Verify unit tests, lint, build, and bundle boundaries**

Run:
```bash
npx vitest run src/avatar/companionPackRegistry.test.ts src/avatar/avatarFrameloop.test.ts && \
npm run test:unit && npm run lint && npm run build && npm run verify:bundle
```
Expected: All tests pass, 0 lint errors, `✓ production bundle boundaries passed`.

- [ ] **Step 5: Commit**

```bash
git add src/avatar/companionPackRegistry.ts src/avatar/companionPackRegistry.test.ts \
  src/avatar/AvatarModel.tsx src/avatar/AvatarScene.tsx
git commit -m "feat(avatar): dynamically load and merge lazy animation packs in AvatarModel"
```

---

### Task 4: Split-Pack 120 Hz Verification & Optional Blob Publication Support

**Files:**
- Modify: `tools/avatar/sample_generated_bear_runtime.mjs`
- Modify: `tools/avatar/build_bear_revision.mjs`
- Modify: `tools/avatar/publish_bear_companion.mjs`
- Modify: `tools/avatar/publish_bear_companion.test.ts`

**Interfaces:**
- Consumes: `split_bear_animation_packs.mjs`, `optimize_generated_bear.mjs --split-packs`.
- Produces:
  - `sample_generated_bear_runtime.mjs`: if sibling `packs-manifest.json` exists next to `--glb`, loads clips from core `model.glb` + all `anim-*.glb` packs and samples all 35 clips at 120 Hz seamlessly into the identical `samples.json` schema (recording pack SHA-256s in `packs`).
  - `build_bear_revision.mjs`: adds `--split-packs` flag forwarding to `optimize_generated_bear.mjs --split-packs`.
  - `publish_bear_companion.mjs`: when `optimization.animationPacks` is present in `optimization-report.json`, validates every pack file's SHA-256/bytes inside the allowed `bear-v2` root, uploads immutable `avatars/bear-v1/packs/<pack>-<sha256>.glb` blobs with credential-free GET hash verification, and writes `animationPacks` into `src/avatar/companions/bear-v1.json`; when absent (monolithic GLBs), behavior is 100% identical to today.

- [ ] **Step 1: Write failing tests in `tools/avatar/publish_bear_companion.test.ts`**

Add a new `describe('generated bear with split animation packs', ...)` block testing:
1. Publishes core `model.glb` + 3 `anim-*.glb` packs to `avatars/bear-v1/packs/<pack>-<sha256>.glb`, verifies credential-free GET hash for every pack, and writes `animationPacks` into `bear-v1.json`.
2. Refuses publication before any network access if a pack file's bytes differ from `optimization-report.json`, if a pack path escapes `bear-v2`, or if a pack blob download fails hash verification.
3. All `140` pre-existing tests remain untouched and green.

- [ ] **Step 2: Run test to verify new cases fail while existing 140 pass**

Run: `npx vitest run tools/avatar/publish_bear_companion.test.ts`
Expected: New split-pack tests FAIL; existing 140 PASS.

- [ ] **Step 3: Update `sample_generated_bear_runtime.mjs`, `build_bear_revision.mjs`, and `publish_bear_companion.mjs`**

Implement pack-aware clip loading in `sample_generated_bear_runtime.mjs`, `--split-packs` pass-through in `build_bear_revision.mjs`, and optional `animationPacks` validation + immutable Blob publication in `publish_bear_companion.mjs`.

- [ ] **Step 4: Verify all tests and run a split-pack runtime sampling smoke test**

Run:
```bash
npx vitest run tools/avatar/publish_bear_companion.test.ts tools/avatar/bearBuildCache.test.ts tools/avatar/splitBearAnimationPacks.test.ts && \
npm run lint
```
Expected: PASS (140+ tests green, 0 lint errors).

- [ ] **Step 5: Commit**

```bash
git add tools/avatar/sample_generated_bear_runtime.mjs tools/avatar/build_bear_revision.mjs \
  tools/avatar/publish_bear_companion.mjs tools/avatar/publish_bear_companion.test.ts
git commit -m "feat(avatar): support split animation packs in runtime sampler, builder, and publisher"
```

---

## Phase 2 — Option 4: Analytical IK Rig, High-Level Posing API & Headless Preview Daemon

### Task 5: Pure Analytical 2-Bone IK & Twist-Split Palm Math (`bear_ik_math.py`)

**Files:**
- Create: `tools/blender/catalog/bear_ik_math.py` (pure Python, zero `bpy` import)
- Test: `tools/avatar/bearIkMath.test.ts`

**Interfaces:**
- Produces (`tools/blender/catalog/bear_ik_math.py`):
  - `solve_two_bone_ik(root_pos, mid_pos, end_pos, target_pos, pole_hint, min_bend_deg=5.0, max_bend_deg=135.0) -> tuple[Vec3, Vec3]` — computes exact new elbow/knee position `mid_new` and clamped reachable wrist/ankle position `end_new` in world space using law of cosines, smoothly clamping reach within `[min_reach, max_reach]` (never `acos` domain error or NaN — Review Focus #4).
  - `solve_limb_frame_rotations(rest_upper_dir, rest_lower_dir, new_upper_dir, new_lower_dir) -> tuple[Quat, Quat]` — computes world-space delta quaternions for upper and lower limb bones.
  - `solve_palm_alignment_with_twist_split(current_palm_normal, current_finger_dir, desired_palm_normal, desired_finger_dir, forearm_axis, twist_ratio=0.5) -> tuple[Quat, Quat]` — decomposes wrist orientation into a forearm roll (`twist_ratio` around `forearm_axis`) + residual wrist quaternion so forearm and hand share pronation/supination smoothly without wrist pinching.
  - `solve_look_at_delta(current_forward, current_up, desired_forward, max_yaw_deg=45.0, max_pitch_deg=30.0) -> Quat` — clamped gaze rotation for `Head`.
  - `shortest_arc_quat(q, prev_q) -> Quat` — enforces positive dot product against previous frame (Review Focus #4).
  - CLI `python3 tools/blender/catalog/bear_ik_math.py --self-test` executes deterministic geometric invariants and prints JSON summary for Vitest.

- [ ] **Step 1: Write failing unit tests (`tools/avatar/bearIkMath.test.ts`)**

Invoke `python3 tools/blender/catalog/bear_ik_math.py --self-test` (and targeted `--solve` JSON cases) asserting:
1. Reachable targets hit within `< 1e-5` m while preserving `|mid_new - root| == upper_len` and `|end_new - mid_new| == lower_len`.
2. Over-extended (`2×` arm length) and collapsed (`0.01×` arm length) targets clamp cleanly with zero `NaN`/`Inf` and bend angle inside `[5°, 135°]` (Review Focus #4).
3. Elbow pole stays on the same half-plane as `pole_hint` (`dot > 0`).
4. `solve_palm_alignment_with_twist_split` aligns both `palm_normal` (`dot > 0.999`) and `finger_dir` (`dot > 0.999`) while splitting forearm roll 50/50.
5. `solve_look_at_delta` clamps yaw/pitch within bounds and `shortest_arc_quat` flips antipodal quaternions.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tools/avatar/bearIkMath.test.ts`
Expected: FAIL (`bear_ik_math.py` not found).

- [ ] **Step 3: Implement `tools/blender/catalog/bear_ik_math.py`**

Implement using pure standard-library `math` (zero `bpy`, zero `numpy` required) with unit-normalized vector/quaternion helpers and `--self-test` JSON CLI.

- [ ] **Step 4: Run tests to verify green**

Run: `npx vitest run tools/avatar/bearIkMath.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add tools/blender/catalog/bear_ik_math.py tools/avatar/bearIkMath.test.ts
git commit -m "feat(avatar): add pure analytical 2-bone IK and twist-split palm solver"
```

---

### Task 6: Blender Armature IK Posing API (`bear_ik_rig.py`)

**Files:**
- Create: `tools/blender/catalog/bear_ik_rig.py`
- Test: `tools/avatar/bearIkRig.test.ts` (smoke verification inside Blender on `celebration-v10/celebration.blend`, runnable directly via Vitest or CLI)

**Interfaces:**
- Consumes: `bear_ik_math.py`, `bear_companion_common.py`.
- Produces (`tools/blender/catalog/bear_ik_rig.py`):
  - `pose_hand_target(arm, side: 'Left' | 'Right', target_world: Vec3, elbow_pole_hint: Vec3, palm_normal_world: Vec3 | None = None, finger_dir_world: Vec3 | None = None, weight: float = 1.0, shoulder_follow: float = 0.25, twist_ratio: float = 0.45) -> dict` — blends `weight` smoothly from current pose toward the solved analytical IK pose (`{side}Shoulder` subtle follow + `{side}Arm` + `{side}ForeArm` + `{side}Hand`), returning `{ achieved_pos, target_error_m, palm_dot, elbow_angle_deg }`.
  - `pose_foot_target(arm, side: 'Left' | 'Right', target_world: Vec3, knee_pole_hint: Vec3, weight: float = 1.0) -> dict`
  - `pose_head_look_at(arm, target_world: Vec3, weight: float = 1.0, max_yaw_deg: float = 40.0, max_pitch_deg: float = 25.0) -> dict`
  - `measure_pose_summary(arm, mesh) -> dict` — returns world positions & palm normals of `LeftHand`/`RightHand`, `Head` forward vector, chin/chest distances, and mesh `floor_m`.

- [ ] **Step 1: Implement `tools/blender/catalog/bear_ik_rig.py`**

Wire Blender pose-bone world-space matrices (`arm.matrix_world @ pb.matrix`) cleanly to `bear_ik_math.py`:
- Read current world positions of `{side}Arm.head`, `{side}ForeArm.head`, `{side}Hand.head`, plus bone-local palm normal (`+X` for `LeftHand`, `-X` for `RightHand`) and finger axis (`+Y`) transformed to world space.
- Apply solved world-space delta quaternions via `pb.rotation_quaternion` blended by `slerp(identity, delta, weight)` in parent-to-child order (`Shoulder` → `Arm` → `ForeArm` → `Hand`) with `bpy.context.view_layer.update()` after each link so downstream world bases are exact.
- Export a `--verify-blend <path>` CLI mode that tests 3 canonical targets (chest-center palm-to-palm clap, right-ear perpendicular cup, forward high-five) on `celebration.blend` and prints JSON accuracy metrics.

- [ ] **Step 2: Verify accuracy in Blender on `celebration-v10/celebration.blend`**

Run:
```bash
python3 tools/avatar/blender_queue.py -- /home/skclaw/.local/bin/blender --background --python-exit-code 1 \
  --python tools/blender/catalog/bear_ik_rig.py -- \
  --verify-blend assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-v10/celebration.blend
```
Expected: Exits `0` with `target_error_m < 0.002` (`< 2 mm`) and `palm_dot > 0.98` across all 3 canonical targets, and `0` mutations to `celebration.blend`.

- [ ] **Step 3: Commit**

```bash
git add tools/blender/catalog/bear_ik_rig.py
git commit -m "feat(avatar): add high-level Blender IK hand, foot, and look-at posing API"
```

---

### Task 7: Refactor `pose_clap`, `pose_listen`, and `pose_high_five` to `bear_ik_rig.py` & Verify Proof

**Files:**
- Modify: `tools/blender/catalog/build_generated_bear_celebration.py` (`pose_clap`, `pose_listen`, `pose_high_five` only)

**Interfaces:**
- Consumes: `pose_hand_target`, `pose_head_look_at` (`tools/blender/catalog/bear_ik_rig.py`), fast pipeline from Phase 1 (`--patch-blend`, `verify_bear_pipeline.mjs`, `render_clip_review_grid.py`).
- Produces: Declarative IK-driven `pose_clap`, `pose_listen`, and `pose_high_five` passing all motion quality, 120 Hz parity (`<= 30 µm`), 120 Hz BVH clearance (`0/0`), and `<= 320px` multi-angle close-up visual checks.

- [ ] **Step 1: Refactor `pose_clap`, `pose_listen`, and `pose_high_five` to use `pose_hand_target`**

Replace manual multi-axis shoulder/arm/forearm/hand Euler stacking in those 3 functions with declarative world-space targets + `palm_normal_world` + `finger_dir_world` + outward/downward `elbow_pole_hint`, blended cleanly from `apply_relaxed_arm` via `weight = lift` / `limb_env` so frame 0 and end frames return smoothly to the identical neutral resting stance.

- [ ] **Step 2: Patch, audit, and visually inspect via Phase 1's fast pipeline (`< 60s` total!)**

Run:
```bash
rm -rf /tmp/test-ik-clips && \
python3 tools/avatar/blender_queue.py -- /home/skclaw/.local/bin/blender --background --python-exit-code 1 \
  --python tools/blender/catalog/build_generated_bear_celebration.py -- \
  --glb assets/avatar/catalog-a/companions/bear-v2/revisions/meshy-rig-v1/rigged.glb \
  --design assets/avatar/catalog-a/companions/bear-v2/motion-design.json \
  --patch-blend assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-v10/celebration.blend \
  --only-clips=clap,listen,high_five --skip-renders --output-dir /tmp/test-ik-clips && \
node tools/avatar/audit_bear_animation_quality.mjs --glb /tmp/test-ik-clips/celebration.glb && \
python3 tools/avatar/blender_queue.py -- /home/skclaw/.local/bin/blender --background --python-exit-code 1 \
  --python tools/blender/catalog/audit_generated_bear_clearance.py -- \
  --blend /tmp/test-ik-clips/celebration.blend --clips=celebrate,clap,listen,high_five \
  --report /tmp/test-ik-clips/clearance.json && \
python3 tools/avatar/blender_queue.py -- /home/skclaw/.local/bin/blender --background --python-exit-code 1 \
  --python tools/blender/catalog/render_clip_review_grid.py -- \
  --blend /tmp/test-ik-clips/celebration.blend --clips=clap,listen,high_five \
  --output-dir /tmp/test-ik-clips/grids
```
Expected: `warningCount: 0`, `clearance.json` `status: "passed"` with `0/0` arm-torso/leg and arm-head contacts across `clap`, `listen`, `high_five` at full 120 Hz; visually inspect all 3 `<= 320px` multi-angle close-up grids (`clap-grid-320.png`, `listen-grid-320.png`, `high_five-grid-320.png`) via `read_file` to confirm palm-to-palm `clap`, perpendicular ear-cup `listen`, and natural bent-elbow `high_five`. Remove `/tmp/test-ik-clips`.

- [ ] **Step 3: Commit**

```bash
git add tools/blender/catalog/build_generated_bear_celebration.py
git commit -m "refactor(avatar): author clap, listen, and high_five via analytical IK rig"
```

---

### Task 8: Persistent Headless Blender Preview/Query Daemon & Documentation

**Files:**
- Create: `tools/avatar/blender_preview_server.py`
- Create: `tools/avatar/blender_preview_client.mjs`
- Test: `tools/avatar/blenderPreviewServer.test.ts`
- Modify: `docs/avatar-workflow.md`, `.agents/skills/blender-avatar-pipeline/SKILL.md`, `ROADMAP.md`

**Interfaces:**
- Consumes: `bear_ik_rig.py`, `bear_accessories.py`, `render_clip_review_grid.py`, `audit_generated_bear_clearance.py` helpers.
- Produces (`tools/avatar/blender_preview_server.py` — launched inside Blender `--background`):
  - Listens on a private `0600` user-owned Unix domain socket (`--socket <path>`, default `<tmpdir>/mudrolino-blender-preview-<uid>.sock`), `--blend <path>`, `--idle-timeout <sec, default 300>`.
  - Handles newline-delimited JSON requests (`<= 1 MB` payload cap, strict typed command dispatch — NO `eval`/`exec`! — Review Focus #5):
    - `{"cmd":"ping"}` → `{"ok":true,"blend":"...","clips":[...]}`
    - `{"cmd":"inspect_pose","clip":"clap","frame":33}` → returns `measure_pose_summary(arm, mesh)` in `< 50 ms`.
    - `{"cmd":"test_ik_pose","left":{...},"right":{...},"headLookAt":[...],"clip":"clap"}` → resets to neutral stance, applies `pose_hand_target`/`pose_head_look_at`, returns `{ summary, clearance: { arm_torso_leg, arm_head } }` in `< 150 ms`!
    - `{"cmd":"render_grid","clip":"clap","frame":33,"outputDir":"...","samples":4,"width":318}` → renders `<= 320px` 3-panel grid from RAM in `< 2 s` without cold-starting Blender!
    - `{"cmd":"shutdown"}` → closes socket, unlinks socket file, exits `0`.
- Produces (`tools/avatar/blender_preview_client.mjs`):
  - CLI & programmatic client `requestBlenderPreview(socketPath, payload)` sending one typed JSON-RPC request and returning parsed JSON.

- [ ] **Step 1: Write failing protocol & security unit tests (`tools/avatar/blenderPreviewServer.test.ts`)**

Test against a lightweight mock Unix socket server in Node (plus a live headless smoke test if Blender is present):
1. `requestBlenderPreview` round-trips `ping` and `inspect_pose` cleanly.
2. Rejects unknown commands (`{"cmd":"exec"}`) and oversized payloads (`> 1 MB`) cleanly (Review Focus #5).
3. Live smoke test (starting `blender_preview_server.py` on a temp socket inside `blender_queue.py` against `celebration-v10/celebration.blend`): `ping` succeeds, `inspect_pose(clap, 33)` returns hand positions & palm normals in `< 200 ms`, `test_ik_pose` returns `0/0` clearance, `shutdown` exits `0` and removes the socket file cleanly (Review Focus #5).

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tools/avatar/blenderPreviewServer.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `tools/avatar/blender_preview_server.py` and `tools/avatar/blender_preview_client.mjs`**

Enforce `os.umask(0o177)` before `socket.bind`, `1 MB` max line length, strict allowlist of the 5 typed commands, read-only guarantee on `.blend` (never calls `save_mainfile`), and `select`/timeout idle auto-shutdown with `finally` socket unlink.

- [ ] **Step 4: Run full verification suite & update docs**

Update `docs/avatar-workflow.md`, `.agents/skills/blender-avatar-pipeline/SKILL.md`, and `ROADMAP.md` with Options 3 + 4 usage (`--split-packs`, `bear_ik_rig.py`, `blender_preview_server.py`), then run:
```bash
npx vitest run tools/avatar/blenderPreviewServer.test.ts && \
npm run test:unit && \
npm run lint && \
npm run verify:pure && \
npm run build && \
npm run verify:bundle && \
npm run test:e2e:dev && \
npm run test:e2e:production-guards && \
npm run assets:verify
```
Expected: All suites pass with 0 errors and `bear-v1.json`/`bear-still.png` untouched.

- [ ] **Step 5: Commit**

```bash
git add tools/avatar/blender_preview_server.py tools/avatar/blender_preview_client.mjs \
  tools/avatar/blenderPreviewServer.test.ts docs/avatar-workflow.md \
  .agents/skills/blender-avatar-pipeline/SKILL.md ROADMAP.md
git commit -m "feat(avatar): add persistent headless Blender preview daemon and update workflow docs"
```
