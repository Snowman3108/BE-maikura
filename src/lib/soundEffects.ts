import type { ElementId } from '../types/addon';

/**
 * Procedural Web Audio elemental sound synthesizer for 3D preview feedback.
 * Zero external MP3 dependencies.
 */
class ElementalSoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public playTelegraph(element: ElementId): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (element === 'fire') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.6);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.05, now + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    } else if (element === 'water') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.55);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.045, now + 0.15);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    } else if (element === 'earth') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(75, now);
      osc.frequency.linearRampToValueAtTime(52, now + 0.7);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.09, now + 0.1);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
    } else if (element === 'air') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.55);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.035, now + 0.2);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    } else if (element === 'magma') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(62, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.72);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.075, now + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.78);
    } else if (element === 'metal') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.55);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.03, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
    } else if (element === 'blood') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.65);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    } else if (element === 'sand') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(440, now + 0.6);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.04, now + 0.16);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    } else if (element === 'plant') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(310, now + 0.6);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.05, now + 0.2);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
    } else {
      // lightning hum rising cleanly
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.exponentialRampToValueAtTime(860, now + 0.7);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.035, now + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
    }

    osc.start(now);
    osc.stop(now + 0.8);
  }

  public playImpact(element: ElementId, isUlt: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = isUlt ? 0.55 : 0.3;

    const noise = ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ctx, dur);

    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    if (element === 'fire') {
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(isUlt ? 1600 : 1200, now);
      filter.frequency.exponentialRampToValueAtTime(220, now + dur);
      gain.gain.setValueAtTime(isUlt ? 0.14 : 0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    } else if (element === 'water') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(isUlt ? 900 : 1400, now);
      filter.Q.setValueAtTime(2.5, now);
      gain.gain.setValueAtTime(isUlt ? 0.12 : 0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    } else if (element === 'earth') {
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(isUlt ? 420 : 520, now);
      gain.gain.setValueAtTime(isUlt ? 0.18 : 0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    } else if (element === 'air' || element === 'sand') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(isUlt ? 1100 : 1800, now);
      filter.frequency.exponentialRampToValueAtTime(420, now + dur);
      filter.Q.setValueAtTime(element === 'sand' ? 1.1 : 1.8, now);
      gain.gain.setValueAtTime(isUlt ? 0.1 : 0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    } else if (element === 'magma') {
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(isUlt ? 640 : 480, now);
      gain.gain.setValueAtTime(isUlt ? 0.19 : 0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    } else if (element === 'metal') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(isUlt ? 2400 : 2800, now);
      filter.Q.setValueAtTime(4.0, now);
      gain.gain.setValueAtTime(isUlt ? 0.13 : 0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    } else if (element === 'blood') {
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(isUlt ? 1100 : 880, now);
      gain.gain.setValueAtTime(isUlt ? 0.14 : 0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    } else if (element === 'plant') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(isUlt ? 760 : 980, now);
      filter.Q.setValueAtTime(1.6, now);
      gain.gain.setValueAtTime(isUlt ? 0.12 : 0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    } else {
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(isUlt ? 900 : 1200, now);
      gain.gain.setValueAtTime(isUlt ? 0.12 : 0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    }

    noise.start(now);
    noise.stop(now + dur + 0.05);
  }
}

export const soundEngine = new ElementalSoundEngine();
