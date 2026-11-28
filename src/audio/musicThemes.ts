/**
 * Procedural, original soundtrack. Each theme is a small arrangement played by
 * a lookahead sequencer: chords from a mode/progression, instrument voices built
 * from oscillators, and seeded melodies (no pre-existing melody is reproduced).
 */

export interface MusicTheme {
  name: string;
  bpm: number;
  play: (ctx: AudioContext, dest: AudioNode, step: number, time: number, stepSeconds: number, intensity: number, seed: number) => void;
}

const midiToHz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

function hash(a: number, b: number, c = 0): number {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

type Voice = (ctx: AudioContext, dest: AudioNode, freq: number, time: number, dur: number, vel: number) => void;

const pluck: Voice = (ctx, dest, freq, time, dur, vel) => {
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.value = freq;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(freq * 6, time);
  filter.frequency.exponentialRampToValueAtTime(freq * 1.5, time + dur);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(0.18 * vel, time + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.2, dur * 1.6));
  osc.connect(filter).connect(gain).connect(dest);
  osc.start(time);
  osc.stop(time + dur * 1.7 + 0.05);
};

const bellVoice: Voice = (ctx, dest, freq, time, dur, vel) => {
  for (const [ratio, amp] of [[1, 1], [2.01, 0.4], [3.98, 0.18]] as Array<[number, number]>) {
    const osc = ctx.createOscillator();
    osc.frequency.value = freq * ratio;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(0.1 * vel * amp, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.6, dur * 3) / ratio);
    osc.connect(gain).connect(dest);
    osc.start(time);
    osc.stop(time + 3);
  }
};

function padVoice(type: OscillatorType, cutoff: number, level: number, formant = 0): Voice {
  return (ctx, dest, freq, time, dur, vel) => {
    for (const det of [-9, 0, 9]) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      osc.detune.value = det;
      const filter = ctx.createBiquadFilter();
      filter.type = formant ? 'bandpass' : 'lowpass';
      filter.frequency.value = formant || cutoff;
      filter.Q.value = formant ? 1.4 : 0.7;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(level * vel, time + Math.min(0.8, dur * 0.35));
      gain.gain.setValueAtTime(level * vel, time + dur * 0.75);
      gain.gain.linearRampToValueAtTime(0.0001, time + dur + 0.25);
      osc.connect(filter).connect(gain).connect(dest);
      osc.start(time);
      osc.stop(time + dur + 0.3);
    }
  };
}

function leadVoice(type: OscillatorType, cutoff: number, vibrato: number): Voice {
  return (ctx, dest, freq, time, dur, vel) => {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 5.5;
    lfoGain.gain.value = vibrato;
    lfo.connect(lfoGain).connect(osc.frequency);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(0.11 * vel, time + 0.04);
    gain.gain.setValueAtTime(0.1 * vel, time + dur * 0.8);
    gain.gain.linearRampToValueAtTime(0.0001, time + dur + 0.08);
    osc.connect(filter).connect(gain).connect(dest);
    osc.start(time);
    lfo.start(time);
    osc.stop(time + dur + 0.1);
    lfo.stop(time + dur + 0.1);
  };
}

