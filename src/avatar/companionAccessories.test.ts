import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  BufferGeometry,
  Group,
  Material,
  Mesh,
  Object3D,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  computeBlinkAmount,
  computeBowHatPose,
  computeBrowPose,
  computeFistPose,
  computeMouthPose,
  computePropScale,
  syncCompanionAccessories,
} from './companionAccessories';
import { COMPANION_PROPS_SPEC, type SocketName } from './companionPropsSpec';

const BEAR_PROPS_GLB_PATH = path.resolve(process.cwd(), 'src/avatar/companions/bear-props.glb');

let propsTemplate: Object3D;
let initialTemplateSnapshot: Array<{
  name: string;
  visible: boolean;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
}>;

beforeAll(async () => {
  const buf = fs.readFileSync(BEAR_PROPS_GLB_PATH);
  const loader = new GLTFLoader();
  const gltf = await loader.parseAsync(
    buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
    '',
  );
  propsTemplate = gltf.scene;
  initialTemplateSnapshot = propsTemplate.children.map((child) => ({
    name: child.name,
    visible: child.visible,
    position: [child.position.x, child.position.y, child.position.z],
    rotation: [child.rotation.x, child.rotation.y, child.rotation.z],
    scale: [child.scale.x, child.scale.y, child.scale.z],
  }));
});

function createRigScene({ includeBearMesh }: { includeBearMesh: boolean }): Group {
  const root = new Group();
  root.name = includeBearMesh ? 'BearRigScene' : 'HumanRigScene';

  if (includeBearMesh) {
    const bearMesh = new Object3D();
    bearMesh.name = 'Bear_fixed_outfit';
    root.add(bearMesh);
  } else {
    const humanMesh = new Object3D();
    humanMesh.name = 'Body_female';
    root.add(humanMesh);
  }

  for (const boneName of ['Head', 'LeftHand', 'RightHand']) {
    const bone = new Group();
    bone.name = boneName;
    root.add(bone);
  }

  return root;
}

function collectMeshes(root: Object3D): Mesh[] {
  const meshes: Mesh[] = [];
  root.traverse((obj) => {
    if (obj instanceof Mesh) {
      meshes.push(obj);
    }
  });
  return meshes;
}

function countByName(root: Object3D, name: string): number {
  let count = 0;
  root.traverse((obj) => {
    if (obj.name === name) count += 1;
  });
  return count;
}

function requireChild(parent: Object3D, name: string): Object3D {
  const found = parent.children.find((child) => child.name === name);
  if (!found) {
    throw new Error(`Expected direct child "${name}" under "${parent.name}"`);
  }
  return found;
}

