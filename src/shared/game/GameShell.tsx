/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Settings } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { useInRouterContext, useNavigate } from 'react-router-dom';
import { getCompanionConfig } from '../../avatar/companionConfig';
import { useCompanionMode } from '../../avatar/companionStage';
import {
  IDLE_NUDGE_DELAY_MS,
  PromptCompanion,
  SECOND_IDLE_NUDGE_DELAY_MS,
  selectIdleNudgeClip,
  shouldArmIdleNudge,
  type CompanionNudgeEvent,
} from '../../avatar/PromptCompanion';
import { LearningCompanion } from '../../avatar/LearningCompanion';
import { useCompanionCelebration } from '../../avatar/useCompanionCelebration';
import { useCompanionResources } from '../../avatar/useCompanionResources';
import bearStill from '../../avatar/companions/bear-still.png';
import type { PraiseEntry, GameId } from '../types';
import { GAME_DEFINITIONS } from '../gameCatalog';
import { getUiCopy } from '../uiCopy';
import { useContentLocale } from '../contexts/ContentContext';
import { useT } from '../hooks/useT';
import { armInGameParentReturn } from '../sessionEntry';
import { AppScreen, BackButton, Button, IconButton, OverlayFrame, PageHeader, RoundCounter, cn } from '../ui';
import type { GameState } from './gameState';

const COMPANION_FEEDBACK_LAYOUT = 'flex flex-col items-center [@media(max-height:480px)]:flex-row [@media(max-height:480px)]:gap-6 max-sm:[@media(max-height:480px)]:gap-3';

export interface GameShellFeedback {
  kind: 'retry' | 'success' | 'failure';
  title: string;
  detail?: string;
  /** Overrides the default success/failure emoji — used to match a randomly picked praise entry. */
  emoji?: string;
  onContinue?: () => void;
}

export interface GameShellCompletion {
  praise: PraiseEntry;
  correctRounds: number;
  totalTaps: number;
  maxRounds: number;
  onPlayAgain(): void;
  onHome(): void;
}

export interface GameShellProps {
  gameId: GameId;
  state: GameState;
  onBack(): void;
  prompt: React.ReactNode;
  feedback?: GameShellFeedback | null;
  completion?: GameShellCompletion | null;
  onRetryError?: () => void;
  /** Monotonic step count inside a multi-step round to trigger mini_nod micro-feedback. */
  companionStepProgress?: number;
  /** Gallery specimens can request a still; this never overrides reduced motion with animation. */
  companionMotion?: 'system' | 'still';
  children: React.ReactNode;
}

function RetryAnnouncement({ title, detail }: { title: string; detail?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="game-retry-status"
      className="sr-only"
    >
      <p>{title}</p>
      {detail && <p>{detail}</p>}
    </div>
  );
}

function InGameParentSettingsButton({ gameId, returnPath }: { gameId: GameId; returnPath: string }) {
  const navigate = useNavigate();
  const t = useT();
  return (
    <IconButton
      label={t('Nastavenia a informácie o hre')}
      data-testid="game-parent-settings-button"
      className="[@media(max-height:480px)]:h-12 [@media(max-height:480px)]:w-12"
      onClick={() => {
        armInGameParentReturn(gameId, returnPath);
        navigate(`/settings/games/${gameId}`);
      }}
    >
      <Settings size={22} className="sm:h-6 sm:w-6" aria-hidden="true" />
    </IconButton>
  );
}

