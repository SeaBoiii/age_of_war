/**
 * "Echoes" — the original, high-energy electronic score.
 *
 * Every theme is a fully composed arrangement (written melodies, chord charts, bass and
 * drum patterns) played live by a lookahead sequencer through Web Audio synth voices:
 * a glide lead with vibrato and dotted-eighth delay, a sixteenth-note arpeggiator,
 * supersaw stabs and pads, an octave-bouncing bass, and a synthesised drum kit whose
 * kick pumps the rest of the mix. Songs move through intro / verse / chorus / break
 * sections and end every eight bars with a snare fill.
 *
 * All melodies here were written for this game; no existing melody is reproduced.
 */

export interface MusicTheme {
  name: string;
  bpm: number;
  play: (ctx: AudioContext, dest: AudioNode, step: number, time: number, stepSeconds: number, intensity: number, seed: number) => void;
}

const midiToHz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const AEOLIAN = [0, 2, 3, 5, 7, 8, 10];
const HARMONIC_MINOR = [0, 2, 3, 5, 7, 8, 11];
const LYDIAN = [0, 2, 4, 6, 7, 9, 11];

type Token = number | '.' | '-';

/** Parses a bar written as 16 space-separated tokens: scale degree, '.' rest or '-' hold. */
function bar(text: string): Token[] {
  const tokens = text.trim().split(/\s+/).map((t) => (t === '.' || t === '-' ? t : Number(t)));
  if (tokens.length !== 16 || tokens.some((t) => typeof t === 'number' && Number.isNaN(t))) {
    throw new Error(`Bar must have 16 tokens: "${text}"`);
  }
  return tokens as Token[];
}

/** Length of the note starting at `index`, in sixteenth steps (1 + following holds). */
function noteLength(tokens: Token[], index: number): number {
  let length = 1;
  while (index + length < tokens.length && tokens[index + length] === '-') {
    length += 1;
  }
  return length;
}

interface Layers {
  kick: 'four' | 'half' | 'none';
  snare: boolean;
  hats: 'off' | 'sixteenths' | 'none';
  bass: boolean;
  arp: boolean;
  chords: 'stab' | 'pad' | 'none';
  crash?: boolean;
  fill?: boolean;
  /** Tribal tom groove (Beast) or anvil strikes (Runeforge) on top of the kit. */
  accent?: boolean;
}

interface Section {
  name: string;
  bars: number;
  /** Chord root as a scale degree for each bar (cycled). */
  chords: number[];
  lead?: Token[][];
  leadShift?: number;
  layers: Layers;
}

interface LeadTone {
  waves: [OscillatorType, OscillatorType];
  cutoff: number;
  detune: number;
  vibrato: number;
  level: number;
}

interface ScoreDef {
  name: string;
  bpm: number;
  /** MIDI note of the key's root in the bass register. */
  root: number;
  scale: number[];
  leadOctave: number;
  lead: LeadTone;
  bass: { pattern: string; wave: OscillatorType; cutoff: number; drive: number };
  arp: { pattern: number[]; wave: OscillatorType; octave: number; level: number };
  stab: string;
  accent: 'tom' | 'anvil' | 'shimmer' | 'none';
  sections: Section[];
}

// ---------------------------------------------------------------------------
// Audio rig: per-theme effect chain (pump bus, delay, shared noise)
// ---------------------------------------------------------------------------

interface Rig {
  pump: GainNode;
  drums: GainNode;
  delaySend: GainNode;
  noise: AudioBuffer;
  shaper: WaveShaperNode | null;
  lastLeadHz: number;
  lastLeadEnd: number;
}

const rigs = new WeakMap<AudioNode, Rig>();

function getRig(ctx: AudioContext, dest: AudioNode, stepSeconds: number, drive: number): Rig {
  const existing = rigs.get(dest);
  if (existing) {
    return existing;
  }
  const pump = ctx.createGain();
  pump.connect(dest);
  const drums = ctx.createGain();
  drums.gain.value = 0.9;
  drums.connect(dest);

  const delaySend = ctx.createGain();
  delaySend.gain.value = 0.28;
  const delay = ctx.createDelay(2);
  delay.delayTime.value = stepSeconds * 3;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.34;
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 2600;
  delaySend.connect(delay);
  delay.connect(tone);
  tone.connect(feedback);
  feedback.connect(delay);
  tone.connect(pump);

  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  let seed = 1234567;
  for (let i = 0; i < data.length; i += 1) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    data[i] = (seed / 0x7fffffff) * 2 - 1;
  }

  let shaper: WaveShaperNode | null = null;
  if (drive > 0) {
    shaper = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i += 1) {
      const x = (i / (curve.length - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * (1 + drive * 6)) / Math.tanh(1 + drive * 6);
    }
    shaper.curve = curve;
    shaper.oversample = '2x';
    shaper.connect(pump);
  }

  const rig: Rig = { pump, drums, delaySend, noise, shaper, lastLeadHz: 0, lastLeadEnd: 0 };
  rigs.set(dest, rig);
  return rig;
}

