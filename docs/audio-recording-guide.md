# Mudrolíno — Audio Recording & Batch Processing Plan

Every game prompt, letter, syllable, word, number, and praise clip falls back to Web Speech TTS if missing, while production shipping (`npm run test:audio:strict`) requires all pending MP3s to be recorded and the pending list empty.

After adding the logic game prompts and clues (alongside the existing `sk/letters/`, `sk/numbers/`, and `38` recorded `sk/syllables/`), **`289` pending recordings** remain across two phases:

- **Phase 1 — Slovak (`sk`): `72` pending clips (`34` phrases, `13` words, `25` syllables)**
  - To keep existing letters, numbers, and recorded syllables while re-recording all phrases (`40`), praise (`6`), and words (`39`) plus the `25` missing syllables, run with `--rerecord phrases,praise,words` (**`110` clips in `9` takes**).
- **Phase 2 — Czech (`cs`): `217` pending clips in `17` short takes**
  - Review draft labels, words, syllable splits, and phrases in `src/shared/locales/cs.ts` first, then record `42` letters, `20` numbers, `40` phrases, `6` praise clips, `39` words, and `70` syllables (`max 15` per take).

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
   # Re-record selected categories anew alongside pending clips (keeps existing letters/numbers/syllables):
   npm run audio:sessions -- --rerecord phrases,praise,words
   ```

   Pass `--rerecord <categories|all>` whenever you want to re-record whole categories (`letters`, `numbers`, `phrases`, `praise`, `words`, `syllables`). Existing MP3s stay untouched until `npm run audio:process -- --apply` overwrites them with the verified takes.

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

   This copies only `READY` takes into `public/audio/` (overwriting existing clips for any re-recorded takes), runs `npm run audio:sync-pending` to prune recorded paths from `tools/audio/pending-recordings.json`, and runs `npm run test:audio`. Once all `289` pending clips are recorded, verify zero missing/pending entries cleanly with:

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
