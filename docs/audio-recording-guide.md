# Mudrolíno — Audio Recording & Batch Processing Plan

Every game prompt, letter, syllable, word, number, and praise clip falls back to Web Speech TTS if missing, while production shipping (`npm run test:audio:strict`) requires all pending MP3s to be recorded and the pending list empty.

After pruning `13` unused legacy phrase keys (`thisIs*`, `findLetter`, `letter`/`syllable`/`word`/`number`, `whatIsWrittenHere`, `yesThereAre`, `noThereAre`, `correctAnswerIs`), **`227` recordings** remain across two phases:

- **Phase 1 — Slovak (`sk`): `41` clips in `4` short takes (~3 minutes)**
  - `sk-01-phrases`: `3` shared prompts (`Kde je viac?`, `Koľko je dokopy?`, `Na aké písmenko sa začína?`)
  - `sk-02-words`: `13` words (`Raketa` through `Katastrofa`)
  - `sk-03-syllables-1`: `15` syllables (with silent source-word pronunciation hints)
  - `sk-04-syllables-2`: `10` syllables (with silent source-word pronunciation hints)
- **Phase 2 — Czech (`cs`): `186` clips in `15` short takes (~15 minutes)**
  - Review draft labels, words, syllable splits, and phrases in `src/shared/locales/cs.ts` first, then record `42` letters, `20` numbers, `9` phrases, `6` praise clips, `39` words, and `70` syllables (`max 15` per take).

## Setup (macOS or Linux)

The automated processor requires `ffmpeg` and `ffprobe`:

```bash
# macOS (Homebrew)
brew install ffmpeg

# Debian / Ubuntu Linux
sudo apt install ffmpeg
```

## 5-Step Automated Workflow

1. **Generate the latest take manifests and printable recording scripts**:

   ```bash
   npm run audio:sessions
   # Or one locale only:
   npm run audio:sessions -- --locale sk
   ```

   Read from:
   - `tools/audio/sessions/sk-script.md`
   - `tools/audio/sessions/cs-script.md`

2. **Record one short take per section and drop files into `tools/audio/inbox/`**:
   - Record with Voice Memos, QuickTime, Audacity, or any recorder in a quiet room at a consistent ~15–20 cm mic distance.
   - Leave ~1 s of room silence before item 1 and after the last item, plus a clear ~1 s pause between items.
   - Pronounce bare letters like existing recordings in `public/audio/sk/letters/`. Text inside `_(...)_` in the script is a silent pronunciation hint (do not read hints aloud).
   - If you stumble mid-take, re-record that short ~15-item take rather than repeating one item inside the file.
   - Save files into `tools/audio/inbox/` using the take name (`.m4a`, `.wav`, `.mp3`, `.flac`, `.aac`, `.ogg`, `.caf`), e.g.:
     - `tools/audio/inbox/sk-01-phrases.m4a`
     - `tools/audio/inbox/sk-02-words.m4a`

3. **Run automated splitting, mastering, and QA**:

   ```bash
   npm run audio:process
   ```

   What this automates for every matched file in `tools/audio/inbox/`:
   - Matches files to `tools/audio/sessions/<take>.tsv` (ignoring hidden files like `.DS_Store` / `._*` and refusing ambiguous duplicates).
   - Auto-tunes silence threshold and minimum pause duration when the default `-32dB / 0.60s` split count misses the expected clip count (without ever guessing or misaligning clips if no clean match exists).
   - Measures whole-take loudness (`highpass=f=80` + integrated LUFS toward `-16.0 LUFS`), applies constant linear gain + peak limiter + `5 ms`/`10 ms` click-free edge fades, and exports mono `44.1 kHz` VBR `-q:a 2` MP3s.
   - Runs duration and file-size QA checks (`too-short < 0.18s`, category-aware `too-long`, `near-empty < 1500 B`).
   - Writes staged clips, `batch-report.json`, and a standalone listening sheet at `tools/audio/_new/review.html`.

4. **Spot-check in the browser (`tools/audio/_new/review.html`)**:
   - Open `tools/audio/_new/review.html` directly in your browser.
   - Click **Prehrať celý blok** on each take or step clip-by-clip with `Space` (play/pause), `n` / `→` (next), `p` / `←` (previous).

5. **Install verified takes, sync the pending list, and verify**:

   ```bash
   npm run audio:process -- --apply
   ```

   This copies only `READY` takes into `public/audio/`, runs `npm run audio:sync-pending` to prune recorded paths from `tools/audio/pending-recordings.json`, and runs `npm run test:audio`. Once all `227` pending clips are recorded, verify zero missing/pending entries cleanly with:

   ```bash
   npm run test:audio:strict
   ```

## Troubleshooting a Single Take

- Process one locale or one take only:
  `npm run audio:process -- --locale sk` or `npm run audio:process -- --take sk-02-words`
- Override split sensitivity when auto-tuning cannot separate a pause:
  `npm run audio:process -- --take sk-02-words --noise -35dB --silence-dur 0.45`
- Skip loudness/EQ mastering if you mastered externally in a DAW:
  `npm run audio:process -- --take sk-02-words --no-master`
- Process a single take interactively without `inbox/`:
  `python3 tools/audio/process_recording.py path/to/take.m4a --session tools/audio/sessions/sk-02-words.tsv`
