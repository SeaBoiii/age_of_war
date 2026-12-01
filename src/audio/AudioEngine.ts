import type { MatchSim } from '../game/sim/MatchSim';
import type { SimEvent } from '../game/sim/simTypes';
import type { Settings, SoundtrackId } from '../state/types';
import { MUSIC_THEMES, type MusicTheme } from './musicThemes';
import { SFX_RECIPES, type SfxName, type SfxRecipe } from './sfxRecipes';

/**
 * Procedural audio. Every sound effect is synthesised once into an AudioBuffer
 * (OfflineAudioContext) and the default "Echoes" score is sequenced live from
 * per-age arrangements. The optional licensed track ("Glorious Morning" by
 * Waterflame) is only downloaded when the player selects it.
 *
 * Browser autoplay rules are respected: the AudioContext is only created/resumed
 * after a user gesture (`unlock`).
 */

interface SoundLimit {
  max: number;
  minIntervalMs: number;
}

const LIMITS: Partial<Record<SfxName, SoundLimit>> = {
  sword: { max: 4, minIntervalMs: 45 },
  crush: { max: 3, minIntervalMs: 80 },
  claw: { max: 3, minIntervalMs: 60 },
  shield: { max: 3, minIntervalMs: 70 },
  bow: { max: 3, minIntervalMs: 60 },
  arrow_hit: { max: 3, minIntervalMs: 50 },
  magic_cast: { max: 3, minIntervalMs: 70 },
  magic_hit: { max: 3, minIntervalMs: 60 },
  gun: { max: 3, minIntervalMs: 60 },
  explosion: { max: 3, minIntervalMs: 90 },
  coin: { max: 2, minIntervalMs: 90 },
  death: { max: 3, minIntervalMs: 80 },
  stone: { max: 2, minIntervalMs: 220 },
  step: { max: 2, minIntervalMs: 160 },
};

type UiSound = 'click' | 'hover' | 'deny' | 'queue' | 'doctrine' | 'battle_start' | 'open' | 'close';

export class AudioEngine {
  public static readonly instance = new AudioEngine();

  private ctx: AudioContext | null = null;

  private master: GainNode | null = null;

  private musicBus: GainNode | null = null;

  private sfxBus: GainNode | null = null;

  private reverb: ConvolverNode | null = null;

  private reverbSend: GainNode | null = null;

  private readonly buffers = new Map<SfxName, AudioBuffer[]>();

  private readonly playing = new Map<SfxName, number>();

  private readonly lastPlayed = new Map<SfxName, number>();

  private settings: Settings | null = null;

  private rendering = false;

  // Music sequencer state.
  private theme: MusicTheme | null = null;

  private themeKey: string | number | null = null;

  private musicGain: GainNode | null = null;

  private nextNoteTime = 0;

  private step = 0;

  private schedulerId: number | null = null;

  private intensity = 0;

  /** World x at the centre of the camera: sounds pan and fade relative to it. */
  private listenerX = 960;

  private intensityTarget = 0;

  private seed = 1;

  // Licensed-track playback (only used when the soundtrack setting is 'waterflame').
  private soundtrack: SoundtrackId = 'echoes';

  private trackBuffer: AudioBuffer | null = null;

  private trackLoading = false;

  private trackSource: AudioBufferSourceNode | null = null;

  private trackGain: GainNode | null = null;

  private constructor() {}

