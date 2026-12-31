/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { GameDescriptor, Word } from '../../shared/types';
import { SyllableArc } from '../../shared/game';
import { getItemAnnouncementAudio, getPhraseClip, getWrongAnswerAudio } from '../../shared/contentRegistry';
import { translate } from '../../shared/i18n';
import { parseWordSyllables } from '../complete-syllable/completeSyllableLogic';

export function createWordsDescriptor(wordItems: Word[], locale: string): GameDescriptor<Word> {
  return {
    gridSize: 6,
    instruction: translate(locale, 'Nájdi obrázok k slovu.'),
    material: 'picture',
    getItems: () => wordItems,
    getItemId: (w) => w.word,
    getAccessibleLabel: (w) => `${w.word}, ${w.syllables}`,
    renderCard: (w) => (
      <span className={`text-[clamp(3.75rem,14vw,7rem)] leading-none ${w.emoji === '🥚' ? 'drop-shadow-[0_1px_1px_rgba(75,55,30,0.8)]' : ''}`}>
        {w.emoji}
      </span>
    ),
    renderPrompt: (w) => {
      const parts = parseWordSyllables(w.syllables);
      const displayParts = parts.length > 0 ? parts : [w.word];
      return (
        <h2 className="flex flex-wrap items-start justify-center gap-x-3 gap-y-1.5 sm:gap-x-5 font-spline text-[clamp(1.9rem,5.5vw,4rem)] font-black tracking-[0.06em] text-text-main leading-none [@media(max-height:480px)]:gap-x-2.5 [@media(max-height:480px)]:text-[clamp(1.5rem,5vw,2.75rem)]">
          {displayParts.map((syllable, index) => (
            <span key={`${syllable}-${index}`} data-syllable-group="true" className="inline-flex flex-col items-center">
              <span>{syllable.toLocaleUpperCase('sk-SK')}</span>
              <SyllableArc className="mt-1 h-2.5 w-full sm:mt-1.5 sm:h-3 [@media(max-height:480px)]:mt-0.5 [@media(max-height:480px)]:h-1.5 [@media(max-width:380px)]:mt-0.5 [@media(max-width:380px)]:h-2" />
            </span>
          ))}
        </h2>
      );
    },
    getPromptAudio: (_w) => ({
      clips: [getPhraseClip(locale, 'find')],
    }),
    getReplayAudio: (w) => ({
      clips: [{ path: `${locale}/words/${w.audioKey}`, fallbackText: w.word }],
    }),
    getCorrectAudio: (w) => getItemAnnouncementAudio(locale, 'words', w.audioKey, w.word),
    getWrongAudio: (_t, s) => getWrongAnswerAudio(locale, 'words', s.audioKey, s.word),
    getSuccessSpec: (w) => ({
      echoLine: `${w.syllables} ${w.emoji}`,
    }),
    getFailureSpec: (w) => ({
      echoLine: `${w.syllables} ${w.emoji}`,
      audioSpec: {
        clips: [
          getPhraseClip(locale, 'neverMind'),
          getPhraseClip(locale, 'itIs'),
          { path: `${locale}/words/${w.audioKey}`, fallbackText: w.word },
        ],
      },
    }),
  };
}
