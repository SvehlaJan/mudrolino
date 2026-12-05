import { Group, Mesh, Object3D } from 'three';
import {
  COMPANION_PROPS_SPEC,
  type CompanionPropSpec,
  type SocketName,
  type SocketParentBone,
  type SocketSpec,
} from './companionPropsSpec';

const FACIAL_SPEC = COMPANION_PROPS_SPEC.facialNodes;
const BOW_HAT_SOCKET = COMPANION_PROPS_SPEC.sockets.Socket_HeadHat;
const BLINK_PERIOD_SECONDS = 3.4;
const BLINK_START_SECONDS = 1.68;
const BLINK_DURATION_SECONDS = 0.15;

const EXPRESSIVE_BLINK_CLIPS = new Set([
  'wave',
  'encourage',
  'shrug',
  'think',
  'listen',
  'gentle_try_again',
  'talk_explain',
  'hint_spotlight',
  'compare_tilt',
  'sort_sequence',
  'warm_hug',
]);

export interface BrowPose {
  liftY: number;
  leftTiltRad: number;
  rightTiltRad: number;
}

export type MouthShape = 'smile' | 'o';

export interface MouthPose {
  open: number;
  wide: number;
  jawOpen: number;
  shape: MouthShape;
}

export interface BowHatPose {
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number;
}

export interface CompanionAccessorySyncOptions {
  alwaysShowBrows?: boolean;
  propsTemplate?: Object3D | null;
}

export interface FistPose {
  left: number;
  right: number;
}

const NEUTRAL_BROW_POSE: BrowPose = { liftY: 0, leftTiltRad: 0, rightTiltRad: 0 };

const BROW_POSE_BY_CLIP: Record<string, BrowPose> = {
  celebrate: { liftY: 1.5, leftTiltRad: 0.09, rightTiltRad: -0.09 },
  jump: { liftY: 1.5, leftTiltRad: 0.09, rightTiltRad: -0.09 },
  finale: { liftY: 1.5, leftTiltRad: 0.09, rightTiltRad: -0.09 },
  perfect_crown: { liftY: 1.6, leftTiltRad: 0.10, rightTiltRad: -0.10 },
  happy_spin: { liftY: 1.5, leftTiltRad: 0.09, rightTiltRad: -0.09 },
  high_five: { liftY: 1.45, leftTiltRad: 0.08, rightTiltRad: -0.08 },
  tickle_giggle: { liftY: 1.55, leftTiltRad: 0.11, rightTiltRad: -0.11 },
  peekaboo: { liftY: 1.4, leftTiltRad: 0.08, rightTiltRad: -0.08 },
  clap: { liftY: 1.1, leftTiltRad: 0.06, rightTiltRad: -0.06 },
  wave: { liftY: 1.1, leftTiltRad: 0.06, rightTiltRad: -0.06 },
  wiggle: { liftY: 1.1, leftTiltRad: 0.06, rightTiltRad: -0.06 },
  bow: { liftY: 1.0, leftTiltRad: 0.06, rightTiltRad: -0.06 },
  march: { liftY: 1.0, leftTiltRad: 0.06, rightTiltRad: -0.06 },
  walk: { liftY: 0.65, leftTiltRad: 0.04, rightTiltRad: -0.04 },
  stretch: { liftY: 1.0, leftTiltRad: 0.05, rightTiltRad: -0.05 },
  warm_hug: { liftY: 0.9, leftTiltRad: -0.06, rightTiltRad: 0.06 },
  encourage: { liftY: 0.85, leftTiltRad: -0.10, rightTiltRad: 0.10 },
  gentle_try_again: { liftY: 0.75, leftTiltRad: -0.09, rightTiltRad: 0.09 },
  shrug: { liftY: 0.85, leftTiltRad: -0.10, rightTiltRad: 0.10 },
  think: { liftY: 1.0, leftTiltRad: -0.04, rightTiltRad: 0.10 },
  search: { liftY: 1.0, leftTiltRad: -0.04, rightTiltRad: 0.10 },
  listen: { liftY: 1.0, leftTiltRad: -0.04, rightTiltRad: 0.10 },
  hint_spotlight: { liftY: 1.15, leftTiltRad: -0.03, rightTiltRad: 0.11 },
  compare_tilt: { liftY: 0.95, leftTiltRad: -0.06, rightTiltRad: 0.10 },
  navigate_step: { liftY: 0.9, leftTiltRad: 0.04, rightTiltRad: -0.04 },
  rule_surprise: { liftY: 1.75, leftTiltRad: 0.12, rightTiltRad: -0.12 },
  sort_sequence: { liftY: 0.9, leftTiltRad: 0.04, rightTiltRad: -0.04 },
  mini_nod: { liftY: 0.65, leftTiltRad: 0.05, rightTiltRad: -0.05 },
  point_down: { liftY: 0.85, leftTiltRad: -0.02, rightTiltRad: 0.09 },
  talk_explain: { liftY: 0.95, leftTiltRad: 0.05, rightTiltRad: -0.05 },
  count_one_two_three: { liftY: 1.15, leftTiltRad: 0.06, rightTiltRad: -0.06 },
  sleepy_yawn: { liftY: -0.35, leftTiltRad: -0.08, rightTiltRad: 0.08 },
};

