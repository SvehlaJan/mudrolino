# Logic Games Expansion (10 Games, Ages 3–7) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver all 10 developmental logic games across 3 architectural waves (`Wave 1`: `PATTERNS`, `ODD_ONE_OUT`, `MATRICES`; `Wave 2`: `MAZE`, `MIRROR`, `CODE_PATH`; `Wave 3`: `ROTATION`, `RULE_SWITCH`, `DETECTIVE`, `SEQUENCE`) with unified 3-tier `Difficulty` settings (`easy`/`medium`/`hard`, default `easy`), third-miss progressive `Hint` escalation, and hybrid audio.

**Architecture:** Build two reusable engines (`ChoicePuzzleGame` for selection-based puzzles and `GridBoard` for spatial/grid puzzles) plus shared logic visual/hint/SFX helpers (`logicPalette`, `logicShapes`, `logicHint`, `gameSfx`, `getAnswerPieceState`). Register each wave cleanly through `gameCatalog.tsx`, `gameModuleRegistry.tsx`, `settingsRegistry.ts`, `gamePlayability.ts`, `uiCopy.ts`, `cs.ui.ts`, and `pending-recordings.json` without rewriting the existing 11 literacy/numeracy games.

**Tech Stack:** React 19, TypeScript, Vite, Tailwind v4, SVG + Web Audio API, Vitest (`npm run test:unit`), tsx verifiers (`npm run verify:pure`, `npm run test:audio`), Playwright E2E + screenshot visual audit (`npm run verify:integration`, `npm run shots -- --seed=42`).

**Spec:** `docs/superpowers/specs/2026-11-30-logic-games-design.md` (with `docs/adr/0001-unified-three-tier-difficulty.md` and `docs/adr/0002-logic-game-audio-and-hint-contract.md`).

> [!WARNING]
> **Git Preflight Before Coding:** There are pre-existing uncommitted audio edits on `main` (`src/shared/locales/*`, `tools/audio/*`, `public/audio/*`, `package.json`, `.gitignore`, `.claude/rules/audio.md`, `src/shared/types.ts`). Do NOT stage, revert, or overwrite those files silently. Confirm with the user whether to branch cleanly from `main` / commit or isolate those pre-existing changes before making Wave 1 commits.

## Global Constraints

- **One Game card = one rule**: 10 separate cards under `categoryId: 'logic'`; never merge distinct mechanics into in-round mode toggles.
- **No reading required**: All prompts, rules, clues, and cards are spoken and/or visual; never require text literacy from the child.
- **Never `Unplayable`**: All logic games draw from curated/procedural data independent of user-edited `/content` words; `getUnplayableReason` returns `null` for all 10 IDs.
- **Unified 3-tier `Difficulty` (ADR-0001)**: One `SettingId` per logic game (`'easy' | 'medium' | 'hard'`, defaulting to `'easy'`), created via a single `createDifficultySetting` registry factory.
- **Hybrid audio (ADR-0002)**: 1 spoken instruction phrase per game (`sk` + `cs` draft) tracked in `tools/audio/pending-recordings.json`; Web Audio SFX (`gameSfx.ts`) on taps/steps/bumps; modular spoken rule/clue clips only in `RULE_SWITCH` and `DETECTIVE`.
- **Delayed progressive `Hint` & `maxAttempts: null` (ADR-0002)**: No failure overlay in any logic game. In choice-based games, misses 1–2 give retry feedback ONLY (no dim, no hint); miss 3 dims tapped wrong card + activates structural hint L1; miss 4 dims tapped wrong card + activates structural hint L2; miss 5 (or whenever only 1 un-eliminated card remains) dims remaining wrong cards and pulses spotlight on the correct card.
- **i18n discipline (`src/shared/i18n.test.ts`)**: Every Slovak string passed to `t()`, `translate()`, or `msg()` in `src/` (as a literal!) must exist in `src/shared/locales/cs.ui.ts`, and `cs.ui.ts` may not contain unused keys. Never pass template literals into `t()`.
- **Bundle safety**: Never statically import `AvatarScene`, `AvatarModel`, `AvatarSkeletonOverlay`, or `skinnedGarment` outside `src/avatar/`.
- **Visual verification**: Review 320px screenshot review copies from `npm run shots -- --seed=42` after each wave; keep UI calm, high-contrast, colorblind-safe, and free of "seductive details".

## Review Focus

1. **Ambiguous procedural puzzles** (`PATTERNS`, `ODD_ONE_OUT`, `MATRICES`, `ROTATION`, `DETECTIVE`): Generators must never produce duplicate options or distractors that satisfy the puzzle rule. Pinned by deterministic 500-seed uniqueness invariant tests in Tasks 4, 5, 6, 12, and 14.
2. **Unsolvable or trivial `MAZE` / `CODE_PATH` boards**: Procedural boards must guarantee BFS reachability, target-before-gate-unlock reachability in `MAZE` `hard`, and exact minimum step/branch thresholds without wall overlap. Pinned by 500-seed BFS validation tests in Tasks 9 and 11.
3. **Broken 3rd-miss `Hint` escalation**: Dimming or showing hints on miss 1–2, allowing 0 active options, or triggering a failure screen violates ADR-0002. Pinned by `logicHint.test.ts` (Task 2), `ChoicePuzzleGame.test.ts` (Task 3), and Playwright assertions in `e2e/logic-wave1.spec.ts` (Task 7).
4. **Hardcoded `11`-game count & registry/i18n/audio invariants breaking**: Existing repo scripts check `GAME_DEFINITIONS.length`, `GAME_MODULE_IDS`, `SETTING_IDS`, `RELEASE_GAME_CASES`, `e2e/catalog-home.spec.ts`, `e2e/unplayable-games.spec.ts`, `e2e/browser-feedback.spec.ts`, `i18n.test.ts`, and `check_audio.ts`. Pinned explicitly in Tasks 1, 7, 11, and 16.
5. **Mobile touch-scroll interference & small-viewport overflow (`360×640`, `<=480px` landscape) + reduced motion**: Dragging in `MAZE` / `SEQUENCE` must use `touch-none`, boards must fit within viewport height without clipping prompt/tray, and `prefers-reduced-motion` must avoid broken animation awaits. Pinned by Playwright viewport/reduced-motion checks and 320px screenshot checks in Tasks 7, 11, and 16.

---

## Wave 1 — Shared Foundation, Choice Runner & First 3 Logic Games

### Task 1: Shared Difficulty, Category Palette, Piece State & SFX Foundations

