import { afterEach, describe, expect, it, vi } from 'vitest';
import { transferTile, transparentShadowMatch } from './tileTransfer';

function tileFixture() {
  let complete!: () => void;
  let reject!: () => void;
  const animation = {
    finished: new Promise<void>((resolve, rejectPromise) => { complete = resolve; reject = () => rejectPromise(new Error('cancelled')); }),
    cancel: vi.fn(() => reject()),
  };
  const clone = {
    style: { setProperty: vi.fn() }, removeAttribute: vi.fn(), setAttribute: vi.fn(),
    querySelectorAll: (_selector: string) => [], remove: vi.fn(), animate: vi.fn((_frames: Keyframe[], _options: KeyframeAnimationOptions) => animation),
  };
  const source = {
    style: { visibility: '', setProperty: vi.fn() }, cloneNode: () => clone, querySelectorAll: (_selector: string) => [],
    getBoundingClientRect: () => ({ top: 300, left: 50, width: 90, height: 90 }),
  };
  const target = { querySelectorAll: (_selector: string) => [], getBoundingClientRect: () => ({ top: 100, left: 200, width: 120, height: 60 }) };
  vi.stubGlobal('getComputedStyle', () => []);
  vi.stubGlobal('document', { body: { appendChild: vi.fn() } });
  return { source: source as unknown as HTMLElement, target: target as unknown as HTMLElement, clone, animation, complete, reject };
}

afterEach(() => vi.unstubAllGlobals());