function envGain(ctx: AudioContext, time: number, peak: number, attack: number, decay: number): GainNode {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), time + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + attack + decay);
  return gain;
}

// ---------------------------------------------------------------------------
// Drum kit
// ---------------------------------------------------------------------------

function noiseHit(ctx: AudioContext, rig: Rig, out: AudioNode, time: number, filter: BiquadFilterType, freq: number, q: number, peak: number, decay: number, offset = 0) {
  const src = ctx.createBufferSource();
  src.buffer = rig.noise;
  const f = ctx.createBiquadFilter();
  f.type = filter;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = envGain(ctx, time, peak, 0.002, decay);
  src.connect(f).connect(g).connect(out);
  src.start(time, offset % 0.9);
  src.stop(time + decay + 0.05);
}

function kick(ctx: AudioContext, rig: Rig, time: number, vel: number, stepSeconds: number) {
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(165, time);
  osc.frequency.exponentialRampToValueAtTime(46, time + 0.11);
  const g = envGain(ctx, time, 0.95 * vel, 0.003, 0.34);
  osc.connect(g).connect(rig.drums);
  osc.start(time);
  osc.stop(time + 0.4);
  noiseHit(ctx, rig, rig.drums, time, 'highpass', 3000, 0.7, 0.12 * vel, 0.012);
  // Sidechain pump: everything melodic ducks under the kick.
  rig.pump.gain.setValueAtTime(0.42, time);
  rig.pump.gain.linearRampToValueAtTime(1, time + stepSeconds * 3.2);
}

function snare(ctx: AudioContext, rig: Rig, time: number, vel: number) {
  noiseHit(ctx, rig, rig.drums, time, 'bandpass', 1900, 0.8, 0.42 * vel, 0.17, time * 7.3);
  const body = ctx.createOscillator();
  body.type = 'triangle';
  body.frequency.setValueAtTime(205, time);
  body.frequency.exponentialRampToValueAtTime(160, time + 0.08);
  const g = envGain(ctx, time, 0.26 * vel, 0.002, 0.1);
  body.connect(g).connect(rig.drums);
  body.start(time);
  body.stop(time + 0.15);
}

function clap(ctx: AudioContext, rig: Rig, time: number, vel: number) {
  for (const [delay, peak] of [[0, 0.22], [0.011, 0.2], [0.023, 0.26]] as Array<[number, number]>) {
    noiseHit(ctx, rig, rig.drums, time + delay, 'bandpass', 1250, 1.3, peak * vel, delay < 0.02 ? 0.02 : 0.13, time * 3.1 + delay);
  }
}

function hat(ctx: AudioContext, rig: Rig, time: number, vel: number, open: boolean) {
  noiseHit(ctx, rig, rig.drums, time, 'highpass', open ? 6800 : 8200, 0.6, (open ? 0.13 : 0.11) * vel, open ? 0.2 : 0.035, time * 5.7);
}

function crash(ctx: AudioContext, rig: Rig, time: number) {
  noiseHit(ctx, rig, rig.drums, time, 'highpass', 3600, 0.5, 0.15, 1.5, time * 2.3);
}

function accentHit(ctx: AudioContext, rig: Rig, kind: ScoreDef['accent'], time: number, vel: number) {
  if (kind === 'tom') {
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(140, time);
    osc.frequency.exponentialRampToValueAtTime(78, time + 0.22);
    const g = envGain(ctx, time, 0.5 * vel, 0.003, 0.28);
    osc.connect(g).connect(rig.drums);
    osc.start(time);
    osc.stop(time + 0.34);
  } else if (kind === 'anvil') {
    for (const [hz, amp] of [[1046, 1], [1612, 0.6], [2390, 0.35]] as Array<[number, number]>) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = hz;
      const g = envGain(ctx, time, 0.06 * vel * amp, 0.002, 0.32);
      osc.connect(g).connect(rig.drums);
      osc.start(time);
      osc.stop(time + 0.4);
    }
  } else if (kind === 'shimmer') {
    noiseHit(ctx, rig, rig.drums, time, 'bandpass', 9000, 2.5, 0.07 * vel, 0.4, time * 1.7);
  }
}

// ---------------------------------------------------------------------------
// Synth voices
// ---------------------------------------------------------------------------

