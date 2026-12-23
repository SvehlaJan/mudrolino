---
paths:
  - "src/games/**/*.{ts,tsx}"
  - "src/parent/{gameGuideData,GameGuideSection,GameSettingsScreen,GameSettingsOverviewScreen}.{ts,tsx}"
  - "src/shared/components/FindItGame.tsx"
  - "src/shared/game/**/*.{ts,tsx}"
  - "src/shared/{contentRegistry.ts,gameCatalog.tsx,gameModuleRegistry.tsx,gamePlayability.ts,sessionEntry.ts,types.ts}"
---

# Games

Twenty-one games across three categories (`literacy`: 7, `numeracy`: 4, `logic`: 10):
- **Shared grid loop (`FindItGame.tsx`)**: alphabet, syllables, numbers, words.
- **Shared choice logic engine (`src/shared/game/logic/ChoicePuzzleGame.tsx`)**: patterns, odd-one-out, matrices, rotation, detective (with 3rd-miss progressive `Hint` escalation).
- **Shared grid board (`src/shared/game/logic/GridBoard.tsx`)**: maze, mirror, code-path.
- **Bespoke**: counting, compare, addition, first letter, syllable assembly, missing syllable, missing letter, rule-switch, sequence.

## Shared loops

- `FindItGame.tsx` runs alphabet, syllables, numbers, and words via a `GameDescriptor<T>` defining item identity, rendering, prompts, wrong-answer audio, and overlay content. Reuse it whenever the mechanic is "hear a prompt, tap one of N tiles".
- `ChoicePuzzleGame.tsx` runs choice-based logic puzzles with unified 3-tier `Difficulty` (`easy`/`medium`/`hard`), `maxAttempts: null`, dynamic `instruction` (`string | ((round) => string)`), optional `onBeforeCorrectResolve` visual cues, and 3rd-miss progressive `Hint` escalation (`logicHint.ts`).
- `GridBoard.tsx` provides reusable N×M interactive grids with continuous pointer drag (`touch-none`), cell buttons, and mirror axis lines.

## Bespoke games

The remaining bespoke games own their round loops and keep their round, answer, or audio rules in a sibling `*Logic.ts` module with a matching `*.test.ts` (or legacy `*.verify.ts`):

- `counting/CountingItemsGame.tsx` — count scattered emoji, then pick the number. The loop lives in the component; `countingGridLogic.ts` only lays out the emoji.
- `compare/CompareQuantitiesGame.tsx` — pick the side with more (`BalancePlayfield`).
- `addition/AdditionGame.tsx` — pick the sum of two numbers.
- `first-letter/FirstLetterGame.tsx` — hear a word, pick its first Slovak letter unit.
- `assembly/AssemblyGame.tsx` — order shuffled syllable tiles into the word.
- `complete-syllable/CompleteSyllableGame.tsx` — pick the one missing syllable.
- `complete-letter/CompleteLetterGame.tsx` — fill missing letter units in guided order.
- `rule-switch/RuleSwitchGame.tsx` — DCCS color/shape rule switching with square `AnswerGroup` tiles and upward flight cues.
- `sequence/SequenceGame.tsx` — order size-seriation or picture-story tiles in `WordRail` with animated placement/return flights and partial-lock retry.

## Preschooler UX, motion & layout invariants

