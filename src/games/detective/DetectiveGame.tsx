/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { getPhraseClip } from '../../shared/contentRegistry';
import { ChoicePuzzleGame } from '../../shared/game/logic/ChoicePuzzleGame';
import type { ChoiceHintState } from '../../shared/game/logic/logicHint';
import { LOGIC_COLORS } from '../../shared/game/logic/logicPalette';
import { waitCueDelay } from '../../shared/game/logic/visualCueMotion';
import type { GameRuntimeProps } from '../../shared/gameRuntime';
import { useT } from '../../shared/hooks/useT';
import { cn } from '../../shared/ui';
import { DetectiveCharacter } from './DetectiveCharacter';
import {
  buildDetectiveRound,
  describeSuspectParts,
  formatDetectiveInstruction,
  matchesAllDetectiveClues,
  matchesDetectiveClue,
  type DetectiveClue,
  type DetectiveRound,
  type DetectiveSuspect,
  type SuspectSpecies,
} from './detectiveLogic';

function ClueGlyph({
  clue,
  className,
}: {
  clue: DetectiveClue;
  className?: string;
}) {
  if (clue.swatchColor) {
    const col = LOGIC_COLORS[clue.swatchColor];
    return (
      <span
        aria-hidden="true"
        className={cn('inline-block rounded-full border-[3px] shadow-inner', className)}
        style={{ backgroundColor: col.fill, borderColor: col.stroke }}
      />
    );
  }

  if (clue.trait === 'species') {
    const species = clue.value as SuspectSpecies;
    return (
      <svg viewBox="0 0 40 40" aria-hidden="true" className={className}>
        {species === 'bear' && (
          <g fill="#B45309" stroke="#1E293B" strokeWidth="2.4" strokeLinejoin="round">
            <circle cx="9" cy="12" r="5.5" />
            <circle cx="31" cy="12" r="5.5" />
            <rect x="7" y="11" width="26" height="22" rx="11" />
            <ellipse cx="20" cy="25" rx="7.5" ry="5.5" fill="#FEF3C7" strokeWidth="1.5" />
            <circle cx="15" cy="19" r="1.9" fill="#0F172A" stroke="none" />
            <circle cx="25" cy="19" r="1.9" fill="#0F172A" stroke="none" />
            <ellipse cx="20" cy="23.5" rx="2.8" ry="1.9" fill="#0F172A" stroke="none" />
          </g>
        )}
        {species === 'bunny' && (
          <g fill="#E2E8F0" stroke="#1E293B" strokeWidth="2.3" strokeLinejoin="round">
            <ellipse cx="14.5" cy="11.5" rx="3.6" ry="8.5" transform="rotate(-8 14.5 11.5)" />
            <ellipse cx="25.5" cy="11.5" rx="3.6" ry="8.5" transform="rotate(10 25.5 11.5)" />
            <ellipse cx="20" cy="25.5" rx="10" ry="9.2" />
            <circle cx="15.7" cy="23.2" r="1.8" fill="#0F172A" stroke="none" />
            <circle cx="24.3" cy="23.2" r="1.8" fill="#0F172A" stroke="none" />
            <polygon points="17.5,26.8 22.5,26.8 20,29.5" fill="#F43F5E" stroke="#0F172A" strokeWidth="1.1" />
            <path d="M16.5 30.8Q18.3 32.8 20 30.8Q21.7 32.8 23.5 30.8" fill="none" stroke="#0F172A" strokeWidth="1.4" strokeLinecap="round" />
          </g>
        )}
        {species === 'cat' && (
          <g fill="#64748B" stroke="#1E293B" strokeWidth="2.2" strokeLinejoin="round">
            <polygon points="8,20 7,5 18,14" />
            <polygon points="32,20 33,5 22,14" />
            <ellipse cx="20" cy="24" rx="11.5" ry="9.5" />
            <circle cx="15" cy="22" r="1.8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.1" />
            <circle cx="25" cy="22" r="1.8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.1" />
            <polygon points="18,25.5 22,25.5 20,28" fill="#0F172A" stroke="none" />
            <path d="M3 24L12 25M3 28.5L12 27.5M37 24L28 25M37 28.5L28 27.5" stroke="#0F172A" strokeWidth="1.8" strokeLinecap="round" />
          </g>
        )}
      </svg>
    );
  }

  if (clue.trait === 'hat') {
    return (
      <svg viewBox="0 0 40 40" aria-hidden="true" className={className}>
        <path
          d="M10 25C10 14 14 9 20 9C26 9 30 14 30 25Z"
          fill="#1E293B"
          stroke="#0F172A"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <rect x="11" y="20" width="18" height="4.5" rx="1.5" fill="#FACC15" stroke="#0F172A" strokeWidth="1" />
        <ellipse cx="20" cy="26.5" rx="15.5" ry="4" fill="#334155" stroke="#0F172A" strokeWidth="2.2" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" className={className}>
      <circle cx="11.5" cy="20" r="7.5" fill="rgba(224,242,254,0.85)" stroke="#0F172A" strokeWidth="3" />
      <circle cx="28.5" cy="20" r="7.5" fill="rgba(224,242,254,0.85)" stroke="#0F172A" strokeWidth="3" />
      <path d="M19 20H21M2 19L4 20M38 19L36 20" stroke="#0F172A" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

function NegatedClueIcon({ children, sizeClass }: { children: React.ReactNode; sizeClass: string }) {
  return (
    <span className={cn('relative inline-flex shrink-0 items-center justify-center', sizeClass)} aria-hidden="true">
      <span className="inline-flex h-full w-full items-center justify-center opacity-80">
        {children}
      </span>
      <svg viewBox="0 0 40 40" className="pointer-events-none absolute -inset-0.5 h-[calc(100%+4px)] w-[calc(100%+4px)]">
        <circle cx="20" cy="20" r="17.5" fill="none" stroke="#FFFFFF" strokeWidth="4.6" />
        <line x1="8" y1="32" x2="32" y2="8" stroke="#FFFFFF" strokeWidth="4.6" strokeLinecap="round" />
        <circle cx="20" cy="20" r="17.5" fill="none" stroke="#DC2626" strokeWidth="3.2" />
        <line x1="8" y1="32" x2="32" y2="8" stroke="#DC2626" strokeWidth="3.2" strokeLinecap="round" />
      </svg>
    </span>
  );
}

export function DetectiveGame({ settings, onExit }: GameRuntimeProps) {
  const t = useT();
  const shouldReduceMotion = Boolean(useReducedMotion());
  const abortRef = useRef<AbortController | null>(null);
  const [foundRoundId, setFoundRoundId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const buildRound = useCallback(
    (
      roundIndex: number,
      difficulty: GameRuntimeProps['settings']['detectiveDifficulty'],
      seedOffset: number,
    ) => buildDetectiveRound(difficulty, roundIndex, seedOffset),
    [],
  );

  const handleBeforeCorrectResolve = useCallback(
    async (round: DetectiveRound) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setFoundRoundId(round.id);
      if (shouldReduceMotion) return true;
      const waited = await waitCueDelay(520, false, controller.signal);
      return waited && !controller.signal.aborted;
    },
    [shouldReduceMotion],
  );

  const renderPromptVisual = useCallback(
    (round: DetectiveRound, hint: ChoiceHintState) => (
      <div
        data-testid="detective-clues"
        className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5 [@media(max-height:480px)]:gap-1.5"
      >
        {round.clues.map((clue, index) => {
          const activeHint =
            (hint.hintLevel === 1 && index === 0) ||
            (hint.hintLevel >= 2 && index <= 1);
          const glyph = (
            <ClueGlyph
              clue={clue}
              className="h-7 w-7 sm:h-8 sm:w-8 [@media(max-height:480px)]:h-5 [@media(max-height:480px)]:w-5"
            />
          );
          return (
            <div
              key={`${clue.id}-${activeHint ? hint.hintLevel : 0}`}
              data-clue-index={index}
              data-clue-negated={clue.negated ? 'true' : 'false'}
              className={cn(
                'inline-flex items-center gap-2.5 rounded-2xl border-[2.5px] px-4 py-2 text-base font-black shadow-sm sm:px-5 sm:py-2.5 sm:text-lg [@media(max-height:480px)]:gap-1.5 [@media(max-height:480px)]:px-3 [@media(max-height:480px)]:py-1 [@media(max-height:480px)]:text-sm',
                clue.negated
                  ? 'border-rose-500 bg-rose-50 text-rose-950'
                  : 'border-focus/60 bg-white text-text-main',
                activeHint && 'ring-3 ring-focus bg-selected-surface/70 motion-safe:animate-cue-pop',
              )}
            >
              {clue.negated ? (
                <NegatedClueIcon sizeClass="h-7 w-7 sm:h-8 sm:w-8 [@media(max-height:480px)]:h-5 [@media(max-height:480px)]:w-5">
                  {glyph}
                </NegatedClueIcon>
              ) : (
                glyph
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
      const hintActive = hint.hintLevel >= 1;
      const hintMatch =
        (hint.hintLevel === 1 && matchesFirst) ||
        (hint.hintLevel >= 2 && matchesFirstTwo);
      const isFoundRound = foundRoundId === round.id;
      const isFoundCulprit = isFoundRound && suspect.id === round.correctId;

      return (
        <div
          key={`${suspect.id}-${hintActive ? hint.hintLevel : 0}-${isFoundCulprit ? 'found' : 'idle'}`}
          data-detective-hint={hintMatch ? 'true' : undefined}
          data-detective-match={hintActive ? (hintMatch ? 'true' : 'false') : undefined}
          data-detective-found={isFoundCulprit ? 'true' : undefined}
          className={cn(
            'flex h-full w-full items-center justify-center rounded-[18px] p-1 transition-all duration-300',
            !isFoundRound && hintActive && hintMatch && 'scale-[1.03] ring-3 ring-focus/80 bg-selected-surface/40 motion-safe:animate-cue-pop',
            !isFoundRound && hintActive && !hintMatch && 'scale-[0.94] opacity-45 grayscale-[30%]',
            isFoundCulprit && 'ring-4 ring-emerald-500 bg-emerald-50 motion-safe:animate-cue-pop',
            isFoundRound && !isFoundCulprit && 'scale-[0.95] opacity-40',
          )}
        >
          <DetectiveCharacter suspect={suspect} className="h-[92%] w-[92%]" />
        </div>
      );
    },
    [foundRoundId],
  );

  return (
    <ChoicePuzzleGame<DetectiveRound, DetectiveSuspect>
      gameId="DETECTIVE"
      difficulty={settings.detectiveDifficulty}
      maxRounds={5}
      material="picture"
      instruction={round => formatDetectiveInstruction(round.clues, t)}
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
      onBeforeCorrectResolve={handleBeforeCorrectResolve}
      onExit={onExit}
    />
  );
}