function bassVoice(type: OscillatorType, cutoff: number): Voice {
  return (ctx, dest, freq, time, dur, vel) => {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(0.22 * vel, time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(filter).connect(gain).connect(dest);
    osc.start(time);
    osc.stop(time + dur + 0.05);
  };
}

let noiseCache: AudioBuffer | null = null;
function noiseBuf(ctx: AudioContext): AudioBuffer {
  if (!noiseCache || noiseCache.sampleRate !== ctx.sampleRate) {
    noiseCache = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseCache.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
  }
  return noiseCache;
}

function drum(ctx: AudioContext, dest: AudioNode, kind: 'kick' | 'snare' | 'hat' | 'tom' | 'anvil' | 'frame', time: number, vel: number): void {
  if (kind === 'kick' || kind === 'tom' || kind === 'frame') {
    const osc = ctx.createOscillator();
    const f0 = kind === 'kick' ? 120 : kind === 'tom' ? 160 : 210;
    const f1 = kind === 'kick' ? 42 : kind === 'tom' ? 90 : 120;
    osc.frequency.setValueAtTime(f0, time);
    osc.frequency.exponentialRampToValueAtTime(f1, time + 0.18);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime((kind === 'kick' ? 0.5 : 0.32) * vel, time + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + (kind === 'kick' ? 0.35 : 0.28));
    osc.connect(gain).connect(dest);
    osc.start(time);
    osc.stop(time + 0.4);
    if (kind === 'frame') {
      drumNoise(ctx, dest, time, 0.08, 1800, 0.08 * vel, 'bandpass');
    }
    return;
  }
  if (kind === 'snare') {
    drumNoise(ctx, dest, time, 0.18, 1800, 0.22 * vel, 'highpass');
    return;
  }
  if (kind === 'hat') {
    drumNoise(ctx, dest, time, 0.05, 7000, 0.08 * vel, 'highpass');
    return;
  }
  // Anvil: metallic inharmonic ping.
  for (const ratio of [1, 2.76, 5.4]) {
    const osc = ctx.createOscillator();
    osc.frequency.value = 880 * ratio;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime((0.07 / ratio) * vel, time + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.5 / ratio);
    osc.connect(gain).connect(dest);
    osc.start(time);
    osc.stop(time + 0.6);
  }
}

function drumNoise(ctx: AudioContext, dest: AudioNode, time: number, dur: number, freq: number, peak: number, type: BiquadFilterType): void {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(peak, time + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
  src.connect(filter).connect(gain).connect(dest);
  src.start(time, Math.random() * 0.5);
  src.stop(time + dur + 0.02);
}

interface Arrangement {
  name: string;
  bpm: number;
  root: number;
  scale: number[];
  progression: number[];
  pad: Voice;
  padOctave: number;
  arp: Voice | null;
  arpPattern: number[];
  arpOctave: number;
  bass: Voice;
  bassPattern: number[];
  lead: Voice | null;
  leadOctave: number;
  leadDensity: number;
  drums: Array<{ kind: 'kick' | 'snare' | 'hat' | 'tom' | 'anvil' | 'frame'; pattern: number[]; minIntensity: number; vel: number }>;
}

function chordMidi(a: Arrangement, degree: number, octave: number): number[] {
  const notes: number[] = [];
  for (const offset of [0, 2, 4]) {
    const idx = degree + offset;
    const scaleIdx = ((idx % a.scale.length) + a.scale.length) % a.scale.length;
    const oct = Math.floor(idx / a.scale.length);
    notes.push(a.root + a.scale[scaleIdx]! + 12 * (oct + octave));
  }
  return notes;
}

function scaleMidi(a: Arrangement, degree: number, octave: number): number {
  const scaleIdx = ((degree % a.scale.length) + a.scale.length) % a.scale.length;
  const oct = Math.floor(degree / a.scale.length);
  return a.root + a.scale[scaleIdx]! + 12 * (oct + octave);
}

function makeTheme(a: Arrangement): MusicTheme {
  return {
    name: a.name,
    bpm: a.bpm,
    play(ctx, dest, step, time, stepSeconds, intensity, seed) {
      const s16 = step % 16;
      const bar = Math.floor(step / 16);
      const degree = a.progression[bar % a.progression.length]!;
      const chord = chordMidi(a, degree, a.padOctave);
      if (s16 === 0) {
        for (const note of chord) {
          a.pad(ctx, dest, midiToHz(note), time, stepSeconds * 16, 0.55);
        }
      }
      if (a.arp && a.arpPattern[s16] !== undefined && a.arpPattern[s16]! >= 0) {
        const idx = a.arpPattern[s16]!;
        const arpChord = chordMidi(a, degree, a.arpOctave);
        const note = arpChord[idx % 3]! + (idx >= 3 ? 12 : 0);
        a.arp(ctx, dest, midiToHz(note), time, stepSeconds * 2, 0.55 + 0.3 * intensity);
      }
      if (a.bassPattern[s16]) {
        a.bass(ctx, dest, midiToHz(chord[0]! - 12 * (a.padOctave - 1) - 12), time, stepSeconds * a.bassPattern[s16]!, 0.8);
      }
      // Seeded lead melody: phrase A A B A over 8 bars.
      if (a.lead) {
        const phrase = Math.floor(bar / 2) % 4;
        const motif = phrase === 2 ? 1 : 0;
        const local = (bar % 2) * 16 + s16;
        const onset = hash(seed, motif * 64 + local, 1) < a.leadDensity * (local % 4 === 0 ? 1.6 : local % 2 === 0 ? 0.8 : 0.25);
        if (onset) {
          const contour = Math.floor(hash(seed, motif * 64 + local, 2) * 5) - 2;
          const melodyDegree = degree + [0, 2, 4][Math.floor(hash(seed, motif * 64 + local, 3) * 3)]! + (contour === 2 ? 1 : contour === -2 ? -1 : 0);
          const len = local % 4 === 0 ? 3 : 2;
          a.lead(ctx, dest, midiToHz(scaleMidi(a, melodyDegree, a.leadOctave)), time, stepSeconds * len, 0.6 + 0.2 * intensity);
        }
      }
      for (const d of a.drums) {
        if (intensity >= d.minIntensity && d.pattern[s16]) {
          drum(ctx, dest, d.kind, time, d.vel * d.pattern[s16]! * (0.6 + 0.4 * intensity));
        }
      }
    },
  };
}

const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const MIXOLYDIAN = [0, 2, 4, 5, 7, 9, 10];
const AEOLIAN = [0, 2, 3, 5, 7, 8, 10];
const PHRYGIAN = [0, 1, 3, 5, 7, 8, 10];
const LYDIAN = [0, 2, 4, 6, 7, 9, 11];

const menu = makeTheme({
  name: 'Chronicle of Echoes', bpm: 70, root: 50, scale: DORIAN, progression: [0, 3, 6, 4],
  pad: padVoice('sawtooth', 900, 0.05), padOctave: 1,
  arp: pluck, arpPattern: [0, -1, 1, -1, 2, -1, 3, -1, 2, -1, 1, -1, 0, -1, 1, -1], arpOctave: 2,
  bass: bassVoice('triangle', 500), bassPattern: [8, 0, 0, 0, 0, 0, 0, 0, 6, 0, 0, 0, 0, 0, 0, 0],
  lead: leadVoice('sine', 2600, 3), leadOctave: 3, leadDensity: 0.22,
  drums: [{ kind: 'tom', pattern: [1, 0, 0, 0, 0, 0, 0, 0, 0.6, 0, 0, 0, 0, 0, 0, 0], minIntensity: 0, vel: 0.5 }],
});

const hearth = makeTheme({
  name: 'Hearth and Banner', bpm: 96, root: 43, scale: MIXOLYDIAN, progression: [0, 6, 3, 0, 4, 3, 6, 4],
  pad: padVoice('triangle', 1200, 0.045), padOctave: 1,
  arp: pluck, arpPattern: [0, -1, 1, 2, -1, 1, 0, -1, 1, -1, 2, 3, -1, 2, 1, -1], arpOctave: 2,
  bass: bassVoice('triangle', 700), bassPattern: [3, 0, 0, 0, 2, 0, 0, 0, 3, 0, 0, 0, 2, 0, 1, 0],
  lead: leadVoice('sine', 3200, 5), leadOctave: 4, leadDensity: 0.32,
  drums: [
    { kind: 'frame', pattern: [1, 0, 0, 0.5, 0, 0, 0.7, 0, 1, 0, 0, 0.5, 0, 0, 0.7, 0], minIntensity: 0.1, vel: 0.7 },
    { kind: 'snare', pattern: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0], minIntensity: 0.45, vel: 0.5 },
    { kind: 'hat', pattern: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0], minIntensity: 0.3, vel: 0.6 },
  ],
});