- **Pacing & direction**: pedagogical animations move the **child's tapped option toward the target** (not the reverse). Step-by-step grid movement (`CODE_PATH`) glides smoothly via a GPU-transformed overlay aligned to the active cell (~`440–560 ms`/step) rather than snapping, and holds a celebration pause (~`950 ms`) on the goal before opening the success overlay. Respect `prefers-reduced-motion` everywhere.
- **Tactile button shape**: choice options use square `TactilePiece` tiles inside `AnswerGroup` across mobile and desktop; reserve `BalancePlayfield` strictly for side-by-side quantity comparison trays.
- **Centered header & calm prompt**: `PromptCompanion` sits in `GameShell`'s `PageHeader` beside `RoundCounter` and the parent-gated gear button (`48×48px` aligned row on `< sm` and `max-height: 480px` so `320×568` never overflows, `whitespace-nowrap` on `RoundCounter`), keeping the title, instruction, and `Zopakovať zadanie` button centered. Never add delayed pulsing/ring highlights to the replay button.
- **Natural SK/CS copy & keyboard/SVG polish**: compose grammatical SK/CS clauses for dynamic prompts (verify via `src/shared/i18n.test.ts`), bind global Arrow keys on directional grid games (`MAZE`) when awaiting input without requiring grid focus first, and keep parametric SVG strokes/ears safely inset inside `viewBox`.

## Answer audio

Build success audio with `getSuccessOverlayAudioSpec()` in
`successOverlayAudio.ts`, which appends praise after the `SuccessSpec` clips, and
wrong-answer audio with `getWrongAnswerAudio()` in `contentRegistry.ts`, which
appends the shared retry phrase after the item's own clip. Assembly keeps its
bespoke `assemblyAudioLogic.ts` and a fixed praise clip; leave it alone. Logic
games use 1 spoken prompt phrase + Web Audio SFX (`gameSfx.ts`), with modular
spoken clips only where the rule/clues require speech (`RULE_SWITCH`, `DETECTIVE`).

## Settings & Game guides

A game's settings are declared as `SettingId`s on its `GAME_DEFINITIONS` entry
in `gameCatalog.tsx`; each ID's control, validation, and dependency logic lives
once in `src/shared/settings/settingsRegistry.ts`. Every catalogued game
(including those with `settings: []`) also has a required `Record<GameId, GameGuideEntry>`
entry in `src/parent/gameGuideData.ts` (age range, core skill, parent-friendly
explanation, practical parent tip, and online-verified HTTPS/DOI publications).

`/settings/games/:gameId` renders **settings first, then the developmental guide
and publications** on the same screen. It is reachable both from `/settings/games`
and from the gear button in `GameShell`'s top bar behind `ParentsGate`. In-game
return uses the in-memory one-shot token in `src/shared/sessionEntry.ts`
(`armInGameParentReturn` / `armSessionEntry`) — **never `history.state.returnTo`**,
which `ProtectedParentRoute` and `e2e/parent-access.spec.ts` deliberately ignore.

## Adding a game

1. Create `src/games/<name>/`, keeping round and answer rules in a `*Logic.ts` with a behavioral `*.test.ts`.
2. Reuse `FindItGame<T>`, `ChoicePuzzleGame`, or `GridBoard` if the mechanic fits; otherwise own the loop like the other bespoke games.
3. Use the shared answer-audio helpers so the game matches the audio contract, and update `tools/audio/pending-recordings.json` for any new `audioKey`s.
4. Add it to `GAME_DEFINITIONS` in `gameCatalog.tsx`, its lazy module to `gameModuleRegistry.tsx`, and its developmental guide entry (with live-verified URLs) to `src/parent/gameGuideData.ts` + Czech copy in `src/shared/locales/cs.ui.ts`.
5. If the game needs words or letters to ask anything, add its rule to `getUnplayableReason` in `gamePlayability.ts`, with the reason as a `msg('…')` string and its Czech translation in `cs.ui.ts`. Without a rule an empty pool opens a game that cannot ask.
6. Regenerate `src/shared/ui/gallery/componentInventory.generated.ts` with `node --import tsx tools/ui-gallery/generate.ts`.
7. Add the route to `e2e/support/releaseMatrix.ts` and `e2e/catalog-home.spec.ts`, plus an oracle hook and golden-path spec if no shared spec covers it. Enter the game in specs with `startGame` (see `e2e.md`).
8. Update `ROADMAP.md` (and `README.md` if user-facing scope changes).
