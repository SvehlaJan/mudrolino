# Logic Games Expansion Design (Ages 3–7)

Date: 2026-11-30
Status: Approved

## 1. Intent & Scientific Foundation

Mudrolíno currently ships 11 mini-games across two `Game category` groups (`literacy`: 7 games, `numeracy`: 4 games). This design introduces a 3rd category — **logic** (*Logika a myslenie* / *Logika a myšlení*) — with 10 single-purpose logic games designed for children aged 3–7 who may not read yet, aligned with developmental cognitive research and the Slovak State Educational Program (ŠVP *Matematika a práca s informáciami* — *Logika*, *Geometria a meranie*, *Práca s informáciami*):

| Domain | Research & Curriculum Evidence | Target Game(s) |
|---|---|---|
| Repeating & growing patterns | Meta-analysis (*Educational Psychology Review*, 2026; *r* = .451) & longitudinal RCTs (Rittle-Johnson et al. 2013/2017/2019; Zippert et al. 2019; Wijns et al. 2021; Papic et al. 2011; Kidd et al. 2013/2014): preschool patterning predicts later math up to grade 5 beyond fluid IQ, especially via unit recognition and cross-object transfer. | `PATTERNS` |
| Classification & relational matrices | Analogical/relational shift (Gentner 1988/2005; Goswami & Brown 1990; Richland et al. 2006; Thibaut et al. 2022; *Early Education and Development*, 2026) and graduated prompts preventing pure duplication errors (Siegler & Svetina 2002; Stevenson 2017). ŠVP *Logika*: *vytváranie skupín a triedenie, má/nemá vlastnosť*. | `ODD_ONE_OUT`, `MATRICES` |
| Spatial visualization, symmetry & mental rotation | Meta-analyses (Uttal et al. 2013; Hawes, Gilligan-Lee & Mix 2022, *Dev. Psychol.*, causal transfer to math *d* = 0.28; *npj Science of Learning*), mental rotation trajectory ages 3–5 (Frick et al. 2013: 54% → 83%), and trajectory-based geometry (Clements & Sarama 2008/2014/2020 *Building Blocks*). ŠVP *Geometria*. | `MAZE`, `MIRROR`, `ROTATION` |
| Executive function & cognitive flexibility | Meta-analyses warning against isolated "brain training" far-transfer limits (Takacs & Kassai 2019; Kassai et al. 2019; Diamond & Ling 2020) — EF shifting (Zelazo DCCS) works best embedded in meaningful rule-switching tasks. | `RULE_SWITCH` |
| Deductive inference & negation | Disjunctive syllogism (`A or B, not A → B`) and verbal negation mastery emerging ages 3–5 (Mody & Carey 2016; Cesana-Arlotti et al. 2018; Grigoroglou et al. 2019). ŠVP *Logika*: *pravdivé a nepravdivé tvrdenia*. | `DETECTIVE` |
| Algorithmic thinking, sequencing & debugging | Preschool computational thinking (Bers 2018/2020; OECD 2022) and seriation/ordering (Piaget/Siegel; Clements & Sarama 2014). ŠVP *Práca s informáciami*: *práca podľa návodu*. | `CODE_PATH`, `SEQUENCE` |
| Child app design quality | Four Pillars of Learning (Hirsh-Pasek et al. 2015; Meyer et al. 2021) and distraction avoidance (Parish-Morris et al. 2013): active minds-on interaction, zero timers/penalties, zero noisy "seductive details". | All 10 games |

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- Add 10 independent `Game card` entries under the `logic` `Game category` (`Logika a myslenie` / `Logika a myšlení`), keeping the strict **one Game card = one clear rule** model.
- Scale every logic game across three explicit `Difficulty` levels (`easy` ~3–4 r., `medium` ~4–5 r., `hard` ~6–7 r.) configured per game in the `Parent area`, defaulting to `easy` (ADR-0001).
- Deliver incrementally in 3 architectural waves reusing shared building blocks (`ChoicePuzzleGame`, `GridBoard`, `BalancePlayfield`, `WordRail`/`InsetSlot`/`useTileDrag`, `gameSfx.ts`, `getAnswerPieceState`).
- Ensure every logic game works 100% without reading and can **never become `Unplayable`** regardless of parent edits to `/content`.
- Provide full Slovak (`sk`) and draft Czech (`cs`) UI copy + prompt phrases tracked in `tools/audio/pending-recordings.json`.

