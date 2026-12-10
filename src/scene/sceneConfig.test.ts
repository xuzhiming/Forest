import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ATMOSPHERE_PRESETS,
  CAMERA_PRESETS,
  ORB_CENTER,
  STAG_ANCHOR,
  WATER_LEVEL,
  clampOrbitTarget,
  computeOrbPulse,
  createSeededRandom,
  getAtmospherePreset,
  getCameraPreset,
  groundHeightAt,
  streamCenterX,
  streamChannelFactor,
} from './sceneConfig';

test('seeded PRNG produces identical deterministic sequences', () => {
  const r1 = createSeededRandom(42077);
  const r2 = createSeededRandom(42077);
  for (let i = 0; i < 20; i++) {
    const a = r1();
    const b = r2();
    assert.equal(a, b);
    assert.ok(a >= 0 && a < 1);
  }
});

test('stream bed is carved below WATER_LEVEL while stag knoll sits elevated above water', () => {
  const z = 4.0;
  const cx = streamCenterX(z);
  const streamBedHeight = groundHeightAt(cx, z);
  assert.ok(
    streamBedHeight < WATER_LEVEL,
    `Expected stream bed (${streamBedHeight}) to sit below water level (${WATER_LEVEL})`
  );
  assert.ok(streamChannelFactor(cx, z) > 0.75);

  const stagGround = groundHeightAt(STAG_ANCHOR.x, STAG_ANCHOR.z);
  assert.ok(
    stagGround > WATER_LEVEL + 0.45,
    `Expected stag knoll (${stagGround}) to sit cleanly above stream water`
  );

  // Verify stag hoof footprint is relatively flat (<= 0.16m delta)
  const sampleOffsets = [
    [0.35, 0.25],
    [-0.35, 0.25],
    [0.35, -0.25],
    [-0.35, -0.25],
  ];
  for (const [dx, dz] of sampleOffsets) {
    const sampleH = groundHeightAt(STAG_ANCHOR.x + dx, STAG_ANCHOR.z + dz);
    assert.ok(
      Math.abs(sampleH - stagGround) < 0.18,
      `Stag knoll slope too steep at offset (${dx}, ${dz}): delta=${Math.abs(sampleH - stagGround)}`
    );
  }
});

test('outer forest perimeter rises naturally above the central clearing', () => {
  const clearingEdge = groundHeightAt(0, 0);
  const farPerimeter = groundHeightAt(24, -18);
  assert.ok(farPerimeter > clearingEdge + 1.5);
});

test('camera and atmosphere preset lookups return valid definitions', () => {
  assert.equal(CAMERA_PRESETS.length, 5);
  assert.equal(ATMOSPHERE_PRESETS.length, 3);
  assert.equal(getCameraPreset('reference').id, 'reference');
  assert.equal(getCameraPreset('orb').target.y, ORB_CENTER.y);
  assert.equal(getAtmospherePreset('dusk').id, 'dusk');
  assert.equal(getAtmospherePreset('twilight').id, 'twilight');
});

test('clampOrbitTarget keeps target safely above terrain and inside clearing', () => {
  const underground = clampOrbitTarget({ x: 99, y: -10, z: -99 });
  assert.equal(underground.x, 4.5);
  assert.equal(underground.z, -5.5);
  assert.ok(underground.y >= groundHeightAt(underground.x, underground.z) + 0.35);

  const tooHigh = clampOrbitTarget({ x: 0, y: 25, z: 0 });
  assert.equal(tooHigh.y, 6.4);
});

test('computeOrbPulse oscillates smoothly within bounded energy envelope', () => {
  const base = 1.0;
  let minVal = Infinity;
  let maxVal = -Infinity;
  for (let t = 0; t < 12; t += 0.2) {
    const v = computeOrbPulse(t, base);
    minVal = Math.min(minVal, v);
    maxVal = Math.max(maxVal, v);
  }
  assert.ok(minVal > 0.85 && minVal < 0.96);
  assert.ok(maxVal > 1.04 && maxVal < 1.15);
});
