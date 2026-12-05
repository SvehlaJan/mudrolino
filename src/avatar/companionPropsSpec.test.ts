import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { COMPANION_CLIP_NAMES } from './companionCelebration';
import {
  BEAR_GENERATED_BONES,
  COMPANION_PROPS_SPEC,
  validateCompanionPropsSpec,
  type CompanionPropsSpec,
} from './companionPropsSpec';

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));

function cloneSpec(): CompanionPropsSpec {
  return structuredClone(COMPANION_PROPS_SPEC);
}

describe('companionPropsSpec', () => {
  it('anchors every socket on a valid bone in the 24-bone generatedBones contract', () => {
    const generatedBoneSet = new Set<string>(BEAR_GENERATED_BONES);
    const allowedSocketBones = new Set(['Head', 'RightHand', 'LeftHand']);

    expect(BEAR_GENERATED_BONES).toHaveLength(24);
    expect(COMPANION_PROPS_SPEC.schemaVersion).toBe(1);

    const expectedSockets = [
      'Socket_HeadCrown',
      'Socket_HeadHat',
      'Socket_HeadBulb',
      'Socket_HeadMask',
      'Socket_HeadFace',
      'Socket_RightSearch',
      'Socket_RightFlagGrip',
      'Socket_RightMaracaGrip',
      'Socket_LeftMaracaGrip',
    ] as const;

    expect(Object.keys(COMPANION_PROPS_SPEC.sockets).sort()).toEqual([...expectedSockets].sort());

    for (const [socketName, socket] of Object.entries(COMPANION_PROPS_SPEC.sockets)) {
      expect(generatedBoneSet.has(socket.parentBone), `${socketName} parentBone`).toBe(true);
      expect(allowedSocketBones.has(socket.parentBone), `${socketName} allowed bone`).toBe(true);
      expect(socket.position).toHaveLength(3);
      expect(socket.rotationEulerXYZ).toHaveLength(3);
    }

    // Exact verified celebration-v10 coordinates from companionAccessories.ts & bear_accessories.py
    expect(COMPANION_PROPS_SPEC.sockets.Socket_HeadCrown).toEqual({
      parentBone: 'Head',
      position: [0, 72.2, 0.8],
      rotationEulerXYZ: [-0.04, 0, 0],
    });
    expect(COMPANION_PROPS_SPEC.sockets.Socket_HeadHat).toEqual({
      parentBone: 'Head',
      position: [0, 72.8, 0.4],
      rotationEulerXYZ: [-0.05, 0, 0],
    });
    expect(COMPANION_PROPS_SPEC.sockets.Socket_HeadBulb).toEqual({
      parentBone: 'Head',
      position: [0, 84.5, 4.0],
      rotationEulerXYZ: [0, 0, 0],
    });
    expect(COMPANION_PROPS_SPEC.sockets.Socket_HeadMask).toEqual({
      parentBone: 'Head',
      position: [0, 36.2, 36.0],
      rotationEulerXYZ: [0, 0, 0],
    });
    expect(COMPANION_PROPS_SPEC.sockets.Socket_HeadFace).toEqual({
      parentBone: 'Head',
      position: [0, 0, 0],
      rotationEulerXYZ: [0, 0, 0],
    });
    expect(COMPANION_PROPS_SPEC.sockets.Socket_RightSearch).toEqual({
      parentBone: 'RightHand',
      position: [-2.2, 12.0, -2.0],
      rotationEulerXYZ: [0, 0, 0],
    });
    expect(COMPANION_PROPS_SPEC.sockets.Socket_RightFlagGrip).toEqual({
      parentBone: 'RightHand',
      position: [-5.2, 13.5, -14.0],
      rotationEulerXYZ: [0, 0, 0],
    });
    expect(COMPANION_PROPS_SPEC.sockets.Socket_RightMaracaGrip).toEqual({
      parentBone: 'RightHand',
      position: [-5.2, 13.5, -10.0],
      rotationEulerXYZ: [0, 0, 0],
    });
    expect(COMPANION_PROPS_SPEC.sockets.Socket_LeftMaracaGrip).toEqual({
      parentBone: 'LeftHand',
      position: [5.2, 13.5, -10.0],
      rotationEulerXYZ: [0, 0, 0],
    });
  });

  it('binds all 8 clip props to valid sockets, unique node names, and valid COMPANION_CLIP_NAMES', () => {
    const clipSet = new Set<string>(COMPANION_CLIP_NAMES);
    const socketSet = new Set(Object.keys(COMPANION_PROPS_SPEC.sockets));
    const seenNodeNames = new Set<string>();
    const seenIds = new Set<string>();

    expect(COMPANION_PROPS_SPEC.props).toHaveLength(8);
    expect(COMPANION_PROPS_SPEC.props.map((p) => p.id)).toEqual([
      'searchGlass',
      'thinkBulb',
      'flexMask',
      'bowHat',
      'marchFlag',
      'wiggleLeftMaraca',
      'wiggleRightMaraca',
      'perfectCrown',
    ]);

    for (const prop of COMPANION_PROPS_SPEC.props) {
      expect(seenIds.has(prop.id)).toBe(false);
      seenIds.add(prop.id);

      expect(socketSet.has(prop.socket), `${prop.id} socket`).toBe(true);
      expect(prop.nodeName.length).toBeGreaterThan(0);
      expect(seenNodeNames.has(prop.nodeName), `${prop.nodeName} unique`).toBe(false);
      seenNodeNames.add(prop.nodeName);

      for (const childName of prop.childNodeNames ?? []) {
        expect(childName.length).toBeGreaterThan(0);
        expect(seenNodeNames.has(childName), `${childName} unique`).toBe(false);
        seenNodeNames.add(childName);
      }

      expect(prop.clips.length).toBeGreaterThan(0);
      for (const clip of prop.clips) {
        expect(clipSet.has(clip), `${prop.id} clip ${clip}`).toBe(true);
      }
    }

    const thinkBulb = COMPANION_PROPS_SPEC.props.find((p) => p.id === 'thinkBulb');
    expect(thinkBulb?.childNodeNames).toEqual(['Prop_ThinkBulb_Rays']);
    expect(thinkBulb?.windowStart).toBe(0.48);
    expect(thinkBulb?.windowEnd).toBe(0.94);
    expect(thinkBulb?.fadeIn).toBe(0.24);
    expect(thinkBulb?.fadeOut).toBe(0.2);

    const bowHat = COMPANION_PROPS_SPEC.props.find((p) => p.id === 'bowHat');
    expect(bowHat?.fadeIn).toBe(0.1);
    expect(bowHat?.fadeOut).toBe(0.1);
  });

  it('defines 6 unique non-empty facial node names and verified celebration-v10 facial constants', () => {
    const { facialNodes } = COMPANION_PROPS_SPEC;
    const nodeNames = Object.values(facialNodes.nodes);
    expect(nodeNames).toHaveLength(6);
    expect(new Set(nodeNames).size).toBe(6);
    for (const name of nodeNames) {
      expect(name.trim().length).toBeGreaterThan(0);
    }

    expect(facialNodes.socket).toBe('Socket_HeadFace');
    expect(facialNodes.nodes).toEqual({
      eyelidLeft: 'Prop_Eyelid_L',
      eyelidRight: 'Prop_Eyelid_R',
      browLeft: 'Prop_Brow_L',
      browRight: 'Prop_Brow_R',
      mouthSmile: 'Prop_Mouth_Smile',
      mouthO: 'Prop_Mouth_O',
    });

    expect(facialNodes.eyelidLeftOffset).toEqual([17.3, 36.5, 32.9]);
    expect(facialNodes.eyelidRightOffset).toEqual([-17.3, 35.6, 33.95]);
    expect(facialNodes.eyelidScale).toEqual([0.95, 0.88, 0.8]);
    expect(facialNodes.eyelidOpenRotX).toBe(-1.55);
    expect(facialNodes.eyelidClosedRotX).toBe(0.92);
    expect(facialNodes.eyelidLeftYawRad).toBe(0.3);
    expect(facialNodes.eyelidRightYawRad).toBe(-0.28);
    expect(facialNodes.browLeftOffset).toEqual([17.3, 41.2, 36.2]);
    expect(facialNodes.browRightOffset).toEqual([-17.3, 40.4, 37.65]);
    expect(facialNodes.browScale).toEqual([1, 1, 0.58]);
    expect(facialNodes.browArcRad).toBeCloseTo(Math.PI * 0.68, 12);
    expect(facialNodes.browBaseRotZ).toBeCloseTo((Math.PI - Math.PI * 0.68) * 0.5, 12);
    expect(facialNodes.browRestSlopeRad).toBe(0.14);
    expect(facialNodes.browLeftYawRad).toBe(0.42);
    expect(facialNodes.browRightYawRad).toBe(-0.38);
    expect(facialNodes.mouthPivotY).toBe(18);
  });

  it('rejects unknown sockets, duplicate node names, invalid bones, and unknown clips in validateCompanionPropsSpec()', () => {
    expect(validateCompanionPropsSpec(cloneSpec())).toEqual(COMPANION_PROPS_SPEC);

    const badSocket = cloneSpec();
    (badSocket.props[0] as { socket: string }).socket = 'Socket_DoesNotExist';
    expect(() => validateCompanionPropsSpec(badSocket)).toThrow(/socket/i);

    const badFacialSocket = cloneSpec();
    (badFacialSocket.facialNodes as { socket: string }).socket = 'Socket_MissingFace';
    expect(() => validateCompanionPropsSpec(badFacialSocket)).toThrow(/socket/i);

    const dupPropNode = cloneSpec();
    dupPropNode.props[1].nodeName = dupPropNode.props[0].nodeName;
    expect(() => validateCompanionPropsSpec(dupPropNode)).toThrow(/duplicate/i);

    const dupFacialNode = cloneSpec();
    dupFacialNode.facialNodes.nodes.eyelidRight = dupFacialNode.facialNodes.nodes.eyelidLeft;
    expect(() => validateCompanionPropsSpec(dupFacialNode)).toThrow(/duplicate/i);

    const dupCrossNode = cloneSpec();
    dupCrossNode.facialNodes.nodes.mouthO = dupCrossNode.props[0].nodeName;
    expect(() => validateCompanionPropsSpec(dupCrossNode)).toThrow(/duplicate/i);

    const badBone = cloneSpec();
    (badBone.sockets.Socket_HeadCrown as { parentBone: string }).parentBone = 'TailBone';
    expect(() => validateCompanionPropsSpec(badBone)).toThrow(/parentBone/i);

    const badClip = cloneSpec();
    (badClip.props[0].clips as string[])[0] = 'nonexistent_clip';
    expect(() => validateCompanionPropsSpec(badClip)).toThrow(/clip/i);

    const badSchema = cloneSpec();
    (badSchema as { schemaVersion: number }).schemaVersion = 2;
    expect(() => validateCompanionPropsSpec(badSchema)).toThrow(/schemaVersion/i);

    const badWindow = cloneSpec();
    badWindow.props[1].windowStart = 0.95;
    badWindow.props[1].windowEnd = 0.5;
    expect(() => validateCompanionPropsSpec(badWindow)).toThrow(/window/i);
  });

  it('keeps companionPropsSpec.ts free of Three.js imports so it stays pure data/validation', () => {
    const source = readFileSync(resolve(CURRENT_DIR, 'companionPropsSpec.ts'), 'utf8');
    expect(source).not.toMatch(/from\s+['"]three['"]/);
    expect(source).not.toMatch(/import\s+['"]three['"]/);
  });
});
