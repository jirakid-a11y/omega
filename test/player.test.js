'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

// Player is browser ES-module code; load it (stripping the export) so seekBy's
// clamping math is a tested invariant. seekBy only touches videoEl.currentTime /
// duration, so a plain mock element is enough — no DOM needed.
function loadPlayer() {
  const src = fs
    .readFileSync(path.join(__dirname, '..', 'public', 'js', 'player.js'), 'utf8')
    .replace(/export\s+class/, 'class');
  return new Function(`${src}; return Player;`)();
}

const Player = loadPlayer();

function makePlayer(currentTime, duration) {
  const video = { currentTime, duration, style: {}, classList: { toggle() {} } };
  return { player: new Player(video, { textContent: '' }), video };
}

test('seekBy moves forward and backward', () => {
  const { player, video } = makePlayer(10, 100);
  player.seekBy(5);
  assert.equal(video.currentTime, 15);
  player.seekBy(-3);
  assert.equal(video.currentTime, 12);
});

test('seekBy clamps at 0', () => {
  const { player, video } = makePlayer(2, 100);
  player.seekBy(-5);
  assert.equal(video.currentTime, 0);
});

test('seekBy clamps at duration', () => {
  const { player, video } = makePlayer(98, 100);
  player.seekBy(5);
  assert.equal(video.currentTime, 100);
});

test('seekBy with unknown duration has no upper clamp', () => {
  const { player, video } = makePlayer(0, NaN);
  player.seekBy(5);
  assert.equal(video.currentTime, 5);
});

test('rotate cycles 90 -> 180 -> 270 -> 0 and sets the transform', () => {
  const { player, video } = makePlayer(0, 10);
  const seen = [];
  video.classList.toggle = (_c, on) => seen.push(on);
  player.rotate();
  assert.equal(player._rotation, 90);
  assert.equal(video.style.transform, 'rotate(90deg)');
  player.rotate();
  assert.equal(player._rotation, 180);
  player.rotate();
  assert.equal(player._rotation, 270);
  player.rotate();
  assert.equal(player._rotation, 0);
  assert.equal(video.style.transform, ''); // back to unrotated
  // 'rotated' class true only for 90 & 270
  assert.deepEqual(seen, [true, false, true, false]);
});
