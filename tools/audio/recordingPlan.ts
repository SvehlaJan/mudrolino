import type { AudioPhraseKey, LocaleContent } from '../../src/shared/types';

/** One clip still to record, with the text the speaker reads aloud. */
export interface PendingClip {
  /** Relative to public/audio, e.g. `cs/words/jahoda.mp3`. */
  path: string;
  locale: string;
  category: string;
  key: string;
  label: string;
  /** Optional pronunciation or context hint for the recording script (never spoken aloud). */
  hint?: string;
}

export interface RecordingTake {
  /** File-name friendly, e.g. `cs-05-words`. */
  name: string;
  title: string;
  clips: PendingClip[];
}

// Short, similar items first; long syllable lists last, when the speaker is warmed up.
export const RECORDING_CATEGORIES = ['letters', 'numbers', 'phrases', 'praise', 'words', 'syllables'] as const;
export type RecordingCategory = (typeof RECORDING_CATEGORIES)[number];

const PHRASE_HINTS: Partial<Record<AudioPhraseKey, string>> = {
  find: 'otvorená intonácia — pokračuje položkou',
  itIs: 'otvorená intonácia — pokračuje odpoveďou',
  detectivePrompt: 'otvorená intonácia — pokračuje indíciou',
  ruleSwitchAlert: 'pokračuje novým pravidlom',
};

const CATEGORY_TITLES: Record<string, string> = {
  letters: 'Písmená / Písmena',
  numbers: 'Čísla',
  phrases: 'Frázy / Fráze',
  praise: 'Pochvaly',
  words: 'Slová / Slova',
  syllables: 'Slabiky',
};

/** The text to read for a clip, taken from the locale content that plays it. */
export function labelFor(content: LocaleContent, category: string, key: string): string | null {
  switch (category) {
    case 'letters': return content.letterItems.find(item => item.audioKey === key)?.symbol ?? null;
    case 'numbers': {
      const number = content.numberItems.find(item => item.audioKey === key);
      return number ? String(number.value) : null;
    }
    case 'syllables': return content.syllableItems.find(item => item.audioKey === key)?.symbol ?? null;
    case 'words': return content.wordItems.find(item => item.audioKey === key)?.word ?? null;
    case 'praise': return content.praiseEntries.find(item => item.audioKey === key)?.text ?? null;
    case 'phrases': return Object.values(content.audioPhrases).find(item => item.audioKey === key)?.text ?? null;
    default: return null;
  }
}

/** Optional silent context hint for the speaker (e.g. source word for a syllable). */
export function hintFor(content: LocaleContent, category: string, key: string): string | null {
  switch (category) {
    case 'letters': {
      const letter = content.letterItems.find(item => item.audioKey === key);
      return letter?.label ? `${letter.label} ${letter.emoji}` : null;
    }
    case 'syllables': {
      const syllable = content.syllableItems.find(item => item.audioKey === key);
      if (!syllable || syllable.sourceWords.length === 0) return null;
      return `z: ${syllable.sourceWords.slice(0, 2).map(w => w.word).join(', ')}`;
    }
    case 'words': {
      const word = content.wordItems.find(item => item.audioKey === key);
      return word ? `${word.syllables} ${word.emoji}` : null;
    }
    case 'phrases': {
      const match = Object.entries(content.audioPhrases).find(([, phrase]) => phrase.audioKey === key);
      return match ? (PHRASE_HINTS[match[0] as AudioPhraseKey] ?? null) : null;
    }
    default: return null;
  }
}