### Non-Goals
- Printable logic worksheets in `src/worksheets/` (deferred to `ROADMAP.md`).
- Refactoring the existing 11 literacy/numeracy games' `Game settings` or bespoke session loops in this initiative (tracked in `ROADMAP.md`; only minimal shared helper extraction like `getAnswerPieceState` and `GameCard` category palette mapping happens now).
- Global age profile, timers, scoreboards, lives, or cross-game unlock progression.

### Anti-Goals
- Mode-switching toggles inside a child's `Round` (e.g., merging *Mirror* and *Rotation* onto one card).
- Noisy celebratory clutter or "seductive details" that compete with the logical rule.
- Static imports of `three.js` / `AvatarScene` outside `src/avatar/`.
- Recording bloat: adding per-shape or per-color MP3 clips for every visual element.

## 3. Global Contracts

### 3.1 Visual Language & Home Screen
- **Rendering medium**: Clean parametric SVG geometric shapes, characters, grids, and existing emojis initially — zero external raster assets, keeping bundle size tiny and crisp across all screen densities. If visual review of rendered 320px screenshots identifies any game that feels visually weak, curated illustrations can replace its SVG visuals in a follow-up step.
- **Colorblind-safe high-contrast palette**: `logicPalette.ts` defines 5 distinct color tokens paired wherever possible with shape/pattern cues (`blue` `#2563EB`, `amber` `#D97706`, `teal` `#0D9488`, `berry` `#DB2777`, `purple` `#7C3AED` with crisp surface tints and high-contrast borders).
- **Home screen**: `GroupedHomeScreen` keeps its flat 3-section vertical layout (`literacy`, `numeracy`, `logic`). `GameCard` replaces its 2-way ternary category badge style with a semantic category-color map (`literacy`: `bg-selected-surface text-focus`, `numeracy`: `bg-success-surface text-[#1f4e3d]`, `logic`: warm amber badge using `--color-accent-orange` tint + high-contrast dark amber/brown text `#78350F` on `#FEF3C7`).

### 3.2 Audio & Localization Contract (ADR-0002)
- Each logic game registers 1 short instruction `Prompt` phrase in `AudioPhraseKey` (`sk` + `cs` draft) and `tools/audio/pending-recordings.json`.
- Taps, steps, wall-bumps, and placements trigger synthesized Web Audio SFX from `src/shared/services/gameSfx.ts` (generalized from `countingSfx.ts`).
- Modular spoken clips are added strictly for `RULE_SWITCH` (rule announcements & switch warning) and `DETECTIVE` (spoken affirmative/negation attribute clues), playing through `audioManager` with automatic `sk-SK`/`cs-CZ` TTS fallback.
- Every UI label and instruction uses `uiCopy.ts` or `msg()`/`useT()` with translations in `cs.ui.ts`.

### 3.3 Retry & Third-Miss Progressive `Hint` Contract (ADR-0002)
All logic games use `maxAttempts: null` (never show the failure overlay).

