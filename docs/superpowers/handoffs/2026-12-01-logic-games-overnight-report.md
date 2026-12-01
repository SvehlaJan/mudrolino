# Mudrolíno — Overnight Logic Games Implementation Report

- **Branch:** `feat/logic-games`
- **Base commit:** `f32245e` (`docs: add logic games glossary, ADRs, design spec, and 3-wave plan`)
- **Date:** 2026-12-01 (run started 2026-11-30)
- **Specs & Decisions:** [Design Spec](../specs/2026-11-30-logic-games-design.md) · [Plan](../plans/2026-11-30-logic-games-implementation-plan.md) · [ADR-0001](../../adr/0001-unified-three-tier-difficulty.md) · [ADR-0002](../../adr/0002-logic-game-audio-and-hint-contract.md)

## Wave 1 — Foundation + Choice Logic Games (`PATTERNS`, `ODD_ONE_OUT`, `MATRICES`)
**Status: Complete**

- **Commits:**
  - `f32245e` — `docs: add logic games glossary, ADRs, design spec, and 3-wave plan`
  - `1dd4995` — `refactor: extract piece state, game SFX, difficulty factory, and logic category`
  - `5105a9a` — `feat: add logic shape kit and 3rd-miss progressive hint escalation`
  - `3f967ea` — `feat: add reusable ChoicePuzzleGame runner with zero lint warnings`
  - `5813f83` — `feat: add PATTERNS logic game with transfer and growing patterns`
  - `a81e0b0` — `feat: add ODD_ONE_OUT classification game`
  - `47b2296` — `feat: add MATRICES relational reasoning game`
  - `d379050` — `test(logic): complete Wave 1 E2E, verifiers, and 320px visual polish`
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
  - `c3f328a` — `test(logic): complete Wave 2 E2E, verifiers, and 320px visual review`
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
**Status: Complete**

- **Commits:**
  - `8cc141c` — `feat(games): add ROTATION (Otoč diel) logic game`
  - `a9cd6fb` — `feat(games): add RULE_SWITCH (Zmeň pravidlo!) logic game`
  - `2367c3d` — `feat(games): add DETECTIVE (Detektív) logic game`
  - `b4978ac` — `feat(games): add SEQUENCE (Zoraď postupnosť) logic game`
  - `61e8145` — `feat(logic): complete Wave 3 E2E, 21-game integration, and UX polish`
- **Delivered:**
  - `ROTATION` (`/rotation`, 5 rounds) — chiral tetromino/pentomino cutouts with `areTemplatesDistinct` mirror discrimination on hard tier.
  - `RULE_SWITCH` (`/rule-switch`, 6 rounds) — dimensional card sorting over `BalancePlayfield` with 100% incongruent stimuli, dynamic rule switch schedule (`0/1/2` switches per tier), and spoken rule announcement clips (`ruleSwitchColor`, `ruleSwitchShape`, `ruleSwitchAlert`).
  - `DETECTIVE` (`/detective`, 5 rounds) — parametric SVG animal characters (`DetectiveCharacter`: bear/bunny/cat × colors × accessories) with unique-culprit 500-seed elimination puzzles and 19 modular clue phrases.
  - `SEQUENCE` (`/sequence`, 3 rounds) — seriation SVGs (trees, bears, stars, dot cards, block towers) + 3/4-step causal stories with `evaluateSequenceBoard` locking correctly placed slots on partial submission.
  - Synced catalog/PWA/screenshot/release matrix verifiers across all **21 games**, regenerated `src/shared/ui/gallery/componentInventory.generated.ts` (163 app component entries), and added `e2e/logic-wave3.spec.ts`.

## Iterative Self-Test & Visual Polish
Inspected all **33** 320px review screenshots in `artifacts/ui/wave3-review/review/` (`home` + all 10 new games across `smallPhone`, `shortLandscape`, `tabletPortrait`; `0` console errors, `0` failed requests) plus **15** confirmation captures in `artifacts/ui/final-review/review/` (`settings`, `maze-round`, `code-path-round`, `detective-round`, `sequence-round`; `0` console errors, `0` failed requests):

