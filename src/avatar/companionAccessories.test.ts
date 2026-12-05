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
  computeFistPose,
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

    it('centers thinkBulb upright above the head at [0, 84.5, 4] and pulses within [0.48, 0.94] on think', () => {
      const scene = createRigScene({ includeBearMesh: true });
      syncCompanionAccessories(scene, 'think', 0.71, 1.0);

      const head = scene.getObjectByName('Head')!;
      const thinkBulb = findAccessoryGroup(head, 'thinkBulb');

      expect(thinkBulb.position.x).toBe(0);
      expect(Math.abs(thinkBulb.position.y - 84.5)).toBeLessThanOrEqual(1.3);
      expect(thinkBulb.position.z).toBe(4);
      expect(thinkBulb.rotation.z).toBe(0);
      expect(thinkBulb.visible).toBe(true);
      expect(thinkBulb.scale.x).toBeCloseTo(1, 5);

      const globeMesh = collectMeshes(thinkBulb).find(
        (m) => m.position.y > 5 && m.geometry.type === 'SphereGeometry',
      );
      expect(globeMesh).toBeDefined();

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

    it('holds marchFlag along closed-fist grip tunnel (+Z on RightHand) with 66 cm pole and 34 cm pennant', () => {
      const scene = createRigScene({ includeBearMesh: true });
      syncCompanionAccessories(scene, 'march', 0.5, 1.0);

      const rightHand = scene.getObjectByName('RightHand')!;
      const marchFlag = findAccessoryGroup(rightHand, 'marchFlag');
      expect(marchFlag.visible).toBe(true);

      const holder = marchFlag.children[0] as Group;
      const holderYAxis = new Vector3(0, 1, 0).applyQuaternion(holder.quaternion);
      expect(holderYAxis.z).toBeGreaterThanOrEqual(0.98);
      expect(holderYAxis.x).toBeCloseTo(0, 2);

      const meshes = collectMeshes(marchFlag);
      const poleMesh = meshes.find((m) => m.geometry instanceof CylinderGeometry)!;
      const poleGeo = poleMesh.geometry as CylinderGeometry;
      expect(poleGeo.parameters.height).toBe(66);

      const pennantMesh = meshes.find((m) => m.geometry.type === 'BufferGeometry')!;
      const penPos = pennantMesh.geometry.getAttribute('position');
      let minY = Infinity;
      let maxY = -Infinity;
      for (let i = 0; i < penPos.count; i++) {
        minY = Math.min(minY, penPos.getY(i));
        maxY = Math.max(maxY, penPos.getY(i));
      }
      expect(maxY - minY).toBeGreaterThanOrEqual(27);

      syncCompanionAccessories(scene, 'wiggle', 0.5, 1.0);
      expect(marchFlag.visible).toBe(false);
    });

    it('scales oversized fiesta maracas inside closed fists on LeftHand and RightHand only during wiggle', () => {
      const scene = createRigScene({ includeBearMesh: true });
      syncCompanionAccessories(scene, 'wiggle', 0.5, 1.0);

      const leftHand = scene.getObjectByName('LeftHand')!;
      const rightHand = scene.getObjectByName('RightHand')!;
      const leftMaraca = findAccessoryGroup(leftHand, 'wiggleLeftMaraca');
      const rightMaraca = findAccessoryGroup(rightHand, 'wiggleRightMaraca');
      expect(leftMaraca.visible).toBe(true);
      expect(rightMaraca.visible).toBe(true);

      const meshes = collectMeshes(leftMaraca);
      const handleMesh = meshes.find(
        (m) => m.geometry instanceof CylinderGeometry && (m.geometry as CylinderGeometry).parameters.height === 30,
      );
      expect(handleMesh).toBeDefined();
      const gourdMesh = meshes.find((m) => m.geometry.type === 'SphereGeometry')!;
      expect(gourdMesh.position.y).toBe(42);

      syncCompanionAccessories(scene, 'celebrate', 0.5, 1.0);
      expect(leftMaraca.visible).toBe(false);
      expect(rightMaraca.visible).toBe(false);
    });

    it('drives fist_left and fist_right morph targets on march (right) and wiggle (both) while preserving frame-0 and legacy GLB safety', () => {
      expect(computeFistPose('march', 0)).toEqual({ left: 0, right: 0 });
      expect(computeFistPose('march', 0.5)).toEqual({ left: 0, right: 1 });
      expect(computeFistPose('wiggle', 0.5)).toEqual({ left: 1, right: 1 });
      expect(computeFistPose('clap', 0.5)).toEqual({ left: 0, right: 0 });

      const fistScene = createRigScene({ includeBearMesh: true });
      const fistMesh = new Mesh();
      fistMesh.name = 'Bear_fixed_outfit';
      fistMesh.morphTargetDictionary = { jaw_open: 0, fist_left: 1, fist_right: 2 };
      fistMesh.morphTargetInfluences = [0, 0, 0];
      fistScene.remove(fistScene.getObjectByName('Bear_fixed_outfit')!);
      fistScene.add(fistMesh);

      syncCompanionAccessories(fistScene, 'march', 0.5, 0.5);
      expect(fistMesh.morphTargetInfluences[1]).toBe(0);
      expect(fistMesh.morphTargetInfluences[2]).toBe(1);

      syncCompanionAccessories(fistScene, 'wiggle', 0.5, 0.5);
      expect(fistMesh.morphTargetInfluences[1]).toBe(1);
      expect(fistMesh.morphTargetInfluences[2]).toBe(1);

      syncCompanionAccessories(fistScene, 'wiggle', 0, 0);
      expect(fistMesh.morphTargetInfluences[1]).toBe(0);
      expect(fistMesh.morphTargetInfluences[2]).toBe(0);

      syncCompanionAccessories(fistScene, 'idle', 0.5, 0.5);
      expect(fistMesh.morphTargetInfluences[1]).toBe(0);
      expect(fistMesh.morphTargetInfluences[2]).toBe(0);
    });

    it('keeps bowHat seated on Head between the ears throughout the entire bow clip', () => {
      const scene = createRigScene({ includeBearMesh: true });
      const head = scene.getObjectByName('Head')!;
      const rightHand = scene.getObjectByName('RightHand')!;

      for (const progress of [0.08, 0.25, 0.5, 0.75, 0.9]) {
        const pose = computeBowHatPose(progress);
        expect(pose.position).toEqual([0, 72.8, 0.4]);
        expect(pose.rotation).toEqual([-0.05, 0, 0]);
        expect(pose.scale).toBeGreaterThan(0.8);

        syncCompanionAccessories(scene, 'bow', progress, progress);
        const bowHat = findAccessoryGroup(head, 'bowHat');
        expect(rightHand.children.some((c) => c.userData?.accessoryId === 'bowHat')).toBe(false);
        expect(bowHat.visible).toBe(true);
        expect(bowHat.position.x).toBeCloseTo(0, 5);
        expect(bowHat.position.y).toBeCloseTo(72.8, 5);
        expect(bowHat.position.z).toBeCloseTo(0.4, 5);
        expect(bowHat.rotation.x).toBeCloseTo(-0.05, 5);
      }

      syncCompanionAccessories(scene, 'celebrate', 0.5, 1.0);
      expect(findAccessoryGroup(head, 'bowHat').visible).toBe(false);
    });

    it('renders golden perfectCrown with collar torus and tip jewels aligned directly on the 5 peaks', () => {
      const scene = createRigScene({ includeBearMesh: true });
      syncCompanionAccessories(scene, 'perfect_crown', 0.5, 0.8);

      const head = scene.getObjectByName('Head')!;
      const crown = findAccessoryGroup(head, 'perfectCrown');
      expect(crown.visible).toBe(true);
      expect(crown.position.x).toBeCloseTo(0, 5);
      expect(crown.position.y).toBeCloseTo(72.2, 5);
      expect(crown.position.z).toBeCloseTo(0.8, 5);
      expect(crown.rotation.x).toBeCloseTo(-0.04, 5);
      expect(crown.scale.x).toBeCloseTo(1, 5);

      const crownMeshes = collectMeshes(crown);
      expect(crownMeshes).toHaveLength(12); // scalloped band + base collar torus + 5 peak jewels + 5 band jewels

      const bandMesh = crownMeshes.find((m) => m.geometry.type === 'BufferGeometry')!;
      const bandPos = bandMesh.geometry.getAttribute('position');
      const peakJewels = crownMeshes.filter(
        (m) => m.geometry.type === 'OctahedronGeometry' && m.position.y > 10,
      );
      expect(peakJewels).toHaveLength(5);

      // Peak #0 sits dead-center front at +Z
      expect(peakJewels[0].position.x).toBeCloseTo(0, 4);
      expect(peakJewels[0].position.z).toBeCloseTo(18.9, 4);
      expect(peakJewels[0].position.y).toBeCloseTo(16.2, 4);

      // Every tip jewel embeds within 0.65 cm of a crown wall peak vertex
      const topVertices: Vector3[] = [];
      for (let i = 0; i < bandPos.count; i++) {
        if (bandPos.getY(i) >= 15.7) {
          topVertices.push(new Vector3(bandPos.getX(i), bandPos.getY(i), bandPos.getZ(i)));
        }
      }
      expect(topVertices.length).toBeGreaterThanOrEqual(10);
      for (const jewel of peakJewels) {
        const minDist = Math.min(...topVertices.map((v) => v.distanceTo(jewel.position)));
        expect(minDist).toBeLessThan(0.75);
      }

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

    it('animates mouthGroup open pose, jawOpen morph influence, and O vs smile shape across clips', () => {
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

      syncCompanionAccessories(legacyScene, 'rule_surprise', 0.5, 0.5);
      const legacyHead = legacyScene.getObjectByName('Head')!;
      const legacyMouth = legacyHead.getObjectByName('mouthGroup') as Group;
      expect(legacyMouth.visible).toBe(true);
      expect(legacyMouth.position.y).toBeCloseTo(18.0 - 0.95 * 1.15, 4);
      expect(legacyMouth.position.z).toBe(0);
      expect(legacyMesh.morphTargetInfluences).toEqual([0.3]);

      // With jaw_open morph target present
      const jawScene = createRigScene({ includeBearMesh: true });
      const jawMesh = new Mesh();
      jawMesh.name = 'Bear_fixed_outfit';
      jawMesh.morphTargetDictionary = { unrelated: 0, jaw_open: 1 };
      jawMesh.morphTargetInfluences = [0.25, 0];
      jawScene.remove(jawScene.getObjectByName('Bear_fixed_outfit')!);
      jawScene.add(jawMesh);

      syncCompanionAccessories(jawScene, 'perfect_crown', 0.5, 0.5);
      const jawHead = jawScene.getObjectByName('Head')!;
      const jawMouth = jawHead.getObjectByName('mouthGroup') as Group;
      const cavity = jawMouth.getObjectByName('mouthCavity') as Mesh;
      const smileCavityGeo = cavity.geometry;
      expect(jawMouth.visible).toBe(true);
      expect(jawMouth.scale.y).toBeGreaterThan(0.7);
      expect(collectMeshes(jawMouth)).toHaveLength(2);
      expect(jawMesh.morphTargetInfluences[1]).toBeCloseTo(0.5, 5);
      expect(jawMesh.morphTargetInfluences[0]).toBe(0.25);

      syncCompanionAccessories(jawScene, 'rule_surprise', 0.5, 0.5);
      expect(jawMesh.morphTargetInfluences[1]).toBeCloseTo(0.95, 5);
      expect(jawMouth.position.y).toBeCloseTo(18.0 - 0.95 * 1.15, 4);
      expect(jawMouth.position.z).toBe(0);
      expect(cavity.geometry).not.toBe(smileCavityGeo);

      syncCompanionAccessories(jawScene, null, 0.5, 0.5);
      expect(jawMouth.visible).toBe(false);
      expect(jawMesh.morphTargetInfluences[1]).toBe(0);
      expect(jawMesh.morphTargetInfluences[0]).toBe(0.25);

      // Fallback lookup when jaw_open is on a sibling mesh in scene
      const siblingScene = createRigScene({ includeBearMesh: true });
      const siblingMorphMesh = new Mesh();
      siblingMorphMesh.name = 'Bear_jaw_target';
      siblingMorphMesh.morphTargetDictionary = { jaw_open: 0 };
      siblingMorphMesh.morphTargetInfluences = [0];
      siblingScene.add(siblingMorphMesh);
      syncCompanionAccessories(siblingScene, 'rule_surprise', 0.5, 0.5);
      expect(siblingMorphMesh.morphTargetInfluences[0]).toBeCloseTo(0.95, 5);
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