function leadNote(ctx: AudioContext, rig: Rig, tone: LeadTone, hz: number, time: number, dur: number, vel: number) {
  const glide = rig.lastLeadHz > 0 && time - rig.lastLeadEnd < 0.06;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 1.4;
  filter.frequency.setValueAtTime(tone.cutoff * 1.6, time);
  filter.frequency.exponentialRampToValueAtTime(tone.cutoff, time + 0.12);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(tone.level * vel, time + 0.01);
  gain.gain.setValueAtTime(tone.level * vel * 0.82, time + Math.max(0.02, dur - 0.04));
  gain.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.09);
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 5.6;
  const depth = ctx.createGain();
  depth.gain.setValueAtTime(0, time);
  depth.gain.linearRampToValueAtTime(0, time + 0.16);
  depth.gain.linearRampToValueAtTime(tone.vibrato, time + 0.34);
  lfo.connect(depth);
  tone.waves.forEach((wave, i) => {
    const osc = ctx.createOscillator();
    osc.type = wave;
    if (glide) {
      osc.frequency.setValueAtTime(rig.lastLeadHz, time);
      osc.frequency.exponentialRampToValueAtTime(hz, time + 0.045);
    } else {
      osc.frequency.setValueAtTime(hz, time);
    }
    osc.detune.value = i === 0 ? -tone.detune : tone.detune;
    depth.connect(osc.detune);
    osc.connect(filter);
    osc.start(time);
    osc.stop(time + dur + 0.12);
  });
  filter.connect(gain);
  gain.connect(rig.pump);
  gain.connect(rig.delaySend);
  lfo.start(time);
  lfo.stop(time + dur + 0.12);
  rig.lastLeadHz = hz;
  rig.lastLeadEnd = time + dur;
}

function pluck(ctx: AudioContext, rig: Rig, wave: OscillatorType, hz: number, time: number, level: number, pan: number) {
  const osc = ctx.createOscillator();
  osc.type = wave;
  osc.frequency.value = hz;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  // Keep the sweep below the Nyquist limit: high arpeggio notes would otherwise ask for 28-56 kHz.
  filter.frequency.setValueAtTime(Math.min(hz * 8, 18000), time);
  filter.frequency.exponentialRampToValueAtTime(Math.min(hz * 1.4, 18000), time + 0.14);
  const g = envGain(ctx, time, level, 0.003, 0.16);
  const panner = ctx.createStereoPanner();
  panner.pan.value = pan;
  osc.connect(filter).connect(g).connect(panner);
  panner.connect(rig.pump);
  panner.connect(rig.delaySend);
  osc.start(time);
  osc.stop(time + 0.22);
}

function supersaw(ctx: AudioContext, rig: Rig, freqs: number[], time: number, dur: number, level: number, pad: boolean) {
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(pad ? 1500 : 3400, time);
  if (!pad) {
    filter.frequency.exponentialRampToValueAtTime(900, time + dur);
  }
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(level, time + (pad ? Math.min(0.5, dur * 0.3) : 0.008));
  gain.gain.setValueAtTime(level * (pad ? 1 : 0.6), time + dur * 0.7);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + dur + (pad ? 0.3 : 0.08));
  for (const freq of freqs) {
    for (const cents of [-14, 0, 13]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      osc.detune.value = cents;
      osc.connect(filter);
      osc.start(time);
      osc.stop(time + dur + 0.35);
    }
  }
  filter.connect(gain).connect(rig.pump);
}

function bassNote(ctx: AudioContext, rig: Rig, def: ScoreDef['bass'], hz: number, time: number, dur: number, vel: number) {
  const out = rig.shaper ?? rig.pump;
  const osc = ctx.createOscillator();
  osc.type = def.wave;
  osc.frequency.value = hz;
  const sub = ctx.createOscillator();
  sub.type = 'sine';
  sub.frequency.value = hz / 2;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 3;
  filter.frequency.setValueAtTime(def.cutoff * 2.4, time);
  filter.frequency.exponentialRampToValueAtTime(def.cutoff, time + Math.min(0.12, dur));
  const g = envGain(ctx, time, 0.22 * vel, 0.004, dur + 0.05);
  const subGain = envGain(ctx, time, 0.2 * vel, 0.004, dur + 0.04);
  osc.connect(filter).connect(g).connect(out);
  sub.connect(subGain).connect(rig.pump);
  osc.start(time);
  sub.start(time);
  osc.stop(time + dur + 0.1);
  sub.stop(time + dur + 0.1);
}

// ---------------------------------------------------------------------------
// Sequencer
// ---------------------------------------------------------------------------

