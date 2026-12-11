import { assetManager, AudioClip, AudioSource, Node } from 'cc';
import { ForestAudio } from './forest-audio';
import { SOUND_CUES } from '../platform/audio';
import type { AudioOutput, SoundCue } from '../platform/audio';

const AUDIO_ASSETS: {
  readonly bundle: string;
  readonly music: string | null;
  readonly effects: Readonly<Record<SoundCue, string | null>>;
} = {
  bundle: 'window-audio',
  music: null,
  effects: { slide: null, success: null, failure: null, button: null, floor: null, jump: null, break: null },
};

export interface SceneAudio {
  readonly output: AudioOutput;
  prepare(): void;
  dispose(): void;
}

export function createSceneAudio(root: Node): SceneAudio {
  const { bundle, music, effects } = AUDIO_ASSETS;
  if (!music && !SOUND_CUES.some(cue => effects[cue])) {
    const output = new ForestAudio();
    return { output, prepare: () => output.prepare(), dispose: () => output.dispose() };
  }

  const musicNode = new Node('Music');
  const effectsNode = new Node('Sound effects');
  root.addChild(musicNode);
  root.addChild(effectsNode);
  const musicSource = musicNode.addComponent(AudioSource);
  const effectSource = effectsNode.addComponent(AudioSource);
  musicSource.playOnAwake = effectSource.playOnAwake = false;
  musicSource.loop = true;
  const clips = new Map<SoundCue, AudioClip>();
  let disposed = false;
  return {
    prepare(): void {
      assetManager.loadBundle(bundle, (error, loaded) => {
        if (error || !loaded || disposed) return;
        if (music) loaded.load(music, AudioClip, (clipError, clip) => {
          if (!clipError && clip && !disposed) musicSource.clip = clip;
        });
        for (const cue of SOUND_CUES) {
          const key = effects[cue];
          if (key) loaded.load(key, AudioClip, (clipError, clip) => {
            if (!clipError && clip && !disposed) clips.set(cue, clip);
          });
        }
      });
    },
    output: {
      startMusic(): boolean {
        if (!musicSource.clip) return false;
        if (!musicSource.playing) musicSource.play();
        return true;
      },
      pauseMusic: () => musicSource.pause(),
      setMusicVolume: volume => { musicSource.volume = volume; },
      setEffectsVolume: volume => { effectSource.volume = volume; },
      effect(cue): void {
        const clip = clips.get(cue);
        if (!clip) return;
        effectSource.stop();
        effectSource.clip = clip;
        effectSource.play();
      },
      stopEffects: () => effectSource.stop(),
      releaseSession: () => {
        musicSource.stop();
        effectSource.stop();
      },
    },
    dispose(): void {
      disposed = true;
      musicSource.stop();
      effectSource.stop();
      musicNode.destroy();
      effectsNode.destroy();
    },
  };
}
