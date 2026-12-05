# Bear Companion Audit & `celebration-v10` Overhaul Review (2026-12-04, refreshed 2026-12-05)

**Branch:** `feat/bear-v10-companion-overhaul`  
**Candidate Model (`celebration-v10`):** `assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-v10/web-v1/model.glb` (`1,461,124` raw / `899,129` gzip bytes, `13,079` triangles, sparse `jaw_open` + `fist_left` + `fist_right` morph targets, SHA-256 `8115798a7a4d2f8489e0737a9854dc76df8b86708a3d31d10ef6f35b115bc5e1`)  
**Published Baseline (`celebration-v9`):** `assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-v9/web-v1/model.glb` (`1,328,332` raw / `893,228` gzip bytes, `24` clips, SHA-256 `c242d6c98fc537291287df0b1199eb6764b6ad6b0f0949ff3eadc5234b2cc1b7`)  
**Production Publication Status:** **Approved & Published (`artReview.status: "approved"`, `2026-12-05`).** [`src/avatar/companions/bear-v1.json`](file:///home/skclaw/PROJECTS/mudrolino/src/avatar/companions/bear-v1.json) serves `https://en1sa7u9gqowved5.public.blob.vercel-storage.com/avatars/bear-v1/8115798a7a4d2f8489e0737a9854dc76df8b86708a3d31d10ef6f35b115bc5e1.glb` (`1,461,124` bytes) and [`src/avatar/companions/bear-still.png`](file:///home/skclaw/PROJECTS/mudrolino/src/avatar/companions/bear-still.png) matches `celebration-v10/still-v1/bear-still.png` (`cameraDistance: 5.85`). **0 Meshy credits spent.**

---

## 1. Executive Summary (`v9 -> v10`)

### Phase 1 — Mesh/Bake Repair & 1:1 Prop/Facial Rig Overhaul
1. **Eliminated T-shirt lower-hem stretching & forehead bake pinholes (`bear_companion_common.py` + `build_generated_bear_celebration.py`):**
   - Added `clean_tshirt_hem_weights()` (`63` transferred vertices off `LeftUpLeg`/`RightUpLeg` weights onto spine/hip weights so legs never tug the shirt hem) and `decimate_and_normalize_skin()` at `decimateRatio: 0.255` (`13,079` triangles, `6,559` vertices, `max_weight_sum_error = 2.98e-8`; `0.22` was rejected after creating non-manifold edge pinholes).
   - Added UV-island coverage rasterization (`_rasterize_uv_coverage`), BFS island padding + normal-Z pinhole filtering (`rgb.max(axis=2) > 0.02` albedo filter and `rgb[:, :, 2] >= 0.6` tangent-space normal filter in `_inpaint_unhit_texels()`), `reunwrap_and_bake_from_source()` (`Bear_Tmp_Bake` isolation, `uv_islands_margin: 0.012`), and post-bake forehead pinhole cleanup (`baked_forehead_cleaned_texels: 181` in `celebration-report.json`), yielding spotless renders with zero black forehead blotches.
2. **Re-engineered all 3D props & procedural facial expressions 1:1 across Three.js (`src/avatar/companionAccessories.ts`) and Blender (`tools/blender/catalog/bear_accessories.py`):**
   - Replaced flat clipping `flexMask` with a face-contour-sampled beveled extruded domino mask (`MASK_PIVOT = [0, 36.2, 36.0]`, `FACE_Z_GRID` bi-linear surface sampling + `STRAP_RING_Y355` 24-segment perimeter strap around the skull).
   - Reparented `bowHat` from `RightHand` onto `Head` (`BOW_HAT_REST_POS = [0.0, 75.5, 0.5]`, `BOW_HAT_REST_ROT_X = -0.04`) driven by phase-synchronized `computeBowHatPose()` / `compute_bow_hat_pose()` (gentle tip + hover clear of the ears).
   - Resized `marchFlag` (`42 cm` compact kid-friendly flag), oriented `wiggleLeftMaraca`/`wiggleRightMaraca` upright in both palms, retained fitted `searchGlass` and overhead `thinkBulb` (`[-30.0, 82.5, 22.0]`), and added the jeweled `perfectCrown` (`PERFECT_CROWN_POS = [0.0, 74.2, 1.0]`).
   - Added muzzle-conformed `mouthGroup` (`MUZZLE_Z_GRID`, `computeMouthPose()` / `compute_mouth_pose()` for smile/O/yawn/happy shapes), phase-aware `computeBrowPose()` / `compute_brow_pose()`, natural `computeBlinkAmount()`, and smooth quintic `computePropScale()` (`fadeIn = 0.14`, `fadeOut = 0.14`) across all prop clips. Verified via unit tests (`src/avatar/companionAccessories.test.ts`: 12 tests) and Blender BVH prop-overlap checks (`0` head overlaps for `flex`, `bow`, `think`, `perfect_crown`; `0` head / `24` palm-grip-only overlaps for `march`).

### Phase 2 — 35-Clip Suite (`24 -> 35`) Under 900 KB Gzip Budget
1. **Added 11 new child-engaging & game-specific clips (`COMPANION_CLIP_NAMES`, `0` quality warnings):**
   - **Pedagogical / in-game (`5`):** `hint_spotlight` (`2.0s`), `compare_tilt` (`2.2s`), `navigate_step` (`2.2s`), `rule_surprise` (`1.8s`), `sort_sequence` (`2.2s`).
   - **Reward / celebration / empathy / interactive (`6`):** `perfect_crown` (`2.6s`, `100%` score crown Finale), `happy_spin` (`2.2s`), `high_five` (`1.8s`), `warm_hug` (`2.4s`, `0%` score empathetic encourage overlay), `tickle_giggle` (`2.0s`, Home tap), `mini_nod` (`1.0s`, multi-step round micro-feedback).
2. **Posture & motion refinements (`celebration-v10`):**
   - Tightened resting arm angle (`relaxedArmDegrees: 15`, `relaxedForearmDropDegrees: 13.5` in `motion-design.json`), cleared cheek/chin clearance on `think`, smoothed `walk` (`key_step: 1`), `sort_sequence`, `happy_spin`, `warm_hug`, and kept `29` clips at `key_step: 1` + `6` slow/smooth clips (`idle`, `idle_breathe`, `gentle_try_again`, `sort_sequence`, `warm_hug`, `mini_nod`) at `key_step: 2`.
3. **Optimizer (`tools/avatar/optimize_generated_bear.mjs`):**
   - Kept raw `FLOAT32` animation keyframe accuracy (avoiding irregular per-channel thinning and `INT16` quantization), pruned `230` dead channels / `230` samplers while keeping `645` active channels, packed `640×640` albedo + `192×192` normal + `128×128` metallicRoughness WebP (`--quality 60 --effort 80`), recomputed/sanitized tangents, packed `TANGENT` (8-bit) + `{NORMAL,TEXCOORD_*}` (10/12-bit), and added a post-`quantize` `sparse-morph-targets` pass preserving `jaw_open`, `fist_left`, and `fist_right` as sparse glTF morph targets.
   - Output fits comfortably under budget at **`1,461,124` bytes (`899,129` gzip bytes <= `900,000`)** with **`0` glTF-Validator errors and `0` warnings**, **`28.04 µm`** worst-case 120 Hz Blender ↔ Three.js vertex parity across `9,323` subframes (`<= 30 µm`), and **`0` new arm-torso-leg / `0` new arm-head BVH contacts**.

### 11-Fix Visual, Motion & Jaw-Rig Refinement Pass (2026-12-05)
1. **`perfect_crown`:** Enlarged crown band (`R = 16.4–18.4 cm`), added base collar torus with 5 embedded gems, aligned peak jewels strictly at `0° + i·72°` (`peak_angle_offset` fix).
2. **`high_five`:** Smooth bent-elbow wind-up (`-54°`) into forward palm press (`+26°`) with controlled wrist rotation (`maxVel = 322.7°/s`, `19.21 µm` parity).
3. **`clap`:** Brought palms together to meet cleanly at chest center across all 3 claps (`23.93 µm` parity, `0/0` arm-torso/head BVH overlaps).
4. **`flex` (Superman Flight):** Replaced biceps curl with airborne hover (`hop_m = 0.085`, `max_floor = 0.095 m`) and skyward `72°` right fist punch wearing red domino mask (`0/0` BVH clearance, ears framed cleanly).
5. **`bow`:** Removed right-hand hat grab/slide (`computeBowHatPose` fixed to `[0, 72.8, 0.4]`, `-0.05 rad` on `Head`) so the magician's top hat stays snugly seated on head throughout the forward sweep.
6. **`march`:** Switched to a proud bent-elbow vertical carry pose holding a `66 cm` staff with a `34 × 28 cm` red wavy pennant (`yaw = 2.05`), bold and 100% inside portrait framing.
7. **`wiggle`:** Enlarged both fiesta maracas (`30 cm` handles, `14.5 cm` gourds) with outer `14.2 cm` teal `band2` rings clear of the gourd equator.
8. **`listen`:** Sharply bent right elbow cupping behind the right ear (`maxVel = 360.5°/s`, `20.52 µm` parity) with relaxed opposite arm.
9. **`rule_surprise` (+ procedural `jaw_open` rig):** Added `add_jaw_open_shape_key()` (`102` vertices, `6.532 cm` chin drop, monotonic `11°` jaw hinge across `-2..11.5 cm` below `mouth_y = 15.8 + 0.032·x²`, flat-bottomed `-3.2 cm` inner cavity pocket) exported with `export_morph=True`, preserved sparsely by `optimize_generated_bear.mjs`, and driven in Three.js/Blender beneath `Prop_Bear_Mouth_O` (`mouthOCavityGeo` / `mouthOTongueGeo`, `z_offset = 0.78`) strictly below the philtrum.
10. **`search`:** Slowed magnifying-glass scan from `2.2s` to **`3.0s`** (`90` frames, `key_step = 1`, `91` keyframes, single calm sweep, `maxAccel = 1,302°/s²`, `7.53 µm` parity).
11. **`think`:** Centered larger glowing lightbulb squarely above the skull dome (`THINK_BULB_POS = [0, 84.5, 4]`, `9.2 cm` globe, `12.6 cm` rays) cleanly inside portrait headroom.

### 4-Fix Follow-Up Polish Pass (2026-12-05)
1. **`clap` palm rotation:** Added coordinated forearm + wrist supination (`ForeArm` local Y `-sign * 42°`, `Hand` local Y `-sign * 52°`) at mid-chest height clear of both chin and torso so flat palms face directly palm-to-palm with thumbs up (`20.22 µm` parity, `0/0` arm-torso/head BVH contacts).
2. **`jump` T-shirt / pants hem continuity:** Expanded `clean_tshirt_hem_weights()` across the full lower-hem circumference (`0.68 <= z <= 0.88, |x| <= 0.45`) and smoothly blended upper waistband vertices (`0.63..0.76`) onto `Hips` (strictly capped below armpits `z <= 0.88`), eliminating jagged blue-over-navy overlap during crouching and star-tuck apex (`14.71 µm` parity, `0/0` BVH contacts).
3. **Closed fists (`fist_left`, `fist_right`) for `march` flag & `wiggle` maracas:** Authored sparse two-stage MCP+PIP finger-curl & gentle thumb-wrap morph targets via `add_fist_shape_keys()` (`bear_companion_common.py`), preserved sparsely through `optimize_generated_bear.mjs`, driven 1:1 in Three.js (`computeFistPose()` / `syncCompanionAccessories()`) and Blender (`sync_bear_accessories()`), and aligned the `march` flagpole (`yaw = 0.25`, `RightHand` closed fist) and both `wiggle` maracas (`LeftHand` + `RightHand` closed fists) along the `+local Z` grip tunnel (`0/0` BVH contacts, `14/14` unit tests in `companionAccessories.test.ts`).
4. **`listen` perpendicular ear-cup palm:** Rotated `RightForeArm` (`+26°` local Y) and `RightHand` (`+28°` local Y, `+8°` world X) so the right palm faces cleanly forward perpendicular to the right ear with thumb tucked behind (`20.70 µm` parity, `0/0` BVH contacts).

### Phase 3 — WebGL Polish & Full 21-Game Integration
- **Lighting, framing & brows (`src/avatar/AvatarScene.tsx`, `AvatarModel.tsx`, `HomeCompanion.tsx`, `PromptCompanion.tsx`, `LearningCompanion.tsx`):** Balanced warm key + cool fill + warm rim directional rig (`[0, 1.4, -3.5]`), `cameraDistance: 5.85` (matched with `still-v1/bear-still.png`), soft CSS ground-shadow oval under companion slots, `alwaysShowBrows` enabled on `idle_breathe` and `walk`, and `keepAlive` (`idleAfterOnce: 'idle_breathe'`) on completion overlays.
- **Clip fallback & 21-game wiring (`src/avatar/avatarFrameloop.ts`, `promptCompanionState.ts`, `companionCelebration.ts`, `GameShell.tsx`):**
  - Expanded 4-hop `CLIP_FALLBACKS` in `resolveCompanionClipName()` covering all `11` new clips down to `celebration-v9` / `v7` equivalents.
  - Wired `selectPromptListenClip()` across all `21` games (`COMPARE_QUANTITIES` → `compare_tilt`, `NUMERACY_GAME_IDS` → `count_one_two_three`, `LITERACY_EXPLAIN_GAME_IDS` → `talk_explain`, `SPATIAL_STEP_GAME_IDS` → `navigate_step`, `RULE_SWITCH` → `rule_surprise`, `SEQUENCE_SORT_GAME_IDS` → `sort_sequence`, `VISUAL_DETECT_GAME_IDS` → `search`/`think`).
  - Added 3rd-retry `hint_spotlight` (`selectRetryClip`), monotonic `companionStepProgress` → `mini_nod` micro-feedback in `AssemblyGame`, `CompleteLetterGame`, `SequenceGame`, and `MirrorGame`, `perfect_crown` on 100% session completion (`correctRounds >= maxRounds`), `warm_hug` on `0%` session completion, `happy_spin`/`high_five` in `ROUND_CELEBRATION_CLIPS`, and `tickle_giggle`/`high_five`/`happy_spin` in `HOME_TAP_CLIPS`.

---

## 2. Quantitative Per-Clip Metrics (`celebration-v9` vs `celebration-v10`)

Sources: [`v9-quality.json`](file:///home/skclaw/PROJECTS/mudrolino/artifacts/verification/bear-companion/v9-quality.json), [`v10-quality.json`](file:///home/skclaw/PROJECTS/mudrolino/artifacts/verification/bear-companion/v10-quality.json), [`native-runtime-parity.json`](file:///home/skclaw/PROJECTS/mudrolino/assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-v10/native-runtime-parity.json), [`arm-clearance-audit.json`](file:///home/skclaw/PROJECTS/mudrolino/assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-v10/arm-clearance-audit.json).

| Clip | Dur (`v10`) | Keys | Moving Bones | Legs Active | Max Vel (°/s) | Max Accel (°/s²) | Loop Seam (°/s) | 120 Hz Parity (`v10`) | BVH Contacts (Arm-Torso/Head) | Warnings | `v9` Dur / Accel |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `bow` | `2.2s` | `67` | `19` | `yes` | `196.5` | `1822` | `2.2` | `4.58 µm` | `0/0` | `none` | `2.2s / 2200` |
| `celebrate` | `1.4s` | `43` | `19` | `yes` | `196.5` | `1221` | `18.7` | `5.76 µm` | `0/0` | `none` | `1.4s / 1222` |
| `clap` | `2.2s` | `67` | `18` | `yes` | `309.3` | `3767` | `16.3` | `20.22 µm` | `0/0` | `none` | `2.2s / 2153` |
| `compare_tilt` | `2.2s` | `67` | `17` | `yes` | `324.4` | `2383` | `9.9` | `15.30 µm` | `0/0` | `none` | `NEW` |
| `count_one_two_three` | `2.4s` | `73` | `17` | `yes` | `273.0` | `3014` | `0.0` | `18.17 µm` | `0/0` | `none` | `2.4s / 3086` |
| `encourage` | `2.0s` | `61` | `18` | `yes` | `296.6` | `2778` | `14.7` | `13.36 µm` | `0/0` | `none` | `2.0s / 2826` |
| `finale` | `2.8s` | `85` | `20` | `yes` | `314.6` | `4473` | `5.4` | `25.54 µm` | `0/0` | `none` | `2.8s / 4473` |
| `flex` | `2.2s` | `67` | `18` | `yes` | `303.3` | `4075` | `12.1` | `18.40 µm` | `0/0` | `none` | `2.2s / 3424` |
| `gentle_try_again` | `2.2s` | `34` | `17` | `yes` | `209.0` | `1265` | `17.1` | `26.07 µm` | `0/0` | `none` | `2.2s / 1355` |
| `happy_spin` | `2.2s` | `67` | `15` | `yes` | `320.3` | `2736` | `26.1` | `24.09 µm` | `0/0` | `none` | `NEW` |
| `high_five` | `1.8s` | `55` | `15` | `yes` | `322.7` | `2862` | `5.2` | `19.21 µm` | `0/0` | `none` | `NEW` |
| `hint_spotlight` | `2.0s` | `61` | `16` | `yes` | `297.9` | `2403` | `11.1` | `16.20 µm` | `0/0` | `none` | `NEW` |
| `idle` | `3.2s` | `49` | `19` | `yes` | `21.0` | `113` | `7.5` | `1.30 µm` | `0/0` | `none` | `3.2s / 198` |
| `idle_breathe` | `3.6s` | `55` | `19` | `yes` | `17.2` | `80` | `5.3` | `1.33 µm` | `0/0` | `none` | `3.6s / 143` |
| `jump` | `1.6s` | `49` | `19` | `yes` | `316.5` | `3965` | `40.0` | `14.71 µm` | `0/0` | `none` | `1.6s / 3965` |
| `listen` | `2.2s` | `67` | `17` | `yes` | `360.8` | `2085` | `6.1` | `20.70 µm` | `0/0` | `none` | `2.2s / 2523` |
| `march` | `2.4s` | `73` | `19` | `yes` | `303.3` | `4844` | `4.9` | `8.96 µm` | `0/0` | `none` | `2.4s / 4844` |
| `mini_nod` | `1.0s` | `16` | `15` | `yes` | `109.2` | `1355` | `19.0` | `7.58 µm` | `0/0` | `none` | `NEW` |
| `navigate_step` | `2.2s` | `67` | `15` | `yes` | `253.0` | `2428` | `7.3` | `10.05 µm` | `0/0` | `none` | `NEW` |
| `peekaboo` | `2.2s` | `67` | `18` | `yes` | `350.8` | `2211` | `11.8` | `28.04 µm` | `0/0` | `none` | `2.2s / 2186` |
| `perfect_crown` | `2.6s` | `79` | `17` | `yes` | `292.3` | `3381` | `1.3` | `17.23 µm` | `0/0` | `none` | `NEW` |
| `point_down` | `2.0s` | `61` | `17` | `yes` | `232.3` | `2131` | `10.9` | `7.86 µm` | `0/0` | `none` | `2.0s / 2133` |
| `rule_surprise` | `1.8s` | `55` | `18` | `yes` | `312.8` | `2670` | `11.2` | `22.02 µm` | `0/0` | `none` | `NEW` |
| `search` | `3.0s` | `91` | `17` | `yes` | `201.8` | `1302` | `3.6` | `7.53 µm` | `0/0` | `none` | `2.2s / 4931` |
| `shrug` | `2.0s` | `61` | `17` | `yes` | `367.6` | `2694` | `11.6` | `15.37 µm` | `0/0` | `none` | `2.0s / 2190` |
| `sleepy_yawn` | `2.6s` | `79` | `17` | `yes` | `301.2` | `1695` | `1.0` | `19.04 µm` | `0/0` | `none` | `2.6s / 1538` |
| `sort_sequence` | `2.2s` | `34` | `17` | `yes` | `149.0` | `982` | `0.0` | `18.93 µm` | `0/0` | `none` | `NEW` |
| `stretch` | `2.2s` | `67` | `19` | `yes` | `272.2` | `1604` | `5.5` | `13.29 µm` | `0/0` | `none` | `2.2s / 1598` |
| `talk_explain` | `2.2s` | `67` | `17` | `yes` | `274.5` | `2668` | `0.7` | `8.50 µm` | `0/0` | `none` | `2.2s / 2726` |
| `think` | `2.4s` | `73` | `17` | `yes` | `285.7` | `4914` | `12.9` | `18.96 µm` | `0/0` | `none` | `2.4s / 4893` |
| `tickle_giggle` | `2.0s` | `61` | `17` | `yes` | `296.6` | `3118` | `22.9` | `12.28 µm` | `0/0` | `none` | `NEW` |
| `walk` | `1.6s` | `49` | `17` | `yes` | `81.8` | `326` | `5.7` | `1.55 µm` | `0/0` | `none` | `1.6s / 328` |
| `warm_hug` | `2.4s` | `37` | `15` | `yes` | `145.6` | `686` | `13.3` | `17.22 µm` | `0/0` | `none` | `NEW` |
| `wave` | `2.2s` | `67` | `17` | `yes` | `297.2` | `3015` | `5.9` | `16.58 µm` | `0/0` | `none` | `2.2s / 3055` |
| `wiggle` | `2.2s` | `67` | `20` | `yes` | `297.1` | `3742` | `10.8` | `22.67 µm` | `0/0` | `none` | `2.2s / 2915` |

---

## 3. Visual & Verification Evidence

### Visual Review (`<= 320px` Images Inspected)
- **Blender Cycles renders (`320px`):** `front`, `back`, `still-v1/bear-still.png`, and peak-frame renders across the refined/new clips (`sort_sequence`, `warm_hug`, `mini_nod`, `think`, `bow`, `listen`, `high_five`, `happy_spin`, `perfect_crown`, `hint_spotlight`, `compare_tilt`, `navigate_step`, `rule_surprise`, `tickle_giggle`) — clean forehead texture, no hem stretching, seated `bowHat` / contoured `flexMask` / upright maracas / fitted `perfectCrown`.
- **WebGL contact sheets (`artifacts/verification/bear-companion/contact-sheets-v10-polish2`):** `render_bear_contact_sheets.mjs` (`12` strips across `clap`, `jump`, `listen`, `march`, `wiggle`, `rule_surprise` × `front`/`three-quarter`, `warningCount: 0`), plus Three.js + Playwright check on `Bear_fixed_outfit` confirming `morphTargetDictionary` has `{ jaw_open: 0, fist_left: 1, fist_right: 2 }` with `fist_right=1` on `march`, `fist_left=1, fist_right=1` on `wiggle`, and `jaw_open=0.95` on `rule_surprise` (all `0` on frame 0 / `idle`).
- **In-game geometry captures (`artifacts/verification/bear-companion/game-reviews/geometry-*.png`):** Inspected crisp rim lighting, soft ground oval shadow, `keepAlive` completion overlay, reduced-motion still framing, and zero top-bar / HUD collisions.

### Automated Verification Summary
- **3D & Asset Contracts (`celebration-v10`):**
  - `web-v1/optimization-report.json`: `status: "passed"`, `1,461,124` bytes (`899,129` gzip bytes <= `900,000`), `errors: 0`, `warnings: 0`, `morph_targets: ["jaw_open", "fist_left", "fist_right"]`, `pruned_channels: 230`, `kept_channels: 645`.
  - `audit_bear_animation_quality.mjs`: `clipCount: 35`, `warningCount: 0`.
  - `sample_generated_bear_runtime.mjs` (`runtime-report.json`): `status: "passed"`, `failures: []`, `frames: 169`, `13,079` triangles, `maximumMotion: 1.3643711651214894`.
  - `verify_generated_bear_motion.py` (`native-runtime-parity.json`): `status: "passed"`, `total_sampled_frames: 9,323` (120 Hz), `maximum_vertex_error_m: 28.04 µm` (`<= 30 µm`), `minimum_floor_m: -0.635 mm` (`>= -7 mm`).
  - `audit_generated_bear_clearance.py` (`arm-clearance-audit.json`): `status: "passed"`, `9,323` subframes, `maximum_new_arm_torso_leg_pairs: 0`, `maximum_new_arm_head_pairs: 0` (`source_bind_contacts: 40`, `maximum_total_contacts: 342`).
  - `verify_bear_runtime.mjs` (`browser-report.json`): `status: "passed"`, `captures: 30`, `moving: true`, `unframed: []`.
  - `npm run assets:manifest && npm run assets:verify`: `{"missing":0,"changed":0,"unlisted":0,"links":0}`.
- **Unit, Lint, Pure, Bundle & Standalone E2E:**
  - `npm run test:unit`: **112 files / 783 tests passed** (includes `14/14` in `src/avatar/companionAccessories.test.ts`).
  - `npm run lint`: **0 errors** (1 pre-existing `react-refresh/only-export-components` warning in `ContentContext.tsx`).
  - `npm run verify:pure`, `npm run build && npm run verify:bundle`: passed (`dist/assets/AvatarScene-*.js` lazy ~1,019.82 kB / 276.51 kB gzip).
  - `npm run test:e2e:dev`: **2 passed**; `npm run test:e2e:production-guards`: **4 passed**.
  - `e2e/avatar-companion.spec.ts` + `e2e/companion-measurement.spec.ts`: **76/78 passed** in parallel `--workers=3` (2 `120s` timeouts on `narrowPhone`/`shortLandscape` in `@geometry all 11 games with prompt-companion fit without overflow or overlap`), followed by **3/3 passed** when run serially (`--workers=1`).
- **`npm run verify:edit -- --base=main` (`artifacts/verification/2026-12-04T02-59-35-961Z-integration.json`):**
  - Selected `integration` profile (unmapped dependency `assets/avatar/asset-manifest.json`). Gates `lint`, `unit`, `pure`, `audio inventory`, `test build`, `development browser` (`2 passed`), `production build`, and `production bundle` all exited `0`.
  - `integration browser` (`--workers=3` under Linux SwiftShader) finished with **`657 passed`, `25 failed`**:
    - **6 pre-existing `e2e/game-play-review.spec.ts` failures on `main`:** `/mirror` button radius (`12` vs expected `22`) and `/code-path` button fill (`oklch(0.923 0.003 48.717)` vs expected `rgb(255, 255, 255)`) across the 3 geometry viewports — untouched in this branch (`git diff main -- src/games/code-path/ e2e/game-play-review.spec.ts` is empty, `MirrorGame` added only `companionStepProgress`); failed `6/6` identically with `--workers=1`.
    - **3 pre-existing Linux font-metric failures (`e2e/literacy-layout.spec.ts:23`):** `television emoji fits inside its circular question` (`Noto Color Emoji` vs macOS `Apple Color Emoji` glyph bounding box).
    - **15 `--workers=3` SwiftShader CPU-contention timing failures:** Re-verified cleanly at `--workers=1` — `counting.spec.ts:57` (`1/1` in `8.9s`), `literacy-layout.spec.ts` Task 7 rotation focus & reduced motion (`8/8` in `1.0m`), `avatar-companion.spec.ts:938` `@geometry` (`3/3` in `3.8m`), `find-it-games: a full 5-round session` (`1/1` in `5.1s`), and `12/13` across `find-it-games` / `literacy-complete-syllable` / `logic-wave1` / `tile-placement-motion`.
    - **1 remaining unmocked real-time race (`e2e/find-it-games.spec.ts:247`):** `alphabet: Continue and backdrop advance, while panel clicks do not dismiss success` waits `500 ms` without `page.clock`, leaving `< 500 ms` before the `1000 ms` auto-advance fires; under Linux SwiftShader overlay rendering even at `--workers=1`, clicking `<p>` + checking visibility + starting `Pokračovať.click()` exceeded the remaining `< 500 ms` and Round 1 legitimately auto-advanced to `2 / 5`.

---

## 4. Morning Sign-Off & Publication Checklist

When Mr. Tinkleberry has inspected `celebration-v10` live on port `3000` (`/` and `/avatar-preview?companion=bear`):
1. If approved, run `publish_bear_companion` workflow (updates `src/avatar/companions/bear-v1.json`, copies `celebration-v10/still-v1/bear-still.png` to `src/avatar/companions/bear-still.png`, uploads to Vercel Blob, and updates verification approval status).
2. Re-run `npm run test:unit && npm run lint && npm run verify:bundle && npm run test:e2e:production-guards && npm run test:e2e:offline`.
3. Only fast-forward `main` / `release` when Mr. Tinkleberry explicitly requests shipping.