**Files:**
- Modify: `src/shared/types.ts`
- Modify: `src/shared/settings/settingIds.ts`
- Modify: `src/shared/settings/settingsRegistry.ts`
- Modify: `src/shared/gameCatalog.tsx`
- Modify: `src/home/GameCard.tsx`
- Modify: `src/shared/uiCopy.ts`
- Modify: `src/shared/locales/cs.ui.ts`
- Modify: `src/shared/locales/sk.ts`
- Modify: `src/shared/locales/cs.ts`
- Create: `src/shared/game/pieceState.ts`
- Modify: `src/shared/game/index.ts`
- Modify: `src/shared/components/FindItGame.tsx`
- Modify: `src/games/addition/AdditionGame.tsx`
- Modify: `src/games/counting/CountingItemsGame.tsx`
- Modify: `src/games/first-letter/FirstLetterGame.tsx`
- Modify: `src/games/compare/CompareQuantitiesGame.tsx`
- Modify: `src/games/complete-letter/CompleteLetterGame.tsx`
- Modify: `src/games/complete-syllable/CompleteSyllableGame.tsx`
- Modify: `src/games/assembly/AssemblyGame.tsx`
- Create: `src/shared/services/gameSfx.ts`
- Modify: `src/games/counting/countingSfx.ts`
- Create: `src/shared/settings/difficultySettings.test.ts`

**Interfaces:**
- Produces `LogicDifficulty = 'easy' | 'medium' | 'hard'` in `src/shared/types.ts`.
- Produces `GameCategoryId = 'literacy' | 'numeracy' | 'logic'` in `src/shared/gameCatalog.tsx` with `'category.logic'` in `uiCopy.ts` and `CATEGORY_BADGE_STYLES` map in `src/home/GameCard.tsx`.
- Produces `getAnswerPieceState(state: GameState, answerId: string): TactilePieceState | undefined` in `src/shared/game/pieceState.ts` (re-exported from `src/shared/game/index.ts`).
- Produces `playPopSound()`, `playTapSound()`, `playStepSound()`, `playBumpSound()`, `playChimeSound()` in `src/shared/services/gameSfx.ts` (and `countingSfx.ts` re-exports `playPopSound`).
- Produces `createDifficultySetting(id: SettingId): SettingDefinition` in `src/shared/settings/settingsRegistry.ts`.

- [ ] **Step 1: Write failing unit test for shared `getAnswerPieceState` and `LogicDifficulty` defaults/validation**

Create `src/shared/settings/difficultySettings.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { getAnswerPieceState } from '../game/pieceState';
import { createGameState } from '../game/gameState';
import { loadSettings } from '../services/settingsService';

describe('getAnswerPieceState', () => {
  it('maps resolving, correct, and wrong phases only for the selected answerId', () => {
    const base = createGameState();
    expect(getAnswerPieceState({ ...base, phase: 'resolving-answer', selectedAnswerId: 'a' }, 'a')).toBe('pressed');
    expect(getAnswerPieceState({ ...base, phase: 'answered-correctly', selectedAnswerId: 'a' }, 'a')).toBe('settled');
    expect(getAnswerPieceState({ ...base, phase: 'answered-incorrectly', selectedAnswerId: 'a' }, 'a')).toBe('retry');
    expect(getAnswerPieceState({ ...base, phase: 'answered-incorrectly', selectedAnswerId: 'a' }, 'b')).toBeUndefined();
  });
});

describe('legacy settings backward compatibility', () => {
  it('loads legacy stored settings cleanly without throwing', () => {
    const loaded = loadSettings({
      getItem: () => JSON.stringify({ alphabetGridSize: 4 }),
      setItem: () => {},
    });
    expect(loaded.alphabetGridSize).toBe(4);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/shared/settings/difficultySettings.test.ts`
Expected: FAIL because `../game/pieceState` does not exist yet.

- [ ] **Step 3: Extract `getAnswerPieceState` and `gameSfx.ts`, and swap the 8 duplicate helpers**

- Create `src/shared/game/pieceState.ts` exporting `getAnswerPieceState(state: GameState, answerId: string): TactilePieceState | undefined` and re-export it from `src/shared/game/index.ts`.
- Replace the 8 local `getAnswerPieceState` / `getPieceState` / `getTilePieceState` functions in `FindItGame.tsx`, `AdditionGame.tsx`, `CountingItemsGame.tsx`, `FirstLetterGame.tsx`, `CompareQuantitiesGame.tsx`, `CompleteLetterGame.tsx`, `CompleteSyllableGame.tsx`, and `AssemblyGame.tsx` with imports of `getAnswerPieceState` from `shared/game`.
- Create `src/shared/services/gameSfx.ts` generalizing `countingSfx.ts` with safe try/catch Web Audio helpers (`playPopSound`, `playTapSound`, `playStepSound`, `playBumpSound`, `playChimeSound`), and make `src/games/counting/countingSfx.ts` re-export `playPopSound` from `../../shared/services/gameSfx`.

- [ ] **Step 4: Add `LogicDifficulty`, `logic` category, `createDifficultySetting` factory, and semantic category badge map**

- Add `export type LogicDifficulty = 'easy' | 'medium' | 'hard';` in `src/shared/types.ts`.
- Add `createDifficultySetting` helper to `src/shared/settings/settingsRegistry.ts` using Slovak `msg()` labels: `'Obtiažnosť'`, `'Vyberte úroveň náročnosti pre dieťa.'`, `'Ľahká (3–4 r.)'`, `'Stredná (4–5 r.)'`, `'Ťažká (6–7 r.)'` — and add exact matching entries in `src/shared/locales/cs.ui.ts` (`'Obtížnost'`, `'Vyberte úroveň náročnosti pro dítě.'`, `'Lehká (3–4 r.)'`, `'Střední (4–5 r.)'`, `'Těžká (6–7 r.)'`). *(Keep `SETTING_IDS` unchanged until Wave 1 games are registered in Tasks 4–6, or register `logic` category only now.)*
- Add `'logic'` to `GameCategoryId` and `{ id: 'logic', titleKey: 'category.logic', order: 3 }` to `GAME_CATEGORIES` in `src/shared/gameCatalog.tsx`.
- Add `'category.logic': 'Logika a myslenie'` (`sk`) / `'Logika a myšlení'` (`cs`) to `src/shared/uiCopy.ts`.
- Replace the 2-way category ternary in `src/home/GameCard.tsx` with `CATEGORY_BADGE_CLASSES: Record<GameCategoryId, string>` mapping `'literacy'`, `'numeracy'`, and `'logic'` (`'bg-amber-100 text-amber-950'`).

- [ ] **Step 5: Run tests to verify shared foundation passes**

Run: `npx vitest run src/shared/settings/difficultySettings.test.ts src/shared/i18n.test.ts && npx tsx src/shared/uiCopy.verify.ts && npx tsx src/shared/settings/settingsRegistry.verify.ts`
Expected: PASS on all 4 checks.

- [ ] **Step 6: Commit**