function degreeToMidi(def: ScoreDef, degree: number, baseMidi: number): number {
  const octave = Math.floor(degree / 7);
  const index = ((degree % 7) + 7) % 7;
  return baseMidi + def.scale[index]! + octave * 12;
}

function makeTheme(def: ScoreDef): MusicTheme {
  const totalBars = def.sections.reduce((sum, s) => sum + s.bars, 0);
  const bassTokens = def.bass.pattern.trim().split(/\s+/);
  const stabTokens = def.stab.trim().split(/\s+/);
  return {
    name: def.name,
    bpm: def.bpm,
    play(ctx, dest, step, time, stepSeconds, intensity) {
      const rig = getRig(ctx, dest, stepSeconds, def.bass.drive);
      const s16 = step % 16;
      let barIndex = Math.floor(step / 16) % totalBars;
      let section = def.sections[0]!;
      for (const candidate of def.sections) {
        if (barIndex < candidate.bars) {
          section = candidate;
          break;
        }
        barIndex -= candidate.bars;
      }
      const L = section.layers;
      const chordDegree = section.chords[barIndex % section.chords.length]!;
      const isFill = L.fill !== false && barIndex === section.bars - 1 && s16 >= 8 && (section.bars >= 8 || L.fill === true);
      const energy = 0.75 + 0.25 * intensity;

      // Drums
      if (L.crash && barIndex === 0 && s16 === 0) {
        crash(ctx, rig, time);
      }
      if (L.kick === 'four' ? s16 % 4 === 0 : L.kick === 'half' ? s16 === 0 || s16 === 8 : false) {
        kick(ctx, rig, time, 1, stepSeconds);
      }
      if (isFill) {
        const ramp = (s16 - 7) / 8;
        if (s16 >= 12 || s16 % 2 === 0) {
          snare(ctx, rig, time, 0.35 + 0.6 * ramp);
        }
      } else {
        if (L.snare && (s16 === 4 || s16 === 12)) {
          snare(ctx, rig, time, 0.95);
          clap(ctx, rig, time, 0.8);
        }
        if (L.hats === 'off' && s16 % 4 === 2) {
          hat(ctx, rig, time, energy, true);
        }
        if (L.hats === 'sixteenths' || (L.hats === 'off' && intensity > 0.45 && s16 % 2 === 1)) {
          hat(ctx, rig, time, (s16 % 4 === 2 ? 1 : 0.55) * energy, false);
        }
        if (L.accent && def.accent !== 'none') {
          const accentSteps = def.accent === 'tom' ? [0, 3, 6, 10, 13] : def.accent === 'anvil' ? [2, 10] : [0, 8];
          if (accentSteps.includes(s16)) {
            accentHit(ctx, rig, def.accent, time, s16 === 0 ? 1 : 0.75);
          }
        }
      }

      // Bass
      if (L.bass) {
        const token = bassTokens[s16];
        if (token && token !== '.' && token !== '-') {
          let len = 1;
          while (s16 + len < 16 && bassTokens[s16 + len] === '-') {
            len += 1;
          }
          const rootMidi = degreeToMidi(def, chordDegree, def.root);
          const offset = token === 'o' ? 12 : token === 'f' ? 7 : token === 'l' ? -5 : 0;
          bassNote(ctx, rig, def.bass, midiToHz(rootMidi + offset), time, stepSeconds * len * 0.92, token === 'r' && s16 === 0 ? 1 : 0.85);
        }
      }

      // Chords
      const triad = [0, 2, 4].map((d) => midiToHz(degreeToMidi(def, chordDegree + d, def.root + 24)));
      if (L.chords === 'pad' && s16 === 0) {
        supersaw(ctx, rig, triad, time, stepSeconds * 16, 0.028, true);
      } else if (L.chords === 'stab' && stabTokens[s16] === 'x') {
        supersaw(ctx, rig, triad, time, stepSeconds * 1.6, 0.05, false);
      }

      // Arpeggio
      if (L.arp) {
        const tones = [0, 2, 4, 7, 9];
        const index = def.arp.pattern[s16 % def.arp.pattern.length]!;
        if (index >= 0) {
          const midi = degreeToMidi(def, chordDegree + tones[index]!, def.root + 12 * def.arp.octave);
          const level = def.arp.level * (section.lead ? 0.7 : 1) * (0.85 + 0.3 * intensity);
          pluck(ctx, rig, def.arp.wave, midiToHz(midi), time, level, s16 % 2 === 0 ? -0.28 : 0.28);
        }
      }

      // Lead melody
      if (section.lead) {
        const melody = section.lead[barIndex % section.lead.length]!;
        const token = melody[s16];
        if (typeof token === 'number') {
          const len = noteLength(melody, s16);
          const midi = degreeToMidi(def, token + (section.leadShift ?? 0), def.root + 12 * def.leadOctave);
          leadNote(ctx, rig, def.lead, midiToHz(midi), time, stepSeconds * len * 0.94, s16 % 4 === 0 ? 1 : 0.88);
        }
      }
    },
  };
}

