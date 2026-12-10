export type CameraPresetId = 'reference' | 'orb' | 'stag' | 'stream' | 'drift';
export type AtmospherePresetId = 'dusk' | 'twilight' | 'dawn';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface CameraPreset {
  id: CameraPresetId;
  label: string;
  position: Vec3Tuple;
  target: Vec3Tuple;
  fov: number;
  autoDrift?: boolean;
}

export interface AtmospherePreset {
  id: AtmospherePresetId;
  label: string;
  fogColor: string;
  fogDensity: number;
  skyTopColor: string;
  skyMidColor: string;
  skyHorizonColor: string;
  orbLightColor: string;
  orbLightIntensity: number;
  keyLightColor: string;
  keyLightIntensity: number;
  hemiSkyColor: string;
  hemiGroundColor: string;
  hemiIntensity: number;
  exposure: number;
}

export const ORB_CENTER: Vec3Tuple = { x: -0.1, y: 4.1, z: -2.4 };
export const ORB_RADIUS = 1.82;

export const WATER_LEVEL = -0.22;

export const STAG_ANCHOR = { x: 2.15, z: 1.55 };

export const CAMERA_PRESETS: readonly CameraPreset[] = [
  {
    id: 'reference',
    label: '参考构图',
    position: { x: 0.0, y: 2.18, z: 10.65 },
    target: { x: 0.0, y: 2.88, z: -2.4 },
    fov: 44,
  },
  {
    id: 'orb',
    label: '光球近景',
    position: { x: -1.1, y: 3.9, z: 3.05 },
    target: { x: -0.1, y: 4.1, z: -2.4 },
    fov: 42,
  },
  {
    id: 'stag',
    label: '林鹿剪影',
    position: { x: 4.35, y: 1.65, z: 5.2 },
    target: { x: 1.05, y: 2.8, z: -0.7 },
    fov: 43,
  },
  {
    id: 'stream',
    label: '溪流倒影',
    position: { x: -0.35, y: 0.92, z: 8.35 },
    target: { x: -0.05, y: 2.15, z: -1.6 },
    fov: 46,
  },
  {
    id: 'drift',
    label: '林间漫游',
    position: { x: 1.35, y: 2.5, z: 10.3 },
    target: { x: 0.0, y: 2.95, z: -2.2 },
    fov: 44,
    autoDrift: true,
  },
] as const;

export const ATMOSPHERE_PRESETS: readonly AtmospherePreset[] = [
  {
    id: 'dusk',
    label: '炽焰暮林',
    fogColor: '#522138',
    fogDensity: 0.036,
    skyTopColor: '#251026',
    skyMidColor: '#6d2a44',
    skyHorizonColor: '#e86f3a',
    orbLightColor: '#ff7d24',
    orbLightIntensity: 56,
    keyLightColor: '#ff9642',
    keyLightIntensity: 2.6,
    hemiSkyColor: '#9c4e72',
    hemiGroundColor: '#2a1216',
    hemiIntensity: 1.15,
    exposure: 1.14,
  },
  {
    id: 'twilight',
    label: '深紫幽境',
    fogColor: '#2f1438',
    fogDensity: 0.042,
    skyTopColor: '#14091e',
    skyMidColor: '#481b4b',
    skyHorizonColor: '#b9444c',
    orbLightColor: '#ff5d1c',
    orbLightIntensity: 68,
    keyLightColor: '#ff7840',
    keyLightIntensity: 1.85,
    hemiSkyColor: '#7a4b96',
    hemiGroundColor: '#1a0c18',
    hemiIntensity: 0.9,
    exposure: 1.08,
  },
  {
    id: 'dawn',
    label: '金晖破晓',
    fogColor: '#743740',
    fogDensity: 0.03,
    skyTopColor: '#3a1d32',
    skyMidColor: '#9b444c',
    skyHorizonColor: '#ffab54',
    orbLightColor: '#ffaa3b',
    orbLightIntensity: 52,
    keyLightColor: '#ffc26b',
    keyLightIntensity: 3.2,
    hemiSkyColor: '#d17b72',
    hemiGroundColor: '#381917',
    hemiIntensity: 1.38,
    exposure: 1.2,
  },
] as const;

export function getCameraPreset(id: CameraPresetId): CameraPreset {
  return CAMERA_PRESETS.find((p) => p.id === id) ?? CAMERA_PRESETS[0];
}

export function getAtmospherePreset(id: AtmospherePresetId): AtmospherePreset {
  return ATMOSPHERE_PRESETS.find((p) => p.id === id) ?? ATMOSPHERE_PRESETS[0];
}