const LIVING_IDLE_BROW_POSE_BY_CLIP: Record<string, BrowPose> = {
  idle: { liftY: 0.35, leftTiltRad: 0.03, rightTiltRad: -0.03 },
  idle_breathe: { liftY: 0.3, leftTiltRad: 0.02, rightTiltRad: -0.02 },
};

interface MorphTargetBinding {
  influences: number[];
  index: number;
}

interface MountedPropEntry {
  spec: CompanionPropSpec;
  socketSpec: SocketSpec;
  clipSet: Set<string>;
  node: Object3D;
  children: Object3D[];
}

interface MountedProps {
  entries: MountedPropEntry[];
  leftEyelid: Object3D | null;
  rightEyelid: Object3D | null;
  leftBrow: Object3D | null;
  rightBrow: Object3D | null;
  mouthSmile: Object3D | null;
  mouthO: Object3D | null;
}

interface SceneAccessoryState {
  sockets: Record<SocketName, Group>;
  jawMorph: MorphTargetBinding | null;
  fistLeftMorph: MorphTargetBinding | null;
  fistRightMorph: MorphTargetBinding | null;
  mounted: MountedProps | null;
}

const sceneAccessoryCache = new WeakMap<Object3D, SceneAccessoryState>();

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function computePropScale(progress: number, fadeIn = 0.14, fadeOut = 0.14): number {
  if (!Number.isFinite(progress) || progress <= 0 || progress >= 1) return 0;
  if (fadeIn > 0 && progress < fadeIn) {
    return Math.sin(0.5 * Math.PI * (progress / fadeIn));
  }
  if (fadeOut > 0 && progress > 1 - fadeOut) {
    return Math.sin(0.5 * Math.PI * ((1 - progress) / fadeOut));
  }
  return 1;
}

export function computeBowHatPose(normalizedProgress: number): BowHatPose {
  const p = clamp01(normalizedProgress);
  const scale = computePropScale(p, 0.1, 0.1);
  return {
    position: [
      BOW_HAT_SOCKET.position[0],
      BOW_HAT_SOCKET.position[1],
      BOW_HAT_SOCKET.position[2],
    ],
    rotation: [
      BOW_HAT_SOCKET.rotationEulerXYZ[0],
      BOW_HAT_SOCKET.rotationEulerXYZ[1],
      BOW_HAT_SOCKET.rotationEulerXYZ[2],
    ],
    scale,
  };
}