- **Choice-based logic games** (`PATTERNS`, `ODD_ONE_OUT`, `MATRICES`, `ROTATION`, `DETECTIVE`):
  - **Misses 1 & 2**: Only gentle retry feedback (card shake + soft retry SFX; **no** card dimming and **no** structural `Hint` yet, giving the child two unassisted tries).
  - **Miss 3**: Tapped wrong card dims and locks (`eliminatedIds`); structural `Hint` **level 1** activates (e.g., repeating unit bracket, row highlight, or shared-trait badge).
  - **Miss 4**: Newly tapped wrong card dims and locks; structural `Hint` **level 2** strengthens (e.g., row + column intersection or exact target slot highlight).
  - **Miss 5 (or whenever only 1 active non-eliminated card remains)**: The remaining wrong cards are dimmed and the correct card receives a gentle pulsing **spotlight** so the child always discovers and completes the round.
- **Constructive / Grid games**:
  - `MAZE`: Hitting a wall plays a soft wood-bump SFX without advancing position or counting a failure. After ~12s inactivity or tapping the companion bear, the next 2–3 BFS steps toward the active goal (key or exit) glow softly.
  - `MIRROR`: Tapping an invalid/wrong color cell gently flashes that cell and highlights its left-side mirror counterpart.
  - `CODE_PATH`: Collision stops Bear at the colliding cell, flashes/highlights the **exact colliding step index** in the command strip, returns Bear to start, and leaves the child's command list editable for debugging.
  - `RULE_SWITCH`: Wrong bin gives gentle retry shake + repeats the current active rule phrase (*„Teraz triedime podľa farby.“*).
  - `SEQUENCE`: Checked when all slots are filled; correctly placed tiles stay settled in their slots while misplaced tiles gently return to the tray.

### 3.4 Session Lengths
- **5 Rounds**: `PATTERNS`, `ODD_ONE_OUT`, `MATRICES`, `ROTATION`, `DETECTIVE`.
- **6 Rounds**: `RULE_SWITCH` (supports symmetric DCCS switch blocks).
- **3 Rounds**: `MAZE`, `MIRROR`, `CODE_PATH`, `SEQUENCE` (multi-step constructive tasks).

### 3.5 Unified `Difficulty` Contract (ADR-0001)
- Type `LogicDifficulty = 'easy' | 'medium' | 'hard'`, defaulting to `'easy'`.
- Created via a single `createDifficultySetting(id)` helper in `settingsRegistry.ts`: radio options `Ľahká (3–4 r.)`, `Stredná (4–5 r.)`, `Ťažká (6–7 r.)` (translated in `cs.ui.ts`).

---

## 4. Detailed Specification of All 10 Games (Across 3 Waves)

### Catalog Summary

| Wave | GameId | Route | SK / CS Title | Rounds | Shared Engine | SettingId |
|---|---|---|---|---|---|---|
| 1 | `PATTERNS` | `/patterns` | Dokonči rad / Dokonči řadu | 5 | `ChoicePuzzleGame` | `patternsDifficulty` |
| 1 | `ODD_ONE_OUT` | `/odd-one-out` | Čo nepatrí? / Co nepatří? | 5 | `ChoicePuzzleGame` | `oddOneOutDifficulty` |
| 1 | `MATRICES` | `/matrices` | Čo patrí do okienka? / Co patří do okénka? | 5 | `ChoicePuzzleGame` | `matricesDifficulty` |
| 2 | `MAZE` | `/maze` | Bludisko / Bludiště | 3 | `GridBoard` | `mazeDifficulty` |
| 2 | `MIRROR` | `/mirror` | Zrkadlo / Zrcadlo | 3 | `GridBoard` | `mirrorDifficulty` |
| 2 | `CODE_PATH` | `/code-path` | Naviguj medvedíka / Naviguj medvídka | 3 | `GridBoard` | `codePathDifficulty` |
| 3 | `ROTATION` | `/rotation` | Otoč diel / Otoč dílek | 5 | `ChoicePuzzleGame` | `rotationDifficulty` |
| 3 | `RULE_SWITCH` | `/rule-switch` | Zmeň pravidlo! / Změň pravidlo! | 6 | `BalancePlayfield` | `ruleSwitchDifficulty` |
| 3 | `DETECTIVE` | `/detective` | Detektív / Detektiv | 5 | `ChoicePuzzleGame` | `detectiveDifficulty` |
| 3 | `SEQUENCE` | `/sequence` | Zoraď postupnosť / Seřaď posloupnost | 3 | `WordRail` + `InsetSlot` + `useTileDrag` | `sequenceDifficulty` |

