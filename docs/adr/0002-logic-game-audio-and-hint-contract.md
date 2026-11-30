# 2. Hybrid audio and third-miss progressive Hint contract for logic games

Status: accepted

Mudrolíno's existing Answer audio contract plays each tapped item's recorded MP3 before the verdict, and `FindItGame` caps wrong attempts at 3 before showing a failure overlay. Logic games operate on abstract visual pieces (geometric shapes, rotations, mirror cells, maze routes) with no per-item MP3s while 240 SK/CZ recordings remain pending, so logic games adopt a hybrid audio model and non-punitive delayed hints:

1. **Hybrid audio**: Every logic game has one short spoken `Prompt` instruction phrase (SK + CS draft, tracked in `tools/audio/pending-recordings.json` with TTS fallback), synthesized Web Audio SFX (`gameSfx.ts`, generalizing `countingSfx.ts`) for taps/steps/wall-bumps, and existing shared `retry`/`praise` clips. Modular spoken rule and clue clips are added strictly for the two games where language is part of the logical mechanic (`RULE_SWITCH` and `DETECTIVE`).
2. **No failure screen + delayed progressive `Hint`**: All logic games set `maxAttempts: null`. In choice-based logic games, wrong taps 1–2 produce only a gentle retry shake and SFX (two unassisted retries); the 3rd wrong tap dims/eliminates that option and shows structural hint level 1; the 4th wrong tap dims that option and strengthens the structural hint; the 5th wrong tap (or whenever only 1 active option remains) pulses a soft spotlight on the correct option so a child always finishes successfully. Grid and constructive games provide contextual non-punitive cues (maze: 2–3 next BFS steps after ~12s inactivity or companion tap; mirror: flash the left mirrored cell; code-path: highlight the colliding step while keeping the sequence editable for debugging).

## Considered Options

- **Full spoken relational narration across all logic games** — rejected because narrating attributes, colors, sizes, and relationships across all 10 games would add ~40–60+ new recordings per language on top of the 240 pending clips.
- **3-attempt failure overlay (matching `FindItGame`)** — rejected because developmental evidence on preschool logic and graduated prompts favors self-discovered completion without punitive failure.
- **Hint on the 1st wrong tap** — rejected because children need two independent attempts to notice and self-correct before scaffolding intervenes.

## Consequences

Existing literacy and numeracy games preserve their original Answer audio contract unchanged. `npm run test:audio` remains green as each implementation wave registers its new prompt and clue phrases in `tools/audio/pending-recordings.json`.
