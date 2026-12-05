import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useAnimations, useGLTF } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import type { GLTF } from 'three-stdlib';
import { AnimationClip, type AnimationAction } from 'three';
import { Box3, Euler, Group, Object3D, Quaternion, Vector3 } from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  computeCalmIdleIntervalMs,
  resolveCompanionClipName,
  shouldPauseAvatarFrameloop,
} from './avatarFrameloop';
import {
  handoffToIdleAction,
  transitionAvatarAction,
} from './avatarPlayback';
import type { AvatarPlaybackOptions, AvatarExternalAsset } from './avatarTypes';
import { AvatarBodyShapeConfig, AvatarInspectionControls, AvatarGarmentFit, AvatarSceneData } from './avatarTypes';
import { hasSkinnedMesh, rebindGarmentToBaseSkeleton } from './skinnedGarment';
import { bindGarmentCorrectives } from './garmentCorrectives';
import { syncCompanionAccessories } from './companionAccessories';
import { resolveCompanionAnimationPacksForModelUrl, type CompanionConfig } from './companionConfig';
import {
  getCachedCompanionAnimationPack,
  getCachedCompanionPropsTemplate,
  loadCompanionAnimationPack,
  loadCompanionPropsTemplate,
} from './companionModelLoader';
import {
  decidePackArrivalTransition,
  mergeSanitizedAnimationClips,
  selectPackToFetch,
  selectPrewarmPacks,
} from './companionPackRegistry';
import bearPropsGlbUrl from './companions/bear-props.glb?url';

export interface AvatarModelProps {
  url: string;
  preparedModel?: GLTF;
  animationUrl?: string;
  animationName?: string | null;
  animationPacks?: CompanionConfig['animationPacks'];
  externalAssets?: AvatarExternalAsset[];
  bodyShape?: AvatarBodyShapeConfig;
  preserveHipsPosition?: boolean;
  inspection?: AvatarInspectionControls;
  playback?: AvatarPlaybackOptions;
  yawRef?: RefObject<number>;
  pitchRef?: RefObject<number>;
  interactive?: boolean;
  onError?: (error: unknown) => void;
  onAnimationsChange?: (names: string[]) => void;
  onModelReady?: () => void;
  onPlaybackComplete?: () => void;
  onSceneReady?: (scene: Object3D) => void;
  onSceneData?: (data: AvatarSceneData) => void;
}

const _curiosityEuler = new Euler();
const _curiosityQuat = new Quaternion();

const TARGET_MODEL_HEIGHT = 2.7;
const NO_EXTERNAL_ASSETS: AvatarExternalAsset[] = [];
const NO_EXTERNAL_GLTFS: GLTF[] = [];

function sanitizeAnimationClips(
  clips: AnimationClip[],
  hipsAnchor: Vector3,
  preserveHipsPosition = false,
) {
  return clips.map((clip) => {
    const sanitizedClip = clip.clone();

    sanitizedClip.tracks = sanitizedClip.tracks
      .filter((track) => {
        const suffix = track.name.split('.').pop();
        return suffix === 'quaternion' || track.name === 'Hips.position';
      })
      .map((track) => {
        if (track.name !== 'Hips.position' || preserveHipsPosition) return track;

        const sanitizedTrack = track.clone();

        for (let index = 0; index < sanitizedTrack.values.length; index += 3) {
          sanitizedTrack.values[index] = hipsAnchor.x;
          sanitizedTrack.values[index + 1] = hipsAnchor.y;
          sanitizedTrack.values[index + 2] = hipsAnchor.z;
        }

        return sanitizedTrack;
      });

    return sanitizedClip;
  });
}

function collectCachedPackClips(
  baseClips: readonly AnimationClip[],
  configuredPacks: CompanionConfig['animationPacks'] | undefined,
  hipsAnchor: Vector3,
  preserveHipsPosition: boolean | undefined,
): AnimationClip[] {
  if (!configuredPacks) return [];
  const extraClips: AnimationClip[] = [];
  let allClips: readonly AnimationClip[] = baseClips;

  for (const pack of Object.values(configuredPacks)) {
    if (!pack?.url) continue;
    const cached = getCachedCompanionAnimationPack(pack.url);
    if (!cached || cached.length === 0) continue;
    const { merged, addedClips } = mergeSanitizedAnimationClips(allClips, cached, (clips) =>
      sanitizeAnimationClips(clips, hipsAnchor, preserveHipsPosition),
    );
    if (addedClips.length > 0) {
      allClips = merged;
      extraClips.push(...addedClips);
    }
  }

  return extraClips;
}

function disableMeshFrustumCulling(scene: Object3D) {
  scene.traverse((object) => {
    if ('isMesh' in object || 'isSkinnedMesh' in object) {
      object.frustumCulled = false;
    }
  });
}

