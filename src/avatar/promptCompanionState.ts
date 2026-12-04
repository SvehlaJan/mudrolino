import type { GameState } from '../shared/game/gameState';
import type { CompanionClipName } from './companionCelebration';

export interface CompanionNudgeEvent {
  eventKey: string;
  animationName: CompanionClipName;
  startedAtMs: number;
}

export interface PromptCompanionObservation {
  phase: GameState['phase'];
  paused: boolean;
  gameId?: string;
  roundsPlayed: number;
  wrongAttempts: number;
  stepProgress?: number;
  feedback: GameState['feedback'];
  promptReplaying: boolean;
  idleNudge: CompanionNudgeEvent | null;
}

const NUMERACY_GAME_IDS = new Set(['NUMBERS', 'COUNTING_ITEMS', 'ADDITION']);
const LITERACY_EXPLAIN_GAME_IDS = new Set([
  'SYLLABLES',
  'WORDS',
  'ASSEMBLY',
  'COMPLETE_SYLLABLE',
  'COMPLETE_LETTER',
  'FIRST_LETTER',
]);
const SPATIAL_STEP_GAME_IDS = new Set(['MAZE', 'MIRROR', 'CODE_PATH']);
const SEQUENCE_SORT_GAME_IDS = new Set(['SEQUENCE', 'PATTERNS']);
const VISUAL_DETECT_GAME_IDS = new Set(['ODD_ONE_OUT', 'MATRICES', 'ROTATION', 'DETECTIVE']);

function selectRetryClip(wrongAttempts: number): CompanionClipName {
  if (wrongAttempts <= 1) return 'gentle_try_again';
  if (wrongAttempts === 2) return 'encourage';
  if (wrongAttempts === 3) return 'hint_spotlight';
  return wrongAttempts % 2 === 0 ? 'encourage' : 'shrug';
}

export function selectPromptListenClip(gameId: string | undefined, listenSeq: number): CompanionClipName {
  const odd = listenSeq % 2 === 1;
  if (gameId === 'COMPARE_QUANTITIES') {
    return odd ? 'compare_tilt' : 'listen';
  }
  if (gameId && NUMERACY_GAME_IDS.has(gameId)) {
    return odd ? 'count_one_two_three' : 'listen';
  }
  if (gameId && LITERACY_EXPLAIN_GAME_IDS.has(gameId)) {
    return odd ? 'talk_explain' : 'listen';
  }
  if (gameId && SPATIAL_STEP_GAME_IDS.has(gameId)) {
    return odd ? 'navigate_step' : 'listen';
  }
  if (gameId === 'RULE_SWITCH') {
    return odd ? 'rule_surprise' : 'listen';
  }
  if (gameId && SEQUENCE_SORT_GAME_IDS.has(gameId)) {
    return odd ? 'sort_sequence' : 'listen';
  }
  if (gameId && VISUAL_DETECT_GAME_IDS.has(gameId)) {
    return odd ? 'search' : 'think';
  }
  return 'listen';
}

export type PromptCompanionReason = 'idle' | 'listen' | 'retry' | 'nudge' | 'tap' | 'step';

export interface PromptCompanionState {
  activeClip: CompanionClipName;
  eventKey: string;
  reason: PromptCompanionReason;
  startedAtMs?: number;
  roundsPlayed: number;
  wrongAttempts: number;
  stepProgress: number;
  wasListening: boolean;
  pendingTapListen: boolean;
  lastNudgeKey: string | null;
  listenSeq: number;
  tapCount: number;
}

export type PromptCompanionAction =
  | { type: 'observe'; observation: PromptCompanionObservation; nowMs: number }
  | { type: 'tap'; nowMs: number; willReplay?: boolean; gameId?: string };

export function createPromptCompanionState(
  initial?: Partial<PromptCompanionObservation>,
): PromptCompanionState {
  const roundsPlayed = initial?.roundsPlayed ?? 0;
  const wrongAttempts = initial?.wrongAttempts ?? 0;
  const stepProgress = initial?.stepProgress ?? 0;
  const isReplaying = Boolean(initial?.promptReplaying);

  if (initial?.idleNudge) {
    return {
      activeClip: initial.idleNudge.animationName,
      eventKey: initial.idleNudge.eventKey,
      reason: 'nudge',
      startedAtMs: initial.idleNudge.startedAtMs,
      roundsPlayed,
      wrongAttempts,
      stepProgress,
      wasListening: isReplaying,
      pendingTapListen: false,
      lastNudgeKey: initial.idleNudge.eventKey,
      listenSeq: 0,
      tapCount: 0,
    };
  }

  if (wrongAttempts > 0 && initial?.feedback === null) {
    return {
      activeClip: selectRetryClip(wrongAttempts),
      eventKey: `retry:${roundsPlayed}:${wrongAttempts}`,
      reason: 'retry',
      roundsPlayed,
      wrongAttempts,
      stepProgress,
      wasListening: isReplaying,
      pendingTapListen: false,
      lastNudgeKey: null,
      listenSeq: 0,
      tapCount: 0,
    };
  }

  if (isReplaying) {
    return {
      activeClip: selectPromptListenClip(initial?.gameId, 1),
      eventKey: `listen:${roundsPlayed}:1`,
      reason: 'listen',
      roundsPlayed,
      wrongAttempts,
      stepProgress,
      wasListening: true,
      pendingTapListen: false,
      lastNudgeKey: null,
      listenSeq: 1,
      tapCount: 0,
    };
  }

  return {
    activeClip: 'idle_breathe',
    eventKey: `idle:${roundsPlayed}`,
    reason: 'idle',
    roundsPlayed,
    wrongAttempts,
    stepProgress,
    wasListening: false,
    pendingTapListen: false,
    lastNudgeKey: null,
    listenSeq: 0,
    tapCount: 0,
  };
}

