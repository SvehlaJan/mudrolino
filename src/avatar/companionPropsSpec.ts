import { COMPANION_CLIP_NAMES, type CompanionClipName } from './companionCelebration';
import rawSpec from './companionPropsSpec.json';

export const BEAR_GENERATED_BONES = [
  'Head',
  'Hips',
  'LeftArm',
  'LeftFoot',
  'LeftForeArm',
  'LeftHand',
  'LeftLeg',
  'LeftShoulder',
  'LeftToeBase',
  'LeftUpLeg',
  'RightArm',
  'RightFoot',
  'RightForeArm',
  'RightHand',
  'RightLeg',
  'RightShoulder',
  'RightToeBase',
  'RightUpLeg',
  'Spine',
  'Spine01',
  'Spine02',
  'head_end',
  'headfront',
  'neck',
] as const;

export type BearGeneratedBone = (typeof BEAR_GENERATED_BONES)[number];

export const SUPPORTED_SOCKET_BONES = ['Head', 'RightHand', 'LeftHand'] as const;
export type SocketParentBone = (typeof SUPPORTED_SOCKET_BONES)[number];

export type Vec3 = readonly [number, number, number];

export type SocketName =
  | 'Socket_HeadCrown'
  | 'Socket_HeadHat'
  | 'Socket_HeadBulb'
  | 'Socket_HeadMask'
  | 'Socket_HeadFace'
  | 'Socket_RightSearch'
  | 'Socket_RightFlagGrip'
  | 'Socket_RightMaracaGrip'
  | 'Socket_LeftMaracaGrip';

export interface SocketSpec {
  parentBone: SocketParentBone;
  position: Vec3;
  rotationEulerXYZ: Vec3;
}

export type PropBehavior = 'standard' | 'think_bulb' | 'bow_hat';

export interface CompanionPropSpec {
  id: string;
  nodeName: string;
  childNodeNames?: readonly string[];
  socket: SocketName;
  clips: readonly CompanionClipName[];
  fadeIn: number;
  fadeOut: number;
  windowStart?: number;
  windowEnd?: number;
  behavior: PropBehavior;
}

export interface FacialNodeNames {
  eyelidLeft: string;
  eyelidRight: string;
  browLeft: string;
  browRight: string;
  mouthSmile: string;
  mouthO: string;
}

export interface FacialNodesSpec {
  socket: SocketName;
  nodes: FacialNodeNames;
  eyelidLeftOffset: Vec3;
  eyelidRightOffset: Vec3;
  eyelidScale: Vec3;
  eyelidOpenRotX: number;
  eyelidClosedRotX: number;
  eyelidLeftYawRad: number;
  eyelidRightYawRad: number;
  browLeftOffset: Vec3;
  browRightOffset: Vec3;
  browScale: Vec3;
  browArcRad: number;
  browBaseRotZ: number;
  browRestSlopeRad: number;
  browLeftYawRad: number;
  browRightYawRad: number;
  mouthPivotY: number;
}

export interface CompanionPropsSpec {
  schemaVersion: 1;
  sockets: Record<SocketName, SocketSpec>;
  props: readonly CompanionPropSpec[];
  facialNodes: FacialNodesSpec;
}

const SUPPORTED_SOCKET_BONE_SET = new Set<string>(SUPPORTED_SOCKET_BONES);
const GENERATED_BONE_SET = new Set<string>(BEAR_GENERATED_BONES);
const VALID_CLIP_SET = new Set<string>(COMPANION_CLIP_NAMES);
const VALID_BEHAVIOR_SET = new Set<string>(['standard', 'think_bulb', 'bow_hat']);
const REQUIRED_FACIAL_NODE_KEYS = [
  'eyelidLeft',
  'eyelidRight',
  'browLeft',
  'browRight',
  'mouthSmile',
  'mouthO',
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assertNonEmptyString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`Invalid companionPropsSpec: ${label} must be a non-empty string`);
  }
  return value;
}

function assertFiniteNumber(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`Invalid companionPropsSpec: ${label} must be a finite number`);
  }
  return value;
}

function assertVec3(value: unknown, label: string, positiveOnly = false): Vec3 {
  if (!Array.isArray(value) || value.length !== 3) {
    throw new Error(`Invalid companionPropsSpec: ${label} must be a 3-number tuple`);
  }
  const coords = value.map((item, idx) => assertFiniteNumber(item, `${label}[${idx}]`));
  if (positiveOnly && coords.some((n) => n <= 0)) {
    throw new Error(`Invalid companionPropsSpec: ${label} entries must be > 0`);
  }
  return [coords[0], coords[1], coords[2]];
}

function registerUniqueNodeName(seen: Set<string>, name: string, label: string): void {
  if (seen.has(name)) {
    throw new Error(`Invalid companionPropsSpec: duplicate nodeName "${name}" at ${label}`);
  }
  seen.add(name);
}

