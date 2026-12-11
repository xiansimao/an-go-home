import { isRecord, readStored, writeStored } from '../core/storage';
import type { StoragePort } from '../core/storage';

export const AUDIO_STORAGE_KEY = 'window-order.audio';
export const AUDIO_DEFAULTS = { music: 0.24, effects: 0.42, muted: false, musicEnabled: true, effectsEnabled: true } as const;
export const VOLUME_STEP = 0.1;

export type AudioChannel = 'music' | 'effects';
export const SOUND_CUES = ['slide', 'success', 'failure', 'button', 'floor', 'jump', 'break'] as const;
export type SoundCue = typeof SOUND_CUES[number];

export interface AudioPreferences {
  readonly music: number;
  readonly effects: number;
  readonly muted: boolean;
  readonly musicEnabled: boolean;
  readonly effectsEnabled: boolean;
}

export interface AudioOutput {
  unlock?(): void;
  startMusic(): boolean;
  pauseMusic(): void;
  setMusicVolume(volume: number): void;
  setEffectsVolume(volume: number): void;
  effect(cue: SoundCue): void;
  stopEffects(): void;
  releaseSession?(): void;
}

function volume(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.round(Math.min(1, Math.max(0, value)) * 100) / 100;
}

export class GameAudio {
  private preferences: AudioPreferences;
  private foreground = true;
  private interacted = false;
  private hasStartedMusic = false;
  private musicActive = false;

  public constructor(private readonly storage: StoragePort, private readonly output: AudioOutput) {
    this.preferences = this.readPreferences();
    this.mix();
  }

  private readPreferences(): AudioPreferences {
    const value = readStored(this.storage, AUDIO_STORAGE_KEY);
    const saved = isRecord(value) ? value : {};
    return {
      music: volume(saved.music, AUDIO_DEFAULTS.music),
      effects: volume(saved.effects, AUDIO_DEFAULTS.effects),
      muted: saved.muted === true,
      musicEnabled: typeof saved.musicEnabled === 'boolean' ? saved.musicEnabled : AUDIO_DEFAULTS.musicEnabled,
      effectsEnabled: typeof saved.effectsEnabled === 'boolean' ? saved.effectsEnabled : AUDIO_DEFAULTS.effectsEnabled,
    };
  }

  public syncStorage(): void {
    this.apply(this.readPreferences());
  }

  public get settings(): AudioPreferences { return this.preferences; }

  public interact(): void {
    if (!this.foreground) return;
    this.interacted = true;
    if (!this.preferences.muted &&
        ((this.preferences.musicEnabled && this.preferences.music > 0) ||
          (this.preferences.effectsEnabled && this.preferences.effects > 0))) this.output.unlock?.();
    this.syncMusic(true);
  }

  public setMuted(muted: boolean): void {
    if (this.preferences.muted === muted) return;
    this.update({ ...this.preferences, muted });
  }

  public setMusicEnabled(musicEnabled: boolean): void {
    if (this.preferences.musicEnabled !== musicEnabled) this.update({ ...this.preferences, musicEnabled });
  }

  public setEffectsEnabled(effectsEnabled: boolean): void {
    if (this.preferences.effectsEnabled !== effectsEnabled) this.update({ ...this.preferences, effectsEnabled });
  }

  public setVolume(channel: AudioChannel, value: number): void {
    const normalized = volume(value, this.preferences[channel]);
    if (normalized === this.preferences[channel]) return;
    this.update({ ...this.preferences, [channel]: normalized });
  }

  public setForeground(foreground: boolean): void {
    if (this.foreground === foreground) return;
    this.foreground = foreground;
    if (!foreground) this.output.stopEffects();
    this.syncMusic(foreground && this.hasStartedMusic);
  }

  public play(cue: SoundCue): void {
    if (this.interacted && this.foreground && !this.preferences.muted &&
        this.preferences.effectsEnabled && this.preferences.effects > 0) {
      this.output.effect(cue);
    }
  }

  public stopEffects(): void { this.output.stopEffects(); }

  public stopMusic(): void {
    this.hasStartedMusic = false;
    if (this.musicActive) this.output.pauseMusic();
    this.musicActive = false;
  }

  public endSession(): void {
    this.interacted = false;
    this.stopMusic();
    this.stopEffects();
    this.output.releaseSession?.();
  }

  private update(preferences: AudioPreferences): void {
    this.apply(preferences);
    writeStored(this.storage, AUDIO_STORAGE_KEY, preferences);
  }

  private apply(preferences: AudioPreferences): void {
    this.preferences = preferences;
    this.mix();
    if (preferences.muted || !preferences.effectsEnabled || preferences.effects === 0) this.stopEffects();
    this.syncMusic();
  }

  private mix(): void {
    const { music, effects, muted } = this.preferences;
    this.output.setMusicVolume(muted ? 0 : music);
    this.output.setEffectsVolume(muted ? 0 : effects);
  }

  private syncMusic(start = false): void {
    const allowed = this.foreground && this.interacted && !this.preferences.muted &&
      this.preferences.musicEnabled && this.preferences.music > 0;
    if (!allowed && this.musicActive) {
      this.output.pauseMusic();
      this.musicActive = false;
    } else if (allowed && !this.musicActive && start) {
      this.musicActive = this.output.startMusic();
      this.hasStartedMusic ||= this.musicActive;
    }
  }
}
