import { useCallback, useMemo, useRef, useState } from 'react';
import { cn } from '../shared/ui/utils';
import { AvatarPresenter } from './AvatarPresenter';
import {
  COMPANION_STAGE_PRIORITY,
  useCompanionMode,
  useCompanionStageFailed,
  useCompanionStageSlot,
} from './companionStage';
import { companionResources } from './companionResources';
import type { CelebrationEvent } from './companionCelebration';
import type { CompanionConfig } from './companionConfig';
import type { CompanionResource } from './companionResources';

interface LearningCompanionProps {
  event: CelebrationEvent | null;
  config: CompanionConfig | null;
  resource: CompanionResource;
  reducedMotion: boolean;
  stillUrl: string;
  keepAlive?: boolean;
  /** The shell may size this to fill its responsive reserved visual area. */
  className?: string;
}
export function LearningCompanion(props: LearningCompanionProps) {
  const companionMode = useCompanionMode();
  if (!props.event || !props.config || companionMode === 'off') return null;
  const reducedMotion = props.reducedMotion || companionMode === 'static';
  return (
    <ActiveCompanion
      key={props.config.modelUrl}
      {...props}
      reducedMotion={reducedMotion}
      event={props.event}
      config={props.config}
    />
  );
}

function ActiveCompanion({
  event,
  config,
  resource,
  reducedMotion,
  stillUrl,
  keepAlive = false,
  className,
}: LearningCompanionProps & {
  event: CelebrationEvent;
  config: CompanionConfig;
}) {
  const [modelReady, setModelReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const failureReported = useRef(false);
  const slotRef = useRef<HTMLDivElement>(null);
  const modelUrl = config.modelUrl;
  const onModelReady = useCallback(() => { setModelReady(true); }, []);
  const onError = useCallback(() => {
    if (failureReported.current) return;
    failureReported.current = true;
    setFailed(true);
    companionResources.fail(modelUrl);
  }, [modelUrl]);
  const stageFailed = useCompanionStageFailed();
  const canRender = !reducedMotion && !failed && !stageFailed
    && resource.status === 'ready' && resource.modelUrl === modelUrl;
  const activeAnimation = event.animationName ?? config.animationName;
  const playback = useMemo(
    () => ({
      mode: 'once' as const,
      eventKey: event.eventKey,
      startedAtMs: event.startedAtMs,
      idleAfterOnce: keepAlive ? 'idle_breathe' : undefined,
    }),
    [event.eventKey, event.startedAtMs, keepAlive],
  );

  const stage = useCompanionStageSlot({
    priority: COMPANION_STAGE_PRIORITY.overlay,
    containerRef: slotRef,
    canRender,
    modelUrl,
    animationName: activeAnimation,
    cameraDistance: 5.85,
    playback,
    onModelReady,
    onError,
  });

  const isSlotEligible = canRender && (!stage.hasProvider || stage.isOwner);
  if (!isSlotEligible && modelReady) {
    setModelReady(false);
  }

  const showStill = !canRender || stageFailed;
  const rendered = isSlotEligible && modelReady;

  return (
    <div
      className={cn('pointer-events-none relative h-[200px] w-44 shrink-0', className)}
      style={{ pointerEvents: 'none' }}
      aria-hidden="true"
      data-testid="learning-companion"
      data-celebration-key={event.eventKey}
      data-companion-animation={activeAnimation}
      data-companion-representation={rendered ? 'rendered3D' : 'still'}
      data-companion-resource-status={resource.status}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-[3%] left-1/2 h-[10%] w-[58%] -translate-x-1/2 rounded-full bg-slate-900/12 blur-[3px]"
      />
      {showStill && <img src={stillUrl} alt="" className="absolute inset-0 h-full w-full object-contain" />}
      {!stage.hasProvider && canRender && (
        <AvatarPresenter
          className="absolute inset-0 h-full w-full"
          modelUrl={modelUrl}
          animationName={activeAnimation}
          preserveHipsPosition
          cameraDistance={5.85}
          interactive={false}
          playback={playback}
          assetStatusOverride="available"
          onModelReady={onModelReady}
          onError={onError}
        />
      )}
      {stage.hasProvider && (
        <div ref={slotRef} className="absolute inset-0 h-full w-full" />
      )}
    </div>
  );
}