export function computeMouthPose(
  activeClipName: string | null | undefined,
  normalizedProgress: number,
): MouthPose {
  if (!activeClipName) return { open: 0, wide: 1, jawOpen: 0, shape: 'smile' };
  const p = clamp01(normalizedProgress);
  if (p <= 0.08 || p >= 0.92) return { open: 0, wide: 1, jawOpen: 0, shape: 'smile' };

  const env = computePropScale(p, 0.14, 0.14);
  switch (activeClipName) {
    case 'sleepy_yawn': {
      if (p < 0.2 || p > 0.82) return { open: 0, wide: 1, jawOpen: 0, shape: 'smile' };
      const u = (p - 0.2) / 0.62;
      const yawn = clamp01(Math.sin(Math.PI * u) ** 1.15);
      return { open: yawn, wide: 0.78, jawOpen: clamp01(0.95 * yawn), shape: 'o' };
    }
    case 'celebrate':
    case 'finale':
    case 'jump':
    case 'perfect_crown':
    case 'happy_spin':
    case 'high_five':
      return { open: 0.78 * env, wide: 1.12, jawOpen: 0.50 * env, shape: 'smile' };
    case 'wiggle':
    case 'warm_hug':
      return { open: 0.54 * env, wide: 1.08, jawOpen: 0.35 * env, shape: 'smile' };
    case 'tickle_giggle': {
      const giggle = 0.42 + 0.52 * Math.abs(Math.sin(p * Math.PI * 3.0));
      return {
        open: clamp01(giggle * env),
        wide: 1.16,
        jawOpen: clamp01(giggle * 0.62 * env),
        shape: 'smile',
      };
    }
    case 'rule_surprise':
      return { open: 0.92 * env, wide: 0.94, jawOpen: 0.95 * env, shape: 'o' };
    case 'talk_explain':
    case 'count_one_two_three':
    case 'encourage':
    case 'compare_tilt':
    case 'sort_sequence': {
      const talk = 0.22 + 0.42 * (0.5 - 0.5 * Math.cos(p * Math.PI * 4.0));
      return {
        open: clamp01(talk * env),
        wide: 0.96,
        jawOpen: clamp01(talk * 0.42 * env),
        shape: 'smile',
      };
    }
    default:
      return { open: 0, wide: 1, jawOpen: 0, shape: 'smile' };
  }
}

export function computeBlinkAmount(
  activeClipName: string | null | undefined,
  normalizedProgress: number,
  elapsedSeconds: number,
): number {
  if (!activeClipName || activeClipName === 'flex') return 0;
  let drowsyYawn = 0;
  if (activeClipName === 'sleepy_yawn' && normalizedProgress >= 0.18 && normalizedProgress <= 0.80) {
    const u = (normalizedProgress - 0.18) / 0.62;
    drowsyYawn = 0.78 * Math.sin(Math.PI * u) ** 1.3;
    if (!Number.isFinite(elapsedSeconds) || elapsedSeconds <= 0.05) {
      return clamp01(drowsyYawn);
    }
  }
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds <= 0.05) return 0;
  if (activeClipName === 'peekaboo' && normalizedProgress >= 0.22 && normalizedProgress <= 0.78) {
    return 0;
  }

  let periodicBlink = 0;
  const cycleIndex = Math.floor(Math.max(0, elapsedSeconds) / BLINK_PERIOD_SECONDS);
  const organicJitter = cycleIndex < 2 ? 0 : Math.sin(cycleIndex * 1.9) * 0.35;
  const blinkStart = BLINK_START_SECONDS + organicJitter;
  const cycleTime = ((elapsedSeconds % BLINK_PERIOD_SECONDS) + BLINK_PERIOD_SECONDS) % BLINK_PERIOD_SECONDS;
  if (cycleTime >= blinkStart && cycleTime <= blinkStart + BLINK_DURATION_SECONDS) {
    const u = (cycleTime - blinkStart) / BLINK_DURATION_SECONDS;
    periodicBlink = Math.sin(Math.PI * u);
  } else if (
    cycleIndex >= 2 &&
    cycleIndex % 5 === 3 &&
    cycleTime >= blinkStart + 0.26 &&
    cycleTime <= blinkStart + 0.26 + BLINK_DURATION_SECONDS
  ) {
    const u = (cycleTime - (blinkStart + 0.26)) / BLINK_DURATION_SECONDS;
    periodicBlink = 0.88 * Math.sin(Math.PI * u);
  }

  let midClipBlink = 0;
  if (
    EXPRESSIVE_BLINK_CLIPS.has(activeClipName) &&
    normalizedProgress >= 0.46 &&
    normalizedProgress <= 0.56
  ) {
    const u = (normalizedProgress - 0.46) / 0.10;
    midClipBlink = Math.sin(Math.PI * u);
  }

  return clamp01(Math.max(periodicBlink, midClipBlink, drowsyYawn));
}

