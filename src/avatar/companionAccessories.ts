import {
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  OctahedronGeometry,
  Object3D,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';

const ACCESSORY_GROUP_NAME = '__bear_companion_accessory__';
const BLINK_PERIOD_SECONDS = 3.4;
const BLINK_START_SECONDS = 1.68;
const BLINK_DURATION_SECONDS = 0.15;
const EYELID_OPEN_ROT_X = -1.55;
const EYELID_CLOSED_ROT_X = 0.92;
const EYELID_LEFT_YAW_RAD = 0.30;
const EYELID_RIGHT_YAW_RAD = -0.28;
const BROW_ARC_RAD = Math.PI * 0.68;
const BROW_BASE_ROT_Z = (Math.PI - BROW_ARC_RAD) * 0.5;
const BROW_REST_SLOPE_RAD = 0.14;
const BROW_LEFT_YAW_RAD = 0.42;
const BROW_RIGHT_YAW_RAD = -0.38;
const BROW_LEFT_OFFSET: [number, number, number] = [17.3, 41.2, 36.2];
const BROW_RIGHT_OFFSET: [number, number, number] = [-17.3, 40.4, 37.65];

// Measured Head-local cm face Z(y, x) on Bear_fixed_outfit:
// y rows: 28.0, 30.5, 33.0, 35.5, 38.0, 40.5, 43.0, 45.5, 48.0
// x cols: -32..32 step 4 (17 columns)
const FACE_Y_MIN = 28.0;
const FACE_Y_STEP = 2.5;
const FACE_X_MIN = -32.0;
const FACE_X_STEP = 4.0;
const FACE_Z_GRID: readonly (readonly number[])[] = [
  [35.75, 37.35, 38.56, 39.39, 46.14, 51.87, 55.18, 59.56, 60.39, 60.00, 58.26, 53.68, 49.05, 39.68, 38.49, 37.24, 34.98],
  [33.69, 35.30, 36.13, 36.21, 37.37, 49.62, 53.30, 59.22, 59.95, 59.73, 57.88, 51.65, 45.35, 36.49, 36.07, 35.33, 33.38],
  [32.29, 33.89, 34.99, 36.69, 38.27, 39.02, 49.56, 51.74, 56.38, 55.97, 50.92, 46.91, 36.78, 35.07, 33.75, 33.19, 31.72],
  [31.47, 33.24, 34.60, 36.72, 38.20, 38.90, 40.77, 41.78, 47.23, 46.42, 40.45, 38.34, 37.16, 35.68, 33.07, 31.72, 30.05],
  [30.61, 32.59, 34.21, 35.25, 37.15, 39.06, 40.68, 41.62, 41.90, 41.44, 40.28, 38.34, 36.67, 34.99, 32.90, 31.04, 28.64],
  [29.12, 31.91, 33.75, 35.19, 36.72, 39.08, 40.56, 41.41, 41.63, 41.20, 40.07, 38.28, 34.22, 33.33, 32.29, 30.31, 27.28],
  [28.12, 30.92, 33.31, 35.49, 36.95, 39.02, 40.39, 41.16, 41.35, 40.97, 39.90, 38.01, 35.77, 33.66, 31.54, 29.11, 25.91],
  [27.15, 30.38, 33.21, 35.44, 36.83, 38.87, 40.09, 40.82, 40.97, 40.50, 39.47, 37.55, 35.39, 33.59, 31.11, 28.10, 24.83],
  [25.81, 29.40, 32.56, 35.02, 36.72, 38.53, 39.48, 40.29, 40.40, 39.98, 39.00, 37.09, 34.95, 33.00, 30.57, 27.46, 23.40],
];

// Measured skull perimeter ring (x, z) at y = 35.5 cm every 15 deg from front (+Z toward +X)
const STRAP_RING_Y355: readonly [number, number][] = [
  [0.0, 47.23],
  [10.51, 39.24],
  [20.41, 35.36],
  [30.54, 30.54],
  [40.49, 23.37],
  [45.17, 12.10],
  [45.76, 0.0],
  [43.73, -11.72],
  [38.77, -22.39],
  [30.92, -30.92],
  [21.25, -36.81],
  [10.69, -39.91],
  [0.0, -41.03],
  [-10.77, -40.19],
  [-21.42, -37.10],
  [-31.55, -31.55],
  [-39.80, -22.98],
  [-45.10, -12.08],
  [-47.02, 0.0],
  [-45.83, 12.28],
  [-41.23, 23.81],
  [-31.63, 31.63],
  [-20.78, 35.99],
  [-10.64, 39.69],
];

const MASK_PIVOT: [number, number, number] = [0, 36.2, 36.0];
const THINK_BULB_POS: [number, number, number] = [0.0, 84.5, 4.0];
const BOW_HAT_REST_POS: [number, number, number] = [0.0, 72.8, 0.4];
const BOW_HAT_REST_ROT_X = -0.05;
const PERFECT_CROWN_POS: [number, number, number] = [0.0, 72.2, 0.8];
const PERFECT_CROWN_ROT_X = -0.04;
const MOUTH_PIVOT_Y = 18.0;

// Measured Head-local cm muzzle Z(y, x) on Bear_fixed_outfit:
// y rows: 10.0, 11.5, 13.0, 14.5, 16.0, 17.5, 19.0, 20.5, 22.0
// x cols: -12, -8, -4, 0, 4, 8, 12
const MUZZLE_Y_MIN = 10.0;
const MUZZLE_Y_STEP = 1.5;
const MUZZLE_X_MIN = -12.0;
const MUZZLE_X_STEP = 4.0;
const MUZZLE_Z_GRID: readonly (readonly number[])[] = [
  [48.29, 50.22, 51.68, 52.33, 51.72, 50.71, 48.45],
  [49.13, 51.05, 52.55, 53.25, 52.98, 51.48, 49.38],
  [49.96, 51.75, 53.24, 53.82, 53.54, 52.01, 50.09],
  [50.76, 52.36, 53.50, 54.24, 53.87, 52.53, 50.78],
  [51.43, 52.66, 55.83, 56.56, 56.08, 54.35, 51.29],
  [52.17, 54.29, 57.09, 57.37, 57.04, 55.60, 51.76],
  [52.74, 55.18, 57.51, 57.77, 57.59, 56.35, 52.53],
  [53.50, 55.88, 57.46, 57.64, 57.62, 56.81, 53.82],
  [53.81, 56.20, 57.36, 57.51, 57.29, 56.66, 54.54],
];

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

interface SharedAccessoryResources {
  searchHandleGeo: CylinderGeometry;
  searchFerruleGeo: CylinderGeometry;
  searchRimGeo: TorusGeometry;
  searchLensGeo: CylinderGeometry;
  searchHandleMat: MeshStandardMaterial;
  searchBrassMat: MeshStandardMaterial;
  searchLensMat: MeshStandardMaterial;

  bulbGlobeGeo: SphereGeometry;
  bulbNeckGeo: CylinderGeometry;
  bulbScrewGeo: CylinderGeometry;
  bulbTipGeo: SphereGeometry;
  bulbRayGeo: CylinderGeometry;
  bulbGlassMat: MeshStandardMaterial;
  bulbBaseMat: MeshStandardMaterial;
  bulbTipMat: MeshStandardMaterial;

  maskGeo: BufferGeometry;
  maskStrapGeo: BufferGeometry;
  maskMat: MeshStandardMaterial;
  maskStrapMat: MeshStandardMaterial;

  hatBrimGeo: CylinderGeometry;
  hatBandGeo: CylinderGeometry;
  hatCrownGeo: CylinderGeometry;
  hatBodyMat: MeshStandardMaterial;
  hatBandMat: MeshStandardMaterial;

  flagPoleGeo: CylinderGeometry;
  flagFinialGeo: SphereGeometry;
  flagPennantGeo: BufferGeometry;
  flagWoodMat: MeshStandardMaterial;
  flagGoldMat: MeshStandardMaterial;
  flagClothMat: MeshStandardMaterial;

  maracaHandleGeo: CylinderGeometry;
  maracaGourdGeo: SphereGeometry;
  maracaBand1Geo: CylinderGeometry;
  maracaBand2Geo: CylinderGeometry;
  maracaWoodMat: MeshStandardMaterial;
  maracaGourdMat: MeshStandardMaterial;
  maracaStripeMat: MeshStandardMaterial;
  maracaTealMat: MeshStandardMaterial;

  crownBandGeo: BufferGeometry;
  crownCollarGeo: TorusGeometry;
  crownJewelGeo: OctahedronGeometry;
  crownGoldMat: MeshStandardMaterial;
  jewelRubyMat: MeshStandardMaterial;
  jewelSapphireMat: MeshStandardMaterial;
  jewelEmeraldMat: MeshStandardMaterial;
  jewelAmethystMat: MeshStandardMaterial;

  eyelidGeo: SphereGeometry;
  eyelidMat: MeshStandardMaterial;
  browGeo: TorusGeometry;
  browMat: MeshStandardMaterial;
  mouthSmileCavityGeo: BufferGeometry;
  mouthSmileTongueGeo: BufferGeometry;
  mouthOCavityGeo: BufferGeometry;
  mouthOTongueGeo: BufferGeometry;
  mouthCavityMat: MeshStandardMaterial;
  mouthTongueMat: MeshStandardMaterial;
}

interface MorphTargetBinding {
  influences: number[];
  index: number;
}

export interface FistPose {
  left: number;
  right: number;
}

interface AccessoryNodes {
  searchGlass: Group;
  thinkBulb: Group;
  thinkRayGroup: Group;
  flexMask: Group;
  bowHat: Group;
  bowHatVisual: Group;
  marchFlag: Group;
  wiggleLeftMaraca: Group;
  wiggleRightMaraca: Group;
  perfectCrown: Group;
  facialGroup: Group;
  leftEyelid: Mesh;
  rightEyelid: Mesh;
  leftBrow: Mesh;
  rightBrow: Mesh;
  mouthGroup: Group;
  mouthCavity: Mesh;
  mouthTongue: Mesh;
  jawMorph: MorphTargetBinding | null;
  fistLeftMorph: MorphTargetBinding | null;
  fistRightMorph: MorphTargetBinding | null;
}

let sharedResources: SharedAccessoryResources | null = null;
const sceneAccessoryCache = new WeakMap<Object3D, AccessoryNodes>();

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

function sampleFaceZ(x: number, y: number): number {
  const clampedX = Math.max(-32, Math.min(32, x));
  const fx = (clampedX - FACE_X_MIN) / FACE_X_STEP;
  const fy = Math.max(0, Math.min(8, (y - FACE_Y_MIN) / FACE_Y_STEP));
  const ix0 = Math.min(15, Math.max(0, Math.floor(fx)));
  const iy0 = Math.min(7, Math.max(0, Math.floor(fy)));
  const tx = fx - ix0;
  const ty = fy - iy0;
  const z00 = FACE_Z_GRID[iy0][ix0];
  const z10 = FACE_Z_GRID[iy0][ix0 + 1];
  const z01 = FACE_Z_GRID[iy0 + 1][ix0];
  const z11 = FACE_Z_GRID[iy0 + 1][ix0 + 1];
  const zEdge = (z00 * (1 - tx) + z10 * tx) * (1 - ty) + (z01 * (1 - tx) + z11 * tx) * ty;
  const extraX = Math.max(0, Math.abs(x) - 32);
  return zEdge - 0.58 * extraX;
}

function sampleStrapRing(deg: number): [number, number] {
  const wrapped = ((deg % 360) + 360) % 360;
  const step = 15;
  const idx = Math.floor(wrapped / step) % 24;
  const next = (idx + 1) % 24;
  const t = (wrapped - idx * step) / step;
  const [x0, z0] = STRAP_RING_Y355[idx];
  const [x1, z1] = STRAP_RING_Y355[next];
  return [x0 * (1 - t) + x1 * t, z0 * (1 - t) + z1 * t];
}

function orientGroupYAlong(group: Group, origin: [number, number, number], yAxis: [number, number, number]) {
  group.position.set(origin[0], origin[1], origin[2]);
  const dir = new Vector3(yAxis[0], yAxis[1], yAxis[2]).normalize();
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir);
  group.quaternion.copy(q);
}

