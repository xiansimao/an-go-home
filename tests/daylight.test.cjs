const assert = require('node:assert/strict');
const { test } = require('node:test');
const { localPhase } = require('../.dev/core/platform/daylight.js');

test('local lighting uses configured minute boundaries and low mode skips dusk', () => {
  const at = (hour, minute = 0) => new Date(2026, 11, 2, hour, minute);
  assert.equal(localPhase(at(0)), 'night');
  assert.equal(localPhase(at(5, 59)), 'night');
  assert.equal(localPhase(at(6)), 'day');
  assert.equal(localPhase(at(16, 59)), 'day');
  assert.equal(localPhase(at(17)), 'dusk');
  assert.equal(localPhase(at(18, 59)), 'dusk');
  assert.equal(localPhase(at(19)), 'night');
  assert.equal(localPhase(at(17), true), 'day');
  assert.equal(localPhase(at(19), true), 'night');
});
