#!/usr/bin/env npx tsx
/**
 * Plans recording takes from the pending list: short takes per category.
 *
 *   npm run audio:sessions                     # every locale with pending clips (15/take)
 *   npm run audio:sessions -- --locale sk      # one locale
 *   npm run audio:sessions -- --max-per-take 20
 *   npm run audio:sessions -- --rerecord phrases,praise,words
 *
 * Writes tools/audio/sessions/<take>.tsv (read by process_batch.py and process_recording.py)
 * and <locale>-script.md, a numbered recording sheet with silent hints and checklist.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getLocaleContent } from '../../src/shared/contentRegistry.ts';
import { SUPPORTED_LOCALES } from '../../src/shared/i18n.ts';
import {
  collectSessionPaths,
  describePending,
  planTakes,
  RECORDING_CATEGORIES,
  toSessionFile,
  type RecordingCategory,
} from './recordingPlan.ts';

const DEFAULT_MAX_PER_TAKE = 15;
const toolDirectory = fileURLToPath(new URL('.', import.meta.url));
const sessionDirectory = join(toolDirectory, 'sessions');

const args = process.argv.slice(2);
const localeIndex = args.indexOf('--locale');
const requested = localeIndex >= 0 ? args[localeIndex + 1] : null;
if (requested && !(SUPPORTED_LOCALES as readonly string[]).includes(requested)) {
  console.error(`Unknown locale "${requested}". Use one of: ${SUPPORTED_LOCALES.join(', ')}`);
  process.exit(2);
}

const maxIndex = args.indexOf('--max-per-take');
let maxPerTake = DEFAULT_MAX_PER_TAKE;
if (maxIndex >= 0) {
  const parsed = Number(args[maxIndex + 1]);
  if (!Number.isInteger(parsed) || parsed < 1) {
    console.error(`Invalid --max-per-take "${args[maxIndex + 1]}". Use a positive integer.`);
    process.exit(2);
  }
  maxPerTake = parsed;
}

const rerecordIndex = args.indexOf('--rerecord');
const rerecordCategories = new Set<RecordingCategory>();
if (rerecordIndex >= 0) {
  const rawValue = args[rerecordIndex + 1]?.trim() ?? '';
  if (!rawValue || rawValue.startsWith('--')) {
    console.error(
      `Missing value for --rerecord. Use "all" or a comma-separated list of: ${RECORDING_CATEGORIES.join(', ')}`,
    );
    process.exit(2);
  }
  if (rawValue === 'all') {
    for (const category of RECORDING_CATEGORIES) rerecordCategories.add(category);
  } else {
    const tokens = rawValue
      .split(',')
      .map(token => token.trim())
      .filter(Boolean);
    if (tokens.length === 0) {
      console.error(
        `Invalid --rerecord "${args[rerecordIndex + 1]}". Use "all" or: ${RECORDING_CATEGORIES.join(', ')}`,
      );
      process.exit(2);
    }
    const valid = new Set<string>(RECORDING_CATEGORIES);
    for (const token of tokens) {
      if (!valid.has(token)) {
        console.error(
          `Unknown category "${token}" in --rerecord. Valid categories: ${RECORDING_CATEGORIES.join(', ')}`,
        );
        process.exit(2);
      }
      rerecordCategories.add(token as RecordingCategory);
    }
  }
}

const manifest = JSON.parse(readFileSync(join(toolDirectory, 'pending-recordings.json'), 'utf8')) as {
  pending: { path: string }[];
};
const { paths: sessionPaths, unknown: unknownPending } = collectSessionPaths(
  SUPPORTED_LOCALES,
  manifest.pending.map(entry => entry.path),
  getLocaleContent,
  rerecordCategories,
);
const { clips, unknown: unknownClips } = describePending(sessionPaths, getLocaleContent);
const unknown = [...unknownPending, ...unknownClips];
if (unknown.length > 0) {
  console.warn(
    `Skipping ${unknown.length} pending path(s) the content no longer plays:\n  ${unknown.join('\n  ')}`,
  );
}

mkdirSync(sessionDirectory, { recursive: true });
for (const locale of requested ? [requested] : SUPPORTED_LOCALES) {
  const stalePattern = new RegExp(`^${locale}-\\d{2}-.*\\.tsv$`);
  for (const file of readdirSync(sessionDirectory)) {
    if (stalePattern.test(file)) {
      unlinkSync(join(sessionDirectory, file));
    }
  }

  const takes = planTakes(locale, clips, maxPerTake);
  const scriptPath = join(sessionDirectory, `${locale}-script.md`);
  if (takes.length === 0) {
    if (existsSync(scriptPath)) unlinkSync(scriptPath);
    console.log(`${locale}: nothing to record.`);
    continue;
  }

  const total = takes.reduce((sum, take) => sum + take.clips.length, 0);
  const rerecordList = RECORDING_CATEGORIES.filter(category => rerecordCategories.has(category));
  const script: string[] = [
    `# Nahrávanie — ${locale.toUpperCase()} (${total} klipov v ${takes.length} blokoch)`,
    '',
    ...(rerecordList.length > 0
      ? [
          `> Rozsah: celé kategórie (${rerecordList.join(', ')}) nanovo + chýbajúce klipy z ostatných kategórií.`,
          '',
        ]
      : []),
    '## Ako nahrávať',
    '',
    '- Nahrávajte v tichej miestnosti v konštantnej vzdialenosti (~15–20 cm) od mikrofónu.',
    '- Na začiatku aj konci bloku nechajte asi **1 s ticha**; medzi položkami spravte jasnú pauzu (**~1 s**).',
    '- Ak sa pomýlite alebo zakopnete, celý krátky blok nahrajte znova — opakovaná položka v tej istej nahrávke posunie indexovanie.',
    '- Text v zátvorkách `_(...)_` je len tichá pomôcka pre výslovnosť alebo intonáciu — **nečítajte ho nahlas!** Písmená vyslovujte ako čisté hlásky (rovnako ako v existujúcich nahrávkach `public/audio/sk/letters/`), slabiky prirodzene ako v uvedenom zdrojovom slove.',
    ...(locale === 'cs'
      ? [
          '- **Čeština**: pred nahrávaním skontrolujte návrh slov, slabík a fráz v `src/shared/locales/cs.ts`.',
        ]
      : []),
    `- Súbory uložte do \`tools/audio/inbox/\` pod presným názvom bloku (napr. \`tools/audio/inbox/${takes[0].name}.m4a\`).`,
    '',
    '## Zoznam blokov',
    '',
  ];

  for (const take of takes) {
    script.push(`- [ ] \`${take.name}.m4a\` — ${take.title} (${take.clips.length})`);
  }
  script.push('');

  for (const take of takes) {
    writeFileSync(join(sessionDirectory, `${take.name}.tsv`), toSessionFile(take));
    script.push(`## ${take.name} — ${take.title} (${take.clips.length})`, '');
    script.push(`Uložiť ako: \`tools/audio/inbox/${take.name}.m4a\``, '');
    take.clips.forEach((clip, index) => {
      const suffix = clip.hint ? ` _(${clip.hint})_` : '';
      script.push(`${index + 1}. **${clip.label}**${suffix}`);
    });
    script.push('');
  }

  writeFileSync(scriptPath, script.join('\n'));
  console.log(
    `${locale}: ${total} clip(s) in ${takes.length} take(s); script: tools/audio/sessions/${locale}-script.md`,
  );
  for (const take of takes) {
    console.log(`  ${take.name}.tsv  ${take.title} (${take.clips.length})`);
  }
}

console.log(
  '\nAfter saving takes into tools/audio/inbox/:\n' +
    '  npm run audio:process                 # auto-split, master, QA & generate tools/audio/_new/review.html\n' +
    '  npm run audio:process -- --apply      # install verified takes to public/audio/, sync pending & run test:audio\n' +
    '\nOr process a single take manually:\n' +
    '  python3 tools/audio/process_recording.py <take.m4a> --session tools/audio/sessions/<take>.tsv',
);