function maskSurfacePoint(sideSign: number, theta: number, v: number, dz: number): [number, number, number] {
  // Asymmetric inner eye holes (v=0) over exact measured pupils:
  // Left eye (17.6, 36.7), Right eye (-17.4, 35.5) converging smoothly at shared bridge for v -> 1.
  const eyeCx = sideSign < 0 ? -17.4 : 17.6;
  const eyeCy = sideSign < 0 ? 35.5 : 36.7;
  const cx = eyeCx * (1 - 0.1 * v) + sideSign * 18.0 * (0.1 * v);
  const cy = eyeCy * (1 - v) + 37.6 * v;
  const rx = 5.4 + v * 12.8;
  const ry = 4.9 + v * 3.8;
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  const rawX = cx + rx * cosT;
  const rawY = cy + ry * sinT;
  const x = sideSign < 0 ? Math.min(0, rawX) : Math.max(0, rawX);
  const outerDist = Math.max(0, Math.abs(x) - 19.0) / 14.0;
  const wingLift = 2.6 * v * (outerDist ** 1.35) * (sinT > -0.25 ? 1.0 : 0.25);
  // Arch cleanly over cream snout around |x|<=13 while hugging cheeks outside |x|>14
  const minYFloor = 31.8 + 5.8 * Math.exp(-(x * x) / 155.0);
  const y = Math.max(minYFloor, rawY + wingLift);
  const faceZ = sampleFaceZ(x, y);
  // Extra clearance over rounded snout/cheek bulge keeps 0 BVH penetrations across full mask shell
  const snoutClear = 1.65 * Math.exp(-(x * x) / 180.0) * Math.exp(-(((y - 33.5) / 3.8) ** 2));
  const leftSnoutShoulder = 1.55 * Math.exp(-(((x - 8.5) / 3.8) ** 2)) * Math.exp(-(((y - 34.8) / 2.4) ** 2));
  const z = faceZ + 2.1 + snoutClear + leftSnoutShoulder + dz;
  return [x, y, z];
}

