import type { AudioOutput, SoundCue } from '../platform/audio';
import { FOREST_BARS, FOREST_LOOP_SECONDS, FOREST_RATE, renderForestBar, renderForestEffect } from '../platform/forest-score';

interface AudioBufferPort { getChannelData(channel: number): Float32Array }
interface AudioNodePort { connect(node: AudioNodePort): unknown; disconnect(): void }
interface GainPort extends AudioNodePort { gain: { value: number } }
interface SourcePort extends AudioNodePort {
  buffer: AudioBufferPort | null;
  loop: boolean;
  onended: (() => void) | null;
  start(time: number, offset?: number): void;
  stop(): void;
}
interface ContextPort {
  readonly destination: AudioNodePort;
  readonly currentTime: number;
  readonly state?: string;
  createBuffer(channels: number, frames: number, sampleRate: number): AudioBufferPort;
  createBufferSource(): SourcePort;
  createGain(): GainPort;
  resume?(): Promise<void> | void;
  close?(): Promise<void> | void;
}

interface MiniGameAudioHost { createWebAudioContext?(): ContextPort }
declare const wx: MiniGameAudioHost | undefined;
type ContextConstructor = new () => ContextPort;
const hosts = globalThis as unknown as {
  AudioContext?: ContextConstructor;
  webkitAudioContext?: ContextConstructor;
  wx?: MiniGameAudioHost;
};

function createContext(): ContextPort | undefined {
  const miniGame = typeof wx === 'undefined' ? hosts.wx : wx;
  const createMiniGame = miniGame?.createWebAudioContext;
  if (createMiniGame) return createMiniGame.call(miniGame);
  const Constructor = hosts.AudioContext ?? hosts.webkitAudioContext;
  return Constructor ? new Constructor() : undefined;
}

export class ForestAudio implements AudioOutput {
  private context?: ContextPort;
  private musicBus?: GainPort;
  private effectsBus?: GainPort;
  private musicSource?: SourcePort;
  private currentEffect?: SourcePort;
  private track?: AudioBufferPort;
  private score?: Float32Array;
  private readonly effects = new Map<SoundCue, AudioBufferPort>();
  private musicVolume = 0;
  private effectsVolume = 0;
  private wanted = false;
  private startedAt = 0;
  private offset = 0;
  private building = false;
  private renderTimer?: ReturnType<typeof setTimeout>;
  private resuming = false;
  private unsupported = false;
  private disposed = false;

  public prepare(): void {
    if (this.building || this.score || this.track || this.disposed || this.unsupported) return;
    this.building = true;
    const samples = new Float32Array(FOREST_RATE * FOREST_LOOP_SECONDS);
    let bar = 0;
    const prepareBar = (): void => {
      this.renderTimer = undefined;
      if (this.disposed || this.unsupported) {
        this.building = false;
        return;
      }
      renderForestBar(samples, bar++);
      if (bar < FOREST_BARS) {
        this.renderTimer = setTimeout(prepareBar, 0);
      } else {
        this.score = samples;
        this.building = false;
        this.playPrepared();
      }
    };
    this.renderTimer = setTimeout(prepareBar, 0);
  }

  public unlock(): void {
    if (this.disposed || this.unsupported) return;
    try {
      if (!this.context) {
        const context = createContext();
        if (!context?.createBuffer || !context.createBufferSource || !context.createGain) {
          this.unsupported = true;
          return;
        }
        this.context = context;
        this.musicBus = context.createGain();
        this.effectsBus = context.createGain();
        this.musicBus.connect(context.destination);
        this.effectsBus.connect(context.destination);
        this.setMusicVolume(this.musicVolume);
        this.setEffectsVolume(this.effectsVolume);
      }
      if (this.context.state !== 'running' && this.context.resume && !this.resuming) {
        const context = this.context;
        const resume = context.resume?.();
        this.resuming = true;
        const done = (): void => { if (this.context === context) this.resuming = false; };
        void Promise.resolve(resume).then(done, done);
      }
    } catch {
      this.unsupported = true;
    }
  }

  public startMusic(): boolean {
    if (this.disposed || this.unsupported || !this.context) return false;
    this.wanted = true;
    this.unlock();
    this.prepare();
    this.playPrepared();
    return true;
  }

  private playPrepared(): void {
    if (!this.wanted || this.musicSource || !this.context || !this.musicBus) return;
    try {
      if (!this.track) {
        if (!this.score) return;
        this.track = this.makeBuffer(this.context, this.score);
        this.score = undefined;
      }
      const source = this.context.createBufferSource();
      source.buffer = this.track;
      source.loop = true;
      source.connect(this.musicBus);
      source.start(0, this.offset);
      this.startedAt = this.context.currentTime;
      this.musicSource = source;
    } catch {
      this.wanted = false;
      this.unsupported = true;
    }
  }

  private makeBuffer(context: ContextPort, samples: Float32Array): AudioBufferPort {
    const buffer = context.createBuffer(1, samples.length, FOREST_RATE);
    buffer.getChannelData(0).set(samples);
    return buffer;
  }

  public pauseMusic(): void {
    this.wanted = false;
    if (this.musicSource && this.context) {
      this.offset = (this.offset + Math.max(0, this.context.currentTime - this.startedAt)) % FOREST_LOOP_SECONDS;
      this.stop(this.musicSource);
      this.musicSource = undefined;
    }
  }

  public setMusicVolume(value: number): void {
    this.musicVolume = value;
    if (this.musicBus) this.musicBus.gain.value = value;
  }

  public setEffectsVolume(value: number): void {
    this.effectsVolume = value;
    if (this.effectsBus) this.effectsBus.gain.value = value;
  }

  public effect(cue: SoundCue): void {
    if (!this.context || !this.effectsBus || this.unsupported) return;
    try {
      let buffer = this.effects.get(cue);
      if (!buffer) {
        buffer = this.makeBuffer(this.context, renderForestEffect(cue));
        this.effects.set(cue, buffer);
      }
      this.stopEffects();
      const source = this.context.createBufferSource();
      source.buffer = buffer;
      source.connect(this.effectsBus);
      source.onended = () => {
        source.disconnect();
        if (this.currentEffect === source) this.currentEffect = undefined;
      };
      this.currentEffect = source;
      source.start(0);
    } catch {
      this.stopEffects();
    }
  }

  public stopEffects(): void {
    if (!this.currentEffect) return;
    this.stop(this.currentEffect);
    this.currentEffect = undefined;
  }

  private stop(source: SourcePort): void {
    source.onended = null;
    try { source.stop(); } catch { /* A stopped buffer source cannot be reused. */ }
    source.disconnect();
  }

  public releaseSession(): void {
    this.pauseMusic();
    this.stopEffects();
    if (this.renderTimer !== undefined) clearTimeout(this.renderTimer);
    this.renderTimer = undefined;
    this.building = this.resuming = false;
    const context = this.context;
    this.context = undefined;
    this.musicBus?.disconnect();
    this.effectsBus?.disconnect();
    this.musicBus = this.effectsBus = undefined;
    if (context?.close) {
      try { void Promise.resolve(context.close()).catch(() => {}); }
      catch { /* A host may already have released the context. */ }
    }
    this.effects.clear();
    this.score = undefined;
    this.track = undefined;
    this.offset = 0;
  }

  public dispose(): void {
    this.disposed = true;
    this.releaseSession();
  }
}