describe('tile transfer lifecycle', () => {
  it('continues from the dragged preview without creating a second floating tile', async () => {
    const fixture = tileFixture();
    const preview = { ...fixture.clone, getBoundingClientRect: () => ({ top: 125, left: 180, width: 90, height: 90 }) };
    const transfer = transferTile(fixture.source, fixture.target, false, true, false, preview as unknown as HTMLElement);
    expect(document.body.appendChild).not.toHaveBeenCalled();
    expect(preview.animate.mock.calls[0][0][0]).toMatchObject({ top: '125px', left: '180px' });
    fixture.complete();
    expect(await transfer.finished).toBe(true);
    transfer.release();
    expect(preview.remove).toHaveBeenCalledOnce();
    expect(fixture.source.style.visibility).toBe('');
  });

  it('returns a wrong dragged card to the original tray position rather than its release position', async () => {
    const fixture = tileFixture();
    const preview = { ...fixture.clone, getBoundingClientRect: () => ({ top: 125, left: 180, width: 90, height: 90 }) };
    const back = { finished: Promise.resolve(), cancel: vi.fn() };
    preview.animate.mockReturnValueOnce(fixture.animation).mockReturnValueOnce(back);
    const transfer = transferTile(fixture.source, fixture.target, false, true, true, preview as unknown as HTMLElement);
    expect(preview.animate.mock.calls[0][0][0]).toMatchObject({ top: '125px', left: '180px' });
    fixture.complete();
    await transfer.finished;
    expect(preview.animate.mock.calls[1][0].at(-1)).toMatchObject({ top: '300px', left: '50px' });
    expect(transfer.previewPlacement).toBe(false);
    expect(fixture.source.style.visibility).toBe('');
  });

  it('disposes a dragged preview immediately under reduced motion', async () => {
    const fixture = tileFixture();
    const transfer = transferTile(fixture.source, fixture.target, true, true, false, fixture.clone as unknown as HTMLElement);
    expect(await transfer.finished).toBe(true);
    expect(fixture.clone.remove).toHaveBeenCalledOnce();
    expect(fixture.clone.animate).not.toHaveBeenCalled();
    transfer.release();
    expect(fixture.source.style.visibility).toBe('');
  });

  it('morphs the whole square into the target rectangle without stretching its text', async () => {
    const fixture = tileFixture();
    const transfer = transferTile(fixture.source, fixture.target, false);
    const frames = fixture.clone.animate.mock.calls[0][0] as Keyframe[];
    expect(frames[0]).toMatchObject({ width: '90px', height: '90px' });
    expect(frames.at(-1)).toMatchObject({ width: '120px', height: '60px', top: '100px', left: '200px' });
    fixture.complete();
    expect(await transfer.finished).toBe(true);
  });

  it('waits for a wrong card to return and never previews a filled slot', async () => {
    const fixture = tileFixture();
    let arrive!: () => void;
    const back = { finished: new Promise<void>(resolve => { arrive = resolve; }), cancel: vi.fn() };
    fixture.clone.animate.mockReturnValueOnce(fixture.animation).mockReturnValueOnce(back);
    const transfer = transferTile(fixture.source, fixture.target, false, true, true);
    fixture.complete();
    await Promise.resolve();
    expect(fixture.clone.animate).toHaveBeenCalledTimes(2);
    expect(fixture.source.style.visibility).toBe('hidden');
    expect(transfer.previewPlacement).toBe(false);
    expect(fixture.clone.animate.mock.calls[1][0].at(-1)).toMatchObject({ width: '90px', height: '90px', top: '300px', left: '50px' });
    arrive();
    expect(await transfer.finished).toBe(true);
    expect(fixture.source.style.visibility).toBe('');
    expect(fixture.clone.remove).toHaveBeenCalledOnce();
  });

  it('cancels during the return leg without allowing an outcome', async () => {
    const fixture = tileFixture();
    const back = { finished: new Promise<void>(() => undefined), cancel: vi.fn() };
    fixture.clone.animate.mockReturnValueOnce(fixture.animation).mockReturnValueOnce(back);
    const transfer = transferTile(fixture.source, fixture.target, false, true, true);
    fixture.complete();
    await Promise.resolve();
    transfer.cancel();
    expect(await transfer.finished).toBe(false);
    expect(back.cancel).toHaveBeenCalledOnce();
    expect(fixture.source.style.visibility).toBe('');
    expect(fixture.clone.remove).toHaveBeenCalledOnce();
  });

  it('leaves a reduced-motion wrong card visible without a placement preview', async () => {
    const fixture = tileFixture();
    const transfer = transferTile(fixture.source, fixture.target, true, true, true);
    expect(await transfer.finished).toBe(true);
    expect(transfer.previewPlacement).toBe(false);
    expect(fixture.source.style.visibility).toBe('');
    expect(fixture.clone.animate).not.toHaveBeenCalled();
  });

  it('keeps the answer hidden during travel and restores it only when the transfer lands', async () => {
    const fixture = tileFixture();
    const transfer = transferTile(fixture.source, fixture.target, false);
    expect(fixture.source.style.visibility).toBe('hidden');
    expect(fixture.clone.remove).not.toHaveBeenCalled();
    fixture.complete();
    expect(await transfer.finished).toBe(true);
    expect(fixture.source.style.visibility).toBe('');
    expect(fixture.clone.remove).toHaveBeenCalledOnce();
  });

  it('retains a landed piece and hides its source until the filled slot releases it', async () => {
    const fixture = tileFixture();
    const transfer = transferTile(fixture.source, fixture.target, false, true);
    fixture.complete();
    expect(await transfer.finished).toBe(true);
    expect(fixture.source.style.visibility).toBe('hidden');
    expect(fixture.clone.remove).not.toHaveBeenCalled();
    transfer.release();
    expect(fixture.source.style.visibility).toBe('');
    expect(fixture.clone.remove).toHaveBeenCalledOnce();
  });

  it('can cancel after arrival while an answer is still waiting for audio', async () => {
    const fixture = tileFixture();
    const transfer = transferTile(fixture.source, fixture.target, false, true);
    fixture.complete();
    await transfer.finished;
    transfer.cancel();
    expect(fixture.source.style.visibility).toBe('');
    expect(fixture.clone.remove).toHaveBeenCalledOnce();
  });

  it('cancels without allowing a cancelled answer to fill its question slot', async () => {
    const fixture = tileFixture();
    const transfer = transferTile(fixture.source, fixture.target, false);
    transfer.cancel();
    transfer.cancel();
    expect(await transfer.finished).toBe(false);
    expect(fixture.source.style.visibility).toBe('');
    expect(fixture.clone.remove).toHaveBeenCalledOnce();
    fixture.complete();
    await Promise.resolve();
    expect(fixture.clone.remove).toHaveBeenCalledOnce();
  });

  it('restores the original answer and permits placement when browser animation fails', async () => {
    const fixture = tileFixture();
    const transfer = transferTile(fixture.source, fixture.target, false);
    fixture.reject();
    expect(await transfer.finished).toBe(true);
    expect(fixture.source.style.visibility).toBe('');
    expect(fixture.clone.remove).toHaveBeenCalledOnce();
  });

  it('permits immediate placement when browser animation cannot start', async () => {
    const fixture = tileFixture();
    fixture.clone.animate.mockImplementation(() => { throw new Error('WAAPI unavailable'); });
    const transfer = transferTile(fixture.source, fixture.target, false);
    expect(await transfer.finished).toBe(true);
    expect(fixture.source.style.visibility).toBe('');
    expect(fixture.clone.remove).toHaveBeenCalledOnce();
  });

  it('places with no clone or translation when reduced motion is requested', async () => {
    const fixture = tileFixture();
    const transfer = transferTile(fixture.source, fixture.target, true);
    expect(await transfer.finished).toBe(true);
    expect(fixture.clone.animate).not.toHaveBeenCalled();
    expect(fixture.source.style.visibility).toBe('');
  });

  it('matches box-shadow layer count with transparent zero shadows for smooth morphing', () => {
    expect(transparentShadowMatch('none')).toBe('none');
    expect(transparentShadowMatch('')).toBe('none');
    expect(
      transparentShadowMatch('rgb(213, 202, 189) 0px 5px 0px 0px, rgba(93, 69, 62, 0.08) 0px 10px 16px 0px'),
    ).toBe('0px 0px 0px 0px rgba(0, 0, 0, 0), 0px 0px 0px 0px rgba(0, 0, 0, 0)');
  });

  it('morphs border, background, font weight, and box shadow into the filled slot', async () => {
    const fixture = tileFixture();
    const rootStyle = { getPropertyValue: (name: string) => name === '--color-border-subtle' ? '#DED3C6' : name === '--color-surface' ? '#FFFFFF' : '' };
    vi.stubGlobal('getComputedStyle', (el: unknown) => {
      if (el === fixture.source) {
        return Object.assign([], {
          fontSize: '48px', fontWeight: '900', borderRadius: '22px', borderWidth: '1px',
          borderColor: 'rgba(255, 255, 255, 0.7)', backgroundColor: 'rgb(255, 255, 255)',
          boxShadow: 'rgb(213, 202, 189) 0px 5px 0px 0px, rgba(93, 69, 62, 0.08) 0px 10px 16px 0px',
        });
      }
      if (el === fixture.target) {
        return Object.assign([], { fontSize: '46px', fontWeight: '900', borderRadius: '16px', borderWidth: '3px', borderColor: 'rgb(64, 81, 173)', backgroundColor: 'rgb(228, 231, 248)' });
      }
      return rootStyle;
    });
    vi.stubGlobal('document', { body: { appendChild: vi.fn() }, documentElement: {} });
    const transfer = transferTile(fixture.source, fixture.target, false);
    const frames = fixture.clone.animate.mock.calls[0][0] as Keyframe[];
    expect(frames.at(-1)).toMatchObject({
      borderRadius: '16px',
      borderWidth: '3px',
      borderColor: '#DED3C6',
      backgroundColor: '#FFFFFF',
      fontWeight: '900',
      boxShadow: '0px 0px 0px 0px rgba(0, 0, 0, 0), 0px 0px 0px 0px rgba(0, 0, 0, 0)',
    });
    fixture.complete();
    expect(await transfer.finished).toBe(true);
  });

  it('scales [data-tile-label] via transform instead of animating fontSize on the clone (WebKit fix)', async () => {
    const fixture = tileFixture();
    const labelAnim = { finished: Promise.resolve(), cancel: vi.fn() };
    const cloneLabel = { style: {}, animate: vi.fn(() => labelAnim) };
    const srcLabel = {};
    const dstLabel = {};
    fixture.clone.querySelectorAll = (sel: string) => (sel === '[data-tile-label]' ? [cloneLabel] : []) as never;
    fixture.source.querySelectorAll = (sel: string) => (sel === '[data-tile-label]' ? [srcLabel] : []) as never;
    fixture.target.querySelectorAll = (sel: string) => (sel === '[data-tile-label]' ? [dstLabel] : []) as never;
    vi.stubGlobal('getComputedStyle', (el: unknown) => {
      if (el === srcLabel) return { fontSize: '40px' };
      if (el === dstLabel) return { fontSize: '20px' };
      return [];
    });
    const transfer = transferTile(fixture.source, fixture.target, false);
    const cloneFrames = fixture.clone.animate.mock.calls[0][0] as Keyframe[];
    expect(cloneFrames[0]).not.toHaveProperty('fontSize');
    expect(cloneFrames[1]).not.toHaveProperty('fontSize');
    expect(cloneLabel.animate).toHaveBeenCalledOnce();
    const labelFrames = (cloneLabel.animate.mock.calls[0] as unknown as [Keyframe[]])[0];
    expect(labelFrames).toEqual([{ transform: 'scale(1)' }, { transform: 'scale(0.5)' }]);
    transfer.cancel();
    expect(labelAnim.cancel).toHaveBeenCalledOnce();
    expect(await transfer.finished).toBe(false);
  });
});
