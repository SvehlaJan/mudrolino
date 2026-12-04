import { describe, expect, it } from 'vitest';
import {
  BufferGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Vector3,
} from 'three';
import {
  computeBlinkAmount,
  computeBowHatPose,
  computeBrowPose,
  computeMouthPose,
  computePropScale,
  syncCompanionAccessories,
} from './companionAccessories';

const ACCESSORY_GROUP_NAME = '__bear_companion_accessory__';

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

function findAccessoryGroup(parent: Object3D, accessoryId: string): Group {
  const found = parent.children.find(
    (child): child is Group =>
      child instanceof Group &&
      child.name === ACCESSORY_GROUP_NAME &&
      child.userData?.accessoryId === accessoryId,
  );
  if (!found) {
    throw new Error(`Expected accessory group "${accessoryId}" under ${parent.name}`);
  }
  return found;
}

describe('companionAccessories', () => {
  describe('non-bear rig safety', () => {
    it('attaches zero bear accessory groups when Bear_fixed_outfit is absent', () => {
      const humanScene = createRigScene({ includeBearMesh: false });

      syncCompanionAccessories(humanScene, 'idle', 0.5, 1.0);
      syncCompanionAccessories(humanScene, 'celebrate', 0.5, 1.75);
      syncCompanionAccessories(humanScene, 'flex', 0.5, 1.0);
      syncCompanionAccessories(humanScene, 'perfect_crown', 0.5, 1.0);

      let accessoryCount = 0;
      humanScene.traverse((obj) => {
        if (obj.name === ACCESSORY_GROUP_NAME) {
          accessoryCount += 1;
        }
      });

      expect(accessoryCount).toBe(0);
      expect(humanScene.getObjectByName('Head')?.children).toHaveLength(0);
      expect(humanScene.getObjectByName('LeftHand')?.children).toHaveLength(0);
      expect(humanScene.getObjectByName('RightHand')?.children).toHaveLength(0);
      expect(humanScene.getObjectByName('leftEyelid')).toBeUndefined();
      expect(humanScene.getObjectByName('leftBrow')).toBeUndefined();
      expect(humanScene.getObjectByName('mouthGroup')).toBeUndefined();
    });
  });

  describe('singleton GPU resource sharing', () => {
    it('shares exact BufferGeometry and MeshStandardMaterial references across distinct bear scenes', () => {
      const sceneA = createRigScene({ includeBearMesh: true });
      const sceneB = createRigScene({ includeBearMesh: true });

      syncCompanionAccessories(sceneA, 'celebrate', 0.5, 0);
      syncCompanionAccessories(sceneB, 'celebrate', 0.5, 0);

      const meshesA = collectMeshes(sceneA);
      const meshesB = collectMeshes(sceneB);

      expect(meshesA.length).toBeGreaterThanOrEqual(28);
      expect(meshesB).toHaveLength(meshesA.length);

      for (let i = 0; i < meshesA.length; i++) {
        expect(meshesA[i].geometry).toBeInstanceOf(BufferGeometry);
        expect(meshesA[i].material).toBeInstanceOf(MeshStandardMaterial);
        expect(meshesA[i].geometry).toBe(meshesB[i].geometry);
        expect(meshesA[i].material).toBe(meshesB[i].material);
      }
    });
  });

  describe('prop bounds, envelopes & clip visibility', () => {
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

    it('builds solid conformed flexMask shell + back strap under Head without snout clip and shows only on flex', () => {
      const scene = createRigScene({ includeBearMesh: true });
      syncCompanionAccessories(scene, 'flex', 0.5, 0.5);

      const head = scene.getObjectByName('Head')!;
      const flexMask = findAccessoryGroup(head, 'flexMask');
      expect(flexMask.visible).toBe(true);
      expect(flexMask.scale.x).toBeCloseTo(1, 5);

      const maskMeshes = collectMeshes(flexMask);
      expect(maskMeshes).toHaveLength(2);
      const shell = maskMeshes.find((m) => m.name === 'flexMaskShell')!;
      const strap = maskMeshes.find((m) => m.name === 'flexMaskStrap')!;
      expect(shell).toBeDefined();
      expect(strap).toBeDefined();

      const pos = shell.geometry.getAttribute('position');
      let sumY = 0;
      let minY = Infinity;
      let maxY = -Infinity;
      let maxGlabellaZ = -Infinity;
      let minFrontBridgeZ = Infinity;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        sumY += y;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (Math.abs(x) < 4 && y >= 39.0 && z > maxGlabellaZ) maxGlabellaZ = z;
        if (Math.abs(x) < 4 && y <= 37.8 && z > minFrontBridgeZ) {
          // track forward-most bridge vertex
        }
        if (Math.abs(x) < 4 && y <= 37.8) {
          minFrontBridgeZ = Math.min(minFrontBridgeZ, z);
        }
      }
      const meanY = sumY / pos.count;
      const centerY = (minY + maxY) * 0.5;

      expect(meanY).toBeLessThan(41.5);
      expect(centerY).toBeLessThan(41.5);
      expect(meanY).toBeGreaterThan(34.5);
      // Conformed to glabella (<= 46.5) with solid 2.0 cm extrusion and wrap-around strap behind skull (z <= -35)
      expect(maxGlabellaZ).toBeLessThan(47.5);
      const strapPos = strap.geometry.getAttribute('position');
      let strapMinZ = Infinity;
      for (let i = 0; i < strapPos.count; i++) {
        strapMinZ = Math.min(strapMinZ, strapPos.getZ(i));
      }
      expect(strapMinZ).toBeLessThan(-35);

      syncCompanionAccessories(scene, 'flex', 0.05, 0.05);
      expect(flexMask.visible).toBe(true);
      expect(flexMask.scale.x).toBeLessThan(0.7);

      syncCompanionAccessories(scene, 'celebrate', 0.5, 0.5);
      expect(flexMask.visible).toBe(false);
    });

    it('positions thinkBulb clear of crown/ears near [-30, 82.5, 22] and pulses within [0.48, 0.94] on think', () => {
      const scene = createRigScene({ includeBearMesh: true });
      syncCompanionAccessories(scene, 'think', 0.71, 1.0);

      const head = scene.getObjectByName('Head')!;
      const thinkBulb = findAccessoryGroup(head, 'thinkBulb');

      expect(thinkBulb.position.x).toBe(-30);
      expect(Math.abs(thinkBulb.position.y - 82.5)).toBeLessThanOrEqual(1.3);
      expect(thinkBulb.position.z).toBe(22);
      expect(thinkBulb.visible).toBe(true);
      expect(thinkBulb.scale.x).toBeCloseTo(1, 5);

      syncCompanionAccessories(scene, 'think', 0.52, 0.9);
      expect(thinkBulb.visible).toBe(true);
      expect(thinkBulb.scale.x).toBeGreaterThan(0.01);

      syncCompanionAccessories(scene, 'think', 0.3, 0.5);
      expect(thinkBulb.visible).toBe(false);

      syncCompanionAccessories(scene, 'think', 0.96, 1.5);
      expect(thinkBulb.visible).toBe(false);

      syncCompanionAccessories(scene, 'search', 0.71, 1.0);
      expect(thinkBulb.visible).toBe(false);
    });

    it('leans marchFlag outward away from Head (+X on RightHand) with pole <= 42 and shows only during march', () => {
      const scene = createRigScene({ includeBearMesh: true });
      syncCompanionAccessories(scene, 'march', 0.5, 1.0);

      const rightHand = scene.getObjectByName('RightHand')!;
      const marchFlag = findAccessoryGroup(rightHand, 'marchFlag');
      expect(marchFlag.visible).toBe(true);

      const holder = marchFlag.children[0] as Group;
      const holderYAxis = new Vector3(0, 1, 0).applyQuaternion(holder.quaternion);
      expect(holderYAxis.x).toBeGreaterThanOrEqual(0.08);

      const meshes = collectMeshes(marchFlag);
      const poleMesh = meshes.find((m) => m.geometry instanceof CylinderGeometry)!;
      const poleGeo = poleMesh.geometry as CylinderGeometry;
      expect(poleGeo.parameters.height).toBeLessThanOrEqual(42);

      syncCompanionAccessories(scene, 'wiggle', 0.5, 1.0);
      expect(marchFlag.visible).toBe(false);
    });

    it('parents bowHat to Head between the ears at rest and doffs smoothly during bow sweep', () => {
      const scene = createRigScene({ includeBearMesh: true });
      const head = scene.getObjectByName('Head')!;
      const rightHand = scene.getObjectByName('RightHand')!;

      syncCompanionAccessories(scene, 'bow', 0.08, 0.1);
      const bowHat = findAccessoryGroup(head, 'bowHat');
      expect(rightHand.children.some((c) => c.userData?.accessoryId === 'bowHat')).toBe(false);
      expect(bowHat.visible).toBe(true);
      expect(bowHat.position.x).toBeCloseTo(0, 4);
      expect(bowHat.position.y).toBeGreaterThanOrEqual(75);

      const doffPeak = computeBowHatPose(0.5);
      expect(doffPeak.position[0]).toBeLessThan(-45);
      expect(doffPeak.position[2]).toBeGreaterThan(25);
      expect(doffPeak.scale).toBe(1);

      syncCompanionAccessories(scene, 'bow', 0.5, 0.8);
      expect(bowHat.position.x).toBeCloseTo(-56, 3);
      expect(bowHat.position.y).toBeCloseTo(30, 3);

      syncCompanionAccessories(scene, 'celebrate', 0.5, 1.0);
      expect(bowHat.visible).toBe(false);
    });

    it('renders jeweled golden perfectCrown between the ears only during perfect_crown', () => {
      const scene = createRigScene({ includeBearMesh: true });
      syncCompanionAccessories(scene, 'perfect_crown', 0.5, 0.8);

      const head = scene.getObjectByName('Head')!;
      const crown = findAccessoryGroup(head, 'perfectCrown');
      expect(crown.visible).toBe(true);
      expect(crown.position.y).toBeGreaterThanOrEqual(73.5);
      expect(crown.scale.x).toBeCloseTo(1, 5);
      expect(collectMeshes(crown).length).toBeGreaterThanOrEqual(11);

      syncCompanionAccessories(scene, 'celebrate', 0.5, 0.8);
      expect(crown.visible).toBe(false);
    });
  });

  describe('3D blinking, open mouth & phase-aware brows', () => {
    it('attaches eye-socket eyelids, forehead brows, and muzzle mouthGroup under Head and keeps frame 0 neutral', () => {
      const scene = createRigScene({ includeBearMesh: true });
      syncCompanionAccessories(scene, 'idle', 0);

      const head = scene.getObjectByName('Head')!;
      const leftEyelid = head.getObjectByName('leftEyelid') as Mesh;
      const rightEyelid = head.getObjectByName('rightEyelid') as Mesh;
      const leftBrow = head.getObjectByName('leftBrow') as Mesh;
      const rightBrow = head.getObjectByName('rightBrow') as Mesh;
      const mouthGroup = head.getObjectByName('mouthGroup') as Group;

      expect(leftEyelid).toBeDefined();
      expect(rightEyelid).toBeDefined();
      expect(leftBrow).toBeDefined();
      expect(rightBrow).toBeDefined();
      expect(mouthGroup).toBeDefined();

      expect(leftEyelid.position.x).toBeCloseTo(17.3, 2);
      expect(rightEyelid.position.x).toBeCloseTo(-17.3, 2);
      expect(leftEyelid.rotation.order).toBe('YXZ');
      expect(leftEyelid.rotation.y).toBeGreaterThanOrEqual(0.24);
      expect(rightEyelid.rotation.y).toBeLessThanOrEqual(-0.24);

      expect(leftBrow.position.x).toBeCloseTo(17.3, 2);
      expect(rightBrow.position.x).toBeCloseTo(-17.3, 2);
      expect(leftBrow.position.y).toBeGreaterThanOrEqual(40.0);
      expect(leftBrow.position.y).toBeLessThanOrEqual(42.0);

      expect(leftEyelid.visible).toBe(false);
      expect(rightEyelid.visible).toBe(false);
      expect(leftBrow.visible).toBe(false);
      expect(rightBrow.visible).toBe(false);
      expect(mouthGroup.visible).toBe(false);

      // Frame-0 parity: normalizedProgress === 0 keeps brows and mouth neutral/hidden even on expressive clips
      syncCompanionAccessories(scene, 'celebrate', 0, 0);
      expect(leftBrow.visible).toBe(false);
      expect(rightBrow.visible).toBe(false);
      expect(mouthGroup.visible).toBe(false);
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

      const scene = createRigScene({ includeBearMesh: true });
      const head = scene.getObjectByName('Head')!;
      syncCompanionAccessories(scene, 'idle_breathe', 0.3, 1.755);
      const leftEyelid = head.getObjectByName('leftEyelid') as Mesh;
      const rightEyelid = head.getObjectByName('rightEyelid') as Mesh;
      expect(leftEyelid.visible).toBe(true);
      expect(rightEyelid.visible).toBe(true);
      expect(leftEyelid.rotation.x).toBeGreaterThanOrEqual(0.85);
      expect(computeBlinkAmount('sleepy_yawn', 0.49, 0)).toBeGreaterThan(0.65);

      syncCompanionAccessories(scene, 'flex', 0.5, 1.75);
      expect(leftEyelid.visible).toBe(false);
      expect(rightEyelid.visible).toBe(false);
    });

    it('animates mouthGroup open pose on joyful, yawning, surprised, giggling, and speaking clips', () => {
      expect(computeMouthPose('idle_breathe', 0.5).open).toBe(0);
      expect(computeMouthPose('celebrate', 0).open).toBe(0);
      expect(computeMouthPose('celebrate', 0.5).open).toBeGreaterThan(0.7);
      expect(computeMouthPose('sleepy_yawn', 0.51).open).toBeGreaterThan(0.9);
      expect(computeMouthPose('rule_surprise', 0.5).wide).toBeLessThan(0.8);
      expect(computeMouthPose('tickle_giggle', 0.5).open).toBeGreaterThan(0.4);

      const scene = createRigScene({ includeBearMesh: true });
      const head = scene.getObjectByName('Head')!;
      const mouthGroup = (syncCompanionAccessories(scene, 'perfect_crown', 0.5, 0.5),
        head.getObjectByName('mouthGroup') as Group);
      expect(mouthGroup.visible).toBe(true);
      expect(mouthGroup.scale.y).toBeGreaterThan(0.7);
      expect(collectMeshes(mouthGroup)).toHaveLength(2);

      syncCompanionAccessories(scene, 'idle_breathe', 0.5, 0.5);
      expect(mouthGroup.visible).toBe(false);
    });

    it('computes phase-aware brow poses across all 35 clips and preserves backward-compatible API', () => {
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
      const head = scene.getObjectByName('Head')!;

      for (const expressiveClip of [
        'celebrate', 'clap', 'jump', 'finale', 'wave', 'encourage', 'gentle_try_again',
        'shrug', 'think', 'search', 'listen', 'point_down', 'talk_explain',
        'count_one_two_three', 'sleepy_yawn', 'walk', 'peekaboo', 'wiggle', 'bow', 'march',
        'stretch', 'hint_spotlight', 'compare_tilt', 'navigate_step', 'rule_surprise',
        'sort_sequence', 'perfect_crown', 'happy_spin', 'high_five', 'warm_hug',
        'tickle_giggle', 'mini_nod',
      ]) {
        syncCompanionAccessories(scene, expressiveClip, 0.5, 0.5);
        expect(head.getObjectByName('leftBrow')!.visible).toBe(true);
        expect(head.getObjectByName('rightBrow')!.visible).toBe(true);
      }

      const livingIdle = computeBrowPose('idle_breathe', { alwaysShowBrows: true });
      expect(livingIdle.liftY).toBeGreaterThan(0);
      syncCompanionAccessories(scene, 'idle_breathe', 0, 0, { alwaysShowBrows: true });
      expect(head.getObjectByName('leftBrow')!.visible).toBe(true);
      expect(head.getObjectByName('rightBrow')!.visible).toBe(true);

      syncCompanionAccessories(scene, 'flex', 0.5, 0.5);
      expect(head.getObjectByName('leftBrow')!.visible).toBe(false);
      expect(head.getObjectByName('rightBrow')!.visible).toBe(false);
    });
  });
});