const arcane = makeTheme({
  name: 'The Luminous Veil', bpm: 84, root: 40, scale: DORIAN, progression: [0, 5, 2, 6],
  pad: padVoice('sine', 2000, 0.06), padOctave: 2,
  arp: bellVoice, arpPattern: [0, -1, -1, 2, -1, -1, 1, -1, 3, -1, -1, 2, -1, 1, -1, -1], arpOctave: 3,
  bass: bassVoice('sine', 400), bassPattern: [10, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 4, 0, 0, 0],
  lead: leadVoice('triangle', 2400, 7), leadOctave: 4, leadDensity: 0.2,
  drums: [
    { kind: 'hat', pattern: [1, 0, 0.5, 0, 1, 0, 0.5, 1, 1, 0, 0.5, 0, 1, 0, 0.5, 0], minIntensity: 0.2, vel: 0.45 },
    { kind: 'kick', pattern: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0.6, 0, 0, 0, 0, 0], minIntensity: 0.4, vel: 0.6 },
  ],
});

const beast = makeTheme({
  name: 'Root and Thunder', bpm: 104, root: 45, scale: AEOLIAN, progression: [0, 0, 5, 6, 0, 3, 5, 4],
  pad: padVoice('sawtooth', 700, 0.04), padOctave: 1,
  arp: null, arpPattern: [], arpOctave: 2,
  bass: bassVoice('sawtooth', 380), bassPattern: [2, 0, 0, 2, 0, 0, 2, 0, 2, 0, 0, 2, 0, 2, 0, 0],
  lead: leadVoice('sawtooth', 1400, 4), leadOctave: 3, leadDensity: 0.28,
  drums: [
    { kind: 'tom', pattern: [1, 0, 0, 0.6, 0, 0, 0.8, 0, 1, 0, 0.6, 0, 0.8, 0, 0.6, 0.4], minIntensity: 0, vel: 0.8 },
    { kind: 'kick', pattern: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0], minIntensity: 0.3, vel: 0.7 },
    { kind: 'frame', pattern: [0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 1], minIntensity: 0.5, vel: 0.5 },
  ],
});

