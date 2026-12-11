import { describe, expect, it } from 'vitest';
import { getLocaleContent } from '../../src/shared/contentRegistry';
import {
  collectSessionPaths,
  describePending,
  hintFor,
  labelFor,
  planTakes,
  toSessionFile,
  type RecordingCategory,
} from './recordingPlan';

describe('labelFor', () => {
  it('reads what each category plays', () => {
    const cs = getLocaleContent('cs');
    expect(labelFor(cs, 'letters', 'r-caron')).toBe('Ř');
    expect(labelFor(cs, 'numbers', '7')).toBe('7');
    expect(labelFor(cs, 'words', 'babicka')).toBe('Babička');
    expect(labelFor(cs, 'phrases', 'na-jake-pismenko-zacina')).toBe('Na jaké písmenko začíná?');
    expect(labelFor(cs, 'syllables', 'bič')).toBe('BIČ');
    expect(labelFor(cs, 'words', 'missing')).toBeNull();
  });
});

describe('hintFor', () => {
  it('provides source-word hints for syllables, example words for letters, and intonation hints for phrases', () => {
    const sk = getLocaleContent('sk');
    const cs = getLocaleContent('cs');
    expect(hintFor(sk, 'syllables', 'lie')).toBe('z: Lietadlo');
    expect(hintFor(cs, 'syllables', 'bič')).toBe('z: Babička');
    expect(hintFor(cs, 'letters', 'r-caron')).toBe('Řeka 🏞️');
    expect(hintFor(cs, 'words', 'babicka')).toBe('ba-bič-ka 👵');
    expect(hintFor(cs, 'phrases', 'najdi')).toBe('otvorená intonácia — pokračuje položkou');
    expect(hintFor(sk, 'phrases', 'najdi-toho-kto')).toBe('otvorená intonácia — pokračuje indíciou');
    expect(hintFor(cs, 'phrases', 'nevadi')).toBeNull();
  });
});

describe('collectSessionPaths', () => {
  it('returns only pending clips in canonical locale order when rerecord is empty and reports unknown paths', () => {
    const { paths, unknown } = collectSessionPaths(
      ['sk'],
      ['sk/words/raketa.mp3', 'sk/syllables/ke.mp3', 'sk/words/gone.mp3'],
      getLocaleContent,
    );
    expect(paths).toEqual(['sk/words/raketa.mp3', 'sk/syllables/ke.mp3']);
    expect(unknown).toEqual(['sk/words/gone.mp3']);
  });

  it('includes full rerecorded categories without duplicates alongside pending clips from other categories', () => {
    const sk = getLocaleContent('sk');
    const pendingSyllables = ['sk/syllables/ke.mp3', 'sk/syllables/lie.mp3'];
    const pendingMixed = [
      ...pendingSyllables,
      'sk/words/raketa.mp3',
      'sk/phrases/kde-je-viac.mp3',
    ];
    const { paths, unknown } = collectSessionPaths(
      ['sk'],
      pendingMixed,
      getLocaleContent,
      new Set<RecordingCategory>(['phrases', 'praise', 'words']),
    );
    expect(unknown).toEqual([]);

    const phraseCount = Object.keys(sk.audioPhrases).length;
    const praiseCount = sk.praiseEntries.length;
    const wordCount = sk.wordItems.length;
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths).toHaveLength(phraseCount + praiseCount + wordCount + pendingSyllables.length);
    expect(paths.filter(path => path.startsWith('sk/letters/'))).toHaveLength(0);
    expect(paths.filter(path => path.startsWith('sk/numbers/'))).toHaveLength(0);
    expect(paths.filter(path => path.startsWith('sk/phrases/'))).toHaveLength(phraseCount);
    expect(paths.filter(path => path.startsWith('sk/praise/'))).toHaveLength(praiseCount);
    expect(paths.filter(path => path.startsWith('sk/words/'))).toHaveLength(wordCount);
    expect(paths.filter(path => path.startsWith('sk/syllables/'))).toEqual(pendingSyllables);
  });
});

describe('describePending', () => {
  it('keeps paths the content still plays, attaches hints when available, and reports the rest', () => {
    const { clips, unknown } = describePending(
      ['sk/words/raketa.mp3', 'cs/syllables/bič.mp3', 'cs/praise/vyborne.mp3', 'sk/words/gone.mp3', 'not-a-path'],
      getLocaleContent,
    );
    expect(clips.map(clip => [clip.path, clip.label, clip.hint ?? null])).toEqual([
      ['sk/words/raketa.mp3', 'Raketa', 'ra-ke-ta 🚀'],
      ['cs/syllables/bič.mp3', 'BIČ', 'z: Babička'],
      ['cs/praise/vyborne.mp3', 'Výborně!', null],
    ]);
    expect(unknown).toEqual(['sk/words/gone.mp3', 'not-a-path']);
  });
});

describe('planTakes', () => {
  const clip = (category: string, index: number, locale = 'cs') => ({
    path: `${locale}/${category}/${index}.mp3`, locale, category, key: String(index), label: `${category} ${index}`,
  });

  it('orders categories from short items to syllables and splits long ones', () => {
    const clips = [
      ...Array.from({ length: 30 }, (_, index) => clip('syllables', index)),
      clip('words', 1),
      clip('letters', 1),
      clip('letters', 2, 'sk'),
    ];
    const takes = planTakes('cs', clips, 25);
    expect(takes.map(take => [take.name, take.clips.length])).toEqual([
      ['cs-01-letters', 1],
      ['cs-02-words', 1],
      ['cs-03-syllables-1', 25],
      ['cs-04-syllables-2', 5],
    ]);
    expect(takes[2].title).toBe('Slabiky (1/2)');
  });

  it('writes the path and label without a trailing tab when no hint exists, and appends hint when present', () => {
    const [withoutHint] = planTakes('cs', [clip('words', 1)]);
    expect(toSessionFile(withoutHint)).toBe('cs/words/1.mp3\twords 1\n');
    const [withHint] = planTakes('cs', [{ ...clip('syllables', 1), hint: 'z: Babička' }]);
    expect(toSessionFile(withHint)).toBe('cs/syllables/1.mp3\tsyllables 1\tz: Babička\n');
  });
});