---

### Wave 1 — Foundation + Choice Logic Games

#### Game 1: `PATTERNS` (*Dokonči rad*)
- **Prompt**: *„Čo patrí na prázdne miesto?“* (`co-patri-na-prazdne-miesto`).
- **Visual**: A horizontal tactile rail of 5–7 items with one dashed `InsetSlot` (`?`), followed by 3–4 answer tiles in `AnswerGroup`.
- **Difficulty tiers**:
  - `easy` (3–4 y): `ABAB` or `AABB` repeating pattern over clear shapes/colors or familiar emojis; missing slot always at the end; 3 unique choices.
  - `medium` (4–5 y): `AAB`, `ABB`, `ABC` patterns; missing slot may appear in the **middle** or at the end; 4 unique choices.
  - `hard` (6–7 y): **Pattern abstraction/transfer** (top reference strip shows e.g. `🍎 🍌 🍌 🍎 🍌 🍌`, bottom rail asks to build the *same structure* with cars `🚗 🚌 🚌 🚗 🚌 [?]`) **and growing patterns** (`1–2–3–?` dots or `🔵🔴 🔵🔴🔴 🔵🔴🔴 [?]`); 4 unique choices.
- **3rd-miss progressive `Hint`**:
  - L1 (miss 3): Brackets/highlights the repeating core unit in the sequence (or the matching rule step in growing/transfer mode).
  - L2 (miss 4): Highlights the exact twin slot inside an earlier complete unit that matches `[?]`.
  - L3 (miss 5 / last active card): Spotlights the correct tile.
- **Uniqueness invariant**: Every generated puzzle has a unique valid period/rule among its choices; choices contain no duplicate visual tokens.

#### Game 2: `ODD_ONE_OUT` (*Čo nepatrí?*)
- **Prompt**: *„Ktorý obrázok sem nepatrí?“* (`ktory-obrazok-sem-nepatri`).
- **Visual**: 4 tactile cards in `AnswerGroup` (no separate target visual needed, or a subtle magnifying header); each round draws from curated static pools (independent of `/content`).
- **Difficulty tiers**:
  - `easy` (3–4 y): 1 obvious semantic category (3 fruits + 1 vehicle) OR 1 obvious color+shape contrast (3 blue circles + 1 red square).
  - `medium` (4–5 y): Shared surface attribute + 1 hidden rule — e.g. all 4 shapes are blue, 3 are circles and 1 is a triangle; or 4 animals where 3 fly and 1 swims.
  - `hard` (6–7 y): Two-criterion / structural sets — e.g. 3 shapes with 4 corners (rotated squares/rectangles/diamonds) vs 1 triangle; 3 cards with same dot count `3` in different layouts vs 1 card with `4`; semantic habitat/season sets (winter vs summer).
- **3rd-miss progressive `Hint`**:
  - L1 (miss 3): Subtle dashed badge/outline appears around the 3 cards that belong together.
  - L2 (miss 4): Emphasizes the shared attribute (e.g., color ring or count/category label pulse) on the matching group.
  - L3 (miss 5 / 1 active left): Spotlights the odd card.
- **Uniqueness invariant**: Curated/generated sets ensure exactly 3 items share the defining rule and the 4th item violates *only* that rule without accidentally forming a competing 3-of-a-kind partition.