function buildSuperheroMaskGeometry(): BufferGeometry {
  // 10-point manifold beveled closed shell cross-section per theta slice
  const profile: readonly [number, number][] = [
    [0.04, 2.0],
    [0.50, 2.1],
    [0.95, 2.0],
    [1.00, 1.45],
    [1.00, 0.45],
    [0.96, 0.0],
    [0.50, 0.0],
    [0.04, 0.0],
    [0.00, 0.45],
    [0.00, 1.45],
  ];
  const segs = 56;
  const pLen = profile.length;
  const positions: number[] = [];
  const indices: number[] = [];

  for (const sideSign of [-1, 1]) {
    const baseIdx = positions.length / 3;
    for (let k = 0; k < pLen; k++) {
      const [v, dz] = profile[k];
      for (let s = 0; s < segs; s++) {
        const theta = (2 * Math.PI * s) / segs;
        const [x, y, z] = maskSurfacePoint(sideSign, theta, v, dz);
        positions.push(x, y, z);
      }
    }
    for (let k = 0; k < pLen; k++) {
      const kn = (k + 1) % pLen;
      for (let s = 0; s < segs; s++) {
        const sn = (s + 1) % segs;
        const a = baseIdx + k * segs + s;
        const b = baseIdx + k * segs + sn;
        const c = baseIdx + kn * segs + sn;
        const d = baseIdx + kn * segs + s;
        indices.push(a, b, c, a, c, d);
      }
    }
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildMaskStrapGeometry(): BufferGeometry {
  // Wrap-around elastic strap encircling back skull at y ~ 36.0 cm cleanly under ears (y >= 48)
  const degSteps = 32;
  const degStart = 42;
  const degEnd = 318;
  const cross: readonly [number, number][] = [
    [-1.35, -0.15],
    [1.35, -0.15],
    [1.35, 1.05],
    [-1.35, 1.05],
  ];
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= degSteps; i++) {
    const u = i / degSteps;
    const deg = degStart + (degEnd - degStart) * u;
    const [sx, sz] = sampleStrapRing(deg);
    const len = Math.hypot(sx, sz) || 1;
    const nx = sx / len;
    const nz = sz / len;
    // Slightly higher near temple wings (36.8), settling cleanly at 35.5 at back skull
    const templeLift = 1.2 * (Math.abs(u - 0.5) * 2) ** 2;
    const yMid = 35.5 + templeLift;
    for (const [dy, dr] of cross) {
      positions.push(sx + nx * (1.2 + dr), yMid + dy, sz + nz * (1.2 + dr));
    }
  }

  const stride = 4;
  for (let i = 0; i < degSteps; i++) {
    for (let c = 0; c < stride; c++) {
      const cn = (c + 1) % stride;
      const a = i * stride + c;
      const b = (i + 1) * stride + c;
      const d = i * stride + cn;
      const e = (i + 1) * stride + cn;
      indices.push(a, b, e, a, e, d);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildWavyPennantGeometry(): BufferGeometry {
  // 16-segment closed 34 x 28 cm wavy pennant streaming cleanly off closed-fist flagpole
  const segsX = 16;
  const length = 34.0;
  const yaw = 0.25;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const halfThick = 0.7;
  const positions: number[] = [];
  const indices: number[] = [];

  type Vec3Tuple = [number, number, number];
  const frontTop: Vec3Tuple[] = [];
  const frontBot: Vec3Tuple[] = [];
  const backTop: Vec3Tuple[] = [];
  const backBot: Vec3Tuple[] = [];

  for (let i = 0; i <= segsX; i++) {
    const u = i / segsX;
    const xRaw = u * length;
    const yTop = 65.0 - 5.0 * u + 1.6 * Math.sin(u * Math.PI * 1.8);
    const yBot = 37.0 + 7.5 * u + 1.6 * Math.sin(u * Math.PI * 1.8);
    const waveCenter = 4.2 * Math.sin(u * Math.PI * 2.1) * (u ** 0.85);
    for (const [zSide, topOut, botOut] of [
      [1, frontTop, frontBot],
      [-1, backTop, backBot],
    ] as const) {
      const wave = waveCenter + zSide * halfThick;
      const xr = xRaw * cosY - wave * sinY;
      const zr = xRaw * sinY + wave * cosY;
      topOut.push([xr, yTop, zr]);
      botOut.push([xr, yBot, zr]);
    }
  }

  const pushSide = (zSide: number, topPts: Vec3Tuple[], botPts: Vec3Tuple[]) => {
    const start = positions.length / 3;
    for (let i = 0; i <= segsX; i++) {
      positions.push(...topPts[i], ...botPts[i]);
    }
    for (let i = 0; i < segsX; i++) {
      const a = start + i * 2;
      const b = start + i * 2 + 1;
      const c = start + (i + 1) * 2 + 1;
      const d = start + (i + 1) * 2;
      if (zSide > 0) {
        indices.push(a, b, c, a, c, d);
      } else {
        indices.push(a, c, b, a, d, c);
      }
    }
  };

  const pushQuad = (p0: Vec3Tuple, p1: Vec3Tuple, p2: Vec3Tuple, p3: Vec3Tuple) => {
    const start = positions.length / 3;
    positions.push(...p0, ...p1, ...p2, ...p3);
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  };

  pushSide(1, frontTop, frontBot);
  pushSide(-1, backTop, backBot);

  for (let i = 0; i < segsX; i++) {
    pushQuad(frontTop[i], frontTop[i + 1], backTop[i + 1], backTop[i]);
    pushQuad(frontBot[i], backBot[i], backBot[i + 1], frontBot[i + 1]);
  }
  pushQuad(frontTop[0], backTop[0], backBot[0], frontBot[0]);
  pushQuad(frontTop[segsX], frontBot[segsX], backBot[segsX], backTop[segsX]);

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildScallopedCrownGeometry(): BufferGeometry {
  // 5-point scalloped royal gold band centered at local base Y=0 (peak #0 at +Z)
  const segs = 60;
  const rInner = 15.0;
  const rOuterBase = 17.2;
  const hBase = 6.2;
  const hLobe = 9.6;
  const maxFlare = 2.2;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < segs; i++) {
    const theta = (2 * Math.PI * i) / segs;
    const lobe = (0.5 + 0.5 * Math.cos(5 * (theta - Math.PI * 0.5))) ** 1.65;
    const h = hBase + hLobe * lobe;
    const flare = maxFlare * lobe;
    const rOutTop = rOuterBase + flare;
    const rInTop = rInner + flare * 0.85;
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    // 4-ring cross section: outer-bot, outer-top, inner-top, inner-bot
    positions.push(rOuterBase * c, 0.0, rOuterBase * s);
    positions.push(rOutTop * c, h, rOutTop * s);
    positions.push(rInTop * c, h, rInTop * s);
    positions.push(rInner * c, 0.0, rInner * s);
  }

  for (let i = 0; i < segs; i++) {
    const inx = (i + 1) % segs;
    for (let k = 0; k < 4; k++) {
      const kn = (k + 1) % 4;
      const a = i * 4 + k;
      const b = i * 4 + kn;
      const c = inx * 4 + kn;
      const d = inx * 4 + k;
      indices.push(a, b, c, a, c, d);
    }
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function sampleMuzzleZ(x: number, yHead: number): number {
  const clampedX = Math.max(-12, Math.min(12, x));
  const fx = (clampedX - MUZZLE_X_MIN) / MUZZLE_X_STEP;
  const fy = Math.max(0, Math.min(8, (yHead - MUZZLE_Y_MIN) / MUZZLE_Y_STEP));
  const ix0 = Math.min(5, Math.max(0, Math.floor(fx)));
  const iy0 = Math.min(7, Math.max(0, Math.floor(fy)));
  const tx = fx - ix0;
  const ty = fy - iy0;
  const z00 = MUZZLE_Z_GRID[iy0][ix0];
  const z10 = MUZZLE_Z_GRID[iy0][ix0 + 1];
  const z01 = MUZZLE_Z_GRID[iy0 + 1][ix0];
  const z11 = MUZZLE_Z_GRID[iy0 + 1][ix0 + 1];
  return (z00 * (1 - tx) + z10 * tx) * (1 - ty) + (z01 * (1 - tx) + z11 * tx) * ty;
}

function buildCurvedMouthShellGeometry(
  rx: number,
  topOffset: number,
  botOffset: number,
  zOffset: number,
  smileLift = 0,
): BufferGeometry {
  // Curved mouth patch whose vertices lie flush along muzzle Z curvature
  const rings = 5;
  const segs = 28;
  const centerY = (topOffset + botOffset) * 0.5;
  const ry = (topOffset - botOffset) * 0.5;
  const positions: number[] = [];
  const indices: number[] = [];

  positions.push(0, centerY, sampleMuzzleZ(0, MOUTH_PIVOT_Y + centerY) + zOffset);
  for (let r = 1; r <= rings; r++) {
    const t = r / rings;
    for (let s = 0; s < segs; s++) {
      const a = (2 * Math.PI * s) / segs;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const x = rx * t * ca;
      const yOff = centerY + ry * t * sa + smileLift * (ca * ca) * t;
      const z = sampleMuzzleZ(x, MOUTH_PIVOT_Y + yOff) + zOffset;
      positions.push(x, yOff, z);
    }
  }

  for (let s = 0; s < segs; s++) {
    const sn = (s + 1) % segs;
    indices.push(0, 1 + s, 1 + sn);
  }
  for (let r = 0; r < rings - 1; r++) {
    const b0 = 1 + r * segs;
    const b1 = 1 + (r + 1) * segs;
    for (let s = 0; s < segs; s++) {
      const sn = (s + 1) % segs;
      indices.push(b0 + s, b1 + s, b1 + sn, b0 + s, b1 + sn, b0 + sn);
    }
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function getSharedAccessoryResources(): SharedAccessoryResources {
  if (sharedResources) return sharedResources;

  sharedResources = {
    searchHandleGeo: new CylinderGeometry(1.8, 2.1, 22, 16),
    searchFerruleGeo: new CylinderGeometry(2.4, 2.4, 3.6, 16),
    searchRimGeo: new TorusGeometry(14.2, 2.1, 16, 36),
    searchLensGeo: new CylinderGeometry(13.0, 13.0, 1.4, 32),
    searchHandleMat: new MeshStandardMaterial({ color: '#5c3a21', roughness: 0.55, metalness: 0.1 }),
    searchBrassMat: new MeshStandardMaterial({ color: '#f59e0b', roughness: 0.3, metalness: 0.65 }),
    searchLensMat: new MeshStandardMaterial({
      color: '#7dd3fc',
      roughness: 0.15,
      metalness: 0.05,
      transparent: true,
      opacity: 0.45,
    }),

    bulbGlobeGeo: new SphereGeometry(9.2, 24, 18),
    bulbNeckGeo: new CylinderGeometry(7.4, 4.6, 5.4, 20),
    bulbScrewGeo: new CylinderGeometry(4.6, 4.0, 4.4, 20),
    bulbTipGeo: new SphereGeometry(2.5, 16, 12),
    bulbRayGeo: new CylinderGeometry(1.05, 1.05, 4.0, 10),
    bulbGlassMat: new MeshStandardMaterial({
      color: '#fde047',
      emissive: '#facc15',
      emissiveIntensity: 0.65,
      roughness: 0.2,
    }),
    bulbBaseMat: new MeshStandardMaterial({ color: '#94a3b8', roughness: 0.35, metalness: 0.7 }),
    bulbTipMat: new MeshStandardMaterial({ color: '#1e293b', roughness: 0.5 }),

    maskGeo: buildSuperheroMaskGeometry(),
    maskStrapGeo: buildMaskStrapGeometry(),
    maskMat: new MeshStandardMaterial({
      color: '#e11d48',
      roughness: 0.38,
      metalness: 0.08,
    }),
    maskStrapMat: new MeshStandardMaterial({
      color: '#9f1239',
      roughness: 0.55,
      metalness: 0.05,
    }),

    hatBrimGeo: new CylinderGeometry(20.6, 20.8, 2.2, 32),
    hatBandGeo: new CylinderGeometry(14.6, 14.6, 4.2, 32),
    hatCrownGeo: new CylinderGeometry(16.2, 14.1, 20.8, 32),
    hatBodyMat: new MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.1 }),
    hatBandMat: new MeshStandardMaterial({ color: '#e11d48', roughness: 0.35, metalness: 0.1 }),

    flagPoleGeo: new CylinderGeometry(2.0, 2.0, 66, 14),
    flagFinialGeo: new SphereGeometry(3.8, 16, 12),
    flagPennantGeo: buildWavyPennantGeometry(),
    flagWoodMat: new MeshStandardMaterial({ color: '#92400e', roughness: 0.55 }),
    flagGoldMat: new MeshStandardMaterial({ color: '#facc15', roughness: 0.3, metalness: 0.5 }),
    flagClothMat: new MeshStandardMaterial({
      color: '#ef4444',
      roughness: 0.4,
      side: DoubleSide,
    }),

    maracaHandleGeo: new CylinderGeometry(2.3, 2.8, 30, 14),
    maracaGourdGeo: new SphereGeometry(14.5, 22, 16),
    maracaBand1Geo: new CylinderGeometry(14.8, 14.8, 3.2, 22),
    maracaBand2Geo: new CylinderGeometry(14.2, 14.2, 2.6, 22),
    maracaWoodMat: new MeshStandardMaterial({ color: '#b45309', roughness: 0.5 }),
    maracaGourdMat: new MeshStandardMaterial({ color: '#f97316', roughness: 0.35 }),
    maracaStripeMat: new MeshStandardMaterial({ color: '#facc15', roughness: 0.35 }),
    maracaTealMat: new MeshStandardMaterial({ color: '#14b8a6', roughness: 0.35 }),

    crownBandGeo: buildScallopedCrownGeometry(),
    crownCollarGeo: new TorusGeometry(16.4, 1.4, 16, 48),
    crownJewelGeo: new OctahedronGeometry(2.3, 1),
    crownGoldMat: new MeshStandardMaterial({
      color: '#facc15',
      emissive: '#d97706',
      emissiveIntensity: 0.25,
      roughness: 0.22,
      metalness: 0.78,
    }),
    jewelRubyMat: new MeshStandardMaterial({ color: '#e11d48', roughness: 0.18, metalness: 0.15 }),
    jewelSapphireMat: new MeshStandardMaterial({ color: '#2563eb', roughness: 0.18, metalness: 0.15 }),
    jewelEmeraldMat: new MeshStandardMaterial({ color: '#10b981', roughness: 0.18, metalness: 0.15 }),
    jewelAmethystMat: new MeshStandardMaterial({ color: '#9333ea', roughness: 0.18, metalness: 0.15 }),

    eyelidGeo: new SphereGeometry(6.4, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
    eyelidMat: new MeshStandardMaterial({ color: '#c9823b', roughness: 0.72 }),
    browGeo: new TorusGeometry(4.6, 1.05, 8, 16, BROW_ARC_RAD),
    browMat: new MeshStandardMaterial({ color: '#4a2811', roughness: 0.75 }),
    mouthSmileCavityGeo: buildCurvedMouthShellGeometry(7.4, 1.2, -5.6, 0.35, 1.4),
    mouthSmileTongueGeo: buildCurvedMouthShellGeometry(3.8, -2.0, -5.0, 0.48, 0.4),
    mouthOCavityGeo: buildCurvedMouthShellGeometry(5.2, -0.3, -6.5, 0.78, 0.25),
    mouthOTongueGeo: buildCurvedMouthShellGeometry(3.0, -3.4, -5.9, 0.90, 0.1),
    mouthCavityMat: new MeshStandardMaterial({ color: '#3b1710', roughness: 0.85, side: DoubleSide }),
    mouthTongueMat: new MeshStandardMaterial({ color: '#fb7185', roughness: 0.45, side: DoubleSide }),
  };

  return sharedResources;
}

function createAccessoryRoot(accessoryId: string): Group {
  const root = new Group();
  root.name = ACCESSORY_GROUP_NAME;
  root.userData.accessoryId = accessoryId;
  return root;
}

function createMagnifyingGlass(res: SharedAccessoryResources): Group {
  const root = createAccessoryRoot('searchGlass');
  const holder = new Group();
  orientGroupYAlong(holder, [-2.2, 12.0, -2.0], [0.38, 0.52, 0.765]);
  root.add(holder);

  const handle = new Mesh(res.searchHandleGeo, res.searchHandleMat);
  handle.position.set(0, 8.0, 0);
  holder.add(handle);

  const ferrule = new Mesh(res.searchFerruleGeo, res.searchBrassMat);
  ferrule.position.set(0, 20.0, 0);
  holder.add(ferrule);

  const headGroup = new Group();
  headGroup.position.set(0, 35.5, 0);
  headGroup.rotation.set(0.3678, -2.5779, -1.142);
  holder.add(headGroup);

  const rim = new Mesh(res.searchRimGeo, res.searchBrassMat);
  headGroup.add(rim);

  const lens = new Mesh(res.searchLensGeo, res.searchLensMat);
  lens.rotation.x = Math.PI / 2;
  headGroup.add(lens);

  return root;
}

function createLightbulb(res: SharedAccessoryResources): { root: Group; rayGroup: Group } {
  const root = createAccessoryRoot('thinkBulb');
  root.position.set(...THINK_BULB_POS);

  const globe = new Mesh(res.bulbGlobeGeo, res.bulbGlassMat);
  globe.position.set(0, 5.6, 0);
  root.add(globe);

  const neck = new Mesh(res.bulbNeckGeo, res.bulbGlassMat);
  root.add(neck);

  const screw = new Mesh(res.bulbScrewGeo, res.bulbBaseMat);
  screw.position.set(0, -3.8, 0);
  root.add(screw);

  const tip = new Mesh(res.bulbTipGeo, res.bulbTipMat);
  tip.position.set(0, -6.4, 0);
  root.add(tip);

  const rayGroup = new Group();
  rayGroup.position.set(0, 5.6, 0);
  for (let i = 0; i < 5; i++) {
    const angle = -Math.PI * 0.38 + (i / 4) * Math.PI * 0.76;
    const ray = new Mesh(res.bulbRayGeo, res.bulbGlassMat);
    ray.position.set(Math.sin(angle) * 12.6, Math.cos(angle) * 12.6, 0);
    ray.rotation.z = -angle;
    rayGroup.add(ray);
  }
  root.add(rayGroup);

  return { root, rayGroup };
}

function createSuperheroMask(res: SharedAccessoryResources): Group {
  const root = createAccessoryRoot('flexMask');
  const maskMesh = new Mesh(res.maskGeo, res.maskMat);
  maskMesh.name = 'flexMaskShell';
  const strapMesh = new Mesh(res.maskStrapGeo, res.maskStrapMat);
  strapMesh.name = 'flexMaskStrap';
  root.add(maskMesh, strapMesh);
  return root;
}

function createTopHat(res: SharedAccessoryResources): { root: Group; visual: Group } {
  const root = createAccessoryRoot('bowHat');
  root.position.set(...BOW_HAT_REST_POS);
  root.rotation.set(BOW_HAT_REST_ROT_X, 0, 0);

  const visual = new Group();
  const brim = new Mesh(res.hatBrimGeo, res.hatBodyMat);
  brim.position.set(0, 1.1, 0);
  visual.add(brim);

  const band = new Mesh(res.hatBandGeo, res.hatBandMat);
  band.position.set(0, 3.8, 0);
  visual.add(band);

  const crown = new Mesh(res.hatCrownGeo, res.hatBodyMat);
  crown.position.set(0, 12.6, 0);
  visual.add(crown);

  root.add(visual);
  return { root, visual };
}

function createPennantFlag(res: SharedAccessoryResources): Group {
  const root = createAccessoryRoot('marchFlag');
  const holder = new Group();
  orientGroupYAlong(holder, [-5.2, 13.5, -14.0], [0.0, 0.14, 0.99]);
  root.add(holder);

  const pole = new Mesh(res.flagPoleGeo, res.flagWoodMat);
  pole.position.set(0, 33.0, 0);
  holder.add(pole);

  const finial = new Mesh(res.flagFinialGeo, res.flagGoldMat);
  finial.position.set(0, 67.0, 0);
  holder.add(finial);

  const flag = new Mesh(res.flagPennantGeo, res.flagClothMat);
  holder.add(flag);

  return root;
}

function createMaraca(res: SharedAccessoryResources, side: 'left' | 'right'): Group {
  const root = createAccessoryRoot(side === 'left' ? 'wiggleLeftMaraca' : 'wiggleRightMaraca');
  const origin: [number, number, number] = side === 'left' ? [5.2, 13.5, -10.0] : [-5.2, 13.5, -10.0];
  const dir: [number, number, number] = side === 'left' ? [-0.08, 0.18, 0.98] : [0.08, 0.18, 0.98];
  const holder = new Group();
  orientGroupYAlong(holder, origin, dir);
  root.add(holder);

  const handle = new Mesh(res.maracaHandleGeo, res.maracaWoodMat);
  handle.position.set(0, 16.0, 0);
  holder.add(handle);

  const gourd = new Mesh(res.maracaGourdGeo, res.maracaGourdMat);
  gourd.scale.set(1, 1.24, 1);
  gourd.position.set(0, 42.0, 0);
  holder.add(gourd);

  const band1 = new Mesh(res.maracaBand1Geo, res.maracaStripeMat);
  band1.position.set(0, 42.0, 0);
  holder.add(band1);

  const band2 = new Mesh(res.maracaBand2Geo, res.maracaTealMat);
  band2.position.set(0, 48.0, 0);
  holder.add(band2);

  return root;
}

function createPerfectCrown(res: SharedAccessoryResources): Group {
  const root = createAccessoryRoot('perfectCrown');
  root.position.set(...PERFECT_CROWN_POS);
  root.rotation.set(PERFECT_CROWN_ROT_X, 0, 0);

  const band = new Mesh(res.crownBandGeo, res.crownGoldMat);
  root.add(band);

  const collar = new Mesh(res.crownCollarGeo, res.crownGoldMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.8, 0);
  root.add(collar);

  const jewelMats = [
    res.jewelRubyMat,
    res.jewelSapphireMat,
    res.jewelEmeraldMat,
    res.jewelAmethystMat,
    res.jewelRubyMat,
  ];
  const tipR = 17.2 + 2.2 - 0.5;
  const tipY = 6.2 + 9.6 + 0.4;
  const bandR = 17.2 + 0.1;
  const bandScale = 1.65 / 2.3;
  for (let i = 0; i < 5; i++) {
    const theta = (2 * Math.PI * i) / 5 + Math.PI * 0.5;
    const peak = new Mesh(res.crownJewelGeo, jewelMats[i]);
    peak.position.set(tipR * Math.cos(theta), tipY, tipR * Math.sin(theta));
    root.add(peak);

    const midTheta = theta + Math.PI / 5;
    const bandGem = new Mesh(res.crownJewelGeo, jewelMats[(i + 2) % 5]);
    bandGem.scale.setScalar(bandScale);
    bandGem.position.set(bandR * Math.cos(midTheta), 3.2, bandR * Math.sin(midTheta));
    root.add(bandGem);
  }

  return root;
}

function createEyelid(res: SharedAccessoryResources, side: 'left' | 'right'): Mesh {
  const isLeft = side === 'left';
  const eyelid = new Mesh(res.eyelidGeo, res.eyelidMat);
  eyelid.name = isLeft ? 'leftEyelid' : 'rightEyelid';
  eyelid.position.set(isLeft ? 17.3 : -17.3, isLeft ? 36.5 : 35.6, isLeft ? 32.9 : 33.95);
  eyelid.scale.set(0.95, 0.88, 0.8);
  eyelid.rotation.order = 'YXZ';
  eyelid.rotation.set(EYELID_OPEN_ROT_X, isLeft ? EYELID_LEFT_YAW_RAD : EYELID_RIGHT_YAW_RAD, 0);
  eyelid.visible = false;
  eyelid.frustumCulled = false;
  return eyelid;
}

function createBrow(res: SharedAccessoryResources, side: 'left' | 'right'): Mesh {
  const isLeft = side === 'left';
  const sign = isLeft ? 1 : -1;
  const brow = new Mesh(res.browGeo, res.browMat);
  brow.name = isLeft ? 'leftBrow' : 'rightBrow';
  const [bx, by, bz] = isLeft ? BROW_LEFT_OFFSET : BROW_RIGHT_OFFSET;
  brow.position.set(bx, by, bz);
  brow.scale.set(1, 1, 0.58);
  brow.rotation.set(
    0,
    isLeft ? BROW_LEFT_YAW_RAD : BROW_RIGHT_YAW_RAD,
    BROW_BASE_ROT_Z - sign * BROW_REST_SLOPE_RAD,
  );
  brow.visible = false;
  brow.frustumCulled = false;
  return brow;
}

function createMouthGroup(res: SharedAccessoryResources): {
  mouthGroup: Group;
  mouthCavity: Mesh;
  mouthTongue: Mesh;
} {
  const mouthGroup = new Group();
  mouthGroup.name = 'mouthGroup';
  mouthGroup.position.set(0, MOUTH_PIVOT_Y, 0);
  const mouthCavity = new Mesh(res.mouthSmileCavityGeo, res.mouthCavityMat);
  mouthCavity.name = 'mouthCavity';
  mouthCavity.frustumCulled = false;
  const mouthTongue = new Mesh(res.mouthSmileTongueGeo, res.mouthTongueMat);
  mouthTongue.name = 'mouthTongue';
  mouthTongue.frustumCulled = false;
  mouthGroup.add(mouthCavity, mouthTongue);
  mouthGroup.visible = false;
  return { mouthGroup, mouthCavity, mouthTongue };
}

export function computeBowHatPose(normalizedProgress: number): BowHatPose {
  const p = clamp01(normalizedProgress);
  const scale = computePropScale(p, 0.1, 0.1);
  return {
    position: [...BOW_HAT_REST_POS],
    rotation: [BOW_HAT_REST_ROT_X, 0, 0],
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
    if (('isSkinnedMesh' in obj || 'isMesh' in obj) && obj.name !== ACCESSORY_GROUP_NAME) {
      found = readMorph(obj);
    }
  });
  return found;
}

function ensureAccessories(scene: Object3D): AccessoryNodes | null {
  const cached = sceneAccessoryCache.get(scene);
  if (cached) return cached;

  const bearMesh = scene.getObjectByName('Bear_fixed_outfit');
  const head = scene.getObjectByName('Head');
  const rightHand = scene.getObjectByName('RightHand');
  const leftHand = scene.getObjectByName('LeftHand');
  if (!bearMesh || !head || !rightHand || !leftHand) return null;

  const res = getSharedAccessoryResources();
  const facialGroup = createAccessoryRoot('facialRig');
  const leftEyelid = createEyelid(res, 'left');
  const rightEyelid = createEyelid(res, 'right');
  const leftBrow = createBrow(res, 'left');
  const rightBrow = createBrow(res, 'right');
  const { mouthGroup, mouthCavity, mouthTongue } = createMouthGroup(res);
  const jawMorph = findNamedMorphTarget(scene, bearMesh, 'jaw_open');
  const fistLeftMorph = findNamedMorphTarget(scene, bearMesh, 'fist_left');
  const fistRightMorph = findNamedMorphTarget(scene, bearMesh, 'fist_right');
  facialGroup.add(leftEyelid, rightEyelid, leftBrow, rightBrow, mouthGroup);

  const searchGlass = createMagnifyingGlass(res);
  const { root: thinkBulb, rayGroup: thinkRayGroup } = createLightbulb(res);
  const flexMask = createSuperheroMask(res);
  const { root: bowHat, visual: bowHatVisual } = createTopHat(res);
  const marchFlag = createPennantFlag(res);
  const wiggleLeftMaraca = createMaraca(res, 'left');
  const wiggleRightMaraca = createMaraca(res, 'right');
  const perfectCrown = createPerfectCrown(res);

  for (const group of [
    searchGlass,
    thinkBulb,
    flexMask,
    bowHat,
    marchFlag,
    wiggleLeftMaraca,
    wiggleRightMaraca,
    perfectCrown,
  ]) {
    group.visible = false;
    group.traverse((obj: Object3D) => {
      if ('isMesh' in obj) obj.frustumCulled = false;
    });
  }

  rightHand.add(searchGlass);
  head.add(thinkBulb);
  head.add(flexMask);
  head.add(bowHat);
  head.add(perfectCrown);
  head.add(facialGroup);
  rightHand.add(marchFlag);
  leftHand.add(wiggleLeftMaraca);
  rightHand.add(wiggleRightMaraca);

  const nodes: AccessoryNodes = {
    searchGlass,
    thinkBulb,
    thinkRayGroup,
    flexMask,
    bowHat,
    bowHatVisual,
    marchFlag,
    wiggleLeftMaraca,
    wiggleRightMaraca,
    perfectCrown,
    facialGroup,
    leftEyelid,
    rightEyelid,
    leftBrow,
    rightBrow,
    mouthGroup,
    mouthCavity,
    mouthTongue,
    jawMorph,
    fistLeftMorph,
    fistRightMorph,
  };

  sceneAccessoryCache.set(scene, nodes);
  return nodes;
}

function applyPivotScale(group: Group, scale: number, pivot?: readonly [number, number, number]) {
  const active = scale > 0.01;
  group.visible = active;
  if (!active) return;
  const s = Math.max(0.01, scale);
  group.scale.set(s, s, s);
  if (pivot) {
    group.position.set(pivot[0] * (1 - s), pivot[1] * (1 - s), pivot[2] * (1 - s));
  }
}

export function syncCompanionAccessories(
  scene: Object3D,
  activeClipName: string | undefined | null,
  normalizedProgress = 0.5,
  elapsedSeconds = 0,
  options?: CompanionAccessorySyncOptions,
) {
  const nodes = ensureAccessories(scene);
  if (!nodes) return;

  const propScale = computePropScale(normalizedProgress);

  applyPivotScale(nodes.searchGlass, activeClipName === 'search' ? propScale : 0, [0, 12, 0]);
  applyPivotScale(nodes.flexMask, activeClipName === 'flex' ? propScale : 0, MASK_PIVOT);
  applyPivotScale(nodes.marchFlag, activeClipName === 'march' ? propScale : 0, [-5.2, 13.5, 0]);
  applyPivotScale(nodes.wiggleLeftMaraca, activeClipName === 'wiggle' ? propScale : 0, [5.2, 13.5, 0]);
  applyPivotScale(nodes.wiggleRightMaraca, activeClipName === 'wiggle' ? propScale : 0, [-5.2, 13.5, 0]);
  applyPivotScale(nodes.perfectCrown, activeClipName === 'perfect_crown' ? propScale : 0);

  const fistPose = computeFistPose(activeClipName, normalizedProgress);
  if (nodes.fistLeftMorph) {
    nodes.fistLeftMorph.influences[nodes.fistLeftMorph.index] = fistPose.left;
  }
  if (nodes.fistRightMorph) {
    nodes.fistRightMorph.influences[nodes.fistRightMorph.index] = fistPose.right;
  }

  if (activeClipName === 'bow') {
    const hatPose = computeBowHatPose(normalizedProgress);
    const showHat = hatPose.scale > 0.01;
    nodes.bowHat.visible = showHat;
    if (showHat) {
      nodes.bowHat.position.set(hatPose.position[0], hatPose.position[1], hatPose.position[2]);
      nodes.bowHat.rotation.set(hatPose.rotation[0], hatPose.rotation[1], hatPose.rotation[2]);
      const hs = Math.max(0.01, hatPose.scale);
      nodes.bowHatVisual.scale.set(hs, hs, hs);
    }
  } else {
    nodes.bowHat.visible = false;
  }

  if (activeClipName === 'think') {
    let bulbScale = 0;
    if (normalizedProgress >= 0.48 && normalizedProgress <= 0.94) {
      bulbScale = computePropScale((normalizedProgress - 0.48) / 0.46, 0.24, 0.2);
    }
    const showBulb = bulbScale > 0.01;
    nodes.thinkBulb.visible = showBulb;
    if (showBulb) {
      const s = Math.max(0.01, bulbScale);
      const bob = Math.sin(normalizedProgress * Math.PI * 2 + elapsedSeconds * 3.5) * 1.2;
      const pulse = 1 + 0.16 * Math.sin(normalizedProgress * Math.PI * 4 + elapsedSeconds * 5);
      nodes.thinkBulb.position.set(THINK_BULB_POS[0], THINK_BULB_POS[1] + bob, THINK_BULB_POS[2]);
      nodes.thinkBulb.scale.set(s, s, s);
      nodes.thinkRayGroup.scale.set(pulse, pulse, 1);
    }
  } else {
    nodes.thinkBulb.visible = false;
  }

  const hideEyelids =
    !activeClipName ||
    activeClipName === 'flex' ||
    (activeClipName === 'peekaboo' && normalizedProgress >= 0.22 && normalizedProgress <= 0.78);
  const blink = hideEyelids ? 0 : computeBlinkAmount(activeClipName, normalizedProgress, elapsedSeconds);
  const eyelidsVisible = !hideEyelids && blink > 0.02;
  const eyelidRotX = EYELID_OPEN_ROT_X + (EYELID_CLOSED_ROT_X - EYELID_OPEN_ROT_X) * blink;

  nodes.leftEyelid.visible = eyelidsVisible;
  nodes.rightEyelid.visible = eyelidsVisible;
  nodes.leftEyelid.rotation.set(eyelidRotX, EYELID_LEFT_YAW_RAD, 0);
  nodes.rightEyelid.rotation.set(eyelidRotX, EYELID_RIGHT_YAW_RAD, 0);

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

  nodes.leftBrow.visible = browsVisible;
  nodes.rightBrow.visible = browsVisible;
  if (browsVisible) {
    nodes.leftBrow.position.set(BROW_LEFT_OFFSET[0], BROW_LEFT_OFFSET[1] + browPose.liftY, BROW_LEFT_OFFSET[2]);
    nodes.rightBrow.position.set(BROW_RIGHT_OFFSET[0], BROW_RIGHT_OFFSET[1] + browPose.liftY, BROW_RIGHT_OFFSET[2]);
    nodes.leftBrow.rotation.set(0, BROW_LEFT_YAW_RAD, BROW_BASE_ROT_Z - BROW_REST_SLOPE_RAD + browPose.leftTiltRad);
    nodes.rightBrow.rotation.set(0, BROW_RIGHT_YAW_RAD, BROW_BASE_ROT_Z + BROW_REST_SLOPE_RAD + browPose.rightTiltRad);
  }

  const res = getSharedAccessoryResources();
  const mouthPose = computeMouthPose(activeClipName, normalizedProgress);
  if (nodes.jawMorph) {
    nodes.jawMorph.influences[nodes.jawMorph.index] = mouthPose.jawOpen;
  }
  const mouthVisible = mouthPose.open > 0.04;
  nodes.mouthGroup.visible = mouthVisible;
  if (mouthVisible) {
    const targetCavityGeo =
      mouthPose.shape === 'o' ? res.mouthOCavityGeo : res.mouthSmileCavityGeo;
    const targetTongueGeo =
      mouthPose.shape === 'o' ? res.mouthOTongueGeo : res.mouthSmileTongueGeo;
    if (nodes.mouthCavity.geometry !== targetCavityGeo) {
      nodes.mouthCavity.geometry = targetCavityGeo;
    }
    if (nodes.mouthTongue.geometry !== targetTongueGeo) {
      nodes.mouthTongue.geometry = targetTongueGeo;
    }
    const jawDropY = mouthPose.jawOpen * (mouthPose.shape === 'o' ? 1.15 : 2.2);
    const jawRecessZ =
      mouthPose.shape === 'o' ? 0 : nodes.jawMorph ? -mouthPose.jawOpen * 0.45 : 0;
    nodes.mouthGroup.position.set(0, MOUTH_PIVOT_Y - jawDropY, jawRecessZ);
    nodes.mouthGroup.scale.set(mouthPose.wide, mouthPose.open, 1);
  } else {
    nodes.mouthGroup.position.set(0, MOUTH_PIVOT_Y, 0);
  }
}