/** Canonical expected MP3 paths for one locale in recording category order. */
export function expectedPathsForLocale(locale: string, content: LocaleContent): string[] {
  return [
    ...content.letterItems.map(item => `${locale}/letters/${item.audioKey}.mp3`),
    ...content.numberItems.map(item => `${locale}/numbers/${item.audioKey}.mp3`),
    ...Object.values(content.audioPhrases).map(item => `${locale}/phrases/${item.audioKey}.mp3`),
    ...content.praiseEntries.map(item => `${locale}/praise/${item.audioKey}.mp3`),
    ...content.wordItems.map(item => `${locale}/words/${item.audioKey}.mp3`),
    ...content.syllableItems.map(item => `${locale}/syllables/${item.audioKey}.mp3`),
  ];
}

/** Collects clips to record: all pending clips plus full categories requested via --rerecord. */
export function collectSessionPaths(
  locales: readonly string[],
  pendingPaths: readonly string[],
  contentFor: (locale: string) => LocaleContent,
  rerecordCategories: ReadonlySet<RecordingCategory> = new Set(),
): { paths: string[]; unknown: string[] } {
  const pendingSet = new Set(pendingPaths);
  const knownExpected = new Set<string>();
  const paths: string[] = [];

  for (const locale of locales) {
    for (const path of expectedPathsForLocale(locale, contentFor(locale))) {
      knownExpected.add(path);
      const category = path.split('/')[1] as RecordingCategory;
      if (pendingSet.has(path) || rerecordCategories.has(category)) {
        paths.push(path);
      }
    }
  }

  const unknown = pendingPaths.filter(path => !knownExpected.has(path));
  return { paths, unknown };
}

/** Resolves pending paths to readable clips; paths the content no longer plays are returned separately. */
export function describePending(
  paths: string[],
  contentFor: (locale: string) => LocaleContent,
): { clips: PendingClip[]; unknown: string[] } {
  const clips: PendingClip[] = [];
  const unknown: string[] = [];
  for (const path of paths) {
    const match = /^([a-z]{2,3})\/([a-z-]+)\/(.+)\.mp3$/.exec(path);
    const content = match ? contentFor(match[1]) : null;
    const label = match && content ? labelFor(content, match[2], match[3]) : null;
    if (!match || !content || label === null) {
      unknown.push(path);
      continue;
    }
    const hint = hintFor(content, match[2], match[3]);
    clips.push({
      path,
      locale: match[1],
      category: match[2],
      key: match[3],
      label,
      ...(hint ? { hint } : {}),
    });
  }
  return { clips, unknown };
}

/**
 * Splits one locale's pending clips into takes of at most `maxPerTake`, one
 * category per take. Short takes keep one missed pause from shifting every
 * later file.
 */
export function planTakes(locale: string, clips: PendingClip[], maxPerTake = 25): RecordingTake[] {
  const takes: RecordingTake[] = [];
  const categoryOrder = RECORDING_CATEGORIES as readonly string[];
  const categories = [...new Set(clips.filter(clip => clip.locale === locale).map(clip => clip.category))]
    .sort((a, b) => (categoryOrder.indexOf(a) + 1 || 99) - (categoryOrder.indexOf(b) + 1 || 99));
  for (const category of categories) {
    const inCategory = clips.filter(clip => clip.locale === locale && clip.category === category);
    const parts = Math.ceil(inCategory.length / maxPerTake);
    for (let part = 0; part < parts; part += 1) {
      const number = String(takes.length + 1).padStart(2, '0');
      const suffix = parts > 1 ? `-${part + 1}` : '';
      takes.push({
        name: `${locale}-${number}-${category}${suffix}`,
        title: `${CATEGORY_TITLES[category] ?? category}${parts > 1 ? ` (${part + 1}/${parts})` : ''}`,
        clips: inCategory.slice(part * maxPerTake, (part + 1) * maxPerTake),
      });
    }
  }
  return takes;
}

/** Tab-separated `path<TAB>label[<TAB>hint]` lines read by session audio processors. */
export function toSessionFile(take: RecordingTake): string {
  return take.clips
    .map(clip => `${clip.path}\t${clip.label}${clip.hint ? `\t${clip.hint}` : ''}`)
    .join('\n') + '\n';
}