export function computeBrowPose(
  activeClipName: string | null | undefined,
  normalizedProgressOrOptions: number | CompanionAccessorySyncOptions = 0.5,
  maybeOptions?: CompanionAccessorySyncOptions,
): BrowPose {
  const normalizedProgress = typeof normalizedProgressOrOptions === 'number' ? normalizedProgressOrOptions : 0.5;
  const options =
    typeof normalizedProgressOrOptions === 'object' ? normalizedProgressOrOptions : maybeOptions;

  if (!activeClipName || activeClipName === 'flex') {
    return NEUTRAL_BROW_POSE;
  }
  if (options?.alwaysShowBrows) {
    const livingPose = LIVING_IDLE_BROW_POSE_BY_CLIP[activeClipName];
    if (livingPose) return livingPose;
  }
  const base = BROW_POSE_BY_CLIP[activeClipName];
  if (!base) return NEUTRAL_BROW_POSE;
  if (typeof normalizedProgressOrOptions !== 'number') return base;

  const env = computePropScale(normalizedProgress, 0.12, 0.12);
  return {
    liftY: base.liftY * env,
    leftTiltRad: base.leftTiltRad * env,
    rightTiltRad: base.rightTiltRad * env,
  };
}

export function computeFistPose(
  activeClipName: string | undefined | null,
  normalizedProgress = 0.5,
): FistPose {
  if (!activeClipName) return { left: 0, right: 0 };
  const grip = computePropScale(normalizedProgress);
  if (grip <= 0) return { left: 0, right: 0 };
  if (activeClipName === 'march') return { left: 0, right: grip };
  if (activeClipName === 'wiggle') return { left: grip, right: grip };
  return { left: 0, right: 0 };
}

function findNamedMorphTarget(
  scene: Object3D,
  bearMesh: Object3D,
  targetName: string,
): MorphTargetBinding | null {
  const readMorph = (obj: Object3D): MorphTargetBinding | null => {
    const candidate = obj as Mesh;
    const index = candidate.morphTargetDictionary?.[targetName];
    if (
      typeof index === 'number' &&
      Array.isArray(candidate.morphTargetInfluences) &&
      index >= 0 &&
      index < candidate.morphTargetInfluences.length
    ) {
      return { influences: candidate.morphTargetInfluences, index };
    }
    return null;
  };

  const direct = readMorph(bearMesh);
  if (direct) return direct;

  let found: MorphTargetBinding | null = null;
  scene.traverse((obj) => {
    if (found) return;
    if ('isSkinnedMesh' in obj || 'isMesh' in obj) {
      found = readMorph(obj);
    }
  });
  return found;
}

function prepareClonedNode(source: Object3D): Object3D {
  const cloned = source.clone(true);
  cloned.visible = false;
  cloned.traverse((obj) => {
    if ('isMesh' in obj) obj.frustumCulled = false;
  });
  return cloned;
}

function ensureSceneState(scene: Object3D): SceneAccessoryState | null {
  const cached = sceneAccessoryCache.get(scene);
  if (cached) return cached;

  const bearMesh = scene.getObjectByName('Bear_fixed_outfit');
  const head = scene.getObjectByName('Head');
  const rightHand = scene.getObjectByName('RightHand');
  const leftHand = scene.getObjectByName('LeftHand');
  if (!bearMesh || !head || !rightHand || !leftHand) return null;

  const jawMorph = findNamedMorphTarget(scene, bearMesh, 'jaw_open');
  const fistLeftMorph = findNamedMorphTarget(scene, bearMesh, 'fist_left');
  const fistRightMorph = findNamedMorphTarget(scene, bearMesh, 'fist_right');

  const bones: Record<SocketParentBone, Object3D> = {
    Head: head,
    RightHand: rightHand,
    LeftHand: leftHand,
  };

  const sockets = {} as Record<SocketName, Group>;
  for (const [socketName, spec] of Object.entries(COMPANION_PROPS_SPEC.sockets) as [
    SocketName,
    SocketSpec,
  ][]) {
    const socket = new Group();
    socket.name = socketName;
    socket.position.set(spec.position[0], spec.position[1], spec.position[2]);
    socket.rotation.order = 'XYZ';
    socket.rotation.set(
      spec.rotationEulerXYZ[0],
      spec.rotationEulerXYZ[1],
      spec.rotationEulerXYZ[2],
    );
    bones[spec.parentBone].add(socket);
    sockets[socketName] = socket;
  }

  const state: SceneAccessoryState = {
    sockets,
    jawMorph,
    fistLeftMorph,
    fistRightMorph,
    mounted: null,
  };
  sceneAccessoryCache.set(scene, state);
  return state;
}