/**
 * Deterministic Mulberry32 PRNG so foliage, rocks, and trees match every load.
 */
export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Centerline X coordinate of the winding glowing forest stream for a given Z.
 */
export function streamCenterX(z: number): number {
  return Math.sin(z * 0.24 - 0.35) * 0.92 - 0.15;
}

/**
 * Half-width of the stream channel at a given Z.
 */
export function streamHalfWidth(z: number): number {
  // Widens slightly into a reflective pool directly below and in front of the orb
  const poolExpand = Math.exp(-Math.pow((z - 3.6) / 3.8, 2)) * 0.95;
  return 1.35 + poolExpand;
}

/**
 * Returns 0..1 indicating how strongly (x, z) lies inside the reflective stream bed.
 */
export function streamChannelFactor(x: number, z: number): number {
  if (z < -9.5 || z > 13.5) return 0;
  const cx = streamCenterX(z);
  const hw = streamHalfWidth(z);
  const dist = Math.abs(x - cx) / hw;
  if (dist >= 1.5) return 0;
  const t = Math.max(0, Math.min(1, 1 - dist / 1.5));
  // Smooth Hermite curve
  const smooth = t * t * (3 - 2 * t);
  const longitudinalFade =
    smoothstep(-9.5, -4.0, z) * (1 - smoothstep(9.2, 13.5, z));
  return smooth * longitudinalFade;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Analytical terrain heightfield for the enchanted forest clearing.
 * Ensures:
 * - A carved stream bed below WATER_LEVEL in the center foreground.
 * - Elevated mossy banks on left & right for gnarled framing trees.
 * - A gently raised, stable knoll around STAG_ANCHOR so the stag stands proudly in silhouette.
 * - Rising outer forest slopes so outdoor edges never drop into a void.
 */
export function groundHeightAt(x: number, z: number): number {
  // Gentle multi-frequency organic undulation
  const undulation =
    Math.sin(x * 0.26 + 0.4) * Math.cos(z * 0.22 - 0.2) * 0.24 +
    Math.sin(x * 0.62 - z * 0.48) * 0.08;

  // Clearing bowl rising gradually toward outer forest perimeter
  const radial = Math.hypot(x * 0.85, (z - 0.5) * 0.72);
  const outerSlope = Math.max(0, radial - 5.2) * 0.115;

  // Raised left mossy bank for foreground gnarled trunk & roots
  const leftBank =
    Math.exp(-(Math.pow((x + 4.8) / 3.2, 2) + Math.pow((z - 4.2) / 4.5, 2))) *
    0.72;

  // Raised right knoll where the stag stands in silhouette
  const stagKnollDistSq =
    Math.pow((x - STAG_ANCHOR.x) / 2.2, 2) +
    Math.pow((z - STAG_ANCHOR.z) / 2.3, 2);
  const stagKnoll = Math.exp(-stagKnollDistSq) * 0.48;

  // Stream carving down beneath WATER_LEVEL
  const streamFactor = streamChannelFactor(x, z);
  const streamCarve = streamFactor * 0.72;

  let h = 0.06 + undulation + outerSlope + leftBank + stagKnoll - streamCarve;

  // Gently flatten immediate stag footing so all 4 hooves rest flush
  const stagFootDist = Math.hypot(x - STAG_ANCHOR.x, z - STAG_ANCHOR.z);
  if (stagFootDist < 1.15) {
    const flatWeight = 1 - smoothstep(0.25, 1.15, stagFootDist);
    h = h * (1 - flatWeight * 0.65) + 0.42 * (flatWeight * 0.65);
  }

  return h;
}

/**
 * Clamps OrbitControls target inside the clearing bounds so users never clip underground or outside the forest.
 */
export function clampOrbitTarget(target: Vec3Tuple): Vec3Tuple {
  const x = Math.max(-4.5, Math.min(4.5, target.x));
  const z = Math.max(-5.5, Math.min(4.5, target.z));
  const minY = Math.max(0.45, groundHeightAt(x, z) + 0.35);
  const y = Math.max(minY, Math.min(6.4, target.y));
  return { x, y, z };
}

/**
 * Smooth breathing energy multiplier for the central molten orb.
 */
export function computeOrbPulse(elapsedSeconds: number, baseEnergy: number): number {
  const clampedEnergy = Math.max(0.35, Math.min(1.8, baseEnergy));
  const slowWave = Math.sin(elapsedSeconds * 1.15) * 0.075;
  const harmonicWave = Math.sin(elapsedSeconds * 2.7 + 0.8) * 0.03;
  return clampedEnergy * (1 + slowWave + harmonicWave);
}