#### Game 3: `MATRICES` (*Čo patrí do okienka?*)
- **Prompt**: *„Čo patrí do prázdneho okienka?“* (`co-patri-do-prazdneho-okienka`).
- **Visual**: Crisp 2×2 (easy/medium) or 3×3 (hard) grid board in the prompt zone with bottom-right cell marked `?`, and 3–4 answer pieces below.
- **Difficulty tiers**:
  - `easy` (3–4 y): 2×2 matrix changing **1 attribute** (row = color or size change while shape stays constant, or column = shape change); 3 choices.
  - `medium` (4–5 y): 2×2 matrix changing **2 attributes simultaneously** (shape × color or shape × size) mixed with familiar emoji relational analogies (`🐦 : 🪺 :: 🐟 : ?`, `❄️ : ⛄ :: ☀️ : ?`); 4 choices.
  - `hard` (6–7 y): 3×3 Raven-style matrix using 3 shapes × 3 colors (Latin-square rule), dot-count progression `1→2→3`, or 90° step rotation; 4 choices.
- **3rd-miss progressive `Hint`**:
  - L1 (miss 3): Highlights the bottom row (containing `?`) and the corresponding top reference row.
  - L2 (miss 4): Highlights both the target row and the target column intersecting at `?`.
  - L3 (miss 5 / 1 active left): Spotlights the correct tile.
- **Uniqueness invariant**: Exact answer token differs from all distractors on at least one visual dimension, and every distractor breaks at least one row or column rule.

---

### Wave 2 — `GridBoard` Engine & Spatial/Algorithmic Games

#### Game 4: `MAZE` (*Bludisko*)
- **Prompt**: *„Pomôž medvedíkovi nájsť cestu do cieľa!“* (`pomoz-medvedikovi-najst-cestu`).
- **Visual & Controls**: `GridBoard` showing Bear avatar 🐻 at start, berry/honey goal 🍓 at exit, and clean rounded walls with wood/trail aesthetic.
  - Supports **continuous pointer drag/trace** along open corridor cells (`touch-none` on board prevents page scroll), **tap adjacent or straight-corridor cell** (smoothly steps Bear along unobstructed straight segments), and **keyboard Arrow keys**.
  - Hitting a wall never enters the wall and triggers a gentle `playBumpSound` + tiny nudge.
- **Difficulty tiers**:
  - `easy` (3–4 y): `5×5` grid, short clear corridor with at most 1 short dead end.
  - `medium` (4–5 y): `7×7` grid with branching corridors and 3–4 dead ends.
  - `hard` (6–7 y): `9×9` (or `11×11`) grid with multiple branches **plus 1 intermediate goal** — Bear must first pick up a key 🗝️ to unlock the closed gate 🔒 leading to 🍓.
- **Hint**: Tapping `PromptCompanion` or ~12s of inactivity highlights the next 2–3 BFS shortest-path cells toward the active objective (key if locked, else exit).

#### Game 5: `MIRROR` (*Zrkadlo*)
- **Prompt**: *„Doplň obrázok ako v zrkadle!“* (`dopln-obrazok-ako-v-zrkadle`).
- **Visual & Controls**: `GridBoard` split by a bright vertical mirror line down the center. Left side displays a symmetric half-picture (butterfly wing, house, rocket, flower, geometric crest); child taps cells on the right side to mirror them.
- **Difficulty tiers**:
  - `easy` (3–4 y): `4×3` grid (2 cols left × 2 cols right, 3 rows), **1 color** (tap toggles cell on/off — no color selector needed).
  - `medium` (4–5 y): `4×4` grid (2 cols/side, 4 rows), **2 colors** (compact 2-swatch picker or cycle-on-tap).
  - `hard` (6–7 y): `6×5` grid (3 cols/side, 5 rows), **3 colors** (3-swatch picker).
- **Hint & Completion**: Tapping a wrong cell or wrong color flashes that cell briefly and highlights its mirrored left-hand counterpart; round resolves immediately with chime + praise once the entire right half mirrors the left half.