export function validateCompanionPropsSpec(spec: unknown): CompanionPropsSpec {
  if (!isRecord(spec)) {
    throw new Error('Invalid companionPropsSpec: root must be an object');
  }
  if (spec.schemaVersion !== 1) {
    throw new Error(`Invalid companionPropsSpec: unsupported schemaVersion ${String(spec.schemaVersion)}`);
  }

  if (!isRecord(spec.sockets)) {
    throw new Error('Invalid companionPropsSpec: sockets must be an object');
  }
  const socketEntries = Object.entries(spec.sockets);
  if (socketEntries.length === 0) {
    throw new Error('Invalid companionPropsSpec: sockets must not be empty');
  }

  const sockets: Record<string, SocketSpec> = {};
  for (const [socketName, rawSocket] of socketEntries) {
    assertNonEmptyString(socketName, 'socket name');
    if (!isRecord(rawSocket)) {
      throw new Error(`Invalid companionPropsSpec: socket "${socketName}" must be an object`);
    }
    const parentBone = assertNonEmptyString(rawSocket.parentBone, `sockets.${socketName}.parentBone`);
    if (!GENERATED_BONE_SET.has(parentBone) || !SUPPORTED_SOCKET_BONE_SET.has(parentBone)) {
      throw new Error(
        `Invalid companionPropsSpec: socket "${socketName}" has unsupported parentBone "${parentBone}"`,
      );
    }
    sockets[socketName] = {
      parentBone: parentBone as SocketParentBone,
      position: assertVec3(rawSocket.position, `sockets.${socketName}.position`),
      rotationEulerXYZ: assertVec3(rawSocket.rotationEulerXYZ, `sockets.${socketName}.rotationEulerXYZ`),
    };
  }

  if (!Array.isArray(spec.props) || spec.props.length === 0) {
    throw new Error('Invalid companionPropsSpec: props must be a non-empty array');
  }

  const seenPropIds = new Set<string>();
  const seenNodeNames = new Set<string>();
  const props: CompanionPropSpec[] = [];

  for (let i = 0; i < spec.props.length; i += 1) {
    const rawProp = spec.props[i];
    if (!isRecord(rawProp)) {
      throw new Error(`Invalid companionPropsSpec: props[${i}] must be an object`);
    }
    const id = assertNonEmptyString(rawProp.id, `props[${i}].id`);
    if (seenPropIds.has(id)) {
      throw new Error(`Invalid companionPropsSpec: duplicate prop id "${id}"`);
    }
    seenPropIds.add(id);

    const nodeName = assertNonEmptyString(rawProp.nodeName, `props[${i}].nodeName`);
    registerUniqueNodeName(seenNodeNames, nodeName, `props[${i}].nodeName`);

    let childNodeNames: string[] | undefined;
    if (rawProp.childNodeNames !== undefined) {
      if (!Array.isArray(rawProp.childNodeNames)) {
        throw new Error(`Invalid companionPropsSpec: props[${i}].childNodeNames must be an array`);
      }
      childNodeNames = rawProp.childNodeNames.map((entry, childIdx) => {
        const childName = assertNonEmptyString(entry, `props[${i}].childNodeNames[${childIdx}]`);
        registerUniqueNodeName(seenNodeNames, childName, `props[${i}].childNodeNames[${childIdx}]`);
        return childName;
      });
    }

    const socket = assertNonEmptyString(rawProp.socket, `props[${i}].socket`);
    if (!Object.prototype.hasOwnProperty.call(sockets, socket)) {
      throw new Error(`Invalid companionPropsSpec: prop "${id}" references unknown socket "${socket}"`);
    }

    if (!Array.isArray(rawProp.clips) || rawProp.clips.length === 0) {
      throw new Error(`Invalid companionPropsSpec: prop "${id}" must define at least one clip`);
    }
    const clips = rawProp.clips.map((entry, clipIdx) => {
      const clip = assertNonEmptyString(entry, `props[${i}].clips[${clipIdx}]`);
      if (!VALID_CLIP_SET.has(clip)) {
        throw new Error(`Invalid companionPropsSpec: prop "${id}" references unknown clip "${clip}"`);
      }
      return clip as CompanionClipName;
    });

    const fadeIn = assertFiniteNumber(rawProp.fadeIn, `props[${i}].fadeIn`);
    const fadeOut = assertFiniteNumber(rawProp.fadeOut, `props[${i}].fadeOut`);
    if (fadeIn < 0 || fadeIn > 1 || fadeOut < 0 || fadeOut > 1) {
      throw new Error(`Invalid companionPropsSpec: prop "${id}" fadeIn/fadeOut must be in [0, 1]`);
    }

    let windowStart: number | undefined;
    let windowEnd: number | undefined;
    if (rawProp.windowStart !== undefined || rawProp.windowEnd !== undefined) {
      windowStart = assertFiniteNumber(rawProp.windowStart, `props[${i}].windowStart`);
      windowEnd = assertFiniteNumber(rawProp.windowEnd, `props[${i}].windowEnd`);
      if (windowStart < 0 || windowEnd > 1 || windowStart >= windowEnd) {
        throw new Error(
          `Invalid companionPropsSpec: prop "${id}" window [${windowStart}, ${windowEnd}] must satisfy 0 <= windowStart < windowEnd <= 1`,
        );
      }
    }

    const behavior = assertNonEmptyString(rawProp.behavior, `props[${i}].behavior`);
    if (!VALID_BEHAVIOR_SET.has(behavior)) {
      throw new Error(`Invalid companionPropsSpec: prop "${id}" has unsupported behavior "${behavior}"`);
    }

    const validatedProp: CompanionPropSpec = {
      id,
      nodeName,
      socket: socket as SocketName,
      clips,
      fadeIn,
      fadeOut,
      behavior: behavior as PropBehavior,
    };
    if (childNodeNames !== undefined) validatedProp.childNodeNames = childNodeNames;
    if (windowStart !== undefined && windowEnd !== undefined) {
      validatedProp.windowStart = windowStart;
      validatedProp.windowEnd = windowEnd;
    }
    props.push(validatedProp);
  }

  if (!isRecord(spec.facialNodes)) {
    throw new Error('Invalid companionPropsSpec: facialNodes must be an object');
  }
  const rawFacial = spec.facialNodes;
  const facialSocket = assertNonEmptyString(rawFacial.socket, 'facialNodes.socket');
  if (!Object.prototype.hasOwnProperty.call(sockets, facialSocket)) {
    throw new Error(`Invalid companionPropsSpec: facialNodes references unknown socket "${facialSocket}"`);
  }

  if (!isRecord(rawFacial.nodes)) {
    throw new Error('Invalid companionPropsSpec: facialNodes.nodes must be an object');
  }
  const facialNodeMap: Record<string, string> = {};
  for (const key of REQUIRED_FACIAL_NODE_KEYS) {
    const nodeName = assertNonEmptyString(rawFacial.nodes[key], `facialNodes.nodes.${key}`);
    registerUniqueNodeName(seenNodeNames, nodeName, `facialNodes.nodes.${key}`);
    facialNodeMap[key] = nodeName;
  }

  const facialNodes: FacialNodesSpec = {
    socket: facialSocket as SocketName,
    nodes: facialNodeMap as unknown as FacialNodeNames,
    eyelidLeftOffset: assertVec3(rawFacial.eyelidLeftOffset, 'facialNodes.eyelidLeftOffset'),
    eyelidRightOffset: assertVec3(rawFacial.eyelidRightOffset, 'facialNodes.eyelidRightOffset'),
    eyelidScale: assertVec3(rawFacial.eyelidScale, 'facialNodes.eyelidScale', true),
    eyelidOpenRotX: assertFiniteNumber(rawFacial.eyelidOpenRotX, 'facialNodes.eyelidOpenRotX'),
    eyelidClosedRotX: assertFiniteNumber(rawFacial.eyelidClosedRotX, 'facialNodes.eyelidClosedRotX'),
    eyelidLeftYawRad: assertFiniteNumber(rawFacial.eyelidLeftYawRad, 'facialNodes.eyelidLeftYawRad'),
    eyelidRightYawRad: assertFiniteNumber(rawFacial.eyelidRightYawRad, 'facialNodes.eyelidRightYawRad'),
    browLeftOffset: assertVec3(rawFacial.browLeftOffset, 'facialNodes.browLeftOffset'),
    browRightOffset: assertVec3(rawFacial.browRightOffset, 'facialNodes.browRightOffset'),
    browScale: assertVec3(rawFacial.browScale, 'facialNodes.browScale', true),
    browArcRad: assertFiniteNumber(rawFacial.browArcRad, 'facialNodes.browArcRad'),
    browBaseRotZ: assertFiniteNumber(rawFacial.browBaseRotZ, 'facialNodes.browBaseRotZ'),
    browRestSlopeRad: assertFiniteNumber(rawFacial.browRestSlopeRad, 'facialNodes.browRestSlopeRad'),
    browLeftYawRad: assertFiniteNumber(rawFacial.browLeftYawRad, 'facialNodes.browLeftYawRad'),
    browRightYawRad: assertFiniteNumber(rawFacial.browRightYawRad, 'facialNodes.browRightYawRad'),
    mouthPivotY: assertFiniteNumber(rawFacial.mouthPivotY, 'facialNodes.mouthPivotY'),
  };

  return {
    schemaVersion: 1,
    sockets: sockets as Record<SocketName, SocketSpec>,
    props,
    facialNodes,
  };
}

export const COMPANION_PROPS_SPEC: CompanionPropsSpec = validateCompanionPropsSpec(rawSpec);
