/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback } from 'react';
import { getPhraseClip } from '../../shared/contentRegistry';
import { ChoicePuzzleGame } from '../../shared/game/logic/ChoicePuzzleGame';
import type { ChoiceHintState } from '../../shared/game/logic/logicHint';
import { LOGIC_COLORS } from '../../shared/game/logic/logicPalette';
import type { GameRuntimeProps } from '../../shared/gameRuntime';
import { useT } from '../../shared/hooks/useT';
import { msg } from '../../shared/i18n';
import { cn } from '../../shared/ui';
import { DetectiveCharacter } from './DetectiveCharacter';
import {
  buildDetectiveRound,
  describeSuspectParts,
  matchesAllDetectiveClues,
  matchesDetectiveClue,
  type DetectiveRound,
  type DetectiveSuspect,
} from './detectiveLogic';

const INSTRUCTION = msg('Nájdi toho, kto sa skryl!');

export function DetectiveGame({ settings, onExit }: GameRuntimeProps) {
  const t = useT();

  const buildRound = useCallback(
    (
      roundIndex: number,
      difficulty: GameRuntimeProps['settings']['detectiveDifficulty'],
      seedOffset: number,
    ) => buildDetectiveRound(difficulty, roundIndex, seedOffset),
    [],
  );

  const renderPromptVisual = useCallback(
    (round: DetectiveRound, hint: ChoiceHintState) => (
      <div
        data-testid="detective-clues"
        className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 [@media(max-height:480px)]:gap-1"
      >
        {round.clues.map((clue, index) => {
          const activeHint =
            (hint.hintLevel === 1 && index === 0) ||
            (hint.hintLevel >= 2 && index <= 1);
          return (
            <div
              key={clue.id}
              data-clue-index={index}
              data-clue-negated={clue.negated ? 'true' : 'false'}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-2xl border-2 px-3 py-1 text-sm font-black shadow-sm sm:gap-2 sm:px-3.5 sm:py-1.5 sm:text-base [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-0.5 [@media(max-height:480px)]:text-xs',
                clue.negated
                  ? 'border-rose-300 bg-rose-50 text-rose-950'
                  : 'border-focus/40 bg-white text-text-main',
                activeHint && 'ring-3 ring-focus bg-selected-surface/70',
              )}
            >
              {clue.negated && (
                <span className="text-sm leading-none" aria-hidden="true">
                  🚫
                </span>
              )}
              {clue.swatchColor ? (
                <span
                  className="inline-block h-4 w-4 rounded-full border-2 shadow-inner sm:h-5 sm:w-5"
                  style={{
                    backgroundColor: LOGIC_COLORS[clue.swatchColor].fill,
                    borderColor: LOGIC_COLORS[clue.swatchColor].stroke,
                  }}
                  aria-hidden="true"
                />
              ) : (
                <span className="text-base leading-none" aria-hidden="true">
                  {clue.emoji}
                </span>
              )}
              <span>{t(clue.label)}</span>
            </div>
          );
        })}
      </div>
    ),
    [t],
  );

  const renderOption = useCallback(
    (suspect: DetectiveSuspect, round: DetectiveRound, hint: ChoiceHintState) => {
      const matchesFirst = round.clues.length > 0 && matchesDetectiveClue(suspect, round.clues[0]!);
      const matchesFirstTwo = matchesAllDetectiveClues(suspect, round.clues.slice(0, 2));
      const hintMatch =
        (hint.hintLevel === 1 && matchesFirst) ||
        (hint.hintLevel >= 2 && matchesFirstTwo);

      return (
        <div
          data-detective-hint={hintMatch ? 'true' : undefined}
          className={cn(
            'flex h-full w-full items-center justify-center rounded-[18px] p-1 transition-all',
            hintMatch && 'ring-3 ring-focus/80 bg-selected-surface/40',
          )}
        >
          <DetectiveCharacter suspect={suspect} className="h-[84%] w-[84%]" />
        </div>
      );
    },
    [],
  );

  return (
    <ChoicePuzzleGame<DetectiveRound, DetectiveSuspect>
      gameId="DETECTIVE"
      difficulty={settings.detectiveDifficulty}
      maxRounds={5}
      material="picture"
      instruction={t(INSTRUCTION)}
      buildRound={buildRound}
      getOptions={round => round.suspects}
      getOptionId={s => s.id}
      getCorrectId={round => round.correctId}
      getOptionLabel={s => {
        const parts = describeSuspectParts(s);
        return `${t(parts.colorLabel)} ${t(parts.speciesLabel)}${parts.hatLabel ? `, ${t(parts.hatLabel)}` : ''}${parts.glassesLabel ? `, ${t(parts.glassesLabel)}` : ''}`;
      }}
      renderPromptVisual={renderPromptVisual}
      renderOption={renderOption}
      getPromptAudio={(round, locale) => ({
        clips: [
          getPhraseClip(locale, 'detectivePrompt'),
          ...round.clues.map(clue => getPhraseClip(locale, clue.audioKey)),
        ],
      })}
      onExit={onExit}
    />
  );
}