#### Game 6: `CODE_PATH` (*Naviguj medvedíka*)
- **Prompt**: *„Poskladaj šípky, kam má medvedík ísť!“* (`poskladaj-sipky-kam-ma-medvedik-ist`).
- **Visual & Controls**: Top `GridBoard` with Bear + starting facing/position, goal 🍓, and obstacles (rocks 🪨 / puddles 💧). Below sits a tactile command strip (slots showing placed arrows `↑ ↓ ← →`), an arrow palette (`↑ ↓ ← →`), an undo/clear step control, and a prominent green **▶ Štart** button.
- **Difficulty tiers**:
  - `easy` (3–4 y): `3×3` grid, 2–3 optimal steps, 1 obstacle.
  - `medium` (4–5 y): `4×4` grid, 3–5 optimal steps, 2–3 obstacles.
  - `hard` (6–7 y): `5×5` grid, 5–7 optimal steps, multi-turn maze-like obstacles.
- **Debugging contract**: When Bear hits a wall/obstacle or stops short of the goal during playback, Bear pauses at the collision/final cell, gently shakes, **highlights the exact failing step index** in the command strip, resets Bear to start, and **keeps the child's arrow program intact** so the child edits only what broke.

---

### Wave 3 — Specialized Logic Mechanics

#### Game 7: `ROTATION` (*Otoč diel*)
- **Prompt**: *„Ktorý diel zapadne do otvoru?“* (`ktory-diel-zapadne-do-otvoru`).
- **Visual**: Top cutout silhouette of an asymmetric geometric/polyomino/tangram-like shape; bottom `ChoicePuzzleGame` cards showing rotated candidates (and mirror-flipped distractors at medium/hard). On correct selection, the card previews a smooth rotation into matching orientation (instant snap under `prefers-reduced-motion`).
- **Difficulty tiers**:
  - `easy` (3–4 y): Simple 2-color/asymmetric L/flag pieces rotated `90°`/`180°`, **no mirror distractors** (distractors are different shapes or clearly unmatchable), 3 choices.
  - `medium` (4–5 y): `90°`/`180°`/`270°` rotations **including 1 mirror-flipped distractor**, 4 choices.
  - `hard` (6–7 y): `45°` increment rotations + multi-block asymmetric pieces with mirror distractors, 4 choices.

#### Game 8: `RULE_SWITCH` (*Zmeň pravidlo!*)
- **Prompt & Audio**: Announces active sorting rule at round start (*„Trieď podľa farby!“* / *„Trieď podľa tvaru!“*) and plays a distinct alert before any switch (*„Pozor, meníme pravidlo!“*).
- **Visual**: Reuses `BalancePlayfield` with 2 tactile sorting trays (e.g., Red Star tray vs Blue Circle tray) and a central conflicting stimulus card (Red Circle or Blue Star). Top rule banner clearly displays an icon + color/shape cue for the active criterion.
- **Difficulty tiers (6 rounds total)**:
  - `easy` (3–4 y): All 6 rounds follow **one fixed rule** (color OR shape, no switch).
  - `medium` (4–5 y): **1 switch** mid-session (3 rounds rule A → prominent rule-change banner + audio → 3 rounds rule B).
  - `hard` (6–7 y): **2 switches** (`2 + 2 + 2`) across the 6 rounds.

#### Game 9: `DETECTIVE` (*Detektív*)
- **Prompt & Clues**: *„Nájdi toho, kto sa skryl!“* followed by 1–3 spoken + iconified clues (`attribute_positive` / `attribute_negative`, e.g., `[🚫🔵] Nie je modrý`, `[🎩] Má čiapku`).
- **Visual**: 3–6 crisp parametric SVG animal/character suspects combining orthogonal attributes (`species/shape`, `color`, `hat`, `glasses`, `size`). Uses `ChoicePuzzleGame` with 3rd-miss structural hint highlighting suspects matching Clue 1 (L1) and Clue 1+2 (L2), plus optional gentle double-tap/toggle cross-out helper at `hard` if helpful.
- **Difficulty tiers**:
  - `easy` (3–4 y): 3–4 suspects, 1 clear affirmative or single simple negation clue.
  - `medium` (4–5 y): 4 suspects, 2 clues (combining 1 negation + 1 affirmative).
  - `hard` (6–7 y): 6 suspects, 2–3 combined clues requiring disjunctive elimination.
