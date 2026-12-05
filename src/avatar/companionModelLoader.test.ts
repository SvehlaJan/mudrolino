import { describe, expect, it, vi } from 'vitest';
import { AnimationClip } from 'three';
import { GLTFLoader, type GLTF } from 'three-stdlib';
import {
  createCompanionAnimationPackLoader,
  createCompanionModelLoader,
  createCompanionPropsLoader,
  getCachedCompanionAnimationPack,
  getCachedCompanionPropsTemplate,
  loadCompanionAnimationPack,
  loadCompanionModel,
  loadCompanionPropsTemplate,
} from './companionModelLoader';
import { companionResources } from './companionResources';

function makeAnimatedGlb(clipName: string): ArrayBuffer {
  const bin = new ArrayBuffer(32);
  const f32 = new Float32Array(bin);
  // 2 timestamps: [0, 1]
  f32[0] = 0;
  f32[1] = 1;
  // 2 VEC3 translations: [0,0,0], [0,1,0]
  f32[2] = 0;
  f32[3] = 0;
  f32[4] = 0;
  f32[5] = 0;
  f32[6] = 1;
  f32[7] = 0;

  const json = JSON.stringify({
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: 'Hips' }],
    buffers: [{ byteLength: 32 }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 8 },
      { buffer: 0, byteOffset: 8, byteLength: 24 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 2, type: 'SCALAR', min: [0], max: [1] },
      { bufferView: 1, componentType: 5126, count: 2, type: 'VEC3' },
    ],
    animations: [
      {
        name: clipName,
        samplers: [{ input: 0, output: 1, interpolation: 'LINEAR' }],
        channels: [{ sampler: 0, target: { node: 0, path: 'translation' } }],
      },
    ],
  });

  const encodedJson = new TextEncoder().encode(json);
  const paddedJsonLength = Math.ceil(encodedJson.byteLength / 4) * 4;
  const totalLength = 12 + 8 + paddedJsonLength + 8 + bin.byteLength;
  const buffer = new ArrayBuffer(totalLength);
  const view = new DataView(buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, totalLength, true);
  view.setUint32(12, paddedJsonLength, true);
  view.setUint32(16, 0x4e4f534a, true);
  const jsonBytes = new Uint8Array(buffer, 20, paddedJsonLength);
  jsonBytes.fill(0x20);
  jsonBytes.set(encodedJson);

  const binHeaderOffset = 20 + paddedJsonLength;
  view.setUint32(binHeaderOffset, bin.byteLength, true);
  view.setUint32(binHeaderOffset + 4, 0x004e4942, true);
  new Uint8Array(buffer, binHeaderOffset + 8, bin.byteLength).set(new Uint8Array(bin));
  return buffer;
}

function makeMinimalGlb(): ArrayBuffer {
  const json = JSON.stringify({
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: 'BearRoot' }],
  });
  const encoded = new TextEncoder().encode(json);
  const paddedLength = Math.ceil(encoded.byteLength / 4) * 4;
  const buffer = new ArrayBuffer(12 + 8 + paddedLength);
  const view = new DataView(buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, buffer.byteLength, true);
  view.setUint32(12, paddedLength, true);
  view.setUint32(16, 0x4e4f534a, true);
  const chunkBytes = new Uint8Array(buffer, 20, paddedLength);
  chunkBytes.fill(0x20);
  chunkBytes.set(encoded);
  return buffer;
}

