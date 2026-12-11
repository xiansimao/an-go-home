const assert = require('node:assert/strict');
const { test } = require('node:test');
const { GameAudio, AUDIO_STORAGE_KEY, SOUND_CUES } = require('../.dev/core/platform/audio.js');
const { MemoryStorage } = require('../.dev/core/core/storage.js');

function harness(storage = new MemoryStorage()) {
  const calls = [];
  let ready = true;
  const output = {
    unlock() { calls.push('unlock'); },
    startMusic() { calls.push('start'); return ready; },
    pauseMusic() { calls.push('pause'); },
    stopEffects() { calls.push('stop-effects'); },
    setMusicVolume(volume) { calls.push(['music', volume]); },
    setEffectsVolume(volume) { calls.push(['effects', volume]); },
    effect(cue) { calls.push(cue); },
    releaseSession() { calls.push('release'); },
  };
  return { audio: new GameAudio(storage, output), calls, storage, setReady: value => { ready = value; } };
}

test('music requires a user interaction and resumes only after an active session was hidden', () => {
  const { audio, calls, setReady } = harness();
  audio.play('slide');
  audio.setForeground(false);
  audio.setForeground(true);
  assert.ok(!calls.includes('start'));
  setReady(false);
  audio.interact();
  assert.equal(calls.filter(x => x === 'start').length, 1);
  audio.setForeground(false);
  audio.setForeground(true);
  assert.equal(calls.filter(x => x === 'start').length, 1);
  setReady(true);
  audio.interact();
  audio.interact();
  assert.equal(calls.filter(x => x === 'start').length, 2);
  audio.setForeground(false);
  audio.play('failure');
  audio.setForeground(true);
  assert.deepEqual(calls.slice(-3), ['stop-effects', 'pause', 'start']);
});

test('mute and independent channel volumes persist and gate both outputs', () => {
  const { audio, calls, storage } = harness();
  audio.setMusicEnabled(true);
  audio.interact();
  audio.setVolume('music', 0.34);
  audio.setVolume('effects', 0.92);
  audio.setMuted(true);
  audio.play('success');
  assert.deepEqual(calls.slice(-4), [['music', 0], ['effects', 0], 'stop-effects', 'pause']);
  const reloaded = harness(storage);
  reloaded.audio.interact();
  assert.ok(!reloaded.calls.includes('start'));
  reloaded.audio.setMuted(false);
  reloaded.audio.interact();
  reloaded.audio.play('button');
  assert.deepEqual(reloaded.calls.slice(-5), [['music', 0.34], ['effects', 0.92], 'unlock', 'start', 'button']);
  reloaded.audio.setVolume('music', -5);
  reloaded.audio.setVolume('effects', 4);
  assert.deepEqual(JSON.parse(storage.get(AUDIO_STORAGE_KEY)),
    { music: 0, effects: 1, muted: false, musicEnabled: true, effectsEnabled: true });
  assert.ok(reloaded.calls.includes('pause'));
});

test('the placeholder loop and all effects produce bounded, non-silent audio', () => {
  const { FOREST_BARS, FOREST_RATE, FOREST_LOOP_SECONDS, renderForestBar, renderForestEffect }
    = require('../.dev/core/platform/forest-score.js');
  const loop = new Float32Array(FOREST_RATE * FOREST_LOOP_SECONDS);
  for (let bar = 0; bar < FOREST_BARS; bar++) renderForestBar(loop, bar);
  assert.equal(FOREST_LOOP_SECONDS, 48);
  assert.equal(loop[0], 0);
  assert.equal(loop[loop.length - 1], 0);
  for (const pcm of [loop, ...SOUND_CUES.map(renderForestEffect)]) {
    let peak = 0;
    for (const sample of pcm) peak = Math.max(peak, Math.abs(sample));
    assert.ok(peak > 0.05 && peak < 0.9);
  }
});

test('legacy missing flags use defaults, explicit prefs survive, and shared mute halts both channels', () => {
  const storage = new MemoryStorage();
  storage.set(AUDIO_STORAGE_KEY, JSON.stringify({ music: 0.71, effects: 0.52, muted: false }));
  const first = harness(storage);
  first.audio.interact();
  first.audio.play('slide');
  assert.ok(first.calls.includes('slide'));
  assert.ok(first.calls.includes('start'));
  assert.equal(first.audio.settings.music, 0.71);
  assert.equal(first.audio.settings.musicEnabled, true);
  const other = harness(storage);
  other.audio.setMuted(true);
  first.audio.syncStorage();
  first.audio.play('success');
  assert.deepEqual(first.calls.slice(-4), [['music', 0], ['effects', 0], 'stop-effects', 'pause']);
  other.audio.setMuted(false);
  first.audio.syncStorage();
  assert.equal(first.calls.filter(x => x === 'start').length, 1);
  first.audio.setMusicEnabled(false);
  first.audio.setEffectsEnabled(false);
  const reopened = harness(storage);
  reopened.audio.interact();
  reopened.audio.play('slide');
  assert.equal(reopened.audio.settings.musicEnabled, false);
  assert.equal(reopened.audio.settings.effectsEnabled, false);
  assert.ok(!reopened.calls.some(call => ['unlock', 'start', 'slide'].includes(call)));
});

test('effects and music stop independently, and an ended session needs a fresh gesture', () => {
  const { audio, calls } = harness();
  audio.interact();
  audio.play('floor');
  audio.setEffectsEnabled(false);
  audio.play('slide');
  assert.equal(calls.at(-1), 'stop-effects');
  assert.ok(!calls.includes('pause'));
  audio.setEffectsEnabled(true);
  audio.stopMusic();
  audio.play('success');
  assert.deepEqual(calls.slice(-2), ['pause', 'success']);
  audio.setForeground(false);
  const starts = calls.filter(call => call === 'start').length;
  audio.endSession();
  assert.deepEqual(calls.slice(-2), ['stop-effects', 'release']);
  audio.setForeground(true);
  audio.play('floor');
  assert.equal(calls.at(-1), 'release');
  audio.interact();
  assert.equal(calls.filter(call => call === 'start').length, starts + 1);
});