const runeforge = makeTheme({
  name: 'Anvil of Ages', bpm: 112, root: 36, scale: PHRYGIAN, progression: [0, 1, 0, 6, 0, 1, 5, 6],
  pad: padVoice('sawtooth', 600, 0.045), padOctave: 2,
  arp: pluck, arpPattern: [0, 0, -1, 0, 1, -1, 0, -1, 0, 0, -1, 0, 2, -1, 1, -1], arpOctave: 2,
  bass: bassVoice('sawtooth', 520), bassPattern: [1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1],
  lead: leadVoice('square', 1600, 2), leadOctave: 3, leadDensity: 0.16,
  drums: [
    { kind: 'kick', pattern: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], minIntensity: 0, vel: 0.8 },
    { kind: 'snare', pattern: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0], minIntensity: 0.25, vel: 0.7 },
    { kind: 'anvil', pattern: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 0], minIntensity: 0.15, vel: 0.8 },
    { kind: 'hat', pattern: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], minIntensity: 0.55, vel: 0.4 },
  ],
});

const astral = makeTheme({
  name: 'Beyond the Firmament', bpm: 76, root: 41, scale: LYDIAN, progression: [0, 1, 0, 4, 5, 1, 3, 4],
  pad: padVoice('sawtooth', 0, 0.045, 1100), padOctave: 2,
  arp: bellVoice, arpPattern: [0, -1, 1, -1, 2, -1, 3, -1, 4, -1, 3, -1, 2, -1, 1, -1], arpOctave: 3,
  bass: bassVoice('sine', 300), bassPattern: [12, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  lead: leadVoice('sine', 3000, 6), leadOctave: 4, leadDensity: 0.18,
  drums: [
    { kind: 'hat', pattern: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0], minIntensity: 0.2, vel: 0.4 },
    { kind: 'kick', pattern: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0], minIntensity: 0.35, vel: 0.55 },
    { kind: 'tom', pattern: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0.6], minIntensity: 0.6, vel: 0.5 },
  ],
});

export const MUSIC_THEMES = {
  menu,
  ages: [hearth, arcane, beast, runeforge, astral],
};