  /** Must be called from a user gesture (click / key press). Safe to call repeatedly. */
  public unlock(): void {
    if (typeof window === 'undefined') {
      return;
    }
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) {
        return;
      }
      this.ctx = new Ctor();
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 12;
      compressor.ratio.value = 4;
      this.master = this.ctx.createGain();
      this.musicBus = this.ctx.createGain();
      this.sfxBus = this.ctx.createGain();
      this.reverb = this.ctx.createConvolver();
      this.reverb.buffer = this.makeImpulse(2.4, 2.6);
      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.value = 0.22;
      this.musicBus.connect(this.master);
      this.sfxBus.connect(this.master);
      this.reverbSend.connect(this.reverb);
      this.reverb.connect(this.master);
      this.master.connect(compressor);
      compressor.connect(this.ctx.destination);
      if (this.settings) {
        this.applySettings(this.settings);
      }
      void this.renderSfx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (this.theme && this.schedulerId === null && this.soundtrack === 'echoes') {
      this.startScheduler();
    }
    if (this.themeKey !== null && this.soundtrack === 'waterflame') {
      this.startTrack();
    }
  }

  public applySettings(settings: Settings): void {
    this.settings = settings;
    const soundtrackChanged = settings.soundtrack !== this.soundtrack;
    this.soundtrack = settings.soundtrack;
    if (!this.ctx || !this.master || !this.musicBus || !this.sfxBus) {
      return;
    }
    if (soundtrackChanged) {
      this.switchSoundtrack();
    }
    const now = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(settings.masterMuted ? 0 : 0.9, now, 0.05);
    this.musicBus.gain.setTargetAtTime(settings.musicVolume * 0.5, now, 0.1);
    this.sfxBus.gain.setTargetAtTime(settings.sfxVolume * 0.85, now, 0.05);
  }

  private makeImpulse(seconds: number, decay: number): AudioBuffer {
    const ctx = this.ctx!;
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let channel = 0; channel < 2; channel += 1) {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < length; i += 1) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
      }
    }
    return buffer;
  }

  private async renderSfx(): Promise<void> {
    if (this.rendering || !this.ctx) {
      return;
    }
    this.rendering = true;
    const sampleRate = Math.min(44100, this.ctx.sampleRate);
    for (const [name, recipe] of Object.entries(SFX_RECIPES) as Array<[SfxName, (typeof SFX_RECIPES)[SfxName]]>) {
      const variants: AudioBuffer[] = [];
      for (let variant = 0; variant < recipe.variants; variant += 1) {
        const length = Math.ceil(recipe.duration * sampleRate);
        const offline = new OfflineAudioContext(1, length, sampleRate);
        recipe.build(offline, variant);
        try {
          variants.push(await offline.startRendering());
        } catch {
          // Some browsers throttle offline contexts; skip the variant rather than failing.
        }
      }
      if (variants.length > 0) {
        this.buffers.set(name, variants);
      }
    }
    this.rendering = false;
  }

  public play(name: SfxName, options: { volume?: number; pitch?: number; pan?: number; reverb?: number } = {}): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus || ctx.state !== 'running') {
      return;
    }
    const variants = this.buffers.get(name);
    if (!variants || variants.length === 0) {
      return;
    }
    const limit = LIMITS[name];
    const nowMs = performance.now();
    if (limit) {
      if ((this.playing.get(name) ?? 0) >= limit.max) {
        return;
      }
      if (nowMs - (this.lastPlayed.get(name) ?? -1e9) < limit.minIntervalMs) {
        return;
      }
    }
    this.lastPlayed.set(name, nowMs);
    const source = ctx.createBufferSource();
    source.buffer = variants[Math.floor(Math.random() * variants.length)]!;
    const recipe: SfxRecipe = SFX_RECIPES[name];
    const pitchVar = recipe.pitchVariation ?? 0.06;
    source.playbackRate.value = (options.pitch ?? 1) * (1 + (Math.random() * 2 - 1) * pitchVar);
    const gain = ctx.createGain();
    const offscreen = options.pan === undefined ? 0 : Math.max(0, Math.abs(options.pan) - 1);
    gain.gain.value = (options.volume ?? 1) * recipe.gain * Math.max(0.22, 1 - offscreen * 0.5);
    let node: AudioNode = gain;
    if (options.pan !== undefined && ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.9, Math.min(0.9, options.pan * 0.8));
      gain.connect(panner);
      node = panner;
    }
    source.connect(gain);
    node.connect(this.sfxBus);
    const send = options.reverb ?? recipe.reverb ?? 0.15;
    if (send > 0 && this.reverbSend) {
      const sendGain = ctx.createGain();
      sendGain.gain.value = send;
      node.connect(sendGain);
      sendGain.connect(this.reverbSend);
    }
    this.playing.set(name, (this.playing.get(name) ?? 0) + 1);
    source.onended = () => {
      this.playing.set(name, Math.max(0, (this.playing.get(name) ?? 1) - 1));
      source.disconnect();
      gain.disconnect();
    };
    source.start();
  }

  public setListenerX(x: number): void {
    this.listenerX = x;
  }

  public ui(sound: UiSound): void {
    const map: Record<UiSound, SfxName> = {
      click: 'ui_click', hover: 'ui_hover', deny: 'ui_deny', queue: 'ui_queue', doctrine: 'chime',
      battle_start: 'horn', open: 'ui_open', close: 'ui_close',
    };
    this.play(map[sound], { volume: sound === 'hover' ? 0.4 : 0.8, reverb: 0.05 });
  }

  public playStinger(kind: 'victory' | 'defeat'): void {
    this.play(kind === 'victory' ? 'fanfare' : 'dirge', { volume: 1, reverb: 0.35 });
    this.intensityTarget = 0;
  }

  public onSimEvent(event: SimEvent, sim: MatchSim, ambient: boolean): void {
    if (!this.ctx) {
      return;
    }
    const vol = ambient ? 0.22 : 1;
    // Raw offset from the camera in half-screens: beyond +-1 the source is off-screen and fades with distance.
    const pan = (x: number) => (x - this.listenerX) / 960;
    switch (event.type) {
      case 'unit_strike': {
        const unit = sim.units.find((u) => u.uid === event.uid);
        if (!unit) {
          return;
        }
        const p = pan(event.targetX);
        const style = unit.def.projectile?.style;
        if (style) {
          const map: Partial<Record<string, SfxName>> = {
            arrow: 'bow', orb: 'magic_cast', hex: 'magic_cast', firebolt: 'fire', bullet: 'gun', bomb: 'throw', meteor: 'magic_cast', spark: 'gun',
          };
          this.play(map[style] ?? 'bow', { volume: vol * 0.7, pan: p, pitch: style === 'spark' ? 1.5 : 1 });
          return;
        }
        if (!event.hit) {
          return;
        }
        const cls = unit.def.unitClass;
        const name: SfxName = unit.def.tags.includes('large') ? 'crush' : cls === 'cavalry' ? 'claw' : 'sword';
        this.play(name, { volume: vol * 0.75, pan: p });
        return;
      }
      case 'unit_hit':
        if (event.absorbed > 0 && event.amount <= 0) {
          this.play('shield', { volume: vol * 0.55, pan: pan(event.x) });
        }
        return;
      case 'unit_died':
        this.play('death', { volume: vol * 0.45, pan: pan(event.x), pitch: event.spectral ? 1.4 : 1 });
        return;
      case 'projectile_impact': {
        const p = pan(event.x);
        if (event.style === 'bomb' || event.style === 'cannonball' || event.style === 'meteor' || event.style === 'firebolt') {
          this.play('explosion', { volume: vol * (event.style === 'meteor' ? 1 : 0.7), pan: p, pitch: event.style === 'firebolt' ? 1.3 : 1 });
        } else if (event.style === 'orb' || event.style === 'hex' || event.style === 'beam') {
          this.play('magic_hit', { volume: vol * 0.55, pan: p });
        } else if (event.style === 'harpoon') {
          this.play('thunder', { volume: vol * 0.6, pan: p });
        } else if (event.hitUnit) {
          this.play('arrow_hit', { volume: vol * 0.45, pan: p });
        }
        return;
      }
      case 'turret_fired': {
        const style = sim.config.turrets[event.turretId]?.projectile.style;
        const byStyle: Partial<Record<string, SfxName>> = {
          bolt: 'ballista', harpoon: 'harpoon_launch', cannonball: 'cannon', bomb: 'cannon', meteor: 'cannon', beam: 'prism',
          arrow: 'bow', orb: 'magic_cast', firebolt: 'magic_cast', spark: 'thunder',
        };
        const rapid = style === 'arrow' || style === 'orb' || style === 'spark';
        this.play(byStyle[style ?? 'bolt'] ?? 'ballista', { volume: vol * (rapid ? 0.4 : 0.7), pan: pan(event.muzzleX), pitch: rapid ? 1.15 : 1 });
        return;
      }
      case 'base_damaged':
        if (Math.random() < 0.25) {
          this.play('stone', { volume: vol * 0.5, pan: event.side === 'player' ? -0.7 : 0.7 });
        }
        return;
      case 'base_destroyed':
        this.play('explosion', { volume: vol, pitch: 0.6, reverb: 0.5 });
        this.play('collapse', { volume: vol, reverb: 0.4 });
        return;
      case 'age_advanced':
        this.play(event.side === 'player' && !ambient ? 'ascend' : 'horn', { volume: event.side === 'player' ? vol : vol * 0.5, reverb: 0.4 });
        if (event.side === 'player' && !ambient) {
          this.playMusic(event.ageIndex);
        }
        return;
      case 'turret_upgraded':
      case 'turret_built':
      case 'turret_slot_unlocked':
        this.play('clank', { volume: vol * 0.8, pan: event.side === 'player' ? -0.7 : 0.7 });
        return;
      case 'turret_sold':
        this.play('stone', { volume: vol * 0.6, pan: event.side === 'player' ? -0.7 : 0.7 });
        return;
      case 'ability_cast': {
        const map: Record<string, SfxName> = { rally: 'horn', aegis: 'chime', ancestral_echo: 'echo_swell' };
        if (map[event.ability]) {
          this.play(map[event.ability]!, { volume: vol, pan: pan(event.x), reverb: 0.4 });
        }
        return;
      }
      case 'chrono_telegraph':
        this.play('whine', { volume: vol * 0.8, pan: pan(event.x) });
        return;
      case 'chrono_impact':
        this.play('explosion', { volume: vol, pan: pan(event.x), pitch: 0.75 });
        this.play('shatter', { volume: vol * 0.8, pan: pan(event.x) });
        return;
      case 'relic_captured':
        this.play('chime', { volume: vol * 0.9, reverb: 0.5, pitch: event.side === 'player' ? 1.12 : 0.84 });
        return;
      case 'last_stand':
        this.play('horn', { volume: vol, pitch: 0.8 });
        return;
      case 'gold_gain':
        if (event.side === 'player' && !ambient) {
          this.play('coin', { volume: 0.35, pan: pan(event.x) });
        }
        return;
      case 'unit_spawned':
        if (event.side === 'player' && event.reason === 'queue' && !ambient) {
          this.play('step', { volume: 0.4, pan: -0.6 });
        }
        return;
      case 'unit_blink':
        this.play('magic_cast', { volume: vol * 0.7, pan: pan(event.toX), pitch: 0.7 });
        return;
      default:
        return;
    }
  }

  /** Combat intensity 0..1 drives the percussion layer of the music. */
  public setIntensity(value: number): void {
    this.intensityTarget = Math.max(0, Math.min(1, value));
  }

  public playMusic(key: 'menu' | number): void {
    if (this.themeKey === key) {
      return;
    }
    this.themeKey = key;
    const theme = key === 'menu' ? MUSIC_THEMES.menu : MUSIC_THEMES.ages[Math.max(0, Math.min(4, key))]!;
    this.seed = Math.floor(Math.random() * 1000);
    // Crossfade: fade the old voice gain and start a fresh one.
    if (this.ctx && this.musicGain && this.musicBus) {
      const old = this.musicGain;
      old.gain.setTargetAtTime(0, this.ctx.currentTime, 0.6);
      window.setTimeout(() => old.disconnect(), 3000);
    }
    this.musicGain = null;
    this.theme = theme;
    this.step = 0;
    if (!this.ctx) {
      return;
    }
    if (this.soundtrack === 'waterflame') {
      // One licensed track loops through the menu and every age.
      this.startTrack();
      return;
    }
    this.nextNoteTime = this.ctx.currentTime + 0.15;
    this.startScheduler();
  }

  private switchSoundtrack(): void {
    if (!this.ctx) {
      return;
    }
    if (this.soundtrack === 'waterflame') {
      this.stopSequencer();
      if (this.themeKey !== null) {
        this.startTrack();
      }
      return;
    }
    this.stopTrack();
    if (this.theme) {
      this.step = 0;
      this.nextNoteTime = this.ctx.currentTime + 0.3;
      this.startScheduler();
    }
  }

  private stopSequencer(): void {
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    if (this.ctx && this.musicGain) {
      const old = this.musicGain;
      old.gain.setTargetAtTime(0, this.ctx.currentTime, 0.4);
      window.setTimeout(() => old.disconnect(), 2500);
    }
    this.musicGain = null;
  }

  private startTrack(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus || this.trackSource) {
      return;
    }
    if (!this.trackBuffer) {
      if (this.trackLoading) {
        return;
      }
      this.trackLoading = true;
      const url = `${import.meta.env.BASE_URL}assets/music/glorious-morning-waterflame.mp3`;
      fetch(url)
        .then((response) => {
          if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
          }
          return response.arrayBuffer();
        })
        .then((data) => ctx.decodeAudioData(data))
        .then((buffer) => {
          this.trackBuffer = buffer;
          this.trackLoading = false;
          if (this.soundtrack === 'waterflame' && this.themeKey !== null) {
            this.startTrack();
          }
        })
        .catch((error: unknown) => {
          this.trackLoading = false;
          console.warn('[audio] licensed track unavailable, using the Echoes score instead', error);
          this.soundtrack = 'echoes';
          this.switchSoundtrack();
        });
      return;
    }
    const source = ctx.createBufferSource();
    source.buffer = this.trackBuffer;
    source.loop = true;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(0.85, ctx.currentTime, 0.6);
    source.connect(gain).connect(this.musicBus);
    source.start();
    this.trackSource = source;
    this.trackGain = gain;
  }

  private stopTrack(): void {
    if (!this.ctx || !this.trackSource || !this.trackGain) {
      return;
    }
    const source = this.trackSource;
    const gain = this.trackGain;
    gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.35);
    window.setTimeout(() => {
      source.stop();
      gain.disconnect();
    }, 1800);
    this.trackSource = null;
    this.trackGain = null;
  }

  private startScheduler(): void {
    if (!this.ctx || !this.musicBus || !this.theme || this.soundtrack !== 'echoes') {
      return;
    }
    if (!this.musicGain) {
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0;
      this.musicGain.gain.setTargetAtTime(1, this.ctx.currentTime, 1.2);
      this.musicGain.connect(this.musicBus);
      const send = this.ctx.createGain();
      send.gain.value = 0.35;
      this.musicGain.connect(send);
      if (this.reverbSend) {
        send.connect(this.reverbSend);
      }
      this.nextNoteTime = Math.max(this.nextNoteTime, this.ctx.currentTime + 0.1);
    }
    if (this.schedulerId !== null) {
      return;
    }
    this.schedulerId = window.setInterval(() => this.schedule(), 40);
  }

  private schedule(): void {
    const ctx = this.ctx;
    const theme = this.theme;
    if (!ctx || !theme || !this.musicGain || ctx.state !== 'running') {
      return;
    }
    this.intensity += (this.intensityTarget - this.intensity) * 0.05;
    const secondsPerStep = 60 / theme.bpm / 4;
    while (this.nextNoteTime < ctx.currentTime + 0.18) {
      theme.play(ctx, this.musicGain, this.step, this.nextNoteTime, secondsPerStep, this.intensity, this.seed);
      this.nextNoteTime += secondsPerStep;
      this.step += 1;
    }
  }
}