// ---------------------------------------------------------------------------
// The score
// ---------------------------------------------------------------------------

const FULL: Layers = { kick: 'four', snare: true, hats: 'off', bass: true, arp: true, chords: 'none' };
const CHORUS: Layers = { kick: 'four', snare: true, hats: 'sixteenths', bass: true, arp: true, chords: 'stab', crash: true, accent: true };
const INTRO: Layers = { kick: 'half', snare: false, hats: 'none', bass: false, arp: true, chords: 'pad', fill: true };
const BREAK: Layers = { kick: 'none', snare: false, hats: 'off', bass: false, arp: true, chords: 'pad', fill: true };
const BOUNCE_ARP = [0, 1, 2, 3, 2, 1, 0, 1, 0, 1, 2, 3, 4, 3, 2, 1];
const ROLL_ARP = [0, 2, 1, 3, 0, 2, 1, 3, 2, 4, 3, 2, 1, 3, 2, 1];

const menu = makeTheme({
  name: 'Chronicle of Echoes',
  bpm: 124,
  root: 43,
  scale: MAJOR,
  leadOctave: 2,
  lead: { waves: ['square', 'triangle'], cutoff: 2600, detune: 6, vibrato: 14, level: 0.07 },
  bass: { pattern: 'r . . . r . o . r . . . r . o .', wave: 'sawtooth', cutoff: 420, drive: 0 },
  arp: { pattern: BOUNCE_ARP, wave: 'square', octave: 4, level: 0.045 },
  stab: '. . x . . . x . . . x . . . x .',
  accent: 'shimmer',
  sections: [
    { name: 'intro', bars: 4, chords: [0, 4, 5, 3], layers: INTRO },
    {
      name: 'verse', bars: 8, chords: [0, 4, 5, 3],
      lead: [bar('2 - - . 4 . 7 - - . 9 . 7 - 4 .'), bar('6 - - . 8 . 11 - - . 8 . 6 - 4 .'), bar('5 - - . 7 . 9 - - . 11 . 9 - 7 .'), bar('3 - - - 5 - - - 7 - - - 8 - - -')],
      layers: { kick: 'half', snare: true, hats: 'off', bass: true, arp: true, chords: 'none' },
    },
    {
      name: 'chorus', bars: 8, chords: [3, 0, 4, 5, 3, 0, 4, 4],
      lead: [bar('7 - - . 9 . 10 - - . 9 . 7 - 9 .'), bar('9 - - . 7 . 4 - - . 7 . 9 - 11 .'), bar('11 - - . 10 . 9 - - . 8 . 9 - - .'), bar('9 - - - 7 - - - . . 4 . 6 . 7 .')],
      layers: { ...CHORUS, hats: 'off' },
    },
    { name: 'break', bars: 4, chords: [5, 3, 0, 4], layers: BREAK },
  ],
});

