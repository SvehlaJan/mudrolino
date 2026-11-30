# Mudrolíno — Overnight Logic Games Implementation Report

- **Branch:** `feat/logic-games`
- **Base commit:** `f32245e` (`docs: add logic games glossary, ADRs, design spec, and 3-wave plan`)
- **Date:** 2026-12-01 (run started 2026-11-30)
- **Specs & Decisions:** [Design Spec](../specs/2026-11-30-logic-games-design.md) · [Plan](../plans/2026-11-30-logic-games-implementation-plan.md) · [ADR-0001](../../adr/0001-unified-three-tier-difficulty.md) · [ADR-0002](../../adr/0002-logic-game-audio-and-hint-contract.md)

## Wave 1 — Foundation + Choice Logic Games (`PATTERNS`, `ODD_ONE_OUT`, `MATRICES`)
**Status: Complete**

- **Commits:**
  - `f32245e` — `docs: add logic games glossary, ADRs, design spec, and 3-wave plan`
  - `1dd4995` — `feat(logic): add shared piece state, game SFX, 3-tier difficulty settings, and logic category`
  - `5105a9a` — `feat(logic): add colorblind-safe logic shapes and 3rd-miss progressive hint state`
  - `3f967ea` — `feat(logic): add shared ChoicePuzzleGame runner with 3rd-miss escalation`
  - `5813f83` — `feat(games): add PATTERNS (Dokonči rad) logic game`
  - `a81e0b0` — `feat(games): add ODD_ONE_OUT (Čo nepatrí?) logic game`
  - `47b2296` — `feat(games): add MATRICES (Čo patrí do okienka?) logic game`
  - _(Task 7 closeout commit recorded via next commit on `feat/logic-games`)_
- **Delivered:**
  - Shared foundation: `getAnswerPieceState` (`src/shared/game/pieceState.ts`), `gameSfx.ts` (`playPopSound`, `playTapSound`, `playStepSound`, `playBumpSound`, `playChimeSound`), `createDifficultySetting` + `LogicDifficulty` (`easy` | `medium` | `hard`), new `logic` category on `Home screen`, `ChoicePuzzleGame` with `maxAttempts: null` and exact 3rd-miss escalation (misses 1–2 retry only; miss 3 dims tapped option + Hint L1; miss 4 dims + Hint L2; miss 5 / 1 remaining spotlights correct answer).
  - Games: `PATTERNS` (`/patterns`, 5 rounds), `ODD_ONE_OUT` (`/odd-one-out`, 5 rounds), `MATRICES` (`/matrices`, 5 rounds), plus SK/CS copy, 6 new `pending-recordings.json` entries, regenerated UI gallery inventory, and `e2e/logic-wave1.spec.ts`.
- **Visual Check & Polish (320px review screenshots):**
  - Inspected `artifacts/ui/wave1-review/review/{home,patterns-round,odd-one-out-round,matrices-round}/{smallPhone,shortLandscape,tabletPortrait}.png` (0 errors, 0 failed requests).
  - **Findings fixed in Wave 1 (`artifacts/ui/wave1-review-2`):**
    1. Scaled option emojis up (`clamp(2.6rem,9.5vw,5rem)` / `clamp(2.75rem,10vw,5.25rem)`) in `PatternsGame`, `OddOneOutGame`, and `MatricesGame` separately from compact prompt-slot emojis so `tabletPortrait` and `smallPhone` option cards look balanced.
    2. Tightened `MatricesGame` grid padding/cell dimensions under `@media(max-height:480px)` so `shortLandscape` (`568×320`) keeps large square rounded choice cards instead of compact pills.
- **Wave 1 Gate Results:**
  - `npm run test:audio` — 371 expected, 233 known pending recordings accepted.
  - `npm run build` & `npm run verify:bundle` — production bundle boundaries passed (Three.js stayed isolated in lazy `AvatarScene` chunk).
  - Playwright (`--workers=2`, after Wave 1 code/matrix sync): **111 passed (0 failed)** across `logic-wave1.spec.ts`, `catalog-home.spec.ts`, `unplayable-games.spec.ts`, `browser-feedback.spec.ts`, `release-audio-order.spec.ts`, `release-journeys.spec.ts`, `avatar-companion.spec.ts`, followed by re-verified `logic-wave1.spec.ts` (**2 passed**) after screenshot CSS polish.
  - **Linux VPS baseline note:** During an earlier `--workers=3` integration run, pre-existing `e2e/literacy-layout.spec.ts:23` (`television emoji`) failed on Linux Noto Color Emoji metrics (`height 42.24px` vs `< 40` threshold calibrated for macOS Apple Color Emoji); pre-existing unrelated specs were left unmodified. Also `--workers=3` caused CPU timing contention in `find-it-games.spec.ts` / `tile-placement-motion.spec.ts` (100/102 passed at `--workers=1`).