describe('companionAccessories', () => {
  describe('non-bear rig safety', () => {
    it('attaches zero sockets or props when Bear_fixed_outfit is absent', () => {
      const humanScene = createRigScene({ includeBearMesh: false });

      syncCompanionAccessories(humanScene, 'idle', 0.5, 1.0, { propsTemplate });
      syncCompanionAccessories(humanScene, 'celebrate', 0.5, 1.75, { propsTemplate });
      syncCompanionAccessories(humanScene, 'flex', 0.5, 1.0, { propsTemplate });
      syncCompanionAccessories(humanScene, 'perfect_crown', 0.5, 1.0, { propsTemplate });

      expect(humanScene.getObjectByName('Head')?.children).toHaveLength(0);
      expect(humanScene.getObjectByName('LeftHand')?.children).toHaveLength(0);
      expect(humanScene.getObjectByName('RightHand')?.children).toHaveLength(0);
      for (const socketName of Object.keys(COMPANION_PROPS_SPEC.sockets)) {
        expect(humanScene.getObjectByName(socketName)).toBeUndefined();
      }
      expect(humanScene.getObjectByName('Prop_Eyelid_L')).toBeUndefined();
      expect(humanScene.getObjectByName('Prop_Brow_L')).toBeUndefined();
      expect(humanScene.getObjectByName('Prop_Mouth_Smile')).toBeUndefined();
    });
  });

  describe('virtual sockets, bear-props.glb mounting, clone isolation & GPU sharing', () => {
    it('mounts all 9 sockets, 8 props, and 6 facial nodes from bear-props.glb with full clone isolation and shared GPU buffers', () => {
      const sceneA = createRigScene({ includeBearMesh: true });
      const sceneB = createRigScene({ includeBearMesh: true });

      syncCompanionAccessories(sceneA, 'march', 0.5, 0.5, { propsTemplate });
      syncCompanionAccessories(sceneB, 'idle', 0.5, 0.5, { propsTemplate });

      // 1. All 9 virtual sockets exist on their spec parentBone with exact transforms
      for (const [socketName, spec] of Object.entries(COMPANION_PROPS_SPEC.sockets) as [
        SocketName,
        (typeof COMPANION_PROPS_SPEC.sockets)[SocketName],
      ][]) {
        const boneA = sceneA.getObjectByName(spec.parentBone)!;
        const socketA = requireChild(boneA, socketName);
        expect(socketA.position.toArray()).toEqual([...spec.position]);
        expect(socketA.rotation.x).toBeCloseTo(spec.rotationEulerXYZ[0], 6);
        expect(socketA.rotation.y).toBeCloseTo(spec.rotationEulerXYZ[1], 6);
        expect(socketA.rotation.z).toBeCloseTo(spec.rotationEulerXYZ[2], 6);
      }

      // 2. All 8 props + childNodeNames + 6 facial nodes mounted under their sockets
      for (const propSpec of COMPANION_PROPS_SPEC.props) {
        const socketA = sceneA.getObjectByName(propSpec.socket)!;
        const nodeA = requireChild(socketA, propSpec.nodeName);
        const socketB = sceneB.getObjectByName(propSpec.socket)!;
        const nodeB = requireChild(socketB, propSpec.nodeName);
        const templateNode = propsTemplate.getObjectByName(propSpec.nodeName)!;

        expect(nodeA).not.toBe(templateNode);
        expect(nodeB).not.toBe(templateNode);
        expect(nodeA).not.toBe(nodeB);

        for (const childName of propSpec.childNodeNames ?? []) {
          const childA = nodeA.getObjectByName(childName);
          const childB = nodeB.getObjectByName(childName);
          const templateChild = templateNode.getObjectByName(childName);
          expect(childA).toBeDefined();
          expect(childB).toBeDefined();
          expect(childA).not.toBe(templateChild);
          expect(childA).not.toBe(childB);
        }
      }

      const faceSocketA = sceneA.getObjectByName(COMPANION_PROPS_SPEC.facialNodes.socket)!;
      const faceSocketB = sceneB.getObjectByName(COMPANION_PROPS_SPEC.facialNodes.socket)!;
      for (const facialNodeName of Object.values(COMPANION_PROPS_SPEC.facialNodes.nodes)) {
        const fA = requireChild(faceSocketA, facialNodeName);
        const fB = requireChild(faceSocketB, facialNodeName);
        const fT = propsTemplate.getObjectByName(facialNodeName)!;
        expect(fA).not.toBe(fT);
        expect(fB).not.toBe(fT);
        expect(fA).not.toBe(fB);
      }

      // 3. Clone isolation: march on sceneA must NOT show Prop_MarchFlag on sceneB
      expect(sceneA.getObjectByName('Prop_MarchFlag')!.visible).toBe(true);
      expect(sceneB.getObjectByName('Prop_MarchFlag')!.visible).toBe(false);

      syncCompanionAccessories(sceneB, 'flex', 0.5, 0.5, { propsTemplate });
      expect(sceneB.getObjectByName('Prop_FlexMask')!.visible).toBe(true);
      expect(sceneA.getObjectByName('Prop_FlexMask')!.visible).toBe(false);
      expect(sceneA.getObjectByName('Prop_MarchFlag')!.visible).toBe(true);

      // 4. Shared GPU BufferGeometry & Material references across cloned bear scenes
      const meshesA = collectMeshes(sceneA);
      const meshesB = collectMeshes(sceneB);
      expect(meshesA.length).toBeGreaterThanOrEqual(25);
      expect(meshesB).toHaveLength(meshesA.length);
      for (let i = 0; i < meshesA.length; i++) {
        expect(meshesA[i]).not.toBe(meshesB[i]);
        expect(meshesA[i].geometry).toBeInstanceOf(BufferGeometry);
        expect(meshesA[i].material).toBeInstanceOf(Material);
        expect(meshesA[i].geometry).toBe(meshesB[i].geometry);
        expect(meshesA[i].material).toBe(meshesB[i].material);
        expect(meshesA[i].frustumCulled).toBe(false);
      }

      // 5. propsTemplate itself was NEVER mutated (children, visibility, transforms preserved)
      expect(propsTemplate.children).toHaveLength(initialTemplateSnapshot.length);
      for (let i = 0; i < initialTemplateSnapshot.length; i++) {
        const snap = initialTemplateSnapshot[i];
        const live = propsTemplate.children[i];
        expect(live.name).toBe(snap.name);
        expect(live.parent).toBe(propsTemplate);
        expect(live.visible).toBe(snap.visible);
        expect(live.position.toArray()).toEqual(snap.position);
        expect([live.rotation.x, live.rotation.y, live.rotation.z]).toEqual(snap.rotation);
        expect(live.scale.toArray()).toEqual(snap.scale);
      }
    });
  });

  describe('graceful fallback without propsTemplate and deferred mounting', () => {
    it('does not throw when propsTemplate is absent/null, still drives morph targets, and mounts once when propsTemplate arrives later', () => {
      const scene = createRigScene({ includeBearMesh: true });
      const morphMesh = new Mesh();
      morphMesh.name = 'Bear_fixed_outfit';
      morphMesh.morphTargetDictionary = { jaw_open: 0, fist_left: 1, fist_right: 2 };
      morphMesh.morphTargetInfluences = [0, 0, 0];
      scene.remove(scene.getObjectByName('Bear_fixed_outfit')!);
      scene.add(morphMesh);

      expect(() => syncCompanionAccessories(scene, 'march', 0.5, 0.5)).not.toThrow();
      expect(morphMesh.morphTargetInfluences[0]).toBe(0);
      expect(morphMesh.morphTargetInfluences[1]).toBe(0);
      expect(morphMesh.morphTargetInfluences[2]).toBe(1);
      expect(scene.getObjectByName('Socket_RightFlagGrip')).toBeDefined();
      expect(scene.getObjectByName('Prop_MarchFlag')).toBeUndefined();

      expect(() =>
        syncCompanionAccessories(scene, 'wiggle', 0.5, 0.5, { propsTemplate: null }),
      ).not.toThrow();
      expect(morphMesh.morphTargetInfluences[0]).toBeCloseTo(0.35, 5);
      expect(morphMesh.morphTargetInfluences[1]).toBe(1);
      expect(morphMesh.morphTargetInfluences[2]).toBe(1);

      expect(() => syncCompanionAccessories(scene, 'rule_surprise', 0.5, 0.5)).not.toThrow();
      expect(morphMesh.morphTargetInfluences[0]).toBeCloseTo(0.95, 5);
      expect(morphMesh.morphTargetInfluences[1]).toBe(0);
      expect(morphMesh.morphTargetInfluences[2]).toBe(0);

      // Later frame: propsTemplate arrives — mounts cleanly once with zero duplicates
      syncCompanionAccessories(scene, 'march', 0.5, 0.5, { propsTemplate });
      syncCompanionAccessories(scene, 'march', 0.5, 0.6, { propsTemplate });

      expect(scene.getObjectByName('Prop_MarchFlag')!.visible).toBe(true);
      for (const socketName of Object.keys(COMPANION_PROPS_SPEC.sockets)) {
        expect(countByName(scene, socketName)).toBe(1);
      }
      for (const propSpec of COMPANION_PROPS_SPEC.props) {
        expect(countByName(scene, propSpec.nodeName)).toBe(1);
      }
      for (const facialNodeName of Object.values(COMPANION_PROPS_SPEC.facialNodes.nodes)) {
        expect(countByName(scene, facialNodeName)).toBe(1);
      }
    });
  });

  describe('prop visibility, envelopes & clip behaviors', () => {
    it('computes smooth prop scale-in/scale-out envelope peaking at 1.0', () => {
      expect(computePropScale(0)).toBe(0);
      expect(computePropScale(1)).toBe(0);
      expect(computePropScale(Number.NaN)).toBe(0);
      expect(computePropScale(0.07)).toBeGreaterThan(0.5);
      expect(computePropScale(0.07)).toBeLessThan(1);
      expect(computePropScale(0.5)).toBe(1);
      expect(computePropScale(0.93)).toBeGreaterThan(0.5);
      expect(computePropScale(0.93)).toBeLessThan(1);
    });

    it('shows Prop_SearchGlass on search, Prop_FlexMask on flex, and hides all props on idle', () => {
      const scene = createRigScene({ includeBearMesh: true });
      syncCompanionAccessories(scene, 'search', 0.5, 0.5, { propsTemplate });

      const searchGlass = scene.getObjectByName('Prop_SearchGlass')!;
      const flexMask = scene.getObjectByName('Prop_FlexMask')!;
      expect(searchGlass.parent?.name).toBe('Socket_RightSearch');
      expect(searchGlass.visible).toBe(true);
      expect(searchGlass.scale.x).toBeCloseTo(1, 5);
      expect(flexMask.visible).toBe(false);

      syncCompanionAccessories(scene, 'flex', 0.5, 0.5, { propsTemplate });
      expect(searchGlass.visible).toBe(false);
      expect(flexMask.parent?.name).toBe('Socket_HeadMask');
      expect(flexMask.visible).toBe(true);
      expect(flexMask.scale.x).toBeCloseTo(1, 5);

      syncCompanionAccessories(scene, 'flex', 0.05, 0.05, { propsTemplate });
      expect(flexMask.visible).toBe(true);
      expect(flexMask.scale.x).toBeLessThan(0.7);

      syncCompanionAccessories(scene, 'idle', 0.5, 0.5, { propsTemplate });
      for (const propSpec of COMPANION_PROPS_SPEC.props) {
        expect(scene.getObjectByName(propSpec.nodeName)!.visible).toBe(false);
      }
    });

    it('centers Prop_ThinkBulb above Head at Socket_HeadBulb [0, 84.5, 4], bobs, and pulses Prop_ThinkBulb_Rays within [0.48, 0.94]', () => {
      const scene = createRigScene({ includeBearMesh: true });
      syncCompanionAccessories(scene, 'think', 0.71, 1.0, { propsTemplate });
      scene.updateMatrixWorld(true);

      const socket = scene.getObjectByName('Socket_HeadBulb')!;
      const thinkBulb = requireChild(socket, 'Prop_ThinkBulb');
      const rays = thinkBulb.getObjectByName('Prop_ThinkBulb_Rays')!;

      const worldPos = new Vector3();
      thinkBulb.getWorldPosition(worldPos);
      expect(worldPos.x).toBeCloseTo(0, 5);
      expect(Math.abs(worldPos.y - 84.5)).toBeLessThanOrEqual(1.3);
      expect(worldPos.z).toBeCloseTo(4, 5);
      expect(thinkBulb.visible).toBe(true);
      expect(thinkBulb.scale.x).toBeCloseTo(1, 5);
      expect(rays.scale.x).toBeCloseTo(rays.scale.y, 5);
      expect(rays.scale.z).toBe(1);
      expect(rays.scale.x).toBeGreaterThanOrEqual(0.84);
      expect(rays.scale.x).toBeLessThanOrEqual(1.16);

      syncCompanionAccessories(scene, 'think', 0.52, 0.9, { propsTemplate });
      expect(thinkBulb.visible).toBe(true);
      expect(thinkBulb.scale.x).toBeGreaterThan(0.01);

      syncCompanionAccessories(scene, 'think', 0.3, 0.5, { propsTemplate });
      expect(thinkBulb.visible).toBe(false);

      syncCompanionAccessories(scene, 'think', 0.96, 1.5, { propsTemplate });
      expect(thinkBulb.visible).toBe(false);

      syncCompanionAccessories(scene, 'search', 0.71, 1.0, { propsTemplate });
      expect(thinkBulb.visible).toBe(false);
    });

    it('mounts Prop_MarchFlag on Socket_RightFlagGrip during march and dual maracas on wiggle with fist morphs', () => {
      expect(computeFistPose('march', 0)).toEqual({ left: 0, right: 0 });
      expect(computeFistPose('march', 0.5)).toEqual({ left: 0, right: 1 });
      expect(computeFistPose('wiggle', 0.5)).toEqual({ left: 1, right: 1 });
      expect(computeFistPose('clap', 0.5)).toEqual({ left: 0, right: 0 });

      const scene = createRigScene({ includeBearMesh: true });
      const fistMesh = new Mesh();
      fistMesh.name = 'Bear_fixed_outfit';
      fistMesh.morphTargetDictionary = { jaw_open: 0, fist_left: 1, fist_right: 2 };
      fistMesh.morphTargetInfluences = [0, 0, 0];
      scene.remove(scene.getObjectByName('Bear_fixed_outfit')!);
      scene.add(fistMesh);

      syncCompanionAccessories(scene, 'march', 0.5, 0.5, { propsTemplate });
      const marchFlag = scene.getObjectByName('Prop_MarchFlag')!;
      const leftMaraca = scene.getObjectByName('Prop_Maraca_L')!;
      const rightMaraca = scene.getObjectByName('Prop_Maraca_R')!;
      expect(marchFlag.parent?.name).toBe('Socket_RightFlagGrip');
      expect(marchFlag.visible).toBe(true);
      expect(leftMaraca.visible).toBe(false);
      expect(rightMaraca.visible).toBe(false);
      expect(fistMesh.morphTargetInfluences[1]).toBe(0);
      expect(fistMesh.morphTargetInfluences[2]).toBe(1);

      syncCompanionAccessories(scene, 'wiggle', 0.5, 0.5, { propsTemplate });
      expect(marchFlag.visible).toBe(false);
      expect(leftMaraca.parent?.name).toBe('Socket_LeftMaracaGrip');
      expect(rightMaraca.parent?.name).toBe('Socket_RightMaracaGrip');
      expect(leftMaraca.visible).toBe(true);
      expect(rightMaraca.visible).toBe(true);
      expect(fistMesh.morphTargetInfluences[1]).toBe(1);
      expect(fistMesh.morphTargetInfluences[2]).toBe(1);

      syncCompanionAccessories(scene, 'wiggle', 0, 0, { propsTemplate });
      expect(leftMaraca.visible).toBe(false);
      expect(rightMaraca.visible).toBe(false);
      expect(fistMesh.morphTargetInfluences[1]).toBe(0);
      expect(fistMesh.morphTargetInfluences[2]).toBe(0);

      syncCompanionAccessories(scene, 'idle', 0.5, 0.5, { propsTemplate });
      expect(fistMesh.morphTargetInfluences[1]).toBe(0);
      expect(fistMesh.morphTargetInfluences[2]).toBe(0);
    });

    it('keeps Prop_BowHat seated on Socket_HeadHat throughout bow and Prop_PerfectCrown on Socket_HeadCrown on perfect_crown', () => {
      const scene = createRigScene({ includeBearMesh: true });
      const worldPos = new Vector3();

      for (const progress of [0.08, 0.25, 0.5, 0.75, 0.9]) {
        const pose = computeBowHatPose(progress);
        expect(pose.position).toEqual([0, 72.8, 0.4]);
        expect(pose.rotation).toEqual([-0.05, 0, 0]);
        expect(pose.scale).toBeGreaterThan(0.8);

        syncCompanionAccessories(scene, 'bow', progress, progress, { propsTemplate });
        scene.updateMatrixWorld(true);
        const bowHat = scene.getObjectByName('Prop_BowHat')!;
        expect(bowHat.parent?.name).toBe('Socket_HeadHat');
        expect(bowHat.visible).toBe(true);
        bowHat.getWorldPosition(worldPos);
        expect(worldPos.x).toBeCloseTo(0, 5);
        expect(worldPos.y).toBeCloseTo(72.8, 5);
        expect(worldPos.z).toBeCloseTo(0.4, 5);
        expect(bowHat.scale.x).toBeCloseTo(pose.scale, 5);
      }

      syncCompanionAccessories(scene, 'perfect_crown', 0.5, 0.8, { propsTemplate });
      scene.updateMatrixWorld(true);
      const bowHat = scene.getObjectByName('Prop_BowHat')!;
      const crown = scene.getObjectByName('Prop_PerfectCrown')!;
      expect(bowHat.visible).toBe(false);
      expect(crown.parent?.name).toBe('Socket_HeadCrown');
      expect(crown.visible).toBe(true);
      crown.getWorldPosition(worldPos);
      expect(worldPos.x).toBeCloseTo(0, 5);
      expect(worldPos.y).toBeCloseTo(72.2, 5);
      expect(worldPos.z).toBeCloseTo(0.8, 5);
      expect(crown.scale.x).toBeCloseTo(1, 5);

      syncCompanionAccessories(scene, 'celebrate', 0.5, 0.8, { propsTemplate });
      expect(crown.visible).toBe(false);
    });
  });

  describe('3D blinking, open mouth & phase-aware brows', () => {
    it('attaches facial nodes under Socket_HeadFace and keeps frame 0 neutral', () => {
      const scene = createRigScene({ includeBearMesh: true });
      syncCompanionAccessories(scene, 'idle', 0, 0, { propsTemplate });

      const faceSocket = scene.getObjectByName('Socket_HeadFace')!;
      const leftEyelid = requireChild(faceSocket, 'Prop_Eyelid_L');
      const rightEyelid = requireChild(faceSocket, 'Prop_Eyelid_R');
      const leftBrow = requireChild(faceSocket, 'Prop_Brow_L');
      const rightBrow = requireChild(faceSocket, 'Prop_Brow_R');
      const mouthSmile = requireChild(faceSocket, 'Prop_Mouth_Smile');
      const mouthO = requireChild(faceSocket, 'Prop_Mouth_O');

      expect(leftEyelid.position.x).toBeCloseTo(17.3, 2);
      expect(rightEyelid.position.x).toBeCloseTo(-17.3, 2);
      expect(leftEyelid.rotation.order).toBe('YXZ');
      expect(leftEyelid.rotation.y).toBeCloseTo(0.3, 4);
      expect(rightEyelid.rotation.y).toBeCloseTo(-0.28, 4);

      expect(leftBrow.position.x).toBeCloseTo(17.3, 2);
      expect(rightBrow.position.x).toBeCloseTo(-17.3, 2);
      expect(leftBrow.position.y).toBeCloseTo(41.2, 2);

      expect(leftEyelid.visible).toBe(false);
      expect(rightEyelid.visible).toBe(false);
      expect(leftBrow.visible).toBe(false);
      expect(rightBrow.visible).toBe(false);
      expect(mouthSmile.visible).toBe(false);
      expect(mouthO.visible).toBe(false);

      // Frame-0 parity: normalizedProgress === 0 keeps brows and mouth neutral/hidden even on expressive clips
      syncCompanionAccessories(scene, 'celebrate', 0, 0, { propsTemplate });
      expect(leftBrow.visible).toBe(false);
      expect(rightBrow.visible).toBe(false);
      expect(mouthSmile.visible).toBe(false);
      expect(mouthO.visible).toBe(false);
    });

    it('computes periodic ~3.4s blinks and expressive mid-gesture blinks while hidden on flex/peekaboo', () => {
      expect(computeBlinkAmount('idle_breathe', 0, 0)).toBe(0);
      expect(computeBlinkAmount('celebrate', 0.5, 0)).toBe(0);
      expect(computeBlinkAmount(null, 0.5, 1.75)).toBe(0);

      expect(computeBlinkAmount('idle_breathe', 0.3, 1.75)).toBeGreaterThanOrEqual(0.9);
      expect(computeBlinkAmount('idle_breathe', 0.3, 5.15)).toBeGreaterThanOrEqual(0.9);
      expect(computeBlinkAmount('idle_breathe', 0.3, 1.0)).toBe(0);

      expect(computeBlinkAmount('wave', 0.51, 0.9)).toBeGreaterThanOrEqual(0.9);
      expect(computeBlinkAmount('encourage', 0.51, 0.9)).toBeGreaterThanOrEqual(0.9);

      expect(computeBlinkAmount('flex', 0.51, 1.75)).toBe(0);
      expect(computeBlinkAmount('peekaboo', 0.5, 1.75)).toBe(0);
      expect(computeBlinkAmount('peekaboo', 0.1, 1.75)).toBeGreaterThanOrEqual(0.9);
      expect(computeBlinkAmount('sleepy_yawn', 0.49, 0)).toBeGreaterThan(0.65);

      const scene = createRigScene({ includeBearMesh: true });
      syncCompanionAccessories(scene, 'idle_breathe', 0.3, 1.755, { propsTemplate });
      const leftEyelid = scene.getObjectByName('Prop_Eyelid_L')!;
      const rightEyelid = scene.getObjectByName('Prop_Eyelid_R')!;
      expect(leftEyelid.visible).toBe(true);
      expect(rightEyelid.visible).toBe(true);
      expect(leftEyelid.rotation.x).toBeGreaterThanOrEqual(0.85);

      syncCompanionAccessories(scene, 'flex', 0.5, 1.75, { propsTemplate });
      expect(leftEyelid.visible).toBe(false);
      expect(rightEyelid.visible).toBe(false);
    });

    it('toggles Prop_Mouth_Smile vs Prop_Mouth_O and drives jaw_open morph influence across clips', () => {
      expect(computeMouthPose(null, 0.5)).toEqual({ open: 0, wide: 1, jawOpen: 0, shape: 'smile' });
      expect(computeMouthPose('idle_breathe', 0.5)).toEqual({ open: 0, wide: 1, jawOpen: 0, shape: 'smile' });
      expect(computeMouthPose('celebrate', 0)).toEqual({ open: 0, wide: 1, jawOpen: 0, shape: 'smile' });

      const celebratePose = computeMouthPose('celebrate', 0.5);
      expect(celebratePose.open).toBeCloseTo(0.78, 5);
      expect(celebratePose.wide).toBeCloseTo(1.12, 5);
      expect(celebratePose.jawOpen).toBeCloseTo(0.5, 5);
      expect(celebratePose.shape).toBe('smile');

      const surprisePose = computeMouthPose('rule_surprise', 0.5);
      expect(surprisePose.open).toBeCloseTo(0.92, 5);
      expect(surprisePose.wide).toBeCloseTo(0.94, 5);
      expect(surprisePose.jawOpen).toBeCloseTo(0.95, 5);
      expect(surprisePose.shape).toBe('o');

      const yawnPose = computeMouthPose('sleepy_yawn', 0.51);
      expect(yawnPose.open).toBeGreaterThan(0.9);
      expect(yawnPose.wide).toBeCloseTo(0.78, 5);
      expect(yawnPose.jawOpen).toBeGreaterThan(0.85);
      expect(yawnPose.shape).toBe('o');

      expect(computeMouthPose('wiggle', 0.5).jawOpen).toBeCloseTo(0.35, 5);
      expect(computeMouthPose('tickle_giggle', 0.5).open).toBeGreaterThan(0.4);
      expect(computeMouthPose('tickle_giggle', 0.5).jawOpen).toBeGreaterThan(0.25);
      expect(computeMouthPose('talk_explain', 0.5).jawOpen).toBeCloseTo(0.22 * 0.42, 5);
      expect(computeMouthPose('talk_explain', 0.25).jawOpen).toBeCloseTo(0.64 * 0.42, 5);

      // Without jaw_open morph target (older GLB safety)
      const legacyScene = createRigScene({ includeBearMesh: true });
      const legacyMesh = new Mesh();
      legacyMesh.name = 'Bear_fixed_outfit';
      legacyMesh.morphTargetDictionary = { unrelated: 0 };
      legacyMesh.morphTargetInfluences = [0.3];
      legacyScene.remove(legacyScene.getObjectByName('Bear_fixed_outfit')!);
      legacyScene.add(legacyMesh);

      syncCompanionAccessories(legacyScene, 'rule_surprise', 0.5, 0.5, { propsTemplate });
      const legacyMouthO = legacyScene.getObjectByName('Prop_Mouth_O')!;
      const legacyMouthSmile = legacyScene.getObjectByName('Prop_Mouth_Smile')!;
      expect(legacyMouthO.visible).toBe(true);
      expect(legacyMouthSmile.visible).toBe(false);
      expect(legacyMouthO.position.y).toBeCloseTo(18.0 - 0.95 * 1.15, 4);
      expect(legacyMouthO.position.z).toBe(0);
      expect(legacyMesh.morphTargetInfluences).toEqual([0.3]);

      // With jaw_open morph target present
      const jawScene = createRigScene({ includeBearMesh: true });
      const jawMesh = new Mesh();
      jawMesh.name = 'Bear_fixed_outfit';
      jawMesh.morphTargetDictionary = { unrelated: 0, jaw_open: 1 };
      jawMesh.morphTargetInfluences = [0.25, 0];
      jawScene.remove(jawScene.getObjectByName('Bear_fixed_outfit')!);
      jawScene.add(jawMesh);

      syncCompanionAccessories(jawScene, 'perfect_crown', 0.5, 0.5, { propsTemplate });
      const mouthSmile = jawScene.getObjectByName('Prop_Mouth_Smile')!;
      const mouthO = jawScene.getObjectByName('Prop_Mouth_O')!;
      expect(mouthSmile.visible).toBe(true);
      expect(mouthO.visible).toBe(false);
      expect(mouthSmile.scale.y).toBeGreaterThan(0.7);
      expect(mouthSmile.position.z).toBeCloseTo(-0.5 * 0.45, 4);
      expect(jawMesh.morphTargetInfluences[1]).toBeCloseTo(0.5, 5);
      expect(jawMesh.morphTargetInfluences[0]).toBe(0.25);

      syncCompanionAccessories(jawScene, 'rule_surprise', 0.5, 0.5, { propsTemplate });
      expect(jawMesh.morphTargetInfluences[1]).toBeCloseTo(0.95, 5);
      expect(mouthSmile.visible).toBe(false);
      expect(mouthO.visible).toBe(true);
      expect(mouthO.position.y).toBeCloseTo(18.0 - 0.95 * 1.15, 4);
      expect(mouthO.position.z).toBe(0);

      syncCompanionAccessories(jawScene, null, 0.5, 0.5, { propsTemplate });
      expect(mouthSmile.visible).toBe(false);
      expect(mouthO.visible).toBe(false);
      expect(jawMesh.morphTargetInfluences[1]).toBe(0);
      expect(jawMesh.morphTargetInfluences[0]).toBe(0.25);

      // Fallback lookup when jaw_open is on a sibling mesh in scene
      const siblingScene = createRigScene({ includeBearMesh: true });
      const siblingMorphMesh = new Mesh();
      siblingMorphMesh.name = 'Bear_jaw_target';
      siblingMorphMesh.morphTargetDictionary = { jaw_open: 0 };
      siblingMorphMesh.morphTargetInfluences = [0];
      siblingScene.add(siblingMorphMesh);
      syncCompanionAccessories(siblingScene, 'rule_surprise', 0.5, 0.5, { propsTemplate });
      expect(siblingMorphMesh.morphTargetInfluences[0]).toBeCloseTo(0.95, 5);
    });

    it('computes phase-aware brow poses across all expressive clips and preserves backward-compatible API', () => {
      expect(computeBrowPose(null)).toEqual({ liftY: 0, leftTiltRad: 0, rightTiltRad: 0 });
      expect(computeBrowPose('idle')).toEqual({ liftY: 0, leftTiltRad: 0, rightTiltRad: 0 });
      expect(computeBrowPose('celebrate').liftY).toBeGreaterThan(0);
      expect(computeBrowPose('celebrate', 0).liftY).toBe(0);

      const sympatheticEncourage = computeBrowPose('encourage');
      expect(sympatheticEncourage.leftTiltRad).toBeLessThan(0);
      expect(sympatheticEncourage.rightTiltRad).toBeGreaterThan(0);

      for (const clip of ['think', 'search', 'listen', 'hint_spotlight'] as const) {
        const curious = computeBrowPose(clip);
        expect(curious.liftY).toBeGreaterThan(0);
        expect(Math.abs(curious.leftTiltRad)).not.toBeCloseTo(Math.abs(curious.rightTiltRad), 3);
      }

      const scene = createRigScene({ includeBearMesh: true });

      for (const expressiveClip of [
        'celebrate', 'clap', 'jump', 'finale', 'wave', 'encourage', 'gentle_try_again',
        'shrug', 'think', 'search', 'listen', 'point_down', 'talk_explain',
        'count_one_two_three', 'sleepy_yawn', 'walk', 'peekaboo', 'wiggle', 'bow', 'march',
        'stretch', 'hint_spotlight', 'compare_tilt', 'navigate_step', 'rule_surprise',
        'sort_sequence', 'perfect_crown', 'happy_spin', 'high_five', 'warm_hug',
        'tickle_giggle', 'mini_nod',
      ]) {
        syncCompanionAccessories(scene, expressiveClip, 0.5, 0.5, { propsTemplate });
        expect(scene.getObjectByName('Prop_Brow_L')!.visible).toBe(true);
        expect(scene.getObjectByName('Prop_Brow_R')!.visible).toBe(true);
      }

      const livingIdle = computeBrowPose('idle_breathe', { alwaysShowBrows: true });
      expect(livingIdle.liftY).toBeGreaterThan(0);
      syncCompanionAccessories(scene, 'idle_breathe', 0, 0, {
        alwaysShowBrows: true,
        propsTemplate,
      });
      expect(scene.getObjectByName('Prop_Brow_L')!.visible).toBe(true);
      expect(scene.getObjectByName('Prop_Brow_R')!.visible).toBe(true);

      syncCompanionAccessories(scene, 'flex', 0.5, 0.5, { propsTemplate });
      expect(scene.getObjectByName('Prop_Brow_L')!.visible).toBe(false);
      expect(scene.getObjectByName('Prop_Brow_R')!.visible).toBe(false);
    });
  });
});
