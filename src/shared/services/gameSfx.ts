/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playToneSweep(
  type: OscillatorType,
  startFreq: number,
  endFreq: number,
  durationSec: number,
  peakGain = 0.25,
): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + durationSec);

    gain.gain.setValueAtTime(peakGain, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.onended = () => {
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {
        // Safe swallow
      }
    };

    osc.start(now);
    osc.stop(now + durationSec);
  } catch {
    // AudioContext failure should never disrupt gameplay
  }
}

export function playPopSound(): void {
  playToneSweep('sine', 600, 150, 0.065, 0.35);
}

export function playTapSound(): void {
  playToneSweep('triangle', 420, 520, 0.045, 0.16);
}

export function playStepSound(): void {
  playToneSweep('sine', 330, 440, 0.05, 0.14);
}

export function playBumpSound(): void {
  playToneSweep('triangle', 180, 95, 0.08, 0.22);
}

export function playChimeSound(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.055;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.14, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // Safe swallow
        }
      };
      osc.start(start);
      osc.stop(start + 0.14);
    });
  } catch {
    // AudioContext failure should never disrupt gameplay
  }
}