## Wave 2 — `GridBoard` + Spatial/Algorithmic Games (`MAZE`, `MIRROR`, `CODE_PATH`)
**Status: Complete**

- **Commits:**
  - `a67b4a9` — `feat(logic): add shared GridBoard and BFS grid utilities`
  - `b532d50` — `feat(games): add MAZE (Bludisko) logic game`
  - `69eae64` — `feat(games): add MIRROR (Zrkadlo) logic game`
  - `666d6cc` — `feat(games): add CODE_PATH (Naviguj medvedíka) logic game`
  - _(Task 11 Wave 2 closeout commit recorded via next commit on `feat/logic-games`)_
- **Delivered:**
  - `GridBoard` (`touch-none` pointer drag, straight-line corridor tracing, BFS path utilities, vertical `mirrorAxis`) + 3 spatial games (`MAZE` 5×5 / 7×7 / 9×9 key-before-gate, `MIRROR` 4×3 / 4×4 / 6×5 with counterpart highlight on wrong taps, `CODE_PATH` 3×3 / 4×4 / 5×5 with non-destructive `failedStepIndex` step debugging).
  - Parameterized `ReleaseGameCase` with `maxRounds` (`3` for Wave 2, `5` for earlier 14 games), synced verifiers/inventory/screenshots to 17 games, created `e2e/logic-wave2.spec.ts`.
- **Visual Check & Fixes (320px review screenshots):**
  - Inspected `artifacts/ui/wave2-review/review/{home,maze-round,mirror-round,code-path-round}/{smallPhone,shortLandscape,tabletPortrait}.png` (0 errors, 0 failed requests).
  - **Findings fixed & verified (`artifacts/ui/wave2-review-2/review/{mirror-round,code-path-round}/{smallPhone,shortLandscape}.png`):**
    1. Added `data-testid="game-answer-region"` wrappers around Wave 2 tactile answer controls (`Maze` D-pad, `Mirror` grid + palette, `CodePath` strip + controls) with `min-h-[48px] min-w-[48px]`, fixing `release-responsive.spec.ts`.
    2. Replaced missing Tailwind token `bg-accent-amber` with `bg-amber-400 ring-1 ring-amber-600/40` in `GridBoard` so the vertical mirror axis stands out brightly in `MirrorGame`.
    3. Darkened `CodePathGame` `▶ Štart` button (`!bg-emerald-700 !text-white gap-1.5`) for crisp contrast over `TactilePiece` defaults.
- **Wave 2 Gate Results:**
  - `npm run lint` — 0 errors (1 known `ContentContext` warning).
  - `npm run test:unit` — **102 test files passed (733 tests)** including 500-seed BFS/symmetry/simulation tests.
  - `npm run verify:pure`, `npm run test:audio` (377 expected / 239 pending), `npm run build:e2e`, `npm run build`, `npm run verify:bundle` — all passed.
  - Playwright integration (`--workers=2`, `logic-wave1`, `logic-wave2`, `catalog-home`, `unplayable-games`, `browser-feedback`) — **48 passed (0 failed)**.
  - Playwright release journeys + audio-order for all 6 Waves 1–2 logic games (`--workers=1` avoiding 0ms TTS stub tick race seen on `PATTERNS` at `--workers=2`) — **12 passed (0 failed)**; `release-responsive.spec.ts` (`narrowPhone`, `smallPhone`, `shortLandscape`, `tabletPortrait` for `home` + all 6 Waves 1–2 logic games) — **32 passed (0 failed)**.

## Wave 3 — Specialized Logic Mechanics (`ROTATION`, `RULE_SWITCH`, `DETECTIVE`, `SEQUENCE`)
_In progress…_

## Iterative Self-Test & Visual Polish
_Pending…_

## Verification Summary
_Pending…_

## Backlog Additions (`ROADMAP.md`)
_Pending…_

## Morning Review Checklist
_Pending…_