const hearth = makeTheme({
  name: 'Banners at Dawn',
  bpm: 140,
  root: 50,
  scale: MAJOR,
  leadOctave: 1,
  lead: { waves: ['square', 'sawtooth'], cutoff: 3400, detune: 7, vibrato: 16, level: 0.075 },
  bass: { pattern: 'r . o . r . o . r . o . r . o r', wave: 'sawtooth', cutoff: 520, drive: 0 },
  arp: { pattern: BOUNCE_ARP, wave: 'square', octave: 4, level: 0.05 },
  stab: 'x . . x . . x . . . x . . x . .',
  accent: 'none',
  sections: [
    { name: 'intro', bars: 4, chords: [0, 4, 5, 3], layers: INTRO },
    {
      name: 'verse', bars: 8, chords: [0, 4, 5, 3, 0, 4, 3, 4],
      lead: [
        bar('4 . 4 . 5 4 . 2 - . 0 . 2 . 4 -'), bar('4 . . . . . 7 . 6 - 5 . 4 . 5 -'),
        bar('2 . 2 . 3 2 . 0 - . 0 . 1 . 2 -'), bar('3 - - - . . 4 . 3 - 2 . 1 . 0 -'),
        bar('4 . 4 . 5 4 . 2 - . 0 . 2 . 4 -'), bar('4 . . . . . 7 . 6 - 5 . 4 . 5 -'),
        bar('5 . 5 . 4 . 3 . 4 - - . 5 . 6 .'), bar('7 - - - - - - - 6 - - - . . . .'),
      ],
      layers: FULL,
    },
    {
      name: 'chorus', bars: 8, chords: [3, 4, 5, 0, 3, 4, 2, 4],
      lead: [
        bar('7 . 7 . 7 . 8 . 7 - 5 . 3 . 5 .'), bar('6 - - . 4 . 6 . 8 - 7 . 6 . 4 .'),
        bar('5 . 5 . 5 . 7 . 9 - 7 . 5 . 4 .'), bar('4 - - - 2 - - - 0 - - - . . . .'),
        bar('7 . 7 . 7 . 8 . 7 - 5 . 3 . 5 .'), bar('6 - - . 4 . 6 . 8 - 7 . 6 . 4 .'),
        bar('6 . 6 . 4 . 2 . 6 - 7 . 8 . 9 .'), bar('8 - - - - - - - 7 - 6 . 5 . 4 .'),
      ],
      layers: CHORUS,
    },
    {
      name: 'verse2', bars: 8, chords: [0, 4, 5, 3, 0, 4, 3, 4], leadShift: 7,
      lead: [
        bar('4 . 4 . 5 4 . 2 - . 0 . 2 . 4 -'), bar('4 . . . . . 7 . 6 - 5 . 4 . 5 -'),
        bar('2 . 2 . 3 2 . 0 - . 0 . 1 . 2 -'), bar('3 - - - . . 4 . 3 - 2 . 1 . 0 -'),
      ],
      layers: { ...FULL, hats: 'sixteenths' },
    },
    {
      name: 'chorus2', bars: 8, chords: [3, 4, 5, 0, 3, 4, 2, 4],
      lead: [
        bar('7 . 7 . 7 . 8 . 7 - 5 . 3 . 5 .'), bar('6 - - . 4 . 6 . 8 - 7 . 6 . 4 .'),
        bar('5 . 5 . 5 . 7 . 9 - 7 . 5 . 4 .'), bar('4 - - - 2 - - - 0 - - - . . . .'),
      ],
      layers: CHORUS,
    },
    { name: 'break', bars: 4, chords: [5, 3, 0, 4], lead: [bar('0 - - - 2 - - - 4 - - - 7 - - -')], layers: BREAK },
  ],
});

const arcane = makeTheme({
  name: 'Starlit Veil',
  bpm: 132,
  root: 47,
  scale: AEOLIAN,
  leadOctave: 1,
  lead: { waves: ['triangle', 'square'], cutoff: 3000, detune: 9, vibrato: 22, level: 0.08 },
  bass: { pattern: 'r . . r . . o . r . . r . . o .', wave: 'sawtooth', cutoff: 440, drive: 0 },
  arp: { pattern: ROLL_ARP, wave: 'triangle', octave: 5, level: 0.06 },
  stab: '. . x . . . x . . . x . . x . x',
  accent: 'shimmer',
  sections: [
    { name: 'intro', bars: 4, chords: [0, 5, 2, 6], layers: INTRO },
    {
      name: 'verse', bars: 8, chords: [0, 5, 2, 6],
      lead: [bar('7 . 4 . 2 . 4 . 7 . 9 . 8 - 7 .'), bar('9 - 8 . 7 . 5 . 4 - - . 5 . 7 .'), bar('6 . 4 . 2 . 4 . 6 . 9 . 11 - 9 .'), bar('8 - - - 7 - 6 - 8 - - - . . . .')],
      layers: { ...FULL, accent: true },
    },
    {
      name: 'chorus', bars: 8, chords: [5, 6, 0, 0, 5, 6, 2, 4],
      lead: [
        bar('12 - - . 11 . 9 . 7 - 9 . 11 - 9 .'), bar('13 - - . 12 . 11 . 8 - - . 6 . 8 .'),
        bar('14 - - - 11 - 9 . 7 . 9 . 11 . 9 .'), bar('7 - - - - - - - . . 4 . 6 . 7 .'),
        bar('12 - - . 11 . 9 . 7 - 9 . 11 - 9 .'), bar('13 - - . 12 . 11 . 8 - - . 6 . 8 .'),
        bar('11 . 11 . 9 . 6 . 9 - 11 . 13 . 11 .'), bar('8 - - - 7 - - - 6 - - - 4 - - -'),
      ],
      layers: CHORUS,
    },
    { name: 'break', bars: 4, chords: [5, 2, 6, 4], lead: [bar('4 - - - 7 - - - 9 - - - 8 - - -')], layers: BREAK },
    {
      name: 'chorus2', bars: 8, chords: [5, 6, 0, 0, 5, 6, 2, 4], leadShift: -7,
      lead: [
        bar('12 - - . 11 . 9 . 7 - 9 . 11 - 9 .'), bar('13 - - . 12 . 11 . 8 - - . 6 . 8 .'),
        bar('14 - - - 11 - 9 . 7 . 9 . 11 . 9 .'), bar('7 - - - - - - - . . 4 . 6 . 7 .'),
      ],
      layers: { ...CHORUS, hats: 'off' },
    },
  ],
});