// Attach each shoe root to the foot bone on the same side of X=0.
// Shoe GLBs follow viewer-left naming (negative X = viewer's left = character's anatomical
// right), while bones use anatomical naming (LeftFoot = character's left = positive X).
// Matching by X position instead of object name keeps both conventions working correctly
// and preserves the anatomical side convention documented in the archived slot-fitting studies.
function attachShoeSceneToFootBones(baseScene: Object3D, garmentScene: Object3D) {
  baseScene.updateMatrixWorld(true);
  garmentScene.updateMatrixWorld(true);

  // Snapshot children before iteration — attach() removes each child from garmentScene mid-loop.
  const roots = [...garmentScene.children];
  const worldPos = new Vector3();

  for (const root of roots) {
    root.getWorldPosition(worldPos);
    // Positive X = character's anatomical left → LeftFoot
    // Negative X = character's anatomical right → RightFoot
    const boneName = worldPos.x >= 0 ? 'LeftToeBase' : 'RightToeBase';
    const footBone = baseScene.getObjectByName(boneName);
    footBone?.attach(root);
  }
}

function attachAccessoryToHeadBone(baseScene: Object3D, garmentScene: Object3D) {
  baseScene.updateMatrixWorld(true);
  garmentScene.updateMatrixWorld(true);

  const headBone = baseScene.getObjectByName('Head');
  if (!headBone) return;

  const roots = [...garmentScene.children];
  for (const root of roots) {
    headBone.attach(root);
  }
}

function getPreviewScale(bodyShape?: AvatarBodyShapeConfig) {
  const scale = bodyShape?.scale ?? 1;
  return Math.min(1.2, Math.max(0.8, scale));
}

const SNAPSHOT_BONES = ['Head', 'Hips', 'LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase'];

function r3(n: number) {
  return Math.round(n * 1000) / 1000;
}

function vec3(v: Vector3) {
  return { x: r3(v.x), y: r3(v.y), z: r3(v.z) };
}

function computeAvatarSceneData(
  scene: Object3D,
  externalAssets: AvatarExternalAsset[],
): AvatarSceneData {
  scene.updateMatrixWorld(true);
  const worldPos = new Vector3();

  const bones: AvatarSceneData['bones'] = {};
  for (const name of SNAPSHOT_BONES) {
    const bone = scene.getObjectByName(name);
    if (bone) {
      bone.getWorldPosition(worldPos);
      bones[name] = vec3(worldPos);
    }
  }

  const garments: AvatarSceneData['garments'] = {};

  for (const asset of externalAssets) {
    if (asset.slot === 'accessory') {
      const headBone = scene.getObjectByName('Head');
      if (!headBone) continue;
      headBone.getWorldPosition(worldPos);
      const boneWorld = vec3(worldPos);
      const bounds = new Box3();
      headBone.traverse((obj) => {
        if ('isMesh' in obj && obj.isMesh) bounds.expandByObject(obj);
      });
      if (bounds.isEmpty()) continue;
      const center = new Vector3();
      bounds.getCenter(center);
      garments['accessory'] = {
        targetBone: 'Head',
        boneWorld,
        meshCenter: vec3(center),
        meshBounds: { zMin: r3(bounds.min.z), zMax: r3(bounds.max.z) },
      } satisfies AvatarGarmentFit;
    } else if (asset.slot === 'shoes') {
      for (const [key, boneName] of [
        ['shoes_L', 'LeftToeBase'],
        ['shoes_R', 'RightToeBase'],
      ] as const) {
        const footBone = scene.getObjectByName(boneName);
        if (!footBone) continue;
        footBone.getWorldPosition(worldPos);
        const boneWorld = vec3(worldPos);
        const bounds = new Box3();
        footBone.traverse((obj) => {
          if ('isMesh' in obj && obj.isMesh) bounds.expandByObject(obj);
        });
        if (bounds.isEmpty()) continue;
        const center = new Vector3();
        bounds.getCenter(center);
        garments[key] = {
          targetBone: boneName,
          boneWorld,
          meshCenter: vec3(center),
          meshBounds: { zMin: r3(bounds.min.z), zMax: r3(bounds.max.z) },
        } satisfies AvatarGarmentFit;
      }
    }
  }

  return { bones, garments };
}

function isBearCompanionScene(scene: Object3D): boolean {
  return Boolean(scene.getObjectByName('Bear_fixed_outfit'));
}

export function AvatarModel(props: AvatarModelProps) {
  if (props.preparedModel) {
    return <PreparedAvatarModel {...props} preparedModel={props.preparedModel} />;
  }
  return <SuspendedAvatarModel {...props} />;
}