function mountPropsFromTemplate(state: SceneAccessoryState, propsTemplate: Object3D): MountedProps {
  const entries: MountedPropEntry[] = [];
  for (const propSpec of COMPANION_PROPS_SPEC.props) {
    const source = propsTemplate.getObjectByName(propSpec.nodeName);
    if (!source) continue;
    const node = prepareClonedNode(source);
    node.position.set(0, 0, 0);
    node.rotation.order = 'XYZ';
    node.rotation.set(0, 0, 0);
    node.scale.set(1, 1, 1);
    state.sockets[propSpec.socket].add(node);

    const children: Object3D[] = [];
    for (const childName of propSpec.childNodeNames ?? []) {
      const child = node.getObjectByName(childName);
      if (child) children.push(child);
    }

    entries.push({
      spec: propSpec,
      socketSpec: COMPANION_PROPS_SPEC.sockets[propSpec.socket],
      clipSet: new Set(propSpec.clips),
      node,
      children,
    });
  }

  const faceSocket = state.sockets[FACIAL_SPEC.socket];
  const cloneFacial = (name: string): Object3D | null => {
    const source = propsTemplate.getObjectByName(name);
    if (!source) return null;
    const cloned = prepareClonedNode(source);
    faceSocket.add(cloned);
    return cloned;
  };

  const leftEyelid = cloneFacial(FACIAL_SPEC.nodes.eyelidLeft);
  if (leftEyelid) {
    leftEyelid.position.set(...FACIAL_SPEC.eyelidLeftOffset);
    leftEyelid.scale.set(...FACIAL_SPEC.eyelidScale);
    leftEyelid.rotation.order = 'YXZ';
    leftEyelid.rotation.set(FACIAL_SPEC.eyelidOpenRotX, FACIAL_SPEC.eyelidLeftYawRad, 0);
  }

  const rightEyelid = cloneFacial(FACIAL_SPEC.nodes.eyelidRight);
  if (rightEyelid) {
    rightEyelid.position.set(...FACIAL_SPEC.eyelidRightOffset);
    rightEyelid.scale.set(...FACIAL_SPEC.eyelidScale);
    rightEyelid.rotation.order = 'YXZ';
    rightEyelid.rotation.set(FACIAL_SPEC.eyelidOpenRotX, FACIAL_SPEC.eyelidRightYawRad, 0);
  }

  const leftBrow = cloneFacial(FACIAL_SPEC.nodes.browLeft);
  if (leftBrow) {
    leftBrow.position.set(...FACIAL_SPEC.browLeftOffset);
    leftBrow.scale.set(...FACIAL_SPEC.browScale);
    leftBrow.rotation.order = 'XYZ';
    leftBrow.rotation.set(
      0,
      FACIAL_SPEC.browLeftYawRad,
      FACIAL_SPEC.browBaseRotZ - FACIAL_SPEC.browRestSlopeRad,
    );
  }

  const rightBrow = cloneFacial(FACIAL_SPEC.nodes.browRight);
  if (rightBrow) {
    rightBrow.position.set(...FACIAL_SPEC.browRightOffset);
    rightBrow.scale.set(...FACIAL_SPEC.browScale);
    rightBrow.rotation.order = 'XYZ';
    rightBrow.rotation.set(
      0,
      FACIAL_SPEC.browRightYawRad,
      FACIAL_SPEC.browBaseRotZ + FACIAL_SPEC.browRestSlopeRad,
    );
  }

  const mouthSmile = cloneFacial(FACIAL_SPEC.nodes.mouthSmile);
  mouthSmile?.position.set(0, FACIAL_SPEC.mouthPivotY, 0);

  const mouthO = cloneFacial(FACIAL_SPEC.nodes.mouthO);
  mouthO?.position.set(0, FACIAL_SPEC.mouthPivotY, 0);

  return {
    entries,
    leftEyelid,
    rightEyelid,
    leftBrow,
    rightBrow,
    mouthSmile,
    mouthO,
  };
}