export function promptCompanionReducer(
  state: PromptCompanionState,
  action: PromptCompanionAction,
): PromptCompanionState {
  if (action.type === 'tap') {
    const tapCount = state.tapCount + 1;
    const listenSeq = state.listenSeq + 1;
    return {
      ...state,
      activeClip: selectPromptListenClip(action.gameId, listenSeq),
      eventKey: `tap:${tapCount}`,
      reason: 'tap',
      startedAtMs: action.nowMs,
      pendingTapListen: Boolean(action.willReplay),
      listenSeq,
      tapCount,
    };
  }

  const obs = action.observation;
  const isReplaying = Boolean(obs.promptReplaying);
  const nudgeKey = obs.idleNudge?.eventKey ?? null;
  const nextStepProgress = obs.stepProgress ?? state.stepProgress;

  if (obs.roundsPlayed !== state.roundsPlayed) {
    const roundStepProgress = obs.stepProgress ?? 0;
    if (obs.idleNudge) {
      return {
        ...state,
        activeClip: obs.idleNudge.animationName,
        eventKey: obs.idleNudge.eventKey,
        reason: 'nudge',
        startedAtMs: obs.idleNudge.startedAtMs,
        roundsPlayed: obs.roundsPlayed,
        wrongAttempts: obs.wrongAttempts,
        stepProgress: roundStepProgress,
        wasListening: isReplaying,
        pendingTapListen: false,
        lastNudgeKey: nudgeKey,
      };
    }

    if (isReplaying) {
      const listenSeq = state.listenSeq + 1;
      return {
        ...state,
        activeClip: selectPromptListenClip(obs.gameId, listenSeq),
        eventKey: `listen:${obs.roundsPlayed}:${listenSeq}`,
        reason: 'listen',
        startedAtMs: action.nowMs,
        roundsPlayed: obs.roundsPlayed,
        wrongAttempts: obs.wrongAttempts,
        stepProgress: roundStepProgress,
        wasListening: true,
        pendingTapListen: false,
        lastNudgeKey: null,
        listenSeq,
      };
    }

    return {
      ...state,
      activeClip: 'idle_breathe',
      eventKey: `idle:${obs.roundsPlayed}`,
      reason: 'idle',
      startedAtMs: action.nowMs,
      roundsPlayed: obs.roundsPlayed,
      wrongAttempts: obs.wrongAttempts,
      stepProgress: roundStepProgress,
      wasListening: false,
      pendingTapListen: false,
      lastNudgeKey: null,
    };
  }

  if (obs.idleNudge && nudgeKey !== state.lastNudgeKey) {
    return {
      ...state,
      activeClip: obs.idleNudge.animationName,
      eventKey: obs.idleNudge.eventKey,
      reason: 'nudge',
      startedAtMs: obs.idleNudge.startedAtMs,
      wrongAttempts: obs.wrongAttempts,
      stepProgress: nextStepProgress,
      wasListening: isReplaying,
      pendingTapListen: false,
      lastNudgeKey: nudgeKey,
    };
  }

  if (obs.wrongAttempts > state.wrongAttempts && obs.feedback === null) {
    return {
      ...state,
      activeClip: selectRetryClip(obs.wrongAttempts),
      eventKey: `retry:${obs.roundsPlayed}:${obs.wrongAttempts}`,
      reason: 'retry',
      startedAtMs: action.nowMs,
      wrongAttempts: obs.wrongAttempts,
      stepProgress: nextStepProgress,
      wasListening: isReplaying,
      pendingTapListen: false,
      lastNudgeKey: nudgeKey,
    };
  }

  if (isReplaying && !state.wasListening) {
    if (state.pendingTapListen) {
      return {
        ...state,
        wrongAttempts: obs.wrongAttempts,
        stepProgress: nextStepProgress,
        wasListening: true,
        pendingTapListen: false,
        lastNudgeKey: nudgeKey,
      };
    }
    const listenSeq = state.listenSeq + 1;
    return {
      ...state,
      activeClip: selectPromptListenClip(obs.gameId, listenSeq),
      eventKey: `listen:${obs.roundsPlayed}:${listenSeq}`,
      reason: 'listen',
      startedAtMs: action.nowMs,
      wrongAttempts: obs.wrongAttempts,
      stepProgress: nextStepProgress,
      wasListening: true,
      pendingTapListen: false,
      lastNudgeKey: nudgeKey,
      listenSeq,
    };
  }

  if (
    obs.stepProgress !== undefined &&
    obs.stepProgress > state.stepProgress &&
    obs.feedback === null &&
    obs.phase === 'awaiting-answer'
  ) {
    return {
      ...state,
      activeClip: 'mini_nod',
      eventKey: `step:${obs.roundsPlayed}:${obs.stepProgress}`,
      reason: 'step',
      startedAtMs: action.nowMs,
      wrongAttempts: obs.wrongAttempts,
      stepProgress: obs.stepProgress,
      wasListening: isReplaying,
      pendingTapListen: false,
      lastNudgeKey: nudgeKey,
    };
  }

  if (
    obs.wrongAttempts === state.wrongAttempts &&
    nextStepProgress === state.stepProgress &&
    isReplaying === state.wasListening &&
    nudgeKey === state.lastNudgeKey
  ) {
    return state;
  }

  return {
    ...state,
    wrongAttempts: obs.wrongAttempts,
    stepProgress: nextStepProgress,
    wasListening: isReplaying,
    pendingTapListen: isReplaying ? state.pendingTapListen : false,
    lastNudgeKey: nudgeKey,
  };
}
