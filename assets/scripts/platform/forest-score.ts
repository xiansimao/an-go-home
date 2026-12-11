import type { SoundCue } from './audio';

export const FOREST_RATE = 22050;
const BEAT = 0.75;
const BEATS_PER_BAR = 4;
const BAR = BEAT * BEATS_PER_BAR;

const CHORDS = [
  [48, 55, 64], [45, 52, 60], [41, 53, 60], [43, 50, 62],
  [48, 55, 64], [47, 55, 62], [45, 52, 60], [43, 50, 59],
  [41, 53, 60], [48, 55, 64], [45, 52, 64], [43, 50, 62],
  [41, 53, 60], [43, 55, 62], [48, 55, 64], [43, 50, 62],
] as const;

const MELODY = [
  [76, 79, 81, 79], [76, 72, 74, 76], [77, 76, 72, 69], [71, 74, 79, 0],
  [76, 79, 84, 81], [79, 74, 71, 74], [72, 76, 81, 76], [74, 71, 67, 0],
  [69, 72, 77, 76], [72, 76, 79, 76], [81, 79, 76, 72], [74, 76, 79, 0],
  [77, 81, 84, 81], [79, 76, 74, 71], [72, 76, 79, 76], [74, 71, 72, 0],
] as const;

export const FOREST_BARS = CHORDS.length;
export const FOREST_LOOP_SECONDS = BAR * FOREST_BARS;

function addNote(target: Float32Array, midi: number, start: number, duration: number, gain: number): void {
  const step = 2 * Math.PI * 440 * Math.pow(2, (midi - 69) / 12) / FOREST_RATE;
  const offset = Math.round(start * FOREST_RATE);
  const length = Math.min(target.length - offset, Math.round(duration * FOREST_RATE));
  for (let i = 0; i < length; i++) {
    const time = i / FOREST_RATE;
    const edge = Math.max(0, Math.min(1, time / 0.024, (length - 1 - i) / (FOREST_RATE * 0.08)));
    const phase = step * i;
    target[offset + i] += gain * edge * Math.exp(-2.4 * time) *
      (0.84 * Math.sin(phase) + 0.13 * Math.sin(phase * 2) + 0.03 * Math.sin(phase * 3));
  }
}

export function renderForestBar(target: Float32Array, bar: number): void {
  const start = bar * BAR;
  const chord = CHORDS[bar];
  const tune = MELODY[bar];
  for (let beat = 0; beat < BEATS_PER_BAR; beat++) {
    const time = start + beat * BEAT;
    addNote(target, chord[beat % chord.length], time, BEAT * 0.96, beat % 2 === 0 ? 0.092 : 0.063);
    if (tune[beat] > 0) addNote(target, tune[beat], time + 0.055, BEAT * 0.82, 0.119);
  }
}

const EFFECTS: Record<SoundCue, { duration: number; notes: readonly number[] }> = {
  jump: { duration: 0.18, notes: [65, 77] },
  break: { duration: 0.14, notes: [47, 40] },
  slide: { duration: 0.13, notes: [65, 67] },
  success: { duration: 0.36, notes: [72, 76, 81] },
  failure: { duration: 0.22, notes: [62, 59] },
  button: { duration: 0.085, notes: [72] },
  floor: { duration: 0.17, notes: [69, 74] },
};

export function renderForestEffect(cue: SoundCue): Float32Array {
  const { duration, notes } = EFFECTS[cue];
  const target = new Float32Array(Math.round(duration * FOREST_RATE));
  const interval = duration / (notes.length + 0.6);
  for (let i = 0; i < notes.length; i++) {
    const start = i * interval;
    addNote(target, notes[i], start, Math.min(duration - start, interval * 1.6), 0.32);
  }
  return target;
}