```bash
git add src/shared/game/pieceState.ts src/shared/game/index.ts src/shared/services/gameSfx.ts src/games/counting/countingSfx.ts src/shared/components/FindItGame.tsx src/games/*/*.tsx src/shared/types.ts src/shared/settings/ src/shared/gameCatalog.tsx src/home/GameCard.tsx src/shared/uiCopy.ts src/shared/locales/cs.ui.ts
git commit -m "refactor: extract shared piece state, game SFX, difficulty factory, and logic category"
```

---

### Task 2: Shared Logic Visual Kit (`logicPalette`, `logicShapes`) & Third-Miss Hint State Machine (`logicHint`)

**Files:**
- Create: `src/shared/game/logic/logicPalette.ts`
- Create: `src/shared/game/logic/logicShapes.tsx`
- Create: `src/shared/game/logic/logicHint.ts`
- Create: `src/shared/game/logic/logicHint.test.ts`

**Interfaces:**
- Produces `LogicColorId = 'blue' | 'amber' | 'teal' | 'berry' | 'purple'`, `LOGIC_COLORS`, `LogicShapeKind = 'circle' | 'square' | 'triangle' | 'star' | 'diamond' | 'heart'`, `LogicSize = 'sm' | 'md' | 'lg'`, `LogicToken`.
- Produces `<LogicShapeToken token={...} sizePx={...} className={...} />` in `logicShapes.tsx`.
- Produces `ChoiceHintState`, `createChoiceHintState()`, `applyChoiceMiss(prev: ChoiceHintState, wrongId: string, allCandidateIds: readonly string[]): ChoiceHintState`, `getChoiceCardHintRole(state: ChoiceHintState, cardId: string, correctId: string): 'active' | 'eliminated' | 'spotlight'` in `logicHint.ts`.

- [ ] **Step 1: Write failing unit tests for the 3rd-miss progressive hint escalation**

Create `src/shared/game/logic/logicHint.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { applyChoiceMiss, createChoiceHintState, getChoiceCardHintRole } from './logicHint';

describe('logicHint 3rd-miss escalation', () => {
  const candidates = ['c1', 'c2', 'c3', 'c4'] as const;

  it('keeps all cards active and hintLevel 0 on misses 1 and 2', () => {
    let state = createChoiceHintState();
    state = applyChoiceMiss(state, 'c2', candidates);
    expect(state.missCount).toBe(1);
    expect(state.hintLevel).toBe(0);
    expect(state.eliminatedIds).toEqual([]);
    expect(state.spotlightCorrect).toBe(false);

    state = applyChoiceMiss(state, 'c3', candidates);
    expect(state.missCount).toBe(2);
    expect(state.hintLevel).toBe(0);
    expect(state.eliminatedIds).toEqual([]);
    expect(state.spotlightCorrect).toBe(false);
  });

  it('eliminates tapped wrong card and triggers hintLevel 1 on miss 3', () => {
    let state = createChoiceHintState();
    state = applyChoiceMiss(state, 'c2', candidates);
    state = applyChoiceMiss(state, 'c2', candidates); // repeating same wrong card still counts miss
    state = applyChoiceMiss(state, 'c2', candidates);
    expect(state.missCount).toBe(3);
    expect(state.hintLevel).toBe(1);
    expect(state.eliminatedIds).toEqual(['c2']);
    expect(getChoiceCardHintRole(state, 'c2', 'c1')).toBe('eliminated');
    expect(state.spotlightCorrect).toBe(false);
  });

  it('triggers hintLevel 2 on miss 4 and spotlights correct card on miss 5 or when 1 remains', () => {
    let state = createChoiceHintState();
    for (const wrong of ['c2', 'c3', 'c2', 'c4']) {
      state = applyChoiceMiss(state, wrong, candidates);
    }
    expect(state.missCount).toBe(4);
    expect(state.hintLevel).toBe(2);
    expect(state.eliminatedIds).toEqual(['c2', 'c4']);
    expect(state.spotlightCorrect).toBe(false);

    state = applyChoiceMiss(state, 'c3', candidates);
    expect(state.missCount).toBe(5);
    expect(state.hintLevel).toBe(3);
    expect(state.spotlightCorrect).toBe(true);
    expect(getChoiceCardHintRole(state, 'c1', 'c1')).toBe('spotlight');
  });

  it('immediately activates spotlight if 3-choice round reaches miss 4 leaving only the target', () => {
    const three = ['c1', 'c2', 'c3'] as const;
    let state = createChoiceHintState();
    state = applyChoiceMiss(state, 'c2', three);
    state = applyChoiceMiss(state, 'c3', three);
    state = applyChoiceMiss(state, 'c2', three); // miss 3: eliminates c2, c1 & c3 active
    expect(state.spotlightCorrect).toBe(false);
    state = applyChoiceMiss(state, 'c3', three); // miss 4: eliminates c3, only c1 remains -> spotlight
    expect(state.spotlightCorrect).toBe(true);
    expect(getChoiceCardHintRole(state, 'c1', 'c1')).toBe('spotlight');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/shared/game/logic/logicHint.test.ts`
Expected: FAIL with module not found.

- [ ] **Step 3: Implement `logicHint.ts`, `logicPalette.ts`, and `logicShapes.tsx`**

- Implement `logicHint.ts` enforcing:
  - `missCount <= 2` → `hintLevel: 0`, `eliminatedIds: []`, `spotlightCorrect: false`.
  - `missCount === 3` → `hintLevel: 1`, add `wrongId` to `eliminatedIds` (deduped).
  - `missCount === 4` → `hintLevel: 2`, add `wrongId` to `eliminatedIds`.
  - `missCount >= 5` or `allCandidateIds.length - nextEliminated.length <= 1` → `hintLevel: 3`, `spotlightCorrect: true`.
- Implement `logicPalette.ts` with 5 colorblind-safe high-contrast colors (`blue`, `amber`, `teal`, `berry`, `purple`) including accessible Slovak names (`modrá`, `žltá`, `zelená`, `ružová`, `fialová`) wrapped in `msg()` + matching entries in `cs.ui.ts`.
- Implement `logicShapes.tsx` rendering crisp SVG shapes (`circle`, `square`, `triangle`, `star`, `diamond`, `heart`), size scaling (`sm` 0.55×, `md` 0.78×, `lg` 1×), dot clusters (`1..4`), rotation angle (`deg`), and clean `aria-hidden="true"` graphics.

- [ ] **Step 4: Run tests and verify pass**

Run: `npx vitest run src/shared/game/logic/logicHint.test.ts src/shared/i18n.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/shared/game/logic/ src/shared/locales/cs.ui.ts
git commit -m "feat: add colorblind-safe logic shape kit and 3rd-miss hint escalation"
```

---

### Task 3: Shared `ChoicePuzzleGame` Runner

**Files:**
- Create: `src/shared/game/logic/ChoicePuzzleGame.tsx`
- Create: `src/shared/game/logic/ChoicePuzzleGame.test.ts`

