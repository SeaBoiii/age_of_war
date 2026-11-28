/**
 * Procedural sound-effect recipes. Each recipe builds a node graph on an
 * OfflineAudioContext which is rendered once into an AudioBuffer.
 */

type Ctx = OfflineAudioContext;

function rand(seed: number): () => number {
  let s = seed * 9301 + 49297;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

function noiseBuffer(ctx: Ctx, seconds: number, seed: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  const r = rand(seed + 1);
  for (let i = 0; i < length; i += 1) {
    data[i] = r() * 2 - 1;
  }
  return buffer;
}

function env(ctx: Ctx, start: number, attack: number, peak: number, decay: number, sustain = 0.0001): GainNode {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), start + Math.max(0.001, attack));
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, sustain), start + attack + decay);
  return gain;
}

function noise(ctx: Ctx, opts: { start?: number; dur: number; type?: BiquadFilterType; freq: number; freqEnd?: number; q?: number; peak: number; attack?: number; seed?: number }): void {
  const start = opts.start ?? 0;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, opts.dur + 0.05, opts.seed ?? 3);
  const filter = ctx.createBiquadFilter();
  filter.type = opts.type ?? 'bandpass';
  filter.frequency.setValueAtTime(opts.freq, start);
  if (opts.freqEnd !== undefined) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), start + opts.dur);
  }
  filter.Q.value = opts.q ?? 1;
  const gain = env(ctx, start, opts.attack ?? 0.004, opts.peak, opts.dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(start);
  src.stop(start + opts.dur + 0.05);
}

function tone(ctx: Ctx, opts: { start?: number; dur: number; type?: OscillatorType; freq: number; freqEnd?: number; peak: number; attack?: number; detune?: number; lowpass?: number; vibrato?: number }): void {
  const start = opts.start ?? 0;
  const osc = ctx.createOscillator();
  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(opts.freq, start);
  if (opts.freqEnd !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(10, opts.freqEnd), start + opts.dur);
  }
  if (opts.detune) {
    osc.detune.value = opts.detune;
  }
  if (opts.vibrato) {
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 6;
    lfoGain.gain.value = opts.vibrato;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    lfo.start(start);
    lfo.stop(start + opts.dur + 0.05);
  }
  const gain = env(ctx, start, opts.attack ?? 0.005, opts.peak, opts.dur);
  let node: AudioNode = osc;
  if (opts.lowpass) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = opts.lowpass;
    osc.connect(filter);
    node = filter;
  }
  node.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + opts.dur + 0.05);
}

function metal(ctx: Ctx, base: number, start: number, dur: number, peak: number, seed: number): void {
  const r = rand(seed);
  for (const ratio of [1, 2.76, 5.4, 8.93]) {
    tone(ctx, { start, dur: dur * (1.2 - ratio * 0.08), freq: base * ratio * (0.98 + r() * 0.04), peak: peak / ratio ** 0.6, type: 'sine' });
  }
}

function brassChord(ctx: Ctx, freqs: number[], start: number, dur: number, peak: number): void {
  for (const f of freqs) {
    for (const det of [-6, 6]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = f;
      osc.detune.value = det;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(400, start);
      filter.frequency.exponentialRampToValueAtTime(2600, start + 0.12);
      filter.frequency.exponentialRampToValueAtTime(900, start + dur);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.06);
      gain.gain.setValueAtTime(peak, start + dur * 0.7);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.05);
    }
  }
}

function bell(ctx: Ctx, freq: number, start: number, dur: number, peak: number): void {
  for (const [ratio, amp] of [[1, 1], [2, 0.5], [3.01, 0.3], [4.2, 0.2], [5.4, 0.12]] as Array<[number, number]>) {
    tone(ctx, { start, dur: dur / Math.sqrt(ratio), freq: freq * ratio, peak: peak * amp, attack: 0.003 });
  }
}

export interface SfxRecipe {
  duration: number;
  variants: number;
  gain: number;
  pitchVariation?: number;
  reverb?: number;
  build: (ctx: Ctx, variant: number) => void;
}