const beast = makeTheme({
  name: 'The Wild Hunt',
  bpm: 145,
  root: 45,
  scale: AEOLIAN,
  leadOctave: 1,
  lead: { waves: ['sawtooth', 'square'], cutoff: 2800, detune: 10, vibrato: 18, level: 0.075 },
  bass: { pattern: 'r . r o . r . o r . r o . r o .', wave: 'sawtooth', cutoff: 480, drive: 0.15 },
  arp: { pattern: [0, -1, 2, 1, 0, -1, 2, 3, 0, -1, 2, 1, 3, 2, 1, -1], wave: 'square', octave: 4, level: 0.045 },
  stab: 'x . . x . . x . x . . x . . x .',
  accent: 'tom',
  sections: [
    { name: 'intro', bars: 4, chords: [0, 6, 5, 6], layers: { ...INTRO, accent: true, kick: 'four' } },
    {
      name: 'verse', bars: 8, chords: [0, 6, 5, 6],
      lead: [bar('7 . 7 9 . 7 . 4 . 6 . 7 - . 4 .'), bar('6 . 6 8 . 6 . 3 . 4 . 6 - . 8 .'), bar('5 . 5 7 . 5 . 2 . 4 . 5 - . 7 .'), bar('6 - - - 8 - - - 10 - 9 . 8 . 6 .')],
      layers: { ...FULL, accent: true },
    },
    {
      name: 'chorus', bars: 8, chords: [5, 6, 0, 0, 5, 6, 3, 4],
      lead: [
        bar('9 - 9 . 10 . 9 . 7 - 5 . 4 . 5 .'), bar('8 - 8 . 10 . 8 . 6 - 4 . 3 . 4 .'),
        bar('11 - 11 . 12 . 11 . 9 - 7 . 6 . 7 .'), bar('7 - - - . . 11 . 9 - 7 . 4 . 7 .'),
        bar('9 - 9 . 10 . 9 . 7 - 5 . 4 . 5 .'), bar('8 - 8 . 10 . 8 . 6 - 4 . 3 . 4 .'),
        bar('10 . 10 . 12 . 10 . 7 - 5 . 3 . 5 .'), bar('11 - - - 8 - - - 6 - - - 4 - - -'),
      ],
      layers: CHORUS,
    },
    { name: 'break', bars: 4, chords: [0, 5, 3, 4], layers: { ...BREAK, accent: true, kick: 'half' } },
    {
      name: 'verse2', bars: 8, chords: [0, 6, 5, 6], leadShift: 7,
      lead: [bar('7 . 7 9 . 7 . 4 . 6 . 7 - . 4 .'), bar('6 . 6 8 . 6 . 3 . 4 . 6 - . 8 .'), bar('5 . 5 7 . 5 . 2 . 4 . 5 - . 7 .'), bar('6 - - - 8 - - - 10 - 9 . 8 . 6 .')],
      layers: { ...FULL, hats: 'sixteenths', accent: true },
    },
  ],
});