**Interfaces:**
- Consumes `GameShell`, `GamePrompt`, `PlayTray`, `AnswerGroup`, `TactilePiece`, `useGameSession`, `useGameSessionAudio`, `getAnswerPieceState`, `playTapSound`/`playPopSound`, `logicHint`.
- Produces `<ChoicePuzzleGame<TRound, TOption> gameId={...} difficulty={...} maxRounds={...} instruction={...} buildRound={...} getPromptAudio={...} getWrongAudio={...} renderPromptVisual={(round, hintState) => ...} getOptions={(round) => ...} getOptionId={(opt) => ...} getOptionLabel={(opt) => ...} renderOption={(opt, round, hintState) => ...} isCorrect={(opt, round) => ...} getSuccessDetail={(round) => ...} onExit={...} />`.
- Also exports pure round-progression helper `resolveChoiceSelectionOutcome` tested in `ChoicePuzzleGame.test.ts`.

- [ ] **Step 1: Write failing unit tests for `ChoicePuzzleGame` selection/hint/retry integration**

Create `src/shared/game/logic/ChoicePuzzleGame.test.ts` testing:
- Wrong answers update `ChoiceHintState` via `applyChoiceMiss`, keeping `eliminatedIds` empty on misses 1–2 and populating on miss 3+.
- An already-eliminated `optionId` cannot trigger duplicate misses when disabled.
- Calling `reset` on new round resets `ChoiceHintState` back to `missCount: 0`.
- `maxAttempts` is `null` (no failure overlay ever triggered regardless of miss count).

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/shared/game/logic/ChoicePuzzleGame.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `ChoicePuzzleGame.tsx`**

- Wraps `useGameSession({ maxRounds, maxAttempts: null, onNextRound, onPlayAgain })` and `useGameSessionAudio`.
- Uses `answerLockRef` + `setE2EState({ gameId, gamePhase, paused, wrongAttempts, roundsPlayed, correctOptionId, optionIds, hintLevel, eliminatedIds, spotlightCorrect, replaying })`.
- Plays `playTapSound()` on option press, calls `resolveAnswer({ outcome: 'correct' | 'wrong', selectionAudio, verdictAudio })` using existing praise/retry audio helpers.
- Applies `opacity-35 pointer-events-none scale-95` to `'eliminated'` tiles and a calm pulsing `ring-4 ring-accent-orange animate-pulse` to `'spotlight'` tiles (respecting `motion-reduce:animate-none`).
- Passes `(round, hintState)` to `renderPromptVisual` and `renderOption` so each game draws its own structural L1/L2 cues cleanly.

- [ ] **Step 4: Run unit tests to verify pass**

Run: `npx vitest run src/shared/game/logic/ChoicePuzzleGame.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/shared/game/logic/ChoicePuzzleGame.tsx src/shared/game/logic/ChoicePuzzleGame.test.ts
git commit -m "feat: add reusable ChoicePuzzleGame runner with 3rd-miss progressive hints"
```

---

### Task 4: Wave 1 Game 1 — `PATTERNS` (*Dokonči rad*)

**Files:**
- Create: `src/games/patterns/patternsLogic.ts`
- Create: `src/games/patterns/patternsLogic.test.ts`
- Create: `src/games/patterns/PatternsGame.tsx`
- Modify: `src/shared/types.ts`, `src/shared/settings/settingIds.ts`, `src/shared/settings/settingsRegistry.ts`
- Modify: `src/shared/gameCatalog.tsx`, `src/shared/gameModuleRegistry.tsx`, `src/shared/gamePlayability.ts`
- Modify: `src/home/GameCard.tsx`, `src/shared/uiCopy.ts`, `src/shared/locales/sk.ts`, `src/shared/locales/cs.ts`, `src/shared/locales/cs.ui.ts`, `tools/audio/pending-recordings.json`

**Interfaces:**
- Produces `PatternRound`, `PatternItem`, `buildPatternRound(difficulty: LogicDifficulty, roundIndex: number, rng?: () => number): PatternRound`.
- Registers `GameId` `'PATTERNS'`, route `'/patterns'`, `SettingId` `'patternsDifficulty'`, `AudioPhraseKey` `'completePattern'` (`'Čo patrí na prázdne miesto?'` / `'Co patří na prázdné místo?'`).

- [ ] **Step 1: Write failing generator & invariant tests in `src/games/patterns/patternsLogic.test.ts`**

Assert across 500 seeds per difficulty (`easy`, `medium`, `hard`):
- `easy`: sequence rule is `ABAB` or `AABB`, `missingIndex === sequence.length - 1`, `options.length === 3`.
- `medium`: rule includes `AAB`, `ABB`, `ABC`, `missingIndex` varies across middle and end, `options.length === 4`.
- `hard`: includes pattern abstraction (`referenceSequence` present with disjoint visual tokens from target `sequence`) and growing patterns (`1-2-3-?` or `AB-ABB-ABBB`), `options.length === 4`.
- Uniqueness invariant: every round has **no duplicate serialized tokens** in `options`, exactly 1 `correctId`, and `unitLength >= 1` for structural hint bracketing.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/games/patterns/patternsLogic.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `patternsLogic.ts`, `PatternsGame.tsx`, and register `PATTERNS`**

- Implement deterministic/seeded `buildPatternRound` using `logicPalette` + `logicShapes` + curated emoji tokens (`🍎🍌🚗🚌⭐🌙🐸🦉`).
- Implement `PatternsGame.tsx` on top of `ChoicePuzzleGame` (`maxRounds: 5`, `material: 'wood'`):
  - Renders horizontal `WordRail`-like tactile sequence with `[?]` `InsetSlot`.
  - When `hintState.hintLevel >= 1`, renders a highlighted unit bracket/frame around the repeating core unit (or step labels `1, 2, 3` in growing mode).
  - When `hintState.hintLevel >= 2`, pulses the earlier twin cell corresponding to `missingIndex`.
- Register `'PATTERNS'` across `types.ts`, `settingIds.ts`, `settingsRegistry.ts` (`createDifficultySetting('patternsDifficulty')`, `SETTINGS_SUBTITLES.PATTERNS`), `gameCatalog.tsx`, `gameModuleRegistry.tsx`, `gamePlayability.ts` (returns `null`), `GameCard.tsx` (crisp pattern SVG icon), `uiCopy.ts`, `sk.ts`/`cs.ts`, `cs.ui.ts`, and `pending-recordings.json` (`sk/phrases/co-patri-na-prazdne-miesto.mp3` + `cs/phrases/...`).

- [ ] **Step 4: Run tests & audio check**

