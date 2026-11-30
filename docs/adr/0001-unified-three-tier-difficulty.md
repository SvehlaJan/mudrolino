# 1. Unified three-tier Difficulty for Game settings

Status: accepted

New logic games target children aged 3–7 and use one shared three-tier `Difficulty` (`easy` ~3–4 years, `medium` ~4–5 years, `hard` ~6–7 years) configured per game in the Parent area, defaulting to `easy` to match Mudrolíno's gentle-start defaults. Every logic game exposes one `Difficulty` setting via a shared registry factory instead of bespoke per-game numeric ranges or grid-size knobs, and this serves as the target direction for a future simplification of the existing 11 games' `Game settings`.

## Considered Options

- **Bespoke per-game parameters** (such as numeric bounds, grid sizes, or mode flags) — rejected because adding 10 logic games with custom settings would bloat the Parent area and force parents to interpret technical knobs rather than child readiness.
- **Single global age/difficulty profile** — rejected because children aged 3–7 develop unevenly across cognitive domains (e.g., strong at mazes while starting matrices) and siblings may share one device.
- **Fully automatic adaptive difficulty** — rejected for KISS and predictability; Mudrolíno gives adults explicit control in the Parent area.

## Consequences

Adding per-game `Difficulty` keys to `GameSettings` stays backward-compatible with older local backups because `loadSettings` fills missing keys from defaults. Simplifying the existing 11 literacy and numeracy games onto this unified model is tracked separately in `ROADMAP.md` so no shipped games or their settings tests are disrupted during logic-game delivery.