1. **`SEQUENCE` touch-drag & seriation readability (`src/games/sequence/SequenceGame.tsx`):**
   - Fixed missing `touch-none select-none cursor-grab` on draggable `PlayTray` `TactilePiece` tiles so mobile/tablet touch drags move tiles instead of scrolling the viewport.
   - Widened seriation scale contrast (`ratio` spanning `0..1`) and enlarged non-compact tray SVGs (`h-14 w-14 sm:h-20 sm:w-20`), clearly separating small/medium/large items on [tabletPortrait.png](file:///home/skclaw/PROJECTS/mudrolino/artifacts/ui/final-review/review/sequence-round/tabletPortrait.png) vs earlier [wave3-review/sequence-round/tabletPortrait.png](file:///home/skclaw/PROJECTS/mudrolino/artifacts/ui/wave3-review/review/sequence-round/tabletPortrait.png).
2. **Crisp SVG directional arrows (`src/shared/game/logic/GridBoard.tsx`, `MazeGame.tsx`, `CodePathGame.tsx`):**
   - Replaced thin font-dependent Unicode `↑ ↓ ← →` characters (and removed now-unused `DIR_ARROW_SYMBOLS` from `gridUtils.ts`) with a shared vector `GridDirectionArrow` SVG component across Maze's D-pad and CodePath's command strip + keypad ([maze-round/smallPhone.png](file:///home/skclaw/PROJECTS/mudrolino/artifacts/ui/final-review/review/maze-round/smallPhone.png), [code-path-round/shortLandscape.png](file:///home/skclaw/PROJECTS/mudrolino/artifacts/ui/final-review/review/code-path-round/shortLandscape.png)).
3. **`CODE_PATH` disabled `▶ Štart` contrast (`src/games/code-path/CodePathGame.tsx`):**
   - Replaced faded translucent white-on-emerald disabled styling (`code-path-round/smallPhone.png` in Wave 2/Wave 3) with crisp neutral `!border-stone-300 !bg-stone-200 !text-stone-700` until at least one arrow is queued, then high-contrast `!bg-emerald-700 !text-white` ([final-review/code-path-round/smallPhone.png](file:///home/skclaw/PROJECTS/mudrolino/artifacts/ui/final-review/review/code-path-round/smallPhone.png)).
4. **`DETECTIVE` clue chip contrast & `Parent area` check (`src/games/detective/DetectiveGame.tsx`):**
   - Enlarged clue pill typography/swatch sizing (`text-sm sm:text-base`) for effortless parent/child scanning ([final-review/detective-round/tabletPortrait.png](file:///home/skclaw/PROJECTS/mudrolino/artifacts/ui/final-review/review/detective-round/tabletPortrait.png)), and verified Parent area layout ([final-review/settings/smallPhone.png](file:///home/skclaw/PROJECTS/mudrolino/artifacts/ui/final-review/review/settings/smallPhone.png), [final-review/settings/tabletPortrait.png](file:///home/skclaw/PROJECTS/mudrolino/artifacts/ui/final-review/review/settings/tabletPortrait.png)).
5. **E2E feedback auto-advance race (`e2e/release-journeys.spec.ts`):**
   - Eliminated duplicate `expect.poll` before clicking `Pokračovať` and handled graceful transition when the 1000ms auto-advance completes mid-stability-check (re-checking `readGamePhase(page)` only if detached out of `'answered-correctly'`).

- **Spot-checked 320px screenshot galleries:**
  - Wave 3 Home & New Games: [home/smallPhone.png](file:///home/skclaw/PROJECTS/mudrolino/artifacts/ui/wave3-review/review/home/smallPhone.png) · [home/tabletPortrait.png](file:///home/skclaw/PROJECTS/mudrolino/artifacts/ui/wave3-review/review/home/tabletPortrait.png) · [rotation-round/smallPhone.png](file:///home/skclaw/PROJECTS/mudrolino/artifacts/ui/wave3-review/review/rotation-round/smallPhone.png) · [rule-switch-round/smallPhone.png](file:///home/skclaw/PROJECTS/mudrolino/artifacts/ui/wave3-review/review/rule-switch-round/smallPhone.png) · [mirror-round/smallPhone.png](file:///home/skclaw/PROJECTS/mudrolino/artifacts/ui/wave3-review/review/mirror-round/smallPhone.png)
  - Final Polish Confirmation: [settings/smallPhone.png](file:///home/skclaw/PROJECTS/mudrolino/artifacts/ui/final-review/review/settings/smallPhone.png) · [maze-round/smallPhone.png](file:///home/skclaw/PROJECTS/mudrolino/artifacts/ui/final-review/review/maze-round/smallPhone.png) · [code-path-round/smallPhone.png](file:///home/skclaw/PROJECTS/mudrolino/artifacts/ui/final-review/review/code-path-round/smallPhone.png) · [detective-round/tabletPortrait.png](file:///home/skclaw/PROJECTS/mudrolino/artifacts/ui/final-review/review/detective-round/tabletPortrait.png) · [sequence-round/tabletPortrait.png](file:///home/skclaw/PROJECTS/mudrolino/artifacts/ui/final-review/review/sequence-round/tabletPortrait.png)

## Verification Summary
All checks below ran on the final application/test code (commit `61e8145`):

- `npm run lint`: **0 errors**, 1 known pre-existing `ContentContext.tsx` `react-refresh/only-export-components` warning.
- `npm run test:unit`: **106 test files passed (739 tests)**, including 500-seed property tests for unique solutions, BFS solvability, chirality, mirror symmetry, incongruency, and 3rd-miss progression.
- `npm run verify:pure`: **all pure verification suites passed**.
- `npm run test:audio`: **passed** (`427` expected recordings, `289` known pending recordings accepted for development — `49` newly cataloged SK/CZ logic audio clips added cleanly to `pending-recordings.json`).
- `npm run build:e2e`, `npm run build`, `npm run verify:bundle`: **all passed** — Three.js stayed isolated inside lazy `AvatarScene-DAvRvo25.js` (`1,009.03 kB`), main entry `index-BLRrUfiL.js` (`368.84 kB`).
- Playwright integration + component gallery (`e2e/playwright.config.ts`, `--workers=2`, `logic-wave1`, `logic-wave2`, `logic-wave3`, `catalog-home`, `unplayable-games`, `browser-feedback`, `component-gallery`): **60 passed (0 failed)**.
- Playwright release journeys & answer-audio order (`e2e/playwright.release.config.ts`, `--workers=2 --project=release-chromium`, all 10 logic games + sequence retry): **21 passed (0 failed)**.
- Playwright responsive containment (`e2e/playwright.release.config.ts`, `--workers=2` across `narrowPhone`, `smallPhone`, `shortLandscape`, `tabletPortrait` for `home` + all 10 logic games): **48 passed (0 failed)**.
- Visual screenshot verification: `artifacts/ui/wave3-review/manifest.json` (**33/33** captures clean) and `artifacts/ui/final-review/manifest.json` (**15/15** captures clean), 0 console errors, 0 failed requests.
- **Note on pre-existing untouched suite:** As recorded in Wave 1, `e2e/literacy-layout.spec.ts:23` (`television emoji`) fails on this Linux VPS due to Noto Color Emoji font height (`42.24px` vs macOS `< 40px` expectation) and was left untouched per scope.

## Backlog Additions (`ROADMAP.md`)
- Marked **Logic games expansion (10 games, ages 3–7)** and Wave 3 `[x]` complete; updated total game count in overview from `eleven` to `twenty-one`.
- Added/updated Maintenance backlog items:
  - Quick category jump pills and mobile scannability review on `Home screen` across 21 cards.
  - Optional continuous touch-drag painting (`onCellDragEnter`) across the mirrored right half in `MirrorGame`.
  - Recording human Slovak/Czech spoken clips for all 289 pending entries (`npm run audio:sessions` before a strict release deploy).

## Morning Review Checklist
1. Open the live dev build at `https://oc-vps.taila50381.ts.net:8444` on phone and desktop and click through Waves 1–3 (`Dokonči rad`, `Čo nepatrí?`, `Čo patrí do okienka?`, `Bludisko`, `Zrkadlo`, `Naviguj medvedíka`, `Otoč diel`, `Zmeň pravidlo!`, `Detektív`, `Zoraď postupnosť`).
2. Test 3-tier difficulty (`Ľahká` / `Stredná` / `Ťažká`) in Parent Settings -> Game Settings and confirm the 3rd-miss progressive hint behavior in choice games.
3. Inspect tactile drag (`Zoraď postupnosť`, `Bludisko` corridor drag) on a real touch screen (`touch-none` now active on all draggable tiles/grids).
4. Review Slovak/Czech phrasing in `src/shared/uiCopy.ts` and `src/shared/locales/cs.ui.ts`, and run `npm run audio:sessions` when ready to record the `289` pending SK/CZ audio phrases before strict release (`npm run test:audio:strict`).
5. Review `git log --stat f32245e^..HEAD` on `feat/logic-games` whenever ready to merge to `main`.