export function GameShell({
  gameId,
  state,
  onBack,
  prompt,
  feedback,
  completion,
  onRetryError,
  companionStepProgress,
  companionMotion = 'system',
  children,
}: GameShellProps) {
  const locale = useContentLocale();
  const inRouter = useInRouterContext();
  const [companionConfig] = React.useState(getCompanionConfig);
  const companionMode = useCompanionMode();
  const effectiveCompanionConfig = companionMode === 'off' ? null : companionConfig;
  const prefersReducedMotion = useReducedMotion();
  const reducedMotion = companionMotion === 'still' || companionMode === 'static' || Boolean(prefersReducedMotion);
  const celebration = useCompanionCelebration(state);
  const companionResource = useCompanionResources(reducedMotion ? null : effectiveCompanionConfig?.modelUrl ?? null);
  // Showing completion's Play again/Home must wait for `session-complete`, or a child could
  // tap past a session recap whose audio never played; input locking uses `isFinalRound`
  // itself so it takes effect the instant the round resolves, not once that phase
  // lands.
  const isFinalRound = state.roundsPlayed >= state.maxRounds;
  const showCompletion = Boolean(completion && state.phase === 'session-complete');
  const transientFeedback = Boolean(feedback && (feedback.kind === 'success' || feedback.kind === 'failure') && !showCompletion);
  const showCompanionInOverlay = Boolean(effectiveCompanionConfig && (showCompletion || feedback?.kind === 'success' || feedback?.kind === 'failure'));
  const companionSlot = (
    <div data-testid="companion-feedback-slot" aria-hidden="true" className="mx-auto h-[200px] w-44 shrink-0 max-sm:h-[164px] max-sm:w-36 [@media(max-height:480px)]:h-[164px] [@media(max-height:480px)]:w-36 max-sm:[@media(max-height:480px)]:h-32 max-sm:[@media(max-height:480px)]:w-28">
      <LearningCompanion event={celebration} config={effectiveCompanionConfig} resource={companionResource}
        reducedMotion={reducedMotion} stillUrl={bearStill} keepAlive={showCompletion}
        className="h-full w-full" />
    </div>
  );
  const companionPanelClass = effectiveCompanionConfig
    ? 'bg-white shadow-block px-8 py-6 sm:px-12 sm:py-8 max-sm:px-6 max-sm:py-5 [@media(max-height:480px)]:px-6 [@media(max-height:480px)]:py-3 max-sm:[@media(max-height:480px)]:px-3'
    : 'bg-white shadow-block';

  const definition = GAME_DEFINITIONS.find((g) => g.id === gameId);
  const title = definition ? getUiCopy(locale, definition.titleKey) : gameId;

  const contentLocked =
    state.paused ||
    transientFeedback ||
    state.feedback !== null ||
    state.phase === 'recoverable-error' ||
    isFinalRound;

  const promptReplaying =
    React.isValidElement<{ replaying?: boolean }>(prompt) && Boolean(prompt.props.replaying);
  const canArmIdleNudge =
    shouldArmIdleNudge(state, contentLocked, Boolean(effectiveCompanionConfig)) && !promptReplaying;
  const idleNudgeScopeKey = `${state.roundsPlayed}:${state.wrongAttempts}:${promptReplaying ? 1 : 0}`;
  const [idleNudge, setIdleNudge] = React.useState<{
    scopeKey: string;
    event: CompanionNudgeEvent;
  } | null>(null);
  const nudgeSeqRef = React.useRef(0);

  React.useEffect(() => {
    if (!canArmIdleNudge) {
      const clearId = window.setTimeout(() => {
        setIdleNudge(current => (current !== null ? null : current));
      }, 0);
      return () => window.clearTimeout(clearId);
    }

    let timeoutId: number | undefined;
    let sleepyTimeoutId: number | undefined;
    const armTimer = () => {
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      if (sleepyTimeoutId !== undefined) window.clearTimeout(sleepyTimeoutId);
      timeoutId = window.setTimeout(() => {
        const nudgeIndex = nudgeSeqRef.current;
        nudgeSeqRef.current += 1;
        setIdleNudge({
          scopeKey: idleNudgeScopeKey,
          event: {
            eventKey: `nudge:${nudgeSeqRef.current}`,
            animationName: selectIdleNudgeClip(state.roundsPlayed, nudgeIndex),
            startedAtMs: performance.now(),
          },
        });
      }, IDLE_NUDGE_DELAY_MS);
      sleepyTimeoutId = window.setTimeout(() => {
        nudgeSeqRef.current += 1;
        setIdleNudge({
          scopeKey: idleNudgeScopeKey,
          event: {
            eventKey: `nudge:sleepy:${nudgeSeqRef.current}`,
            animationName: 'sleepy_yawn',
            startedAtMs: performance.now(),
          },
        });
      }, SECOND_IDLE_NUDGE_DELAY_MS);
    };

    const handleUserActivity = () => {
      setIdleNudge(current => (current !== null ? null : current));
      armTimer();
    };

    armTimer();
    window.addEventListener('pointerdown', handleUserActivity, { capture: true, passive: true });
    window.addEventListener('keydown', handleUserActivity, { capture: true, passive: true });

    return () => {
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      if (sleepyTimeoutId !== undefined) window.clearTimeout(sleepyTimeoutId);
      window.removeEventListener('pointerdown', handleUserActivity, { capture: true });
      window.removeEventListener('keydown', handleUserActivity, { capture: true });
    };
  }, [canArmIdleNudge, idleNudgeScopeKey, state.roundsPlayed]);

  const activeIdleNudge =
    canArmIdleNudge && idleNudge?.scopeKey === idleNudgeScopeKey ? idleNudge.event : null;

  const promptOnReplay = React.isValidElement<{ onReplay?: () => void }>(prompt)
    ? prompt.props.onReplay
    : undefined;

  const headerCompanion = effectiveCompanionConfig ? (
    <PromptCompanion
      locale={locale}
      gameId={gameId}
      config={effectiveCompanionConfig}
      resource={companionResource}
      reducedMotion={reducedMotion}
      stillUrl={bearStill}
      state={state}
      promptReplaying={promptReplaying}
      stepProgress={companionStepProgress}
      idleNudge={activeIdleNudge}
      disabled={contentLocked}
      onReplay={promptOnReplay}
      className="h-12 w-12 max-sm:h-12 max-sm:w-12 sm:h-16 sm:w-14 md:h-[72px] md:w-16 [@media(max-width:380px)]:h-12 [@media(max-width:380px)]:w-12 [@media(max-height:480px)]:!h-12 [@media(max-height:480px)]:!w-12"
    />
  ) : null;

  // Preserve the polite announcement even when movement has already consumed the cooldown.
  const showRetry = (feedback?.kind === 'retry' || state.phase === 'answered-incorrectly' || (state.phase === 'awaiting-answer' && state.wrongAttempts > 0)) && !isFinalRound && !transientFeedback;

  return (
    <AppScreen maxWidth="game" height="viewport" scroll="vertical" contentClassName="gap-3 sm:gap-4 [@media(max-height:480px)]:gap-1.5">
      <PageHeader
        align="center"
        title={title}
        leading={
          <div data-testid="game-critical-controls">
            <BackButton onClick={onBack} />
          </div>
        }
        actions={
          <div data-testid="game-critical-controls" className="flex items-center gap-1.5 sm:gap-2">
            {headerCompanion}
            <RoundCounter
              completed={state.roundsPlayed}
              total={state.maxRounds}
              ariaLabel={getUiCopy(locale, 'game.progress')}
            />
            {inRouter && definition && (
              <InGameParentSettingsButton gameId={gameId} returnPath={definition.path} />
            )}
          </div>
        }
      />

      <div
        data-testid="game-interactive-content"
        data-idle-nudge={activeIdleNudge ? 'true' : undefined}
        inert={contentLocked || undefined}
        aria-hidden={contentLocked || undefined}
        // The prompt/tray gap was the one spacing token in this column with no constrained-size
        // override (the AppScreen contentClassName above already has one), so a short landscape
        // strip or a narrow phone was paying full price for it while the tray was starved —
        // reclaim it at the same two breakpoints the rest of the shell already uses.
        className={cn(
          'group flex min-h-0 flex-1 flex-col gap-3 sm:gap-4 [@media(max-width:380px)]:gap-1.5 [@media(max-height:480px)]:gap-1.5',
          contentLocked && 'pointer-events-none',
        )}
      >
        {prompt}
        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      </div>

      {showRetry && (
        <RetryAnnouncement
          title={feedback?.title || getUiCopy(locale, 'game.retryPrompt')}
          detail={feedback?.detail}
        />
      )}

      {(transientFeedback || showCompletion) && (
        <OverlayFrame
          show
          tone={showCompletion || feedback?.kind === 'success' ? 'success' : 'failure'}
          confetti={showCompletion && (completion?.correctRounds ?? state.correctRounds) > 0}
          focusOnShow={showCompletion}
          onBackdropClick={transientFeedback ? feedback?.onContinue : undefined}
          panelClassName={showCompanionInOverlay ? companionPanelClass : 'bg-white shadow-block'}
        >
          <div className={showCompanionInOverlay ? COMPANION_FEEDBACK_LAYOUT : undefined}>
          {showCompanionInOverlay ? companionSlot : showCompletion && completion ? (
            <div className="text-6xl" aria-hidden="true">{completion.praise.emoji}</div>
          ) : (
            <div className="text-5xl" aria-hidden="true">
              {feedback?.emoji ?? (feedback?.kind === 'success' ? '🌟' : '🤗')}
            </div>
          )}
          {showCompletion && completion ? (
            <div className="min-w-0">
            <p className="mt-2 text-3xl font-black text-text-main">{getUiCopy(locale, 'game.completionTitle')}</p>
            <p className="mt-2 text-xl font-bold text-text-muted">{completion.praise.text}</p>
            <p className="mt-4 text-2xl font-black text-text-main">
              {completion.correctRounds} / {completion.maxRounds}
            </p>
            <p className="mt-1 text-sm font-bold text-text-muted">{completion.totalTaps} {getUiCopy(locale, 'game.taps')}</p>
            <div data-testid="game-critical-controls" className="mt-5 flex flex-wrap justify-center gap-3">
              <Button tone="primary" size="child" onClick={completion.onPlayAgain}>
                {getUiCopy(locale, 'game.playAgain')}
              </Button>
              <Button tone="neutral" size="child" onClick={completion.onHome}>
                {getUiCopy(locale, 'game.home')}
              </Button>
            </div>
            </div>
          ) : feedback ? (
            <div className="min-w-0">
            <p className="mt-2 text-3xl font-black text-text-main">{feedback.title}</p>
            {feedback.detail && <p className="mt-2 text-lg font-bold text-text-muted">{feedback.detail}</p>}
            {feedback.onContinue && (
              <div data-testid="game-critical-controls" className="mt-5">
                <Button tone="primary" size="child" onClick={feedback.onContinue}>
                  {getUiCopy(locale, 'game.continue')}
                </Button>
              </div>
            )}
            </div>
          ) : null}
          </div>
        </OverlayFrame>
      )}

      {state.phase === 'recoverable-error' && (
        <OverlayFrame show tone="failure" panelClassName="bg-white shadow-block" focusOnShow>
          <div role="alert">
            <p className="text-2xl font-black text-text-main">
              {state.errorMessage || getUiCopy(locale, 'game.error.title')}
            </p>
            <p className="mt-2 font-bold text-text-muted">{getUiCopy(locale, 'game.error.detail')}</p>
            <div data-testid="game-critical-controls" className="mt-5 flex flex-wrap justify-center gap-3">
              {onRetryError && (
                <Button tone="primary" size="child" onClick={onRetryError}>
                  {getUiCopy(locale, 'game.retryError')}
                </Button>
              )}
              <Button tone="neutral" size="child" onClick={onBack}>
                {getUiCopy(locale, 'game.home')}
              </Button>
            </div>
          </div>
        </OverlayFrame>
      )}

    </AppScreen>
  );
}