Run: `npx vitest run src/games/patterns/patternsLogic.test.ts src/shared/i18n.test.ts && npm run test:audio`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/games/patterns/ src/shared/ src/home/GameCard.tsx tools/audio/pending-recordings.json
git commit -m "feat: add PATTERNS logic game with abstraction and growing levels"
```

---

### Task 5: Wave 1 Game 2 — `ODD_ONE_OUT` (*Čo nepatrí?*)

**Files:**
- Create: `src/games/odd-one-out/oddOneOutLogic.ts`
- Create: `src/games/odd-one-out/oddOneOutLogic.test.ts`
- Create: `src/games/odd-one-out/OddOneOutGame.tsx`
- Modify: `src/shared/types.ts`, `src/shared/settings/settingIds.ts`, `src/shared/settings/settingsRegistry.ts`
- Modify: `src/shared/gameCatalog.tsx`, `src/shared/gameModuleRegistry.tsx`, `src/shared/gamePlayability.ts`
- Modify: `src/home/GameCard.tsx`, `src/shared/uiCopy.ts`, `src/shared/locales/sk.ts`, `src/shared/locales/cs.ts`, `src/shared/locales/cs.ui.ts`, `tools/audio/pending-recordings.json`

**Interfaces:**
- Produces `OddOneOutRound`, `buildOddOneOutRound(difficulty: LogicDifficulty, roundIndex: number, rng?: () => number): OddOneOutRound`.
- Registers `GameId` `'ODD_ONE_OUT'`, route `'/odd-one-out'`, `SettingId` `'oddOneOutDifficulty'`, `AudioPhraseKey` `'oddOneOut'` (`'Ktorý obrázok sem nepatrí?'` / `'Který obrázek sem nepatří?'`).

- [ ] **Step 1: Write failing invariant tests in `src/games/odd-one-out/oddOneOutLogic.test.ts`**

Assert across 500 seeds per difficulty:
- Every round has exactly 4 distinct cards, exactly 1 `oddId`, and 3 `groupIds` sharing `groupRuleTag`.
- `easy` draws single-contrast geometric or obvious semantic category sets.
- `medium` enforces shared surface distraction (e.g., all 4 shapes share color while 3 share shape, or all 4 are animals while 3 fly and 1 swims).
- `hard` draws 2-attribute / corner-count / dot-count / habitat sets.
- Every Slovak `traitLabel` / `echoReason` marked with `msg()` stays static and translated.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/games/odd-one-out/oddOneOutLogic.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `oddOneOutLogic.ts`, `OddOneOutGame.tsx`, and register `ODD_ONE_OUT`**

- Curate clean static geometric + emoji sets (zero dependency on `/content` words).
- Render cards on `ChoicePuzzleGame` (`maxRounds: 5`, `material: 'picture'`).
- On `hintLevel >= 1`, draw a dashed unifying ring/badge (`border-focus`) around the 3 cards in `groupIds`; on `hintLevel >= 2`, show a crisp visual badge highlighting the shared trait (e.g., shared shape silhouette / dot badge / icon).
- Register `'ODD_ONE_OUT'` in catalog, module registry, settings, playability, `GameCard` SVG icon, copy, and `pending-recordings.json`.

- [ ] **Step 4: Run tests & audio check**

Run: `npx vitest run src/games/odd-one-out/oddOneOutLogic.test.ts src/shared/i18n.test.ts && npm run test:audio`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/games/odd-one-out/ src/shared/ src/home/GameCard.tsx tools/audio/pending-recordings.json
git commit -m "feat: add ODD_ONE_OUT classification game"
```

---

### Task 6: Wave 1 Game 3 — `MATRICES` (*Čo patrí do okienka?*)

**Files:**
- Create: `src/games/matrices/matricesLogic.ts`
- Create: `src/games/matrices/matricesLogic.test.ts`
- Create: `src/games/matrices/MatricesGame.tsx`
- Modify: `src/shared/types.ts`, `src/shared/settings/settingIds.ts`, `src/shared/settings/settingsRegistry.ts`
- Modify: `src/shared/gameCatalog.tsx`, `src/shared/gameModuleRegistry.tsx`, `src/shared/gamePlayability.ts`
- Modify: `src/home/GameCard.tsx`, `src/shared/uiCopy.ts`, `src/shared/locales/sk.ts`, `src/shared/locales/cs.ts`, `src/shared/locales/cs.ui.ts`, `tools/audio/pending-recordings.json`

**Interfaces:**
- Produces `MatrixRound`, `buildMatrixRound(difficulty: LogicDifficulty, roundIndex: number, rng?: () => number): MatrixRound` with `size: 2 | 3`, `cells` (with bottom-right `null`), `options`, `correctId`.
- Registers `GameId` `'MATRICES'`, route `'/matrices'`, `SettingId` `'matricesDifficulty'`, `AudioPhraseKey` `'completeMatrix'` (`'Čo patrí do prázdneho okienka?'` / `'Co patří do prázdného okénka?'`).

- [ ] **Step 1: Write failing invariant tests in `src/games/matrices/matricesLogic.test.ts`**

Assert across 500 seeds per difficulty:
- `easy`: `size === 2`, 1 changing attribute (row color or size), `options.length === 3`.
- `medium`: `size === 2`, 2 simultaneous attributes OR curated emoji analogy (`A:B :: C:?`), `options.length === 4`.
- `hard`: `size === 3`, 3×3 Latin-square (`shape × color`), dot count `1→2→3`, or 90° rotation rule, `options.length === 4`.
- Uniqueness invariant: `correctId` matches exactly 1 option, all options have unique visual keys (never duplicating another cell when forbidden, and never repeating an option).

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/games/matrices/matricesLogic.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `matricesLogic.ts`, `MatricesGame.tsx`, and register `MATRICES`**

- Render crisp `2×2` or `3×3` tactile matrix card grid in `renderPromptVisual`, with dashed `?` slot at `(size-1, size-1)`.
- Progressive hints: `hintLevel >= 1` highlights row `size - 1` (and reference row `0`); `hintLevel >= 2` highlights both target row and target column intersecting at `?`.
- Register `'MATRICES'` across catalog, module registry, settings, playability, `GameCard` 2×2 icon, copy, and `pending-recordings.json`.

- [ ] **Step 4: Run tests & audio check**

