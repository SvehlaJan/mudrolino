import { describe, expect, it, vi } from 'vitest';
import { GLTFLoader } from 'three-stdlib';
import {
  createCompanionModelLoader,
  createCompanionPropsLoader,
  getCachedCompanionPropsTemplate,
  loadCompanionModel,
  loadCompanionPropsTemplate,
} from './companionModelLoader';
import { companionResources } from './companionResources';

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