export function syncCompanionAccessories(
  scene: Object3D,
  activeClipName: string | undefined | null,
  normalizedProgress = 0.5,
  elapsedSeconds = 0,
  options?: CompanionAccessorySyncOptions,
) {
  const state = ensureSceneState(scene);
  if (!state) return;

  if (!state.mounted && options?.propsTemplate) {
    state.mounted = mountPropsFromTemplate(state, options.propsTemplate);
  }

  const fistPose = computeFistPose(activeClipName, normalizedProgress);
  if (state.fistLeftMorph) {
    state.fistLeftMorph.influences[state.fistLeftMorph.index] = fistPose.left;
  }
  if (state.fistRightMorph) {
    state.fistRightMorph.influences[state.fistRightMorph.index] = fistPose.right;
  }

  const mouthPose = computeMouthPose(activeClipName, normalizedProgress);
  if (state.jawMorph) {
    state.jawMorph.influences[state.jawMorph.index] = mouthPose.jawOpen;
  }

  const mounted = state.mounted;
  if (!mounted) return;

  for (const entry of mounted.entries) {
    const active = Boolean(activeClipName && entry.clipSet.has(activeClipName));
    if (entry.spec.behavior === 'think_bulb') {
      const w0 = entry.spec.windowStart ?? 0.48;
      const w1 = entry.spec.windowEnd ?? 0.94;
      const bulbScale =
        active && normalizedProgress >= w0 && normalizedProgress <= w1
          ? computePropScale(
              (normalizedProgress - w0) / (w1 - w0),
              entry.spec.fadeIn,
              entry.spec.fadeOut,
            )
          : 0;
      const showBulb = bulbScale > 0.01;
      entry.node.visible = showBulb;
      if (showBulb) {
        const s = Math.max(0.01, bulbScale);
        const bob = Math.sin(normalizedProgress * Math.PI * 2 + elapsedSeconds * 3.5) * 1.2;
        const pulse = 1 + 0.16 * Math.sin(normalizedProgress * Math.PI * 4 + elapsedSeconds * 5);
        entry.node.position.set(0, bob, 0);
        entry.node.scale.set(s, s, s);
        for (const child of entry.children) {
          child.scale.set(pulse, pulse, 1);
        }
      }
      continue;
    }

    if (entry.spec.behavior === 'bow_hat') {
      const hatPose = active ? computeBowHatPose(normalizedProgress) : null;
      const showHat = Boolean(hatPose && hatPose.scale > 0.01);
      entry.node.visible = showHat;
      if (showHat && hatPose) {
        const s = Math.max(0.01, hatPose.scale);
        const [rpX, rpY, rpZ] = entry.socketSpec.position;
        const [rrX, rrY, rrZ] = entry.socketSpec.rotationEulerXYZ;
        entry.node.position.set(
          hatPose.position[0] - rpX,
          hatPose.position[1] - rpY,
          hatPose.position[2] - rpZ,
        );
        entry.node.rotation.set(
          hatPose.rotation[0] - rrX,
          hatPose.rotation[1] - rrY,
          hatPose.rotation[2] - rrZ,
        );
        entry.node.scale.set(s, s, s);
      }
      continue;
    }

    const propScale = active
      ? computePropScale(normalizedProgress, entry.spec.fadeIn, entry.spec.fadeOut)
      : 0;
    const show = propScale > 0.01;
    entry.node.visible = show;
    if (show) {
      const s = Math.max(0.01, propScale);
      entry.node.scale.set(s, s, s);
    }
  }

  const hideEyelids =
    !activeClipName ||
    activeClipName === 'flex' ||
    (activeClipName === 'peekaboo' && normalizedProgress >= 0.22 && normalizedProgress <= 0.78);
  const blink = hideEyelids
    ? 0
    : computeBlinkAmount(activeClipName, normalizedProgress, elapsedSeconds);
  const eyelidsVisible = !hideEyelids && blink > 0.02;
  const eyelidRotX =
    FACIAL_SPEC.eyelidOpenRotX +
    (FACIAL_SPEC.eyelidClosedRotX - FACIAL_SPEC.eyelidOpenRotX) * blink;

  if (mounted.leftEyelid) {
    mounted.leftEyelid.visible = eyelidsVisible;
    mounted.leftEyelid.rotation.set(eyelidRotX, FACIAL_SPEC.eyelidLeftYawRad, 0);
  }
  if (mounted.rightEyelid) {
    mounted.rightEyelid.visible = eyelidsVisible;
    mounted.rightEyelid.rotation.set(eyelidRotX, FACIAL_SPEC.eyelidRightYawRad, 0);
  }

  const alwaysShowBrows = Boolean(options?.alwaysShowBrows);
  const browPose = computeBrowPose(activeClipName, normalizedProgress, options);
  const browsVisible =
    Boolean(activeClipName) &&
    activeClipName !== 'flex' &&
    (alwaysShowBrows ||
      (normalizedProgress > 0 &&
        (Math.abs(browPose.liftY) > 1e-4 ||
          Math.abs(browPose.leftTiltRad) > 1e-4 ||
          Math.abs(browPose.rightTiltRad) > 1e-4)));

  if (mounted.leftBrow) {
    mounted.leftBrow.visible = browsVisible;
    if (browsVisible) {
      mounted.leftBrow.position.set(
        FACIAL_SPEC.browLeftOffset[0],
        FACIAL_SPEC.browLeftOffset[1] + browPose.liftY,
        FACIAL_SPEC.browLeftOffset[2],
      );
      mounted.leftBrow.rotation.set(
        0,
        FACIAL_SPEC.browLeftYawRad,
        FACIAL_SPEC.browBaseRotZ - FACIAL_SPEC.browRestSlopeRad + browPose.leftTiltRad,
      );
    }
  }
  if (mounted.rightBrow) {
    mounted.rightBrow.visible = browsVisible;
    if (browsVisible) {
      mounted.rightBrow.position.set(
        FACIAL_SPEC.browRightOffset[0],
        FACIAL_SPEC.browRightOffset[1] + browPose.liftY,
        FACIAL_SPEC.browRightOffset[2],
      );
      mounted.rightBrow.rotation.set(
        0,
        FACIAL_SPEC.browRightYawRad,
        FACIAL_SPEC.browBaseRotZ + FACIAL_SPEC.browRestSlopeRad + browPose.rightTiltRad,
      );
    }
  }

  const mouthVisible = mouthPose.open > 0.04;
  const useO = mouthPose.shape === 'o';
  if (mounted.mouthSmile) mounted.mouthSmile.visible = mouthVisible && !useO;
  if (mounted.mouthO) mounted.mouthO.visible = mouthVisible && useO;
  if (mouthVisible) {
    const activeMouth = useO ? mounted.mouthO : mounted.mouthSmile;
    if (activeMouth) {
      const jawDropY = mouthPose.jawOpen * (useO ? 1.15 : 2.2);
      const jawRecessZ = useO ? 0 : state.jawMorph ? -mouthPose.jawOpen * 0.45 : 0;
      activeMouth.position.set(0, FACIAL_SPEC.mouthPivotY - jawDropY, jawRecessZ);
      activeMouth.scale.set(mouthPose.wide, mouthPose.open, 1);
    }
  } else {
    mounted.mouthSmile?.position.set(0, FACIAL_SPEC.mouthPivotY, 0);
    mounted.mouthO?.position.set(0, FACIAL_SPEC.mouthPivotY, 0);
  }
}