const runeforge = makeTheme({
  name: 'Anvil Overdrive',
  bpm: 150,
  root: 40,
  scale: HARMONIC_MINOR,
  leadOctave: 1,
  lead: { waves: ['sawtooth', 'sawtooth'], cutoff: 3000, detune: 12, vibrato: 12, level: 0.07 },
  bass: { pattern: 'r r o r . r o r r r o r . r o .', wave: 'sawtooth', cutoff: 560, drive: 0.55 },
  arp: { pattern: [0, 0, 2, 0, 3, 0, 2, 0, 0, 0, 2, 0, 4, 3, 2, 1], wave: 'square', octave: 4, level: 0.04 },
  stab: 'x . . . x . . x . . x . x . . .',
  accent: 'anvil',
  sections: [
    { name: 'intro', bars: 4, chords: [0, 0, 5, 4], layers: { ...INTRO, kick: 'four', accent: true } },
    {
      name: 'verse', bars: 8, chords: [0, 0, 5, 4],
      lead: [bar('7 . 7 . 6 7 . 9 - . 7 . 4 . 2 .'), bar('4 . 4 . 3 4 . 7 - . 4 . 2 . 0 .'), bar('5 . 5 . 4 5 . 9 - . 7 . 5 . 4 .'), bar('6 - - . 4 . 6 . 8 - - . 11 - - .')],
      layers: { ...FULL, accent: true, hats: 'sixteenths' },
    },
    {
      name: 'chorus', bars: 8, chords: [3, 4, 0, 5, 3, 4, 5, 4],
      lead: [
        bar('10 - - . 9 . 10 . 12 - - . 10 . 9 .'), bar('11 - - . 10 . 11 . 13 - - . 11 . 8 .'),
        bar('14 - - . 13 . 14 . 11 - - . 9 . 7 .'), bar('12 - - - 11 - - - 9 - 7 . 5 . 4 .'),
        bar('10 - - . 9 . 10 . 12 - - . 10 . 9 .'), bar('11 - - . 10 . 11 . 13 - - . 11 . 8 .'),
        bar('12 - - - 11 - - - 9 - 7 . 5 . 4 .'), bar('13 - - - 11 - - - 8 - - - 6 - - -'),
      ],
      layers: CHORUS,
    },
    { name: 'break', bars: 4, chords: [5, 3, 4, 4], lead: [bar('7 - - - 6 - - - 4 - - - 6 - - -')], layers: { ...BREAK, accent: true } },
    {
      name: 'chorus2', bars: 8, chords: [3, 4, 0, 5, 3, 4, 5, 4], leadShift: -7,
      lead: [
        bar('10 - - . 9 . 10 . 12 - - . 10 . 9 .'), bar('11 - - . 10 . 11 . 13 - - . 11 . 8 .'),
        bar('14 - - . 13 . 14 . 11 - - . 9 . 7 .'), bar('12 - - - 11 - - - 9 - 7 . 5 . 4 .'),
      ],
      layers: CHORUS,
    },
  ],
});

const astral = makeTheme({
  name: 'Beyond the Firmament',
  bpm: 138,
  root: 41,
  scale: LYDIAN,
  leadOctave: 1,
  lead: { waves: ['sawtooth', 'triangle'], cutoff: 3600, detune: 8, vibrato: 20, level: 0.075 },
  bass: { pattern: 'r . . o . . r . r . . o . . f .', wave: 'sawtooth', cutoff: 420, drive: 0 },
  arp: { pattern: ROLL_ARP, wave: 'triangle', octave: 5, level: 0.06 },
  stab: 'x . . x . . x . . . x . . x . .',
  accent: 'shimmer',
  sections: [
    { name: 'intro', bars: 4, chords: [0, 1, 5, 4], layers: INTRO },
    {
      name: 'verse', bars: 8, chords: [0, 1, 5, 4],
      lead: [bar('9 - - . 7 . 4 . 9 - - . 11 . 10 .'), bar('8 - - . 10 . 12 . 10 - - . 8 . 5 .'), bar('9 - - . 7 . 5 . 12 - - . 11 . 9 .'), bar('8 - - - 11 - - - 13 - - - 11 - - -')],
      layers: { ...FULL, accent: true },
    },
    {
      name: 'chorus', bars: 8, chords: [5, 4, 0, 1, 5, 4, 2, 1],
      lead: [
        bar('12 - - . 11 . 12 . 14 - - . 12 . 11 .'), bar('13 - - . 11 . 13 . 15 - - . 13 . 11 .'),
        bar('14 - - - 13 - 11 - 9 - - - 11 - 13 -'), bar('15 - - - - - - - 12 - 10 . 8 . 10 .'),
        bar('12 - - . 11 . 12 . 14 - - . 12 . 11 .'), bar('13 - - . 11 . 13 . 15 - - . 13 . 11 .'),
        bar('13 . 13 . 11 . 9 . 13 - 14 . 15 . 16 .'), bar('15 - - - - - - - 12 - - - 10 - - -'),
      ],
      layers: CHORUS,
    },
    { name: 'break', bars: 4, chords: [5, 4, 0, 1], lead: [bar('7 - - - 9 - - - 11 - - - 10 - - -')], layers: BREAK },
    {
      name: 'verse2', bars: 8, chords: [0, 1, 5, 4], leadShift: 7,
      lead: [bar('9 - - . 7 . 4 . 9 - - . 11 . 10 .'), bar('8 - - . 10 . 12 . 10 - - . 8 . 5 .'), bar('9 - - . 7 . 5 . 12 - - . 11 . 9 .'), bar('8 - - - 11 - - - 13 - - - 11 - - -')],
      layers: { ...FULL, hats: 'sixteenths', accent: true },
    },
  ],
});

export const MUSIC_THEMES = {
  menu,
  ages: [hearth, arcane, beast, runeforge, astral],
};
