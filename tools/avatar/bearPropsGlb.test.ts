import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { afterEach, describe, expect, it } from 'vitest';
import spec from '../../src/avatar/companionPropsSpec.json';
import { verifyBearPropsGlb } from './verify_bear_props_glb.mjs';

const GLB_PATH = path.resolve('src/avatar/companions/bear-props.glb');
const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bear-props-glb-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('verifyBearPropsGlb', () => {
  it('passes validation, byte budgets, node inventory, scale contract, and Y-up orientation on bear-props.glb', async () => {
    const result = await verifyBearPropsGlb(GLB_PATH);

    expect(result.status).toBe('passed');
    expect(result.errors).toBe(0);
    expect(result.warnings).toBe(0);
    expect(result.missingNodes).toEqual([]);
    expect(result.failures).toEqual([]);
    expect(result.bytes).toBeGreaterThan(0);
    expect(result.bytes).toBeLessThanOrEqual(80_000);
    expect(result.gzipBytes).toBeGreaterThan(0);
    expect(result.gzipBytes).toBeLessThanOrEqual(30_000);

    // Bone-local centimetre contract: 1.0 unit = 1 cm matching Bear_fixed_outfit armature scale 0.01
    expect(result.scaleContract).toEqual({
      unit: 'cm',
      boneLocalUnitsPerMeter: 100,
      armatureWorldScale: 0.01,
    });

    const expectedNodes = [
      ...spec.props.map((p) => p.nodeName),
      ...spec.props.flatMap((p) => p.childNodeNames ?? []),
      ...Object.values(spec.facialNodes.nodes),
    ];
    for (const nodeName of expectedNodes) {
      const info = result.nodes[nodeName];
      expect(info, `missing node ${nodeName}`).toBeDefined();
      expect(info.primitives, `${nodeName} primitives`).toBeGreaterThan(0);
      expect(info.vertices, `${nodeName} vertices`).toBeGreaterThan(0);
      expect(info.bbox.size[0], `${nodeName} bbox X`).toBeGreaterThan(0);
      expect(info.bbox.size[1], `${nodeName} bbox Y`).toBeGreaterThan(0);
      expect(info.bbox.size[2], `${nodeName} bbox Z`).toBeGreaterThan(0);
    }

    // Prop_ThinkBulb_Rays must remain a child of Prop_ThinkBulb centered at the bulb globe (0, 5.6, 0)
    const rays = result.nodes.Prop_ThinkBulb_Rays;
    expect(rays.parent).toBe('Prop_ThinkBulb');
    expect(rays.translation[0]).toBeCloseTo(0, 3);
    expect(rays.translation[1]).toBeCloseTo(5.6, 3);
    expect(rays.translation[2]).toBeCloseTo(0, 3);

    // Y-up axis orientation proofs in glTF socket-local centimetre frames
    const hat = result.nodes.Prop_BowHat;
    expect(hat.bbox.min[1]).toBeCloseTo(0, 1);
    expect(hat.bbox.max[1]).toBeGreaterThan(22);
    expect(Math.abs(hat.bbox.min[0] + hat.bbox.max[0])).toBeLessThan(0.5);
    expect(Math.abs(hat.bbox.min[2] + hat.bbox.max[2])).toBeLessThan(0.5);

    const flag = result.nodes.Prop_MarchFlag;
    expect(flag.bbox.max[2]).toBeGreaterThan(65);
    expect(flag.bbox.size[2]).toBeGreaterThan(flag.bbox.size[1]);

    const crown = result.nodes.Prop_PerfectCrown;
    expect(crown.bbox.min[1]).toBeGreaterThan(-2);
    expect(crown.bbox.max[1]).toBeGreaterThan(17);
    expect(Math.abs(crown.bbox.min[0] + crown.bbox.max[0])).toBeLessThan(1.0);

    const mask = result.nodes.Prop_FlexMask;
    expect(mask.bbox.max[2]).toBeGreaterThan(8);
    expect(mask.bbox.min[2]).toBeLessThan(-70);
    expect(Math.abs(mask.bbox.min[0] + mask.bbox.max[0])).toBeLessThan(3.0);
  });

  it('rejects a GLB missing required node names', async () => {
    const dir = makeTempDir();
    const incompletePath = path.join(dir, 'incomplete.glb');

    const doc = new Document();
    const buffer = doc.createBuffer();
    const pos = doc
      .createAccessor()
      .setType('VEC3')
      .setArray(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 1]))
      .setBuffer(buffer);
    const prim = doc.createPrimitive().setAttribute('POSITION', pos);
    const mesh = doc.createMesh('Prop_BowHat').addPrimitive(prim);
    const node = doc.createNode('Prop_BowHat').setMesh(mesh);
    doc.createScene('Scene').addChild(node);

    await new NodeIO().write(incompletePath, doc);

    const result = await verifyBearPropsGlb(incompletePath);
    expect(result.status).toBe('failed');
    expect(result.missingNodes).toContain('Prop_SearchGlass');
    expect(result.missingNodes).toContain('Prop_ThinkBulb');
    expect(result.missingNodes).toContain('Prop_ThinkBulb_Rays');
    expect(result.missingNodes).toContain('Prop_PerfectCrown');
    expect(result.missingNodes).toContain('Prop_Eyelid_L');
    expect(result.missingNodes).not.toContain('Prop_BowHat');
  });

  it('rejects a GLB when a single required node is removed from bear-props.glb', async () => {
    const dir = makeTempDir();
    const strippedPath = path.join(dir, 'missing-rays.glb');
    const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
    const doc = await io.read(GLB_PATH);
    const raysNode = doc.getRoot().listNodes().find((n) => n.getName() === 'Prop_ThinkBulb_Rays');
    expect(raysNode).toBeDefined();
    raysNode?.dispose();
    await io.write(strippedPath, doc);

    const result = await verifyBearPropsGlb(strippedPath);
    expect(result.status).toBe('failed');
    expect(result.missingNodes).toEqual(['Prop_ThinkBulb_Rays']);
  });
});