describe('optional companion model preparation', () => {
  it('parses outside rendering and shares a parsed scene across mounts', async () => {
    const load = vi.fn(() => new GLTFLoader().parseAsync(JSON.stringify({
      asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name: 'BearRoot' }],
    }), ''));
    const prepare = createCompanionModelLoader(load);
    const first = prepare('/bear.glb');
    expect(prepare('/bear.glb')).toBe(first);
    const model = await first;
    expect(model.scene.getObjectByName('BearRoot')).toBeDefined();
    expect(await prepare('/bear.glb')).toBe(model);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('keeps a real GLTF parsing failure rejected without retrying on another event', async () => {
    const bytes = new TextEncoder().encode('glTFbroken-model').buffer;
    const load = vi.fn(() => new GLTFLoader().parseAsync(bytes, ''));
    const prepare = createCompanionModelLoader(load);
    const first = prepare('/broken.glb');
    await expect(first).rejects.toThrow();
    expect(prepare('/broken.glb')).toBe(first);
    await expect(prepare('/broken.glb')).rejects.toThrow();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('releases prepared raw GLB bytes once loadCompanionModel parses and caches the GLTF', async () => {
    const testUrl = 'https://assets.example.test/release-check-bear.glb';
    let storedBytes: ArrayBuffer | null = makeMinimalGlb();
    const getBytesSpy = vi.spyOn(companionResources, 'getModelBytes').mockImplementation(requested =>
      requested === testUrl ? storedBytes : null,
    );
    const releaseSpy = vi.spyOn(companionResources, 'releaseModelBytes').mockImplementation(requested => {
      if (requested === testUrl) storedBytes = null;
    });

    try {
      const gltf = await loadCompanionModel(testUrl);
      expect(gltf.scene.getObjectByName('BearRoot')).toBeDefined();
      expect(loadCompanionModel.getLoaded(testUrl)).toBe(gltf);
      expect(releaseSpy).toHaveBeenCalledTimes(1);
      expect(releaseSpy).toHaveBeenCalledWith(testUrl);
      expect(storedBytes).toBeNull();

      expect(await loadCompanionModel(testUrl)).toBe(gltf);
      expect(getBytesSpy).toHaveBeenCalledTimes(1);
    } finally {
      getBytesSpy.mockRestore();
      releaseSpy.mockRestore();
    }
  });
});

describe('optional companion props template loader', () => {
  it('caches resolved templates across concurrent/repeated loads and exposes synchronous lookup', async () => {
    const load = vi.fn(() =>
      new GLTFLoader().parseAsync(
        JSON.stringify({
          asset: { version: '2.0' },
          scene: 0,
          scenes: [{ nodes: [0] }],
          nodes: [{ name: 'Prop_PerfectCrown' }],
        }),
        '',
      ),
    );
    const onError = vi.fn();
    const loadProps = createCompanionPropsLoader(load, onError);

    expect(loadProps.getLoaded('/bear-props.glb')).toBeNull();

    const first = loadProps('/bear-props.glb');
    const second = loadProps('/bear-props.glb');
    expect(second).toBe(first);

    const template = await first;
    expect(template).not.toBeNull();
    expect(template?.getObjectByName('Prop_PerfectCrown')).toBeDefined();
    expect(loadProps.getLoaded('/bear-props.glb')).toBe(template);
    expect(await loadProps('/bear-props.glb')).toBe(template);
    expect(load).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
  });

  it('returns null without rejecting on fetch/load failure and caches the fallback', async () => {
    const boom = new Error('HTTP 404 Not Found');
    const load = vi.fn(() => Promise.reject(boom));
    const onError = vi.fn();
    const loadProps = createCompanionPropsLoader(load, onError);

    const result = await loadProps('/missing-props.glb');
    expect(result).toBeNull();
    expect(loadProps.getLoaded('/missing-props.glb')).toBeNull();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith('/missing-props.glb', boom);

    expect(await loadProps('/missing-props.glb')).toBeNull();
    expect(load).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('wires loadCompanionPropsTemplate and getCachedCompanionPropsTemplate cleanly on success and failure', async () => {
    const okUrl = 'https://assets.example.test/bear-props-ok.glb';
    const failUrl = 'https://assets.example.test/bear-props-fail.glb';
    const parsedGltf = await new GLTFLoader().parseAsync(makeMinimalGlb(), '');
    const loadAsyncSpy = vi
      .spyOn(GLTFLoader.prototype, 'loadAsync')
      .mockImplementation(async (url: string) => {
        if (url === okUrl) return parsedGltf;
        throw new Error(`network failure for ${url}`);
      });
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      expect(getCachedCompanionPropsTemplate(okUrl)).toBeNull();
      const loaded = await loadCompanionPropsTemplate(okUrl);
      expect(loaded).toBe(parsedGltf.scene);
      expect(getCachedCompanionPropsTemplate(okUrl)).toBe(parsedGltf.scene);
      expect(await loadCompanionPropsTemplate(okUrl)).toBe(parsedGltf.scene);

      expect(getCachedCompanionPropsTemplate(failUrl)).toBeNull();
      const failed = await loadCompanionPropsTemplate(failUrl);
      expect(failed).toBeNull();
      expect(getCachedCompanionPropsTemplate(failUrl)).toBeNull();
      expect(warnSpy).toHaveBeenCalledTimes(1);
      expect(warnSpy.mock.calls[0]?.[0]).toContain(failUrl);
      expect(loadAsyncSpy).toHaveBeenCalledTimes(2);
    } finally {
      loadAsyncSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });
});

describe('optional companion animation pack loader', () => {
  it('deduplicates concurrent loads, exposes synchronous cache, and extracts animations', async () => {
    const parsedGltf = await new GLTFLoader().parseAsync(makeAnimatedGlb('listen'), '');
    const load = vi.fn(async () => parsedGltf);
    const onError = vi.fn();
    const loadPack = createCompanionAnimationPackLoader(load, onError);

    expect(loadPack.getLoaded('/anim-prompts.glb')).toBeUndefined();

    const first = loadPack('/anim-prompts.glb');
    const second = loadPack('/anim-prompts.glb');
    expect(second).toBe(first);

    const clips = await first;
    expect(clips).toHaveLength(1);
    expect(clips[0]).toBeInstanceOf(AnimationClip);
    expect(clips[0]?.name).toBe('listen');
    expect(loadPack.getLoaded('/anim-prompts.glb')).toBe(clips);
    expect(await loadPack('/anim-prompts.glb')).toBe(clips);
    expect(load).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
  });

  it('defaults to empty array when gltf.animations is missing', async () => {
    const load = vi.fn(async () => ({ animations: undefined }) as unknown as GLTF);
    const loadPack = createCompanionAnimationPackLoader(load);

    const clips = await loadPack('/anim-empty.glb');
    expect(clips).toEqual([]);
    expect(loadPack.getLoaded('/anim-empty.glb')).toEqual([]);
  });

  it('resolves [] without rejecting on fetch/parse error and calls onError once', async () => {
    const boom = new Error('HTTP 503 Offline');
    const load = vi.fn(() => Promise.reject(boom));
    const onError = vi.fn();
    const loadPack = createCompanionAnimationPackLoader(load, onError);

    expect(loadPack.getLoaded('/anim-missing.glb')).toBeUndefined();

    const [first, second] = await Promise.all([
      loadPack('/anim-missing.glb'),
      loadPack('/anim-missing.glb'),
    ]);
    expect(first).toEqual([]);
    expect(second).toEqual([]);
    expect(loadPack.getLoaded('/anim-missing.glb')).toEqual([]);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith('/anim-missing.glb', boom);

    expect(await loadPack('/anim-missing.glb')).toEqual([]);
    expect(load).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('catches synchronous loader throws and resolves []', async () => {
    const syncError = new Error('Sync failure');
    const load = vi.fn(() => {
      throw syncError;
    });
    const onError = vi.fn();
    const loadPack = createCompanionAnimationPackLoader(load, onError);

    const result = await loadPack('/anim-sync-fail.glb');
    expect(result).toEqual([]);
    expect(loadPack.getLoaded('/anim-sync-fail.glb')).toEqual([]);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith('/anim-sync-fail.glb', syncError);
  });

  it('catches extract throws from malformed resolved GLTF payloads and degrades to fallback', async () => {
    const load = vi.fn(async () => null as unknown as GLTF);
    const onPropsError = vi.fn();
    const loadProps = createCompanionPropsLoader(load, onPropsError);
    expect(await loadProps('/malformed-props.glb')).toBeNull();
    expect(loadProps.getLoaded('/malformed-props.glb')).toBeNull();
    expect(onPropsError).toHaveBeenCalledTimes(1);

    const onPackError = vi.fn();
    const loadPack = createCompanionAnimationPackLoader(load, onPackError);
    expect(await loadPack('/malformed-pack.glb')).toEqual([]);
    expect(loadPack.getLoaded('/malformed-pack.glb')).toEqual([]);
    expect(onPackError).toHaveBeenCalledTimes(1);
  });

  it('wires loadCompanionAnimationPack and getCachedCompanionAnimationPack cleanly on success and failure', async () => {
    const okUrl = 'https://assets.example.test/anim-prompts-ok.glb';
    const failUrl = 'https://assets.example.test/anim-prompts-fail.glb';
    const parsedGltf = await new GLTFLoader().parseAsync(makeAnimatedGlb('talk_explain'), '');
    const loadAsyncSpy = vi
      .spyOn(GLTFLoader.prototype, 'loadAsync')
      .mockImplementation(async (url: string) => {
        if (url === okUrl) return parsedGltf;
        throw new Error(`network failure for ${url}`);
      });
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      expect(getCachedCompanionAnimationPack(okUrl)).toBeUndefined();
      const loaded = await loadCompanionAnimationPack(okUrl);
      expect(loaded).toHaveLength(1);
      expect(loaded[0]?.name).toBe('talk_explain');
      expect(getCachedCompanionAnimationPack(okUrl)).toBe(loaded);
      expect(await loadCompanionAnimationPack(okUrl)).toBe(loaded);

      expect(getCachedCompanionAnimationPack(failUrl)).toBeUndefined();
      const failed = await loadCompanionAnimationPack(failUrl);
      expect(failed).toEqual([]);
      expect(getCachedCompanionAnimationPack(failUrl)).toEqual([]);
      expect(await loadCompanionAnimationPack(failUrl)).toEqual([]);
      expect(warnSpy).toHaveBeenCalledTimes(1);
      expect(warnSpy.mock.calls[0]?.[0]).toContain(failUrl);
      expect(loadAsyncSpy).toHaveBeenCalledTimes(2);
    } finally {
      loadAsyncSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });
});