Run: `npx vitest run src/games/matrices/matricesLogic.test.ts src/shared/i18n.test.ts && npm run test:audio`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/games/matrices/ src/shared/ src/home/GameCard.tsx tools/audio/pending-recordings.json
git commit -m "feat: add MATRICES relational reasoning game"
```

---

### Task 7: Wave 1 Catalog/Matrix Sync, E2E Suite & Visual Review

**Files:**
- Modify: `src/shared/gameCatalog.verify.ts` (update expected count `11` → `14`)
- Modify: `e2e/support/releaseMatrix.ts`, `e2e/support/releaseMatrix.verify.ts`, `e2e/catalog-home.spec.ts`, `e2e/unplayable-games.spec.ts`, `e2e/browser-feedback.spec.ts` (add Wave 1 games & count `14`)
- Create: `e2e/logic-wave1.spec.ts`
- Modify: `tools/shots/` (only if shot scene config needs new logic scenes added — check before editing)
- Modify: `ROADMAP.md` (check off Wave 1 games)

- [ ] **Step 1: Update hardcoded 11-game verifiers and release matrix for 14 games (11 + 3 Wave 1)**

Add `PATTERNS`, `ODD_ONE_OUT`, `MATRICES` to `e2e/support/releaseMatrix.ts` and update exact game counts to `14` in `gameCatalog.verify.ts`, `releaseMatrix.verify.ts`, `catalog-home.spec.ts`, `unplayable-games.spec.ts`, and `browser-feedback.spec.ts`.

- [ ] **Step 2: Write `e2e/logic-wave1.spec.ts` covering all Review Focus behaviors**

Test in headless Playwright:
- All 3 Wave 1 cards appear under the *Logika a myslenie* section on `/` and stay playable even when all custom `/content` words are removed.
- Switching difficulty in `/settings/games/PATTERNS`, `ODD_ONE_OUT`, `MATRICES` changes puzzle shape/tier as expected (`3` vs `4` choices / `2×2` vs `3×3` matrix).
- **3rd-miss `Hint` contract check**: tapping 2 wrong cards leaves all options un-dimmed and `hintLevel === 0`; 3rd wrong tap dims tapped card and enables `hintLevel === 1`; 5th wrong tap (or 1 remaining) enables spotlight; completing 5 rounds reaches `session-complete` with zero console errors or failed requests.

- [ ] **Step 3: Run full Wave 1 verification**

Run:
- `npm run lint`
- `npm run test:unit`
- `npm run verify:pure`
- `npm run test:audio`
- `npm run build`
- `npm run verify:integration`
- `npm run shots -- --seed=42`

Inspect the 320px review copies of Home + Wave 1 games in `artifacts/shots` (using `read_file`) to confirm clean layout, high contrast, and visual appeal on small phone + tablet viewports.

- [ ] **Step 4: Update `ROADMAP.md` Wave 1 checkboxes & commit**

```bash
git add -A # verify only intended Wave 1 + doc/test files, never touch unrelated pre-existing audio work
git commit -m "test: verify Wave 1 logic games across unit, pure, E2E, and visual review"
```

---

## Wave 2 — `GridBoard` Engine & Spatial / Algorithmic Games (`MAZE`, `MIRROR`, `CODE_PATH`)

### Task 8: Shared `GridBoard` Primitive

**Files:**
- Create: `src/shared/game/logic/gridUtils.ts`
- Create: `src/shared/game/logic/gridUtils.test.ts`
- Create: `src/shared/game/logic/GridBoard.tsx`

**Interfaces:**
- Produces `GridCoord { row: number; col: number }`, `coordKey(c: GridCoord): string`, `sameCoord(a, b)`, `neighbors4(c, rows, cols)`, `bfsShortestPath(rows, cols, start, goal, canStep): GridCoord[] | null`.
- Produces `<GridBoard rows={...} cols={...} renderCell={...} mirrorAxisCol={...} onCellPress={...} onCellPointerEnter={...} onKeyDown={...} />` with `touch-none`, responsive square cells sized inside viewport bounds (`min(84vw, 48vh)`), and keyboard arrow navigation.

- [ ] **Step 1: Write failing tests in `gridUtils.test.ts` for `bfsShortestPath` and neighbor bounds**
- [ ] **Step 2: Implement `gridUtils.ts` and `GridBoard.tsx`**
- [ ] **Step 3: Verify tests pass and commit**

---

### Task 9: Wave 2 Game 4 — `MAZE` (*Bludisko*)

**Files:**
- Create: `src/games/maze/mazeLogic.ts`
- Create: `src/games/maze/mazeLogic.test.ts`
- Create: `src/games/maze/MazeGame.tsx`
- Register across catalog, settings (`mazeDifficulty`), module registry, playability, `GameCard` SVG maze icon, `uiCopy.ts`, `sk.ts`/`cs.ts`, `cs.ui.ts`, `pending-recordings.json` (`'Pomôž medvedíkovi nájsť cestu do cieľa!'` / `'Pomoz medvídkovi najít cestu do cíle!'`).

**Interfaces:**
- Produces `MazeBoard`, `MazeMoveResult`, `generateMaze(difficulty: LogicDifficulty, seedOrRng): MazeBoard`, `stepMaze(board, state, dir): MazeMoveResult`, `slideStraightToCell(board, state, targetCoord): GridCoord[] | null`, `getMazeHintPath(board, state): GridCoord[]`.
- Difficulty sizing: `easy` `5×5` (`<=1` dead end), `medium` `7×7`, `hard` `9×9` with key 🗝️ + locked gate 🔒 protecting goal 🍓.

- [ ] **Step 1: Write failing 500-seed BFS solvability & key-before-gate reachability tests in `mazeLogic.test.ts`**
- [ ] **Step 2: Implement `mazeLogic.ts`** (randomized DFS carving + dead-end pruning for `easy` + BFS placement of key on reachable branch and locked gate strictly separating key-free side from exit on `hard`).
- [ ] **Step 3: Implement `MazeGame.tsx`** (`maxRounds: 3`, `maxAttempts: null`, continuous pointer drag across adjacent open cells + tap along visible straight corridor + Arrow keys; soft `playBumpSound` on wall contact; 12s inactivity / `PromptCompanion` tap reveals 2–3 next BFS cells; Bear collects key before passing gate).
- [ ] **Step 4: Register & run `mazeLogic.test.ts`, `i18n.test.ts`, `npm run test:audio`; commit.**

---

### Task 10: Wave 2 Game 5 — `MIRROR` (*Zrkadlo*)

**Files:**
- Create: `src/games/mirror/mirrorLogic.ts`
- Create: `src/games/mirror/mirrorLogic.test.ts`
- Create: `src/games/mirror/MirrorGame.tsx`
- Register across catalog, settings (`mirrorDifficulty`), module registry, playability, `GameCard` SVG mirror icon, `uiCopy.ts`, `sk.ts`/`cs.ts`, `cs.ui.ts`, `pending-recordings.json` (`'Doplň obrázok ako v zrkadle!'` / `'Doplň obrázek jako v zrcadle!'`).

**Interfaces:**
- Produces `MirrorPuzzle`, `generateMirrorPuzzle(difficulty, roundIndex, rng)`, `isMirrorComplete(puzzle, rightGrid): boolean`, `getMirrorCounterpart(cols, coord): GridCoord`.
- Tiers: `easy` `4×3` (2 cols/side), 1 color (direct toggle); `medium` `4×4`, 2 colors; `hard` `6×5` (3 cols/side), 3 colors.

- [ ] **Step 1: Write failing tests in `mirrorLogic.test.ts`** (asymmetry/non-empty left pattern guaranteed, exact reflection coordinates verified, completion rule tested).
- [ ] **Step 2: Implement `mirrorLogic.ts` and `MirrorGame.tsx`** (`maxRounds: 3`, `maxAttempts: null`, vibrant vertical mirror axis, wrong-color or wrong-cell tap flashes cell + highlights mirrored left cell, `playTapSound`/`playChimeSound`).
- [ ] **Step 3: Register & run unit/i18n/audio tests; commit.**

---

### Task 11: Wave 2 Game 6 — `CODE_PATH` (*Naviguj medvedíka*) + Wave 2 Verification

**Files:**
- Create: `src/games/code-path/codePathLogic.ts`
- Create: `src/games/code-path/codePathLogic.test.ts`
- Create: `src/games/code-path/CodePathGame.tsx`
- Register across catalog, settings (`codePathDifficulty`), module registry, playability, `GameCard` SVG path-arrow icon, `uiCopy.ts`, `sk.ts`/`cs.ts`, `cs.ui.ts`, `pending-recordings.json` (`'Poskladaj šípky, kam má medvedík ísť!'` / `'Poskládej šipky, kam má medvídek jít!'`).
- Update counts `14` → `17` in `gameCatalog.verify.ts`, `releaseMatrix.ts`, `releaseMatrix.verify.ts`, `catalog-home.spec.ts`, `unplayable-games.spec.ts`, `browser-feedback.spec.ts`.
- Create: `e2e/logic-wave2.spec.ts`.
- Modify: `ROADMAP.md` (check off Wave 2).

**Interfaces:**
- Produces `CodePathPuzzle`, `Direction = 'up' | 'right' | 'down' | 'left'`, `SimulationStep`, `SimulationResult { outcome: 'goal' | 'collision' | 'incomplete'; steps: SimulationStep[]; failedStepIndex: number | null }`.
- Tiers: `easy` `3×3` (2–3 steps, 1 obstacle), `medium` `4×4` (3–5 steps, 2–3 obstacles), `hard` `5×5` (5–7 steps, multi-turn route).

- [ ] **Step 1: Write failing 500-seed BFS + simulation debugging tests in `codePathLogic.test.ts`** (shortest valid arrow sequence solves puzzle; obstacle collision returns exact `failedStepIndex`).
- [ ] **Step 2: Implement `codePathLogic.ts` and `CodePathGame.tsx`** (`maxRounds: 3`, `maxAttempts: null`; bottom arrow strip with individual step removal + Play button; animated step-by-step Bear move respecting `prefers-reduced-motion`; non-destructive debugging highlights `failedStepIndex` without wiping the child's program).
- [ ] **Step 3: Register `CODE_PATH`, update counts to `17`, add `e2e/logic-wave2.spec.ts` (drag/tap maze solving, mirror completion, code-path collision debugging preserving arrow strip).**
- [ ] **Step 4: Run `npm run lint`, `npm run test:unit`, `npm run verify:pure`, `npm run test:audio`, `npm run build`, `npm run verify:integration`, `npm run shots -- --seed=42` + inspect 320px screenshots; update `ROADMAP.md` & commit.**

---

## Wave 3 — Specialized Logic Mechanics (`ROTATION`, `RULE_SWITCH`, `DETECTIVE`, `SEQUENCE`)

### Task 12: Wave 3 Game 7 — `ROTATION` (*Otoč diel*)

**Files:**
- Create: `src/games/rotation/rotationLogic.ts`
- Create: `src/games/rotation/rotationLogic.test.ts`
- Create: `src/games/rotation/RotationGame.tsx`
- Register across catalog, settings (`rotationDifficulty`), module registry, playability, `GameCard` SVG rotation icon, `uiCopy.ts`, `sk.ts`/`cs.ts`, `cs.ui.ts`, `pending-recordings.json` (`'Ktorý diel zapadne do otvoru?'` / `'Který dílek zapadne do otvoru?'`).

**Interfaces:**
- Produces `RotationShapeSpec`, `RotationOption`, `RotationRound`, `buildRotationRound(difficulty, roundIndex, rng)` using asymmetric polyomino/SVG shapes so rotated match and mirror-flipped distractor are mathematically distinct under rotation!
- Tiers: `easy` (`90°`/`180°`, 3 choices, no mirror distractors), `medium` (`90°`/`180°`/`270°`, 4 choices, 1 mirror distractor), `hard` (`45°` increments + complex asymmetric pieces with mirror distractors, 4 choices).

- [ ] **Step 1: Write failing chiral-uniqueness tests in `rotationLogic.test.ts`** (verify no mirror distractor equals any 2D rotation of the target across 500 seeds).
- [ ] **Step 2: Implement `rotationLogic.ts` and `RotationGame.tsx`** (over `ChoicePuzzleGame`, `maxRounds: 5`, smooth CSS rotation-into-orientation feedback on success, 3rd-miss hint highlights an asymmetric anchor corner/mark on both cutout and cards).
- [ ] **Step 3: Register & run unit/i18n/audio tests; commit.**

---

### Task 13: Wave 3 Game 8 — `RULE_SWITCH` (*Zmeň pravidlo!*)

**Files:**
- Create: `src/games/rule-switch/ruleSwitchLogic.ts`
- Create: `src/games/rule-switch/ruleSwitchLogic.test.ts`
- Create: `src/games/rule-switch/RuleSwitchGame.tsx`
- Register across catalog, settings (`ruleSwitchDifficulty`), module registry, playability, `GameCard` SVG sorting-rule icon, `uiCopy.ts`, `sk.ts`/`cs.ts`, `cs.ui.ts`, `pending-recordings.json` (instruction + modular rule clips: `'Trieď podľa farby!'`, `'Trieď podľa tvaru!'`, `'Pozor, meníme pravidlo!'` + CS drafts).

**Interfaces:**
- Produces `SortRule = 'color' | 'shape'`, `RuleSwitchRound`, `buildRuleSwitchSession(difficulty: LogicDifficulty, rng): RuleSwitchRound[]` (always length 6; always incongruent stimuli where color matches bin A and shape matches bin B).
- Tiers: `easy` (0 switches), `medium` (1 switch at round index 3: `3 + 3`), `hard` (2 switches at indices 2 & 4: `2 + 2 + 2`).

- [ ] **Step 1: Write failing tests in `ruleSwitchLogic.test.ts`** (verify 6 rounds, exact switch counts `0 / 1 / 2`, and 100% bivalent conflict so child cannot pass without following the active rule).
- [ ] **Step 2: Implement `ruleSwitchLogic.ts` and `RuleSwitchGame.tsx`** (reusing `BalancePlayfield` with 2 crisp target-attribute trays, top active-rule banner, prominent rule-switch banner + spoken alert before switched rounds, `maxRounds: 6`, `maxAttempts: null`).
- [ ] **Step 3: Register & run unit/i18n/audio tests; commit.**

---

### Task 14: Wave 3 Game 9 — `DETECTIVE` (*Detektív*)

**Files:**
- Create: `src/games/detective/detectiveLogic.ts`
- Create: `src/games/detective/detectiveLogic.test.ts`
- Create: `src/games/detective/DetectiveCharacter.tsx`
- Create: `src/games/detective/DetectiveGame.tsx`
- Register across catalog, settings (`detectiveDifficulty`), module registry, playability, `GameCard` SVG magnifying/character icon, `uiCopy.ts`, `sk.ts`/`cs.ts`, `cs.ui.ts`, `pending-recordings.json` (instruction `'Nájdi toho, kto sa skryl!'` + compact modular clue clips for the ~8–10 attributes used: e.g., `'Nie je modrý'`, `'Nie je červený'`, `'Nie je zelený'`, `'Má čiapku'`, `'Nemá čiapku'`, `'Má okuliare'`, `'Nemá okuliare'`, `'Je veľký'`, `'Je malý'`, `'Je to medvedík'`, `'Je to zajačik'` — verify exact minimal set against `pending-recordings.json` and `check_audio.ts`).

**Interfaces:**
- Produces `SuspectAttributes`, `DetectiveClue`, `DetectiveRound`, `buildDetectiveRound(difficulty, roundIndex, rng)`, `matchesClues(suspect, clues): boolean`.
- Tiers: `easy` (3–4 suspects, 1 clue), `medium` (4 suspects, 2 clues with 1 negation), `hard` (6 suspects, 2–3 combined clues).

- [ ] **Step 1: Write failing 500-seed unique-suspect solver tests in `detectiveLogic.test.ts`** (every generated round has `suspects.filter(s => matchesClues(s, clues)).length === 1`).
- [ ] **Step 2: Implement `detectiveLogic.ts`, `DetectiveCharacter.tsx` (cute high-contrast parametric SVG bear/bunny/cat with optional hat, glasses, size, color), and `DetectiveGame.tsx`** (over `ChoicePuzzleGame`, `maxRounds: 5`, spoken + iconified clue chips, 3rd-miss structural hint pulses suspects satisfying clue 1 → clues 1+2).
- [ ] **Step 3: Register & run unit/i18n/audio tests; commit.**

---

### Task 15: Wave 3 Game 10 — `SEQUENCE` (*Zoraď postupnosť*)

**Files:**
- Create: `src/games/sequence/sequenceLogic.ts`
- Create: `src/games/sequence/sequenceLogic.test.ts`
- Create: `src/games/sequence/SequenceGame.tsx`
- Register across catalog, settings (`sequenceDifficulty`), module registry, playability, `GameCard` SVG size-stairs icon, `uiCopy.ts`, `sk.ts`/`cs.ts`, `cs.ui.ts`, `pending-recordings.json` (`'Zoraď od najmenšieho po najväčší!'`, `'Zoraď, ako to ide po sebe!'` + CS drafts).

**Interfaces:**
- Produces `SequencePuzzle`, `SequenceItem`, `buildSequenceRound(difficulty, roundIndex, rng)`, `evaluateSequenceOrder(placedIds, expectedIds): { solved: boolean; correctSlots: boolean[] }`.
- Tiers: `easy` (3 items by clear size/height), `medium` (4 items by size/dot-count or 3-step causal stories), `hard` (5 items seriation or 4-step causal stories).

- [ ] **Step 1: Write failing uniqueness & strict-order tests in `sequenceLogic.test.ts`** (strictly monotonic scale values or unique causal order per round across all tiers).
- [ ] **Step 2: Implement `sequenceLogic.ts` and `SequenceGame.tsx`** (reusing `WordRail`, `InsetSlot`, `useTileDrag`, `maxRounds: 3`, `maxAttempts: null`; checks when all slots are filled, locks `correctSlots` in place and returns only misplaced tiles to the tray).
- [ ] **Step 3: Register & run unit/i18n/audio tests; commit.**

---

### Task 16: Final 21-Game Integration, Full E2E, Visual Sign-off & Roadmap Update

**Files:**
- Modify: `src/shared/gameCatalog.verify.ts` (`17` → `21`)
- Modify: `e2e/support/releaseMatrix.ts`, `e2e/support/releaseMatrix.verify.ts`, `e2e/catalog-home.spec.ts`, `e2e/unplayable-games.spec.ts`, `e2e/browser-feedback.spec.ts` (`17` → `21`)
- Create: `e2e/logic-wave3.spec.ts`
- Modify: `ROADMAP.md` (mark Wave 3 & all 10 logic games complete, verify no stale items)

- [ ] **Step 1: Update release matrix & hardcoded counts to `21` games across all verifiers and E2E specs**
- [ ] **Step 2: Write `e2e/logic-wave3.spec.ts`** verifying `ROTATION` completion + reduced-motion compatibility, `RULE_SWITCH` DCCS switch transitions across 6 rounds, `DETECTIVE` unique-clue solving + 3rd-miss hint escalation, and `SEQUENCE` partial-correct locking & completion.
- [ ] **Step 3: Run complete verification suite**
  - `npm run lint` (0 errors; only the known ContentContext react-refresh warning)
  - `npm run test:unit`
  - `npm run verify:pure`
  - `npm run test:audio`
  - `npm run build` (confirm `three.js` remains lazy and out of main bundle)
  - `npm run verify:integration`
  - `npm run shots -- --seed=42` — inspect 320px screenshots of all 10 new games + updated Home screen (`Logika a myslenie`) across mobile & tablet viewports; verify whether any game's parametric SVG needs visual polish or illustration replacement (Decision Q8).
- [ ] **Step 4: Finalize `ROADMAP.md` & commit.**

---

## Plan Self-Review Summary

- **Spec coverage**: Every game (10/10), wave split (Wave 1/2/3), difficulty tier (`easy`/`medium`/`hard`, default `easy`), 3rd-miss hint rule, hybrid audio, `maxAttempts: null`, session round counts (`5`/`6`/`3`), i18n/audio tracking, and backlog items map 1:1 to Tasks 1–16.
- **Type & interface consistency**: `LogicDifficulty`, `GameCategoryId = 'literacy' | 'numeracy' | 'logic'`, `getAnswerPieceState`, `ChoiceHintState`, `ChoicePuzzleGame`, `GridBoard`, `gameSfx`, and `pending-recordings.json` match across every task and spec.
- **Review Focus coverage**: All 5 high-risk failure modes are explicitly pinned to unit and Playwright tests in their owning tasks.