- **Uniqueness invariant**: Solver verifies every generated suspect set + clue tuple matches **exactly 1** suspect.

#### Game 10: `SEQUENCE` (*Zoraď postupnosť*)
- **Prompt**: *„Zoraď od najmenšieho po najväčší!“* / *„Zoraď, ako to ide po sebe!“*.
- **Visual & Controls**: Reuses `WordRail`, `InsetSlot`, and `useTileDrag` (tap or drag tiles from bottom tray into left-to-right ordered slots).
- **Difficulty tiers**:
  - `easy` (3–4 y): **3 items** ordered by clear size or height (e.g., 3 bears/trees/towers small → medium → tall).
  - `medium` (4–5 y): **4 items** by size/length/dot-count (`1–2–3–4`) OR 3-step causal picture stories (seed → sprout → flower; dirty → washing → clean).
  - `hard` (6–7 y): **5 items** subtle seriation OR 4-step causal stories (dough → baking → sliced cake → empty plate; egg → chick cracking → chick → hen).
- **Non-punitive check**: Evaluates once all slots are filled; correctly positioned tiles lock in place while misplaced tiles return to the tray.

---

## 5. Shared Architecture & Surgical Cleanups

1. **Extract `src/shared/game/pieceState.ts`**: Consolidate the 8 duplicated `getAnswerPieceState` / `getTilePieceState` helpers into one shared `getAnswerPieceState(state, answerId)` exported from `src/shared/game/index.ts` and reuse across both existing games (surgical 1-line import swap) and all new games.
2. **Extract `src/shared/services/gameSfx.ts`**: Generalize `countingSfx.ts` into reusable Web Audio SFX (`playPopSound`, `playTapSound`, `playStepSound`, `playBumpSound`, `playChimeSound`), keeping `countingSfx.ts` as a thin re-export.
3. **New `src/shared/game/logic/` module**:
   - `logicPalette.ts` — colorblind-safe colors & accessible names (`sk` / `cs`).
   - `logicShapes.tsx` — crisp SVG renderer for shapes, sizes, dot counts, patterns, rotations.
   - `logicHint.ts` — pure state transition helper enforcing misses 1–2 retry-only, miss 3 dim + L1 hint, miss 4 dim + L2 hint, miss 5 / 1-remaining spotlight.
   - `ChoicePuzzleGame.tsx` — shared runner over `GameShell`, `GamePrompt`, `PlayTray`, `AnswerGroup`, `TactilePiece`, `useGameSession`, `useGameSessionAudio`, `setE2EState`, `maxAttempts: null`, and `logicHint`.
   - `GridBoard.tsx` + `gridUtils.ts` (added in Wave 2) — shared responsive touch/keyboard N×N grid supporting walls, tokens, path highlighting, and mirror split axes.
4. **Invariants & Verification**:
   - Update `src/shared/gameCatalog.tsx`, `gameModuleRegistry.tsx`, `gamePlayability.ts`, `settingIds.ts`, `settingsRegistry.ts`, `uiCopy.ts`, `cs.ui.ts`, and `pending-recordings.json` per wave.
   - Update hardcoded counts in `gameCatalog.verify.ts`, `e2e/support/releaseMatrix.ts`, `releaseMatrix.verify.ts`, `e2e/catalog-home.spec.ts`, `e2e/unplayable-games.spec.ts`, and `e2e/browser-feedback.spec.ts` as each wave lands.
   - Every puzzle/maze generator carries deterministic multi-seed unit tests guaranteeing unique valid solutions (or BFS solvability) across 500+ seeds, plus Playwright E2E and 320px screenshot review via `npm run shots -- --seed=42`.