function PreparedAvatarModel(props: AvatarModelProps & { preparedModel: GLTF }) {
  const isBear = useMemo(
    () => isBearCompanionScene(props.preparedModel.scene),
    [props.preparedModel.scene],
  );
  const [loadedPropsTemplate, setLoadedPropsTemplate] = useState<Object3D | null>(() =>
    isBear ? getCachedCompanionPropsTemplate(bearPropsGlbUrl) : null,
  );
  const propsTemplate = isBear
    ? (loadedPropsTemplate ?? getCachedCompanionPropsTemplate(bearPropsGlbUrl))
    : null;

  useEffect(() => {
    if (!isBear || propsTemplate) return;
    let cancelled = false;
    void loadCompanionPropsTemplate(bearPropsGlbUrl).then((template) => {
      if (!cancelled && template) {
        setLoadedPropsTemplate(template);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isBear, propsTemplate]);

  return (
    <LoadedAvatarModel
      {...props}
      gltf={props.preparedModel}
      animationSource={props.preparedModel}
      externalGltfs={NO_EXTERNAL_GLTFS}
      propsTemplate={propsTemplate}
    />
  );
}

/** Gallery assets retain Drei's normal Suspense/cache behavior. */
function SuspendedAvatarModel(props: AvatarModelProps) {
  const gltf = useGLTF(props.url);
  const animationSource = useGLTF(props.animationUrl ?? props.url);
  const externalAssets = props.externalAssets ?? NO_EXTERNAL_ASSETS;
  const externalAssetUrls = useMemo(() => externalAssets.map(asset => asset.url), [externalAssets]);
  const externalGltfs = useGLTF(externalAssetUrls);
  const isBear = useMemo(() => isBearCompanionScene(gltf.scene), [gltf.scene]);
  if (isBear) {
    return (
      <BearSuspendedAvatarModel
        {...props}
        gltf={gltf}
        animationSource={animationSource}
        externalGltfs={externalGltfs}
      />
    );
  }
  return (
    <LoadedAvatarModel
      {...props}
      gltf={gltf}
      animationSource={animationSource}
      externalGltfs={externalGltfs}
      propsTemplate={null}
    />
  );
}

function BearSuspendedAvatarModel(
  props: AvatarModelProps & { gltf: GLTF; animationSource: GLTF; externalGltfs: GLTF[] },
) {
  const { onModelReady, ...rest } = props;
  const [propsState, setPropsState] = useState<{
    template: Object3D | null;
    settled: boolean;
  }>(() => {
    const cached = getCachedCompanionPropsTemplate(bearPropsGlbUrl);
    return {
      template: cached,
      settled: cached !== null,
    };
  });
  const propsSettledRef = useRef(propsState.settled);
  const pendingReadyRef = useRef(false);
  const onModelReadyRef = useRef(onModelReady);

  useLayoutEffect(() => {
    propsSettledRef.current = propsState.settled;
    onModelReadyRef.current = onModelReady;
  });

  useEffect(() => {
    let cancelled = false;
    void loadCompanionPropsTemplate(bearPropsGlbUrl).then((template) => {
      if (!cancelled) {
        setPropsState({ template, settled: true });
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLoadedModelReady = useCallback(() => {
    if (propsSettledRef.current) {
      pendingReadyRef.current = false;
      onModelReadyRef.current?.();
    } else {
      pendingReadyRef.current = true;
    }
  }, []);

  useLayoutEffect(() => {
    if (pendingReadyRef.current && propsState.settled) {
      pendingReadyRef.current = false;
      onModelReadyRef.current?.();
    }
  }, [propsState.settled]);

  return (
    <LoadedAvatarModel
      {...rest}
      onModelReady={handleLoadedModelReady}
      propsTemplate={propsState.template}
    />
  );
}

function LoadedAvatarModel({
  url,
  animationUrl,
  gltf,
  animationSource,
  externalGltfs,
  propsTemplate = null,
  animationName,
  animationPacks,
  externalAssets = NO_EXTERNAL_ASSETS,
  bodyShape,
  preserveHipsPosition,
  inspection,
  playback,
  yawRef,
  pitchRef,
  onError,
  onAnimationsChange,
  onModelReady,
  onPlaybackComplete,
  onSceneReady,
  onSceneData,
}: AvatarModelProps & {
  gltf: GLTF;
  animationSource: GLTF;
  externalGltfs: GLTF[];
  propsTemplate?: Object3D | null;
}) {
  const groupRef = useRef<Group>(null);
  const { scene, garmentScenes, hipsAnchor, rootScale, rootPosition } = useMemo(() => {
    const clonedScene = clone(gltf.scene);
    const hips = clonedScene.getObjectByName('Hips');
    clonedScene.updateMatrixWorld(true);
    disableMeshFrustumCulling(clonedScene);
    const bounds = new Box3().setFromObject(clonedScene);
    const size = new Vector3();
    const center = new Vector3();

    bounds.getSize(size);
    bounds.getCenter(center);

    const scale = (size.y > 0 ? TARGET_MODEL_HEIGHT / size.y : 1) * getPreviewScale(bodyShape);
    const position = new Vector3(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
    const clonedGarmentScenes = externalGltfs.map((externalGltf, index) => {
      const clonedGarmentScene = clone(externalGltf.scene);
      clonedGarmentScene.updateMatrixWorld(true);
      disableMeshFrustumCulling(clonedGarmentScene);

      const slot = externalAssets[index]?.slot;
      if (hasSkinnedMesh(clonedGarmentScene)) {
        rebindGarmentToBaseSkeleton(clonedGarmentScene, clonedScene);
      } else if (slot === 'shoes') {
        attachShoeSceneToFootBones(clonedScene, clonedGarmentScene);
      } else if (slot === 'accessory') {
        attachAccessoryToHeadBone(clonedScene, clonedGarmentScene);
      }

      return clonedGarmentScene;
    });

    return {
      scene: clonedScene,
      garmentScenes: clonedGarmentScenes,
      hipsAnchor: hips?.position.clone() ?? new Vector3(),
      rootScale: scale,
      rootPosition: position,
    };
  }, [bodyShape, externalAssets, externalGltfs, gltf.scene]);
  const effectiveAnimationPacks = useMemo(
    () =>
      animationPacks ??
      (!animationUrl || animationUrl === url
        ? resolveCompanionAnimationPacksForModelUrl(url)
        : undefined),
    [animationPacks, animationUrl, url],
  );
  const baseAnimationClips = useMemo(
    () => sanitizeAnimationClips(animationSource.animations, hipsAnchor, preserveHipsPosition),
    [animationSource.animations, hipsAnchor, preserveHipsPosition],
  );
  const { actions: baseActions, names: baseNames, mixer } = useAnimations(baseAnimationClips, groupRef);
  const [extraClipsState, setExtraClipsState] = useState<{
    base: AnimationClip[];
    packs: CompanionConfig['animationPacks'] | undefined;
    hipsAnchor: Vector3;
    preserveHipsPosition: boolean | undefined;
    clips: AnimationClip[];
  }>(() => ({
    base: baseAnimationClips,
    packs: effectiveAnimationPacks,
    hipsAnchor,
    preserveHipsPosition,
    clips: collectCachedPackClips(
      baseAnimationClips,
      effectiveAnimationPacks,
      hipsAnchor,
      preserveHipsPosition,
    ),
  }));
  const activeExtraClips = useMemo(
    () =>
      extraClipsState.base === baseAnimationClips &&
      extraClipsState.packs === effectiveAnimationPacks &&
      extraClipsState.hipsAnchor === hipsAnchor &&
      extraClipsState.preserveHipsPosition === preserveHipsPosition
        ? extraClipsState.clips
        : collectCachedPackClips(
            baseAnimationClips,
            effectiveAnimationPacks,
            hipsAnchor,
            preserveHipsPosition,
          ),
    [baseAnimationClips, effectiveAnimationPacks, extraClipsState, hipsAnchor, preserveHipsPosition],
  );
  const animationClips = useMemo(
    () => (activeExtraClips.length === 0 ? baseAnimationClips : [...baseAnimationClips, ...activeExtraClips]),
    [activeExtraClips, baseAnimationClips],
  );
  const names = useMemo(() => animationClips.map((clip) => clip.name), [animationClips]);
  const extraClipsByName = useMemo(
    () => new Map(activeExtraClips.map((clip) => [clip.name, clip])),
    [activeExtraClips],
  );
  const extraActionsRef = useRef<Record<string, AnimationAction>>({});
  const attemptedPackUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    attemptedPackUrlsRef.current.clear();
  }, [baseAnimationClips, effectiveAnimationPacks]);

  useEffect(() => {
    const currentRoot = groupRef.current;
    const actionsMap = extraActionsRef.current;
    return () => {
      for (const [name, action] of Object.entries(actionsMap)) {
        action.stop();
        const clip = action.getClip();
        if (currentRoot) {
          mixer.uncacheAction(clip, currentRoot);
        }
        mixer.uncacheClip(clip);
        delete actionsMap[name];
      }
    };
  }, [baseAnimationClips, mixer]);

  const resolveAction = useCallback(
    (clipName: string): AnimationAction | null => {
      const baseAction = baseActions[clipName];
      if (baseAction) return baseAction;
      const extraClip = extraClipsByName.get(clipName);
      if (!extraClip) return null;
      const existing = extraActionsRef.current[clipName];
      if (existing && existing.getClip() === extraClip) {
        return existing;
      }
      const root = groupRef.current;
      if (!root) return null;
      const action = mixer.clipAction(extraClip, root);
      extraActionsRef.current[clipName] = action;
      return action;
    },
    [baseActions, extraClipsByName, mixer],
  );

  const garmentCorrectives = useMemo(() => bindGarmentCorrectives([scene, ...garmentScenes]), [scene, garmentScenes]);
  const setFrameloop = useThree((s) => s.setFrameloop);
  const invalidate = useThree((s) => s.invalidate);
  const advance = useThree((s) => s.advance);
  const getThreeState = useThree((s) => s.get);
  const inspectionAction = useRef<AnimationAction | null>(null);
  const activeActionRef = useRef<AnimationAction | null>(null);
  const idleHandoffActiveRef = useRef(false);
  const documentHiddenRef = useRef(typeof document !== 'undefined' ? document.hidden : false);
  const settledFramesRef = useRef(0);
  const completionNotifiedRef = useRef(false);
  const onPlaybackCompleteRef = useRef(onPlaybackComplete);
  const onModelReadyRef = useRef(onModelReady);
  const onSceneReadyRef = useRef(onSceneReady);
  const onSceneDataRef = useRef(onSceneData);
  const onErrorRef = useRef(onError);
  const headBone = useMemo(() => scene.getObjectByName('Head') ?? null, [scene]);
  const clipsWithHeadTrack = useMemo(
    () =>
      new Set(
        animationClips
          .filter((clip) => clip.tracks.some((track) => track.name.startsWith('Head.quaternion')))
          .map((clip) => clip.name),
      ),
    [animationClips],
  );
  const propsTemplateRef = useRef<Object3D | null>(propsTemplate);
  const animationNameRef = useRef(animationName);
  const playbackModeRef = useRef(playback?.mode);
  const inspectionRef = useRef(inspection);
  const accessoryOptions = useMemo(
    () => ({ alwaysShowBrows: names.includes('idle_breathe') || names.includes('walk') }),
    [names],
  );
  useLayoutEffect(() => {
    propsTemplateRef.current = propsTemplate;
    animationNameRef.current = animationName;
    playbackModeRef.current = playback?.mode;
    inspectionRef.current = inspection;
    onPlaybackCompleteRef.current = onPlaybackComplete;
    onModelReadyRef.current = onModelReady;
    onSceneReadyRef.current = onSceneReady;
    onSceneDataRef.current = onSceneData;
    onErrorRef.current = onError;
  });
  const isInspection = Boolean(inspection);
  const inspectionTimeScale = inspection?.timeScale ?? 1;
  const playbackMode = playback?.mode;
  const playbackEventKey = playback?.eventKey;
  const playbackStartedAtMs = playback?.startedAtMs;
  const playbackIdleAfterOnce = playback?.idleAfterOnce;
  const playbackTimeScale = playback?.timeScale;
  const idleTimerRef = useRef<number | null>(null);
  const unmountedRef = useRef(false);

  const clearIdleTimer = useCallback(() => {
    if (idleTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
  }, []);

  const scheduleCalmIdleFrame = useCallback(
    (frameStartMs: number) => {
      if (
        typeof window === 'undefined' ||
        unmountedRef.current ||
        documentHiddenRef.current ||
        !idleHandoffActiveRef.current
      ) {
        return;
      }
      clearIdleTimer();
      // Yield 0ms so gl.render() finishes in this tick before timing frame cost.
      idleTimerRef.current = window.setTimeout(() => {
        idleTimerRef.current = null;
        if (
          unmountedRef.current ||
          documentHiddenRef.current ||
          !idleHandoffActiveRef.current
        ) {
          return;
        }
        const delayMs = computeCalmIdleIntervalMs(performance.now() - frameStartMs);
        idleTimerRef.current = window.setTimeout(() => {
          idleTimerRef.current = null;
          if (
            unmountedRef.current ||
            documentHiddenRef.current ||
            !idleHandoffActiveRef.current
          ) {
            return;
          }
          invalidate();
        }, delayMs);
      }, 0);
    },
    [clearIdleTimer, invalidate],
  );

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      clearIdleTimer();
      activeActionRef.current?.stop();
      activeActionRef.current = null;
    };
  }, [clearIdleTimer]);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const handleVisibilityChange = () => {
      const hidden = document.hidden;
      documentHiddenRef.current = hidden;
      if (isInspection) return;
      if (hidden) {
        clearIdleTimer();
        setFrameloop('never');
      } else if (idleHandoffActiveRef.current) {
        setFrameloop('demand');
        invalidate();
      } else if (
        playbackMode !== 'still' &&
        (playbackMode !== 'once' || Boolean(playbackIdleAfterOnce) || !completionNotifiedRef.current)
      ) {
        setFrameloop('always');
        invalidate();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [clearIdleTimer, invalidate, isInspection, playbackIdleAfterOnce, playbackMode, setFrameloop]);

  useFrame(() => {
    const frameStartMs = performance.now();
    if (groupRef.current) {
      groupRef.current.rotation.order = 'YXZ';
      groupRef.current.rotation.y = yawRef?.current ?? 0;
      groupRef.current.rotation.x = pitchRef?.current ?? 0;
    }

    const action = inspectionAction.current;
    if (inspection && action) {
      action.setEffectiveTimeScale(inspectionTimeScale);
      action.paused = inspection.paused;
      if (inspection.paused && inspection.progress !== undefined) {
        action.time = Math.max(0, Math.min(1, inspection.progress)) * Math.max(0, action.getClip().duration - 1e-6);
        action.getMixer().update(0);
      }
    }
    if (action) {
      const clipName = action.getClip().name;
      const dur = Math.max(1e-6, action.getClip().duration);
      const finishedOnce =
        playbackMode === 'once' &&
        !idleHandoffActiveRef.current &&
        (action.paused || action.time >= dur - 1e-6);
      const norm = ((action.time % dur) + dur) % dur / dur;
      const elapsed = finishedOnce ? 0 : action.getMixer().time;
      syncCompanionAccessories(
        scene,
        finishedOnce && !accessoryOptions.alwaysShowBrows ? null : clipName,
        norm,
        elapsed,
        { ...accessoryOptions, propsTemplate: propsTemplateRef.current },
      );

      if (
        !isInspection &&
        playbackMode !== 'still' &&
        !documentHiddenRef.current &&
        !action.paused &&
        headBone &&
        clipsWithHeadTrack.has(clipName) &&
        (clipName === 'idle' || clipName === 'idle_breathe')
      ) {
        const yaw = 0.034 * Math.sin(elapsed * 0.62);
        const pitch = 0.022 * Math.sin(elapsed * 0.43 + 0.7);
        _curiosityEuler.set(pitch, yaw, 0, 'YXZ');
        _curiosityQuat.setFromEuler(_curiosityEuler);
        headBone.quaternion.multiply(_curiosityQuat);
      }

      if (!isInspection && (finishedOnce || playbackMode === 'still')) {
        if (finishedOnce && !completionNotifiedRef.current) {
          completionNotifiedRef.current = true;
          onPlaybackCompleteRef.current?.();
        }
        const idleTarget = playbackIdleAfterOnce
          ? resolveCompanionClipName(playbackIdleAfterOnce, names)
          : undefined;
        const idleAction = idleTarget ? resolveAction(idleTarget) : null;
        if (finishedOnce && idleAction) {
          idleHandoffActiveRef.current = true;
          handoffToIdleAction(action, idleAction);
          inspectionAction.current = idleAction;
          activeActionRef.current = idleAction;
          if (documentHiddenRef.current) {
            clearIdleTimer();
            setFrameloop('never');
          } else {
            setFrameloop('demand');
            scheduleCalmIdleFrame(frameStartMs);
          }
        } else {
          action.paused = true;
          const shouldPause = shouldPauseAvatarFrameloop({
            mode: playbackMode,
            isInspection,
            actionPaused: action.paused,
            actionTime: action.time,
            duration: dur,
            settledFramesRendered: settledFramesRef.current,
            documentHidden: documentHiddenRef.current,
            hasIdleAfterOnce: Boolean(idleTarget),
          });
          settledFramesRef.current += 1;
          if (shouldPause) {
            setFrameloop('never');
          }
        }
      } else if (!isInspection && documentHiddenRef.current) {
        clearIdleTimer();
        setFrameloop('never');
      } else if (!isInspection && idleHandoffActiveRef.current) {
        scheduleCalmIdleFrame(frameStartMs);
      }
    } else {
      syncCompanionAccessories(scene, animationName, 0.5, 0, {
        ...accessoryOptions,
        propsTemplate: propsTemplateRef.current,
      });
      if (!isInspection && (playbackMode === 'still' || playbackMode === 'once')) {
        if (playbackMode === 'once' && !completionNotifiedRef.current) {
          completionNotifiedRef.current = true;
          onPlaybackCompleteRef.current?.();
        }
        const shouldPause = shouldPauseAvatarFrameloop({
          mode: playbackMode,
          isInspection,
          actionPaused: true,
          actionTime: 0,
          duration: 0,
          settledFramesRendered: settledFramesRef.current,
          documentHidden: documentHiddenRef.current,
          hasIdleAfterOnce: false,
        });
        settledFramesRef.current += 1;
        if (shouldPause) {
          setFrameloop('never');
        }
      }
    }
    try {
      garmentCorrectives.update();
    } catch (error) {
      if (!onErrorRef.current) throw error;
      onErrorRef.current(error);
    }
  });

  const mergePackClips = useCallback(
    (rawPackClips: AnimationClip[]) => {
      if (rawPackClips.length === 0) return;
      setExtraClipsState((prev) => {
        const prevMatches =
          prev.base === baseAnimationClips &&
          prev.packs === effectiveAnimationPacks &&
          prev.hipsAnchor === hipsAnchor &&
          prev.preserveHipsPosition === preserveHipsPosition;
        const currentExtra = prevMatches
          ? prev.clips
          : collectCachedPackClips(
              baseAnimationClips,
              effectiveAnimationPacks,
              hipsAnchor,
              preserveHipsPosition,
            );
        const currentAll =
          currentExtra.length === 0 ? baseAnimationClips : [...baseAnimationClips, ...currentExtra];
        const { addedClips } = mergeSanitizedAnimationClips(currentAll, rawPackClips, (clips) =>
          sanitizeAnimationClips(clips, hipsAnchor, preserveHipsPosition),
        );
        if (addedClips.length === 0) {
          return prevMatches
            ? prev
            : {
                base: baseAnimationClips,
                packs: effectiveAnimationPacks,
                hipsAnchor,
                preserveHipsPosition,
                clips: currentExtra,
              };
        }
        return {
          base: baseAnimationClips,
          packs: effectiveAnimationPacks,
          hipsAnchor,
          preserveHipsPosition,
          clips: [...currentExtra, ...addedClips],
        };
      });
    },
    [baseAnimationClips, effectiveAnimationPacks, hipsAnchor, preserveHipsPosition],
  );

  const ensurePackMerged = useCallback(
    (packUrl: string, isCancelled: () => boolean) => {
      if (attemptedPackUrlsRef.current.has(packUrl)) return;
      const cached = getCachedCompanionAnimationPack(packUrl);
      if (cached !== undefined && cached.length === 0) {
        attemptedPackUrlsRef.current.add(packUrl);
        return;
      }
      void loadCompanionAnimationPack(packUrl).then((rawClips) => {
        if (isCancelled()) return;
        attemptedPackUrlsRef.current.add(packUrl);
        if (rawClips.length > 0) {
          mergePackClips(rawClips);
        }
      });
    },
    [mergePackClips],
  );

  const requestedPack = useMemo(
    () => selectPackToFetch(animationName, names, effectiveAnimationPacks),
    [animationName, effectiveAnimationPacks, names],
  );

  useEffect(() => {
    if (!requestedPack) return;
    let cancelled = false;
    ensurePackMerged(requestedPack.url, () => cancelled);
    return () => {
      cancelled = true;
    };
  }, [ensurePackMerged, requestedPack]);

  const prewarmPacks = useMemo(
    () => selectPrewarmPacks(baseNames, effectiveAnimationPacks),
    [baseNames, effectiveAnimationPacks],
  );

  useEffect(() => {
    if (prewarmPacks.length === 0) return;
    let cancelled = false;
    const startPrewarm = () => {
      if (cancelled) return;
      for (const { url: packUrl } of prewarmPacks) {
        ensurePackMerged(packUrl, () => cancelled);
      }
    };
    const timer =
      typeof window !== 'undefined' ? window.setTimeout(startPrewarm, 0) : null;
    if (timer === null) {
      startPrewarm();
    }
    return () => {
      cancelled = true;
      if (timer !== null && typeof window !== 'undefined') {
        window.clearTimeout(timer);
      }
    };
  }, [ensurePackMerged, prewarmPacks]);

  useEffect(() => {
    onAnimationsChange?.(names);
  }, [names, onAnimationsChange]);

  const lastPlaybackRequestRef = useRef<{
    baseAnimationClips: AnimationClip[];
    animationName: string | null | undefined;
    isInspection: boolean;
    inspectionTimeScale: number;
    playbackIdleAfterOnce: string | undefined;
    playbackMode: AvatarPlaybackOptions['mode'] | undefined;
    playbackEventKey: string | undefined;
    playbackStartedAtMs: number | undefined;
    playbackTimeScale: number | undefined;
    scene: Object3D;
    garmentCorrectives: ReturnType<typeof bindGarmentCorrectives>;
  } | null>(null);

  const syncPoseAccessoriesAndCorrectives = useCallback(
    (action: AnimationAction | null) => {
      if (action) {
        const dur = Math.max(1e-6, action.getClip().duration);
        const finishedOnce =
          !idleHandoffActiveRef.current &&
          playbackMode === 'once' &&
          (action.paused || action.time >= dur - 1e-6);
        const norm = ((action.time % dur) + dur) % dur / dur;
        syncCompanionAccessories(
          scene,
          finishedOnce && !accessoryOptions.alwaysShowBrows ? null : action.getClip().name,
          norm,
          finishedOnce ? 0 : action.getMixer().time,
          { ...accessoryOptions, propsTemplate: propsTemplateRef.current },
        );
      } else {
        syncCompanionAccessories(scene, animationName, 0.5, 0, {
          ...accessoryOptions,
          propsTemplate: propsTemplateRef.current,
        });
      }
      try {
        garmentCorrectives.update();
      } catch (error) {
        if (!onErrorRef.current) throw error;
        onErrorRef.current(error);
      }
      groupRef.current?.updateMatrixWorld(true);
    },
    [accessoryOptions, animationName, garmentCorrectives, playbackMode, scene],
  );

  useLayoutEffect(() => {
    const prevReq = lastPlaybackRequestRef.current;
    const isSamePlaybackRequest =
      prevReq !== null &&
      prevReq.baseAnimationClips === baseAnimationClips &&
      prevReq.animationName === animationName &&
      prevReq.isInspection === isInspection &&
      prevReq.inspectionTimeScale === inspectionTimeScale &&
      prevReq.playbackIdleAfterOnce === playbackIdleAfterOnce &&
      prevReq.playbackMode === playbackMode &&
      prevReq.playbackEventKey === playbackEventKey &&
      prevReq.playbackStartedAtMs === playbackStartedAtMs &&
      prevReq.playbackTimeScale === playbackTimeScale &&
      prevReq.scene === scene &&
      prevReq.garmentCorrectives === garmentCorrectives;

    lastPlaybackRequestRef.current = {
      baseAnimationClips,
      animationName,
      isInspection,
      inspectionTimeScale,
      playbackIdleAfterOnce,
      playbackMode,
      playbackEventKey,
      playbackStartedAtMs,
      playbackTimeScale,
      scene,
      garmentCorrectives,
    };

    if (isSamePlaybackRequest) {
      const prevAction = activeActionRef.current;
      const prevDur = prevAction ? Math.max(1e-6, prevAction.getClip().duration) : 0;
      const activeActionFinishedOnce =
        prevAction !== null &&
        (prevAction.paused || prevAction.time >= prevDur - 1e-6);

      const decision = decidePackArrivalTransition({
        requestedClip: animationName,
        availableNames: names,
        activeClipName: prevAction?.getClip().name ?? null,
        isInspection,
        playbackMode,
        idleHandoffActive: idleHandoffActiveRef.current,
        completionNotified: completionNotifiedRef.current,
        activeActionFinishedOnce,
      });

      if (decision.kind !== 'crossfade' || !decision.targetClipName) {
        return;
      }

      const nextAction = resolveAction(decision.targetClipName);
      if (!nextAction) return;

      settledFramesRef.current = 0;
      inspectionAction.current = nextAction;
      activeActionRef.current = nextAction;

      const instant = isInspection || playbackMode === 'still';
      const targetOptions: AvatarPlaybackOptions = playbackMode
        ? { mode: playbackMode }
        : { mode: 'loop' };
      const timeScale = isInspection ? inspectionTimeScale : (playbackTimeScale ?? 1);
      transitionAvatarAction(
        prevAction,
        nextAction,
        targetOptions,
        0,
        timeScale,
        instant,
        0.18,
      );

      const currentInspection = inspectionRef.current;
      if (isInspection && currentInspection?.paused) {
        if (currentInspection.progress !== undefined) {
          nextAction.time =
            Math.max(0, Math.min(1, currentInspection.progress)) *
            Math.max(0, nextAction.getClip().duration - 1e-6);
        }
        nextAction.paused = true;
        nextAction.getMixer().update(0);
      }

      syncPoseAccessoriesAndCorrectives(nextAction);

      if (!documentHiddenRef.current) {
        if (!isInspection && playbackMode !== 'still') {
          setFrameloop('always');
          invalidate();
        } else if (getThreeState().frameloop === 'never') {
          advance(performance.now());
        } else {
          invalidate();
        }
      }
      return;
    }

    settledFramesRef.current = 0;
    completionNotifiedRef.current = false;

    const activeName = resolveCompanionClipName(animationName, names);
    const action = activeName ? resolveAction(activeName) : null;
    const prevAction = activeActionRef.current;
    const continuingHandoff =
      !isInspection &&
      idleHandoffActiveRef.current &&
      prevAction !== null &&
      action === prevAction;
    const enteringCalmIdle =
      !isInspection &&
      !continuingHandoff &&
      activeName === 'idle_breathe' &&
      playbackMode === 'once' &&
      Boolean(playbackIdleAfterOnce);

    if (!continuingHandoff) {
      clearIdleTimer();
    }
    const useCalmIdle = continuingHandoff || enteringCalmIdle;
    idleHandoffActiveRef.current = useCalmIdle;
    if (!isInspection) {
      if (documentHiddenRef.current) {
        clearIdleTimer();
        setFrameloop('never');
      } else {
        setFrameloop(useCalmIdle ? 'demand' : 'always');
        invalidate();
      }
    }

    if (!activeName) return;

    inspectionAction.current = action;
    activeActionRef.current = action;

    if (!continuingHandoff) {
      const instant = isInspection || playbackMode === 'still';
      const elapsedSeconds =
        enteringCalmIdle || playbackStartedAtMs === undefined
          ? 0
          : (performance.now() - playbackStartedAtMs) / 1000;
      const targetOptions: AvatarPlaybackOptions = enteringCalmIdle
        ? { mode: 'loop' }
        : playbackMode
          ? { mode: playbackMode }
          : { mode: 'loop' };
      transitionAvatarAction(
        prevAction,
        action,
        targetOptions,
        playbackMode && !enteringCalmIdle ? elapsedSeconds : 0,
        isInspection ? inspectionTimeScale : (playbackTimeScale ?? 1),
        instant,
      );
    }

    syncPoseAccessoriesAndCorrectives(action);
  }, [
    advance,
    animationName,
    baseAnimationClips,
    clearIdleTimer,
    garmentCorrectives,
    getThreeState,
    names,
    isInspection,
    inspectionTimeScale,
    playbackIdleAfterOnce,
    playbackMode,
    playbackEventKey,
    playbackStartedAtMs,
    playbackTimeScale,
    resolveAction,
    scene,
    invalidate,
    setFrameloop,
    syncPoseAccessoriesAndCorrectives,
  ]);

  useLayoutEffect(() => {
    propsTemplateRef.current = propsTemplate;
    if (!propsTemplate) return;
    const action = inspectionAction.current;
    const syncOptions = { ...accessoryOptions, propsTemplate };
    if (action) {
      const dur = Math.max(1e-6, action.getClip().duration);
      const finishedOnce =
        !idleHandoffActiveRef.current &&
        playbackModeRef.current === 'once' &&
        (action.paused || action.time >= dur - 1e-6);
      const norm = ((action.time % dur) + dur) % dur / dur;
      syncCompanionAccessories(
        scene,
        finishedOnce && !accessoryOptions.alwaysShowBrows ? null : action.getClip().name,
        norm,
        finishedOnce ? 0 : action.getMixer().time,
        syncOptions,
      );
    } else {
      syncCompanionAccessories(scene, animationNameRef.current, 0.5, 0, syncOptions);
    }
    groupRef.current?.updateMatrixWorld(true);
    if (!documentHiddenRef.current) {
      if (getThreeState().frameloop === 'never') {
        advance(performance.now());
      } else {
        invalidate();
      }
    }
  }, [accessoryOptions, advance, getThreeState, invalidate, propsTemplate, scene]);

  useLayoutEffect(() => {
    groupRef.current?.updateMatrixWorld(true);
    onModelReadyRef.current?.();
    onSceneReadyRef.current?.(scene);
    if (onSceneDataRef.current) {
      onSceneDataRef.current(computeAvatarSceneData(scene, externalAssets));
    }
  }, [externalAssets, garmentScenes, scene]);

  return (
    <group ref={groupRef} position={rootPosition} rotation={[0, 0, 0]} scale={rootScale}>
      <primitive object={scene} />
      {garmentScenes.map((garmentScene, index) => (
        <primitive
          key={`${externalAssets[index]?.id ?? externalAssets[index]?.url ?? 'garment'}-${index}`}
          object={garmentScene}
        />
      ))}
    </group>
  );
}