export const SFX_RECIPES = {
  sword: { duration: 0.45, variants: 3, gain: 0.55, build: (c: Ctx, v: number) => {
    noise(c, { dur: 0.06, freq: 4200, q: 1.5, peak: 0.5, seed: v });
    metal(c, 620 + v * 70, 0.004, 0.38, 0.32, v + 4);
  } },
  crush: { duration: 0.6, variants: 2, gain: 0.8, build: (c: Ctx, v: number) => {
    tone(c, { dur: 0.45, freq: 130 + v * 10, freqEnd: 38, peak: 0.9 });
    noise(c, { dur: 0.3, type: 'lowpass', freq: 700, freqEnd: 120, peak: 0.6, seed: v + 9 });
  } },
  claw: { duration: 0.35, variants: 2, gain: 0.6, build: (c: Ctx, v: number) => {
    noise(c, { dur: 0.22, freq: 1800, freqEnd: 600, q: 2, peak: 0.7, seed: v + 2 });
    tone(c, { start: 0.05, dur: 0.18, freq: 160, freqEnd: 70, peak: 0.5 });
  } },
  shield: { duration: 0.3, variants: 2, gain: 0.55, build: (c: Ctx, v: number) => {
    noise(c, { dur: 0.12, freq: 900 + v * 120, q: 3, peak: 0.7, seed: v + 5 });
    tone(c, { dur: 0.2, freq: 320 + v * 30, freqEnd: 240, peak: 0.4, type: 'triangle' });
  } },
  bow: { duration: 0.35, variants: 2, gain: 0.45, build: (c: Ctx, v: number) => {
    tone(c, { dur: 0.22, freq: 260 + v * 20, freqEnd: 190, peak: 0.5, type: 'triangle' });
    noise(c, { start: 0.02, dur: 0.25, type: 'highpass', freq: 2500, peak: 0.25, seed: v + 7 });
  } },
  arrow_hit: { duration: 0.18, variants: 2, gain: 0.5, build: (c: Ctx, v: number) => {
    noise(c, { dur: 0.08, type: 'lowpass', freq: 1100, peak: 0.6, seed: v + 11 });
    tone(c, { dur: 0.1, freq: 210, freqEnd: 120, peak: 0.4 });
  } },
  magic_cast: { duration: 0.7, variants: 2, gain: 0.4, reverb: 0.35, build: (c: Ctx, v: number) => {
    tone(c, { dur: 0.55, freq: 380 + v * 60, freqEnd: 1300, peak: 0.35, vibrato: 18, attack: 0.05 });
    tone(c, { dur: 0.5, freq: 760 + v * 90, freqEnd: 1900, peak: 0.15, type: 'triangle', attack: 0.08 });
    noise(c, { dur: 0.4, type: 'highpass', freq: 5000, peak: 0.12, attack: 0.08, seed: v + 13 });
  } },
  magic_hit: { duration: 0.5, variants: 3, gain: 0.4, reverb: 0.3, build: (c: Ctx, v: number) => {
    const r = rand(v + 21);
    for (let i = 0; i < 5; i += 1) {
      tone(c, { start: i * 0.02, dur: 0.3, freq: 900 + r() * 1600, peak: 0.18 });
    }
    noise(c, { dur: 0.2, type: 'highpass', freq: 3000, peak: 0.25, seed: v + 17 });
  } },
  gun: { duration: 0.35, variants: 2, gain: 0.55, build: (c: Ctx, v: number) => {
    noise(c, { dur: 0.12, type: 'highpass', freq: 1400, peak: 0.9, attack: 0.001, seed: v + 31 });
    tone(c, { dur: 0.2, freq: 110, freqEnd: 50, peak: 0.6 });
    tone(c, { start: 0.01, dur: 0.15, freq: 1800, freqEnd: 900, peak: 0.12, type: 'square', lowpass: 3000 });
  } },
  fire: { duration: 0.55, variants: 2, gain: 0.5, build: (c: Ctx, v: number) => {
    noise(c, { dur: 0.45, type: 'lowpass', freq: 500, freqEnd: 2600, peak: 0.6, attack: 0.05, seed: v + 41 });
  } },
  throw: { duration: 0.3, variants: 2, gain: 0.4, build: (c: Ctx, v: number) => {
    noise(c, { dur: 0.22, freq: 900, freqEnd: 2400, q: 1.2, peak: 0.5, attack: 0.03, seed: v + 43 });
  } },
  explosion: { duration: 1.5, variants: 3, gain: 0.85, pitchVariation: 0.1, reverb: 0.3, build: (c: Ctx, v: number) => {
    noise(c, { dur: 1.3, type: 'lowpass', freq: 1600, freqEnd: 90, peak: 1, attack: 0.003, seed: v + 51 });
    tone(c, { dur: 0.9, freq: 80, freqEnd: 32, peak: 0.9 });
    noise(c, { start: 0.08, dur: 0.6, freq: 400, freqEnd: 150, q: 0.7, peak: 0.35, seed: v + 53 });
  } },
  thunder: { duration: 1.1, variants: 2, gain: 0.6, reverb: 0.4, build: (c: Ctx, v: number) => {
    noise(c, { dur: 0.08, type: 'highpass', freq: 2500, peak: 0.9, attack: 0.001, seed: v + 61 });
    noise(c, { start: 0.04, dur: 0.95, type: 'lowpass', freq: 400, freqEnd: 60, peak: 0.7, seed: v + 63 });
  } },
  ballista: { duration: 0.6, variants: 2, gain: 0.6, build: (c: Ctx, v: number) => {
    tone(c, { dur: 0.35, freq: 150 + v * 10, freqEnd: 95, peak: 0.6, type: 'triangle' });
    noise(c, { dur: 0.1, type: 'lowpass', freq: 900, peak: 0.6, seed: v + 71 });
    noise(c, { start: 0.03, dur: 0.35, type: 'highpass', freq: 2000, peak: 0.2, seed: v + 73 });
  } },
  harpoon_launch: { duration: 0.7, variants: 2, gain: 0.6, build: (c: Ctx, v: number) => {
    tone(c, { dur: 0.3, freq: 140, freqEnd: 90, peak: 0.55, type: 'triangle' });
    tone(c, { start: 0.02, dur: 0.4, freq: 900, freqEnd: 300, peak: 0.2, type: 'square', lowpass: 2500 });
    noise(c, { start: 0.02, dur: 0.3, type: 'highpass', freq: 3500, peak: 0.3, seed: v + 81 });
  } },
  cannon: { duration: 1.3, variants: 2, gain: 0.85, reverb: 0.3, build: (c: Ctx, v: number) => {
    tone(c, { dur: 0.8, freq: 95, freqEnd: 30, peak: 1 });
    noise(c, { dur: 0.9, type: 'lowpass', freq: 1200, freqEnd: 100, peak: 0.8, attack: 0.002, seed: v + 91 });
  } },
  prism: { duration: 0.8, variants: 2, gain: 0.45, reverb: 0.45, build: (c: Ctx, v: number) => {
    tone(c, { dur: 0.6, freq: 1700 + v * 100, freqEnd: 320, peak: 0.35, type: 'sawtooth', lowpass: 4000 });
    tone(c, { dur: 0.7, freq: 2400, freqEnd: 800, peak: 0.15, vibrato: 40 });
    noise(c, { dur: 0.5, type: 'highpass', freq: 6000, peak: 0.15, seed: v + 93 });
  } },
  stone: { duration: 0.8, variants: 2, gain: 0.5, build: (c: Ctx, v: number) => {
    for (let i = 0; i < 5; i += 1) {
      noise(c, { start: i * 0.09, dur: 0.15, type: 'lowpass', freq: 700 - i * 60, peak: 0.5 - i * 0.07, seed: v * 10 + i });
    }
  } },
  collapse: { duration: 2.6, variants: 1, gain: 0.8, reverb: 0.45, build: (c: Ctx, v: number) => {
    noise(c, { dur: 2.4, type: 'lowpass', freq: 600, freqEnd: 60, peak: 0.9, attack: 0.05, seed: v + 101 });
    for (let i = 0; i < 9; i += 1) {
      noise(c, { start: 0.1 + i * 0.2, dur: 0.25, type: 'lowpass', freq: 900, peak: 0.4, seed: v + 110 + i });
    }
  } },
  death: { duration: 0.4, variants: 2, gain: 0.5, build: (c: Ctx, v: number) => {
    noise(c, { dur: 0.25, type: 'lowpass', freq: 600, freqEnd: 200, peak: 0.6, seed: v + 121 });
    tone(c, { dur: 0.25, freq: 100, freqEnd: 60, peak: 0.45 });
  } },
  coin: { duration: 0.35, variants: 2, gain: 0.35, reverb: 0.2, build: (c: Ctx, v: number) => {
    tone(c, { dur: 0.12, freq: 1318 + v * 40, peak: 0.35, type: 'triangle' });
    tone(c, { start: 0.07, dur: 0.22, freq: 1760 + v * 40, peak: 0.3, type: 'triangle' });
  } },
  step: { duration: 0.22, variants: 2, gain: 0.45, build: (c: Ctx, v: number) => {
    tone(c, { dur: 0.15, freq: 140 + v * 15, freqEnd: 70, peak: 0.6 });
    noise(c, { dur: 0.06, type: 'lowpass', freq: 1500, peak: 0.25, seed: v + 131 });
  } },
  clank: { duration: 0.7, variants: 1, gain: 0.55, reverb: 0.2, build: (c: Ctx, v: number) => {
    metal(c, 410, 0, 0.3, 0.3, v + 141);
    metal(c, 560, 0.16, 0.3, 0.25, v + 143);
    noise(c, { start: 0.3, dur: 0.2, freq: 2000, q: 2, peak: 0.25, seed: v + 145 });
  } },
  horn: { duration: 1.6, variants: 1, gain: 0.45, pitchVariation: 0.01, reverb: 0.4, build: (c: Ctx) => {
    brassChord(c, [196, 293.7], 0, 0.55, 0.12);
    brassChord(c, [220, 329.6, 440], 0.45, 1.05, 0.11);
  } },
  chime: { duration: 1.8, variants: 1, gain: 0.4, pitchVariation: 0.01, reverb: 0.5, build: (c: Ctx) => {
    bell(c, 784, 0, 1.6, 0.3);
    bell(c, 988, 0.08, 1.5, 0.25);
    bell(c, 1175, 0.16, 1.4, 0.2);
  } },
  echo_swell: { duration: 1.6, variants: 1, gain: 0.45, pitchVariation: 0.01, reverb: 0.6, build: (c: Ctx) => {
    for (const f of [220, 277.2, 329.6, 440]) {
      const osc = c.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const gain = c.createGain();
      gain.gain.setValueAtTime(0.0001, 0);
      gain.gain.exponentialRampToValueAtTime(0.18, 1.1);
      gain.gain.exponentialRampToValueAtTime(0.0001, 1.5);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(0);
      osc.stop(1.55);
    }
    noise(c, { start: 0.6, dur: 0.9, type: 'highpass', freq: 5000, peak: 0.1, attack: 0.4, seed: 151 });
  } },
  whine: { duration: 1.5, variants: 1, gain: 0.35, pitchVariation: 0.02, reverb: 0.4, build: (c: Ctx) => {
    tone(c, { dur: 1.4, freq: 180, freqEnd: 1100, peak: 0.35, attack: 0.4, vibrato: 25 });
    tone(c, { dur: 1.4, freq: 360, freqEnd: 2200, peak: 0.1, attack: 0.5, type: 'triangle' });
  } },
  shatter: { duration: 1.0, variants: 2, gain: 0.45, reverb: 0.4, build: (c: Ctx, v: number) => {
    const r = rand(v + 161);
    for (let i = 0; i < 9; i += 1) {
      tone(c, { start: r() * 0.15, dur: 0.5 + r() * 0.3, freq: 1800 + r() * 3200, peak: 0.12 });
    }
    noise(c, { dur: 0.5, type: 'highpass', freq: 4000, peak: 0.35, seed: v + 163 });
  } },
  ascend: { duration: 2.6, variants: 1, gain: 0.5, pitchVariation: 0, reverb: 0.6, build: (c: Ctx) => {
    const chords = [[196, 246.9, 293.7], [220, 277.2, 329.6, 440]];
    chords.forEach((chord, index) => {
      for (const f of chord) {
        for (const det of [-8, 0, 8]) {
          const osc = c.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.value = f;
          osc.detune.value = det;
          const formant = c.createBiquadFilter();
          formant.type = 'bandpass';
          formant.frequency.value = 900;
          formant.Q.value = 1.2;
          const gain = c.createGain();
          const start = index * 0.9;
          gain.gain.setValueAtTime(0.0001, start);
          gain.gain.exponentialRampToValueAtTime(0.06, start + 0.5);
          gain.gain.exponentialRampToValueAtTime(0.0001, start + (index === 1 ? 1.6 : 1.0));
          osc.connect(formant);
          formant.connect(gain);
          gain.connect(c.destination);
          osc.start(start);
          osc.stop(start + 1.7);
        }
      }
    });
    bell(c, 880, 0.9, 1.5, 0.15);
  } },
  fanfare: { duration: 3.2, variants: 1, gain: 0.5, pitchVariation: 0, reverb: 0.5, build: (c: Ctx) => {
    const notes = [261.6, 329.6, 392, 523.3];
    notes.forEach((f, i) => brassChord(c, [f], i * 0.22, 0.35, 0.12));
    brassChord(c, [261.6, 329.6, 392, 523.3], 0.95, 2.1, 0.08);
    bell(c, 1046.5, 0.95, 2.0, 0.12);
  } },
  dirge: { duration: 3.2, variants: 1, gain: 0.5, pitchVariation: 0, reverb: 0.6, build: (c: Ctx) => {
    brassChord(c, [220, 261.6, 329.6], 0, 1.2, 0.08);
    brassChord(c, [196, 233.1, 293.7], 1.1, 1.0, 0.08);
    brassChord(c, [174.6, 220, 261.6], 2.0, 1.15, 0.08);
  } },
  ui_click: { duration: 0.09, variants: 1, gain: 0.35, pitchVariation: 0.03, build: (c: Ctx) => {
    tone(c, { dur: 0.05, freq: 1400, freqEnd: 900, peak: 0.4, type: 'triangle' });
  } },
  ui_hover: { duration: 0.06, variants: 1, gain: 0.2, build: (c: Ctx) => {
    tone(c, { dur: 0.04, freq: 2200, peak: 0.2 });
  } },
  ui_deny: { duration: 0.3, variants: 1, gain: 0.35, pitchVariation: 0, build: (c: Ctx) => {
    tone(c, { dur: 0.1, freq: 220, peak: 0.3, type: 'square', lowpass: 1200 });
    tone(c, { start: 0.11, dur: 0.14, freq: 175, peak: 0.3, type: 'square', lowpass: 1200 });
  } },
  ui_queue: { duration: 0.25, variants: 2, gain: 0.4, build: (c: Ctx, v: number) => {
    tone(c, { dur: 0.18, freq: 392 + v * 98, peak: 0.4, type: 'triangle' });
    noise(c, { dur: 0.03, type: 'highpass', freq: 3000, peak: 0.15, seed: 171 });
  } },
  ui_open: { duration: 0.3, variants: 1, gain: 0.3, build: (c: Ctx) => {
    noise(c, { dur: 0.22, freq: 600, freqEnd: 2600, q: 1.2, peak: 0.3, attack: 0.05, seed: 181 });
  } },
  ui_close: { duration: 0.3, variants: 1, gain: 0.3, build: (c: Ctx) => {
    noise(c, { dur: 0.22, freq: 2600, freqEnd: 600, q: 1.2, peak: 0.3, attack: 0.02, seed: 183 });
  } },
} satisfies Record<string, SfxRecipe>;

export type SfxName = keyof typeof SFX_RECIPES;
