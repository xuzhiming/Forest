import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  createRimSilhouettedMaterial,
  createSkyDomeMaterial,
  createStreamWaterMaterial,
  ProceduralTextureBundle,
} from './proceduralMaterials';
import {
  createSeededRandom,
  groundHeightAt,
  ORB_CENTER,
  STAG_ANCHOR,
  streamCenterX,
  streamChannelFactor,
  WATER_LEVEL,
} from './sceneConfig';

export interface ForestWorldController {
  group: THREE.Group;
  skyMat: THREE.ShaderMaterial;
  waterMat: THREE.ShaderMaterial;
  update: (elapsed: number, energyMultiplier: number, fogColor: THREE.Color, fogDensity: number) => void;
  dispose: () => void;
}

/**
 * Creates an organic tapered gnarled branch with bark fluting, natural knots, and flared root collar.
 */
function createGnarledBranchGeometry(
  points: THREE.Vector3[],
  rStart: number,
  rEnd: number,
  tubularSegments = 22,
  radialSegments = 11,
  twistAmp = 0.11,
  rootFlareScale = 0.45
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const P = new THREE.Vector3();
  const N = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const u = i / tubularSegments;
    curve.getPointAt(u, P);
    const rootFlare =
      u < 0.16 ? Math.pow((0.16 - u) / 0.16, 2) * rStart * rootFlareScale : 0;
    const baseRadius =
      THREE.MathUtils.lerp(rStart, rEnd, Math.pow(u, 0.82)) + rootFlare;
    const normal = frames.normals[i];
    const binormal = frames.binormals[i];

    for (let j = 0; j <= radialSegments; j++) {
      const vFrac = j / radialSegments;
      const v = vFrac * Math.PI * 2;
      // Multi-harmonic gnarled bark flutes + organic burls
      const flute =
        1 +
        Math.sin(v * 3 + u * 8.0) * twistAmp +
        Math.cos(v * 5 - u * 5.4) * (twistAmp * 0.55) +
        Math.sin(u * 15.0 + v * 2.0) * (twistAmp * 0.25);
      const r = baseRadius * flute;

      const sin = Math.sin(v);
      const cos = -Math.cos(v);
      N.x = cos * normal.x + sin * binormal.x;
      N.y = cos * normal.y + sin * binormal.y;
      N.z = cos * normal.z + sin * binormal.z;
      N.normalize();

      positions.push(P.x + r * N.x, P.y + r * N.y, P.z + r * N.z);
      normals.push(N.x, N.y, N.z);
      uvs.push(vFrac * 1.6, u * 4.5);
    }
  }

  for (let i = 1; i <= tubularSegments; i++) {
    for (let j = 1; j <= radialSegments; j++) {
      const a = (radialSegments + 1) * (i - 1) + (j - 1);
      const b = (radialSegments + 1) * i + (j - 1);
      const c = (radialSegments + 1) * i + j;
      const d = (radialSegments + 1) * (i - 1) + j;
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an organically crooked, multi-forked woodland tree silhouette geometry
 * (used for instanced background forest so no tree ever looks like a straight cylinder pole!).
 */
function createOrganicBackgroundTreeGeometry(seedOffset: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const bendX = Math.sin(seedOffset * 1.7) * 0.65;
  const bendZ = Math.cos(seedOffset * 2.3) * 0.55;

  // Main gnarled tapering trunk with natural curve
  parts.push(
    createGnarledBranchGeometry(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(bendX * 0.3, 3.2, bendZ * 0.25),
        new THREE.Vector3(bendX * 0.85, 6.8, bendZ * 0.7),
        new THREE.Vector3(bendX * 1.15, 10.6, bendZ * 0.9),
        new THREE.Vector3(bendX * 1.35, 12.8, bendZ * 1.05),
      ],
      0.3,
      0.06,
      14,
      7,
      0.1,
      0.55
    )
  );

  // Forked upper-left limb
  parts.push(
    createGnarledBranchGeometry(
      [
        new THREE.Vector3(bendX * 0.68, 5.6, bendZ * 0.55),
        new THREE.Vector3(bendX * 0.68 - 1.1, 7.2, bendZ * 0.55 + 0.45),
        new THREE.Vector3(bendX * 0.68 - 2.0, 8.6, bendZ * 0.55 + 0.75),
      ],
      0.14,
      0.025,
      8,
      6,
      0.07,
      0
    )
  );

  // Forked upper-right limb
  parts.push(
    createGnarledBranchGeometry(
      [
        new THREE.Vector3(bendX * 0.92, 7.2, bendZ * 0.75),
        new THREE.Vector3(bendX * 0.92 + 1.15, 8.9, bendZ * 0.75 - 0.45),
        new THREE.Vector3(bendX * 0.92 + 2.1, 10.2, bendZ * 0.75 - 0.8),
      ],
      0.13,
      0.022,
      8,
      6,
      0.07,
      0
    )
  );

  // Mid crooked stub limb
  parts.push(
    createGnarledBranchGeometry(
      [
        new THREE.Vector3(bendX * 0.45, 4.1, bendZ * 0.35),
        new THREE.Vector3(bendX * 0.45 + (seedOffset % 2 === 0 ? 0.95 : -0.95), 4.9, bendZ * 0.35 + 0.35),
      ],
      0.095,
      0.02,
      6,
      5,
      0.06,
      0
    )
  );

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) {
    throw new Error('Failed to merge background tree geometry');
  }
  return merged;
}

/**
 * Creates a smooth-shaded, indexed craggy basalt boulder sculpted with multi-octave
 * geological strata & river erosion (uses SphereGeometry so vertices are indexed & normals stay genuinely smooth!).
 */
function createRealisticBoulderGeometry(variant: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.46, 22, 16);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  const p1 = variant * 2.17 + 0.5;
  const p2 = variant * 3.91 + 1.3;
  const scaleX = variant === 0 ? 1.45 : variant === 1 ? 1.18 : 1.32;
  const scaleY = variant === 0 ? 0.56 : variant === 1 ? 0.78 : 0.64;
  const scaleZ = variant === 0 ? 1.15 : variant === 1 ? 1.05 : 1.28;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    // Layered geological crags & river-worn ridges
    const ridge1 = Math.sin(x * 4.2 + p1) * Math.cos(z * 3.8 - p2) * 0.16;
    const ridge2 = Math.sin(y * 6.5 + x * 5.1 + p2) * 0.085;
    const strata = Math.abs(Math.sin(y * 8.0 + z * 2.4 + p1)) * 0.065;
    const micro = Math.cos(x * 11.0 - y * 9.5 + z * 10.2) * 0.032;

    const disp = 1 + ridge1 + ridge2 - strata + micro;
    let nx = x * scaleX * disp;
    let ny = y * scaleY * disp;
    let nz = z * scaleZ * disp;

    // Slightly flatten bottom so boulders embed solidly into forest earth/riverbed
    if (ny < -0.14) {
      ny = -0.14 + (ny + 0.14) * 0.35;
    }

    pos.setXYZ(i, nx, ny, nz);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a volumetric 3-plane crossed dome foliage cluster geometry for lush canopy branches.
 */
function createVolumetricCanopyCardGeometry(size = 1.65): THREE.BufferGeometry {
  const planes: THREE.BufferGeometry[] = [];
  const angles = [0, Math.PI / 3, (Math.PI * 2) / 3];
  for (let i = 0; i < angles.length; i++) {
    const p = new THREE.PlaneGeometry(size, size, 2, 2);
    // Gentle outward botanical cup/dome curve on each foliage card
    const pos = p.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k);
      const y = pos.getY(k);
      const dist = Math.hypot(x, y) / (size * 0.7);
      pos.setZ(k, -dist * dist * 0.18);
    }
    p.rotateX((i - 1) * 0.24);
    p.rotateY(angles[i]);
    p.computeVertexNormals();
    planes.push(p);
  }
  const merged = mergeGeometries(planes, false);
  for (const p of planes) p.dispose();
  return merged!;
}

/**
 * Creates a 3D arched, V-creased botanical fern frond geometry.
 */
function createArchedFernFrondGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.44, 0.98, 2, 8);
  geo.translate(0, 0.49, 0); // Pivot at stem base
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp(y / 0.98, 0, 1);
    // Natural parabolic droop arching forward + gentle V-fold along midrib
    const archZ = Math.pow(t, 1.85) * 0.44;
    const droopY = y * (1 - t * 0.28);
    const vCreaseZ = -Math.abs(x) * 0.22;
    pos.setXYZ(i, x, droopY, archZ + vCreaseZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a 3D cupped, multi-leaf woodland broadleaf shrub cluster (5 arched 3D leaves radiating from a central woody stem).
 */
function create3DBroadleafClusterGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const leafSpecs = [
    { angleY: 0.0, tiltX: 0.58, len: 0.48, w: 0.28, yOff: 0.04 },
    { angleY: 1.25, tiltX: 0.68, len: 0.44, w: 0.26, yOff: 0.02 },
    { angleY: 2.52, tiltX: 0.62, len: 0.46, w: 0.27, yOff: 0.05 },
    { angleY: 3.78, tiltX: 0.72, len: 0.42, w: 0.25, yOff: 0.02 },
    { angleY: 5.05, tiltX: 0.52, len: 0.40, w: 0.24, yOff: 0.07 },
  ];

  for (const lf of leafSpecs) {
    const p = new THREE.PlaneGeometry(lf.w, lf.len, 2, 5);
    p.translate(0, lf.len * 0.5, 0);
    const pos = p.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const t = THREE.MathUtils.clamp(y / lf.len, 0, 1);
      // Realistic cupped leaf curl along length and width
      const archZ = Math.pow(t, 1.7) * 0.16;
      const cupZ = -Math.abs(x) * 0.18;
      pos.setXYZ(i, x, y * (1 - t * 0.12), archZ + cupZ);
    }
    p.rotateX(lf.tiltX);
    p.rotateY(lf.angleY);
    p.translate(0, lf.yOff, 0);
    p.computeVertexNormals();
    parts.push(p);
  }

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return merged!;
}

/**
 * Creates a realistic 3D multi-blade woodland grass & sedge tuft geometry
 * (9 tapering, curving, organically twisted blades with vertex color height gradient).
 */
function create3DGrassTuftGeometry(): THREE.BufferGeometry {
  const blades: THREE.BufferGeometry[] = [];
  const bladeCount = 9;
  const rng = createSeededRandom(7731);

  for (let b = 0; b < bladeCount; b++) {
    const segs = 4;
    const height = 0.26 + rng() * 0.34;
    const baseWidth = 0.026 + rng() * 0.018;
    const angle = (b / bladeCount) * Math.PI * 2 + (rng() - 0.5) * 0.45;
    const offsetR = rng() * 0.14;
    const bend = 0.12 + rng() * 0.22;

    const positions: number[] = [];
    const normals: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const ox = cosA * offsetR;
    const oz = sinA * offsetR;

    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const w = baseWidth * (1 - t * 0.92);
      const y = height * t * (1 - t * 0.16);
      const droop = bend * t * t;

      const cx = ox + cosA * droop;
      const cz = oz + sinA * droop;

      // Perpendicular width vector
      const px = -sinA * w * 0.5;
      const pz = cosA * w * 0.5;

      // Dark root-to-sunlit-tip gradient baked into vertex colors
      const shade = 0.26 + t * 0.74;
      positions.push(cx - px, y, cz - pz);
      positions.push(cx + px, y, cz + pz);
      normals.push(cosA, 0.45, sinA, cosA, 0.45, sinA);
      colors.push(shade * 0.9, shade, shade * 0.85, shade * 0.9, shade, shade * 0.85);
    }

    for (let s = 0; s < segs; s++) {
      const i0 = s * 2;
      const i1 = i0 + 1;
      const i2 = i0 + 2;
      const i3 = i0 + 3;
      indices.push(i0, i1, i2, i1, i3, i2);
    }

    const bladeGeo = new THREE.BufferGeometry();
    bladeGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    bladeGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    bladeGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    bladeGeo.setIndex(indices);
    bladeGeo.computeVertexNormals();
    blades.push(bladeGeo);
  }

  const merged = mergeGeometries(blades, false);
  for (const b of blades) b.dispose();
  return merged!;
}

/**
 * Creates a realistic 3D cupped 5-petal wildflower blossom geometry (each petal curved in 3D).
 */
function create3DWildflowerHeadGeometry(): THREE.BufferGeometry {
  const petals: THREE.BufferGeometry[] = [];
  for (let p = 0; p < 5; p++) {
    const a = (p / 5) * Math.PI * 2;
    const petal = new THREE.PlaneGeometry(0.11, 0.15, 2, 3);
    petal.translate(0, 0.075, 0);
    const pos = petal.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const t = y / 0.15;
      // Cupped upward curve + slight outward flare at petal tip
      const z = Math.sin(t * Math.PI) * 0.028 - Math.abs(x) * 0.14;
      pos.setZ(i, z);
    }
    petal.rotateX(1.02); // Open blossom cup angle
    petal.rotateY(a);
    petal.computeVertexNormals();
    petals.push(petal);
  }
  const merged = mergeGeometries(petals, false);
  for (const p of petals) p.dispose();
  return merged!;
}

/**
 * Builds the photorealistic enchanted twilight forest clearing matching the reference image.
 */
export function buildForestWorld(textures: ProceduralTextureBundle): ForestWorldController {
  const group = new THREE.Group();
  group.name = 'EnchantedForestWorld';
  const rng = createSeededRandom(20261117);

  const disposables: Array<{ dispose: () => void }> = [];

  // =========================================================================
  // 1. DUSKY VIOLET-PLUM & SUNSET APRICOT SKY DOME
  // =========================================================================
  const skyGeo = new THREE.SphereGeometry(62, 32, 24);
  const skyMat = createSkyDomeMaterial();
  disposables.push(skyGeo, skyMat);
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.name = 'ForestSkyDome';
  group.add(skyDome);

  // =========================================================================
  // 2. REALISTIC WOODLAND FOREST FLOOR TERRAIN (Leaf litter, moss, loam & pebbles)
  // =========================================================================
  const terrainSize = 86;
  const terrainSegs = 96;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  // Subtle lighting-tint vertex colors multiplying the photorealistic leaf-litter albedo map
  const cClearingEarth = new THREE.Color('#c8a898');
  const cWarmLit = new THREE.Color('#e8b292');
  const cWetStreamBed = new THREE.Color('#3a252c');
  const cOuterShadow = new THREE.Color('#6b4d5a');
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = groundHeightAt(x, z);
    posAttr.setY(i, y);

    const streamF = streamChannelFactor(x, z);
    const distFromOrbXZ = Math.hypot(x - ORB_CENTER.x, z - (ORB_CENTER.z + 2.5));
    const clearingWarmth = Math.exp(-Math.pow(distFromOrbXZ / 6.5, 2));
    const outerFade = THREE.MathUtils.smoothstep(Math.hypot(x, z), 9, 26);

    tmpColor.copy(cClearingEarth);
    tmpColor.lerp(cWarmLit, clearingWarmth * 0.55);
    tmpColor.lerp(cWetStreamBed, streamF * 0.82);
    tmpColor.lerp(cOuterShadow, outerFade * 0.72);

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    map: textures.groundColor,
    normalMap: textures.groundNormal,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: textures.groundRoughness,
    roughness: 0.9,
    metalness: 0.04,
  });
  disposables.push(terrainGeo, terrainMat);

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.name = 'ForestClearingTerrain';
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // =========================================================================
  // 3. REFLECTIVE MOLTEN-LIGHT FOREST STREAM
  // =========================================================================
  const waterGeo = new THREE.PlaneGeometry(10, 22, 24, 48);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = createStreamWaterMaterial();
  disposables.push(waterGeo, waterMat);

  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.name = 'GlowingForestStream';
  waterMesh.position.set(0, WATER_LEVEL, 1.5);
  waterMesh.renderOrder = 2;
  group.add(waterMesh);

  // =========================================================================
  // 4. PHOTOREALISTIC GNARLED BARK MATERIALS (Albedo + Sobel Normal + Roughness)
  // =========================================================================
  const heroBarkMat = createRimSilhouettedMaterial({
    color: '#d8bdb4', // Light warm tint preserving full photo bark detail under twilight lighting
    roughness: 0.92,
    metalness: 0.02,
    rimColor: '#ff782c',
    rimPower: 3.1,
    rimStrength: 0.62,
    map: textures.barkColor,
    normalMap: textures.barkNormal,
    normalScale: 1.65,
    roughnessMap: textures.barkRoughness,
  });

  const bgBarkMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#a68888'),
    roughness: 0.94,
    metalness: 0.02,
    map: textures.barkColor,
    normalMap: textures.barkNormal,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: textures.barkRoughness,
  });

  const vineMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2c1517'),
    roughness: 0.9,
    metalness: 0.02,
  });
  disposables.push(heroBarkMat, bgBarkMat, vineMat);

  // Collect foliage cluster placements for batched InstancedMesh
  interface FoliagePlacement {
    pos: THREE.Vector3;
    scale: number;
    rotY: number;
    rotZ: number;
    color: THREE.Color;
  }
  const canopyClusters: FoliagePlacement[] = [];
  const autumnPalette = [
    new THREE.Color('#8a1614'), // deep crimson
    new THREE.Color('#bd2618'), // rich autumn scarlet
    new THREE.Color('#d94618'), // fiery vermilion
    new THREE.Color('#eb7620'), // glowing burnt orange
    new THREE.Color('#f5a532'), // backlit autumn gold
    new THREE.Color('#57121a'), // shadowy burgundy
    new THREE.Color('#4d461d'), // natural mossy autumn olive accent
  ];

  const pushCanopyCluster = (
    cx: number,
    cy: number,
    cz: number,
    spread: number,
    count: number,
    baseScale = 1.45,
    warmBias = 0.0
  ) => {
    for (let i = 0; i < count; i++) {
      const ox = (rng() - 0.5) * spread * 2;
      const oy = (rng() - 0.4) * spread * 1.1;
      const oz = (rng() - 0.5) * spread * 1.6;
      const pick = Math.min(
        autumnPalette.length - 1,
        Math.floor(Math.pow(rng(), 1.15 - warmBias * 0.4) * autumnPalette.length)
      );
      const col = autumnPalette[pick].clone();
      col.offsetHSL((rng() - 0.5) * 0.02, (rng() - 0.5) * 0.08, (rng() - 0.5) * 0.08);
      canopyClusters.push({
        pos: new THREE.Vector3(cx + ox, cy + oy, cz + oz),
        scale: baseScale * (0.7 + rng() * 0.62),
        rotY: rng() * Math.PI * 2,
        rotZ: (rng() - 0.5) * 0.6,
        color: col,
      });
    }
  };

  // =========================================================================
  // 5. HERO FRAMING ANCIENT GNARLED TREES (Rich Branches, Forked Twigs, Exposed Roots)
  // =========================================================================
  const addBranch = (
    pts: [number, number, number][],
    rStart: number,
    rEnd: number,
    mat: THREE.Material,
    segs = 20,
    flare = 0.45
  ) => {
    const vecs = pts.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const geo = createGnarledBranchGeometry(vecs, rStart, rEnd, segs, 11, 0.11, flare);
    disposables.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  // --- HERO LEFT GNARLED ANCIENT TREE ---
  const leftBaseY = groundHeightAt(-4.8, 4.9) - 0.28;
  // Main massive twisted trunk leaning across upper-left frame
  addBranch(
    [
      [-5.1, leftBaseY, 5.2],
      [-4.6, leftBaseY + 1.8, 4.7],
      [-3.95, leftBaseY + 3.6, 4.05],
      [-2.75, leftBaseY + 5.15, 3.15],
      [-1.05, leftBaseY + 6.35, 2.25],
      [0.45, leftBaseY + 7.15, 1.75],
    ],
    0.82,
    0.15,
    heroBarkMat,
    28,
    0.55
  );

  // Heavy upper-left arching bough + crooked twigs
  addBranch(
    [
      [-3.9, leftBaseY + 3.7, 4.0],
      [-4.85, leftBaseY + 5.25, 3.8],
      [-3.45, leftBaseY + 6.45, 3.05],
      [-1.65, leftBaseY + 6.95, 2.55],
    ],
    0.44,
    0.09,
    heroBarkMat,
    20,
    0
  );
  // Forking sub-branches reaching organically into canopy
  addBranch(
    [
      [-3.1, leftBaseY + 4.8, 3.4],
      [-2.4, leftBaseY + 4.3, 2.7],
      [-1.85, leftBaseY + 4.55, 2.15],
    ],
    0.18,
    0.035,
    heroBarkMat,
    12,
    0
  );
  addBranch(
    [
      [-4.35, leftBaseY + 2.4, 4.45],
      [-3.45, leftBaseY + 2.75, 3.35],
      [-2.7, leftBaseY + 3.15, 2.45],
      [-2.25, leftBaseY + 3.55, 2.05],
    ],
    0.25,
    0.04,
    heroBarkMat,
    14,
    0
  );
  // Delicate crooked twig offshoot
  addBranch(
    [
      [-3.2, leftBaseY + 2.85, 3.05],
      [-2.9, leftBaseY + 2.35, 2.55],
      [-2.45, leftBaseY + 2.1, 2.2],
    ],
    0.075,
    0.015,
    heroBarkMat,
    8,
    0
  );

  // Thick gnarled buttress roots gripping the mossy left bank & rocks
  const leftRootPaths: [number, number, number][][] = [
    [
      [-4.8, leftBaseY + 1.05, 5.0],
      [-3.85, groundHeightAt(-3.85, 5.4) + 0.36, 5.4],
      [-2.75, groundHeightAt(-2.75, 5.9) + 0.08, 5.9],
      [-1.95, groundHeightAt(-1.95, 6.2) - 0.1, 6.2],
    ],
    [
      [-5.0, leftBaseY + 0.9, 5.2],
      [-4.05, groundHeightAt(-4.05, 4.2) + 0.28, 4.2],
      [-3.05, groundHeightAt(-3.05, 3.4) - 0.06, 3.4],
    ],
    [
      [-4.65, leftBaseY + 0.72, 5.35],
      [-3.6, groundHeightAt(-3.6, 6.5) + 0.16, 6.5],
      [-2.6, groundHeightAt(-2.6, 7.1) - 0.08, 7.1],
    ],
    [
      [-5.2, leftBaseY + 1.1, 5.3],
      [-5.8, groundHeightAt(-5.8, 6.1) + 0.2, 6.1],
      [-6.5, groundHeightAt(-6.5, 6.8) - 0.1, 6.8],
    ],
  ];
  for (const rp of leftRootPaths) {
    addBranch(rp, 0.38, 0.055, heroBarkMat, 14, 0.2);
  }

  // Hanging woodland vines draping organically from left limb
  const leftVineAnchors: [number, number, number, number][] = [
    [-2.7, 5.4, 3.2, 2.3],
    [-2.1, 5.8, 2.8, 1.9],
    [-3.4, 4.8, 3.6, 2.5],
    [-1.4, 6.2, 2.4, 1.7],
    [-3.9, 5.1, 3.8, 2.1],
  ];
  for (const [vx, vy, vz, len] of leftVineAnchors) {
    addBranch(
      [
        [vx, vy, vz],
        [vx + 0.12, vy - len * 0.45, vz - 0.08],
        [vx - 0.06, vy - len, vz + 0.05],
      ],
      0.024,
      0.006,
      vineMat,
      10,
      0
    );
  }

  // Rich autumn foliage clusters crowning hero left boughs
  pushCanopyCluster(-3.8, 6.2, 3.6, 1.75, 18, 1.55, 0.45);
  pushCanopyCluster(-1.8, 6.65, 2.6, 1.55, 16, 1.38, 0.55);
  pushCanopyCluster(-5.1, 5.2, 4.5, 1.65, 14, 1.6, 0.3);

  // --- HERO RIGHT GNARLED ANCIENT TREE ---
  const rightBaseY = groundHeightAt(4.9, 3.9) - 0.25;
  addBranch(
    [
      [4.9, rightBaseY, 4.0],
      [4.5, rightBaseY + 1.9, 3.5],
      [4.3, rightBaseY + 4.1, 2.9],
      [3.7, rightBaseY + 5.9, 2.4],
      [2.1, rightBaseY + 7.1, 2.0],
      [0.6, rightBaseY + 7.6, 1.8],
    ],
    0.6,
    0.12,
    heroBarkMat,
    28,
    0.5
  );

  // Intertwined companion stem & crooked secondary branches
  addBranch(
    [
      [5.4, rightBaseY, 3.5],
      [5.5, rightBaseY + 2.4, 2.8],
      [5.9, rightBaseY + 4.8, 2.2],
      [6.4, rightBaseY + 6.9, 1.6],
    ],
    0.39,
    0.09,
    heroBarkMat,
    18,
    0.4
  );
  addBranch(
    [
      [4.2, rightBaseY + 4.4, 2.8],
      [2.8, rightBaseY + 5.3, 2.2],
      [1.6, rightBaseY + 5.9, 1.6],
    ],
    0.26,
    0.05,
    heroBarkMat,
    16,
    0
  );
  addBranch(
    [
      [4.45, rightBaseY + 3.1, 3.2],
      [3.5, rightBaseY + 3.55, 2.5],
      [2.85, rightBaseY + 3.9, 2.1],
    ],
    0.15,
    0.03,
    heroBarkMat,
    12,
    0
  );

  // Right tree roots gripping right bank
  const rightRootPaths: [number, number, number][][] = [
    [
      [4.8, rightBaseY + 0.85, 3.9],
      [3.9, groundHeightAt(3.9, 4.6) + 0.24, 4.6],
      [3.05, groundHeightAt(3.05, 5.3) - 0.1, 5.3],
    ],
    [
      [5.0, rightBaseY + 0.8, 3.8],
      [4.1, groundHeightAt(4.1, 2.9) + 0.18, 2.9],
      [3.35, groundHeightAt(3.35, 2.2) - 0.08, 2.2],
    ],
    [
      [5.2, rightBaseY + 0.78, 4.2],
      [4.35, groundHeightAt(4.35, 5.6) + 0.15, 5.6],
      [3.65, groundHeightAt(3.65, 6.4) - 0.1, 6.4],
    ],
  ];
  for (const rp of rightRootPaths) {
    addBranch(rp, 0.3, 0.05, heroBarkMat, 12, 0.2);
  }

  addBranch(
    [
      [2.7, 5.6, 2.2],
      [2.6, 4.7, 2.1],
      [2.75, 3.8, 2.0],
    ],
    0.02,
    0.006,
    vineMat,
    10,
    0
  );

  pushCanopyCluster(3.8, 6.4, 2.5, 1.8, 18, 1.5, 0.5);
  pushCanopyCluster(5.8, 6.0, 2.4, 1.7, 16, 1.6, 0.6);
  pushCanopyCluster(1.9, 6.8, 1.9, 1.4, 14, 1.35, 0.45);
  pushCanopyCluster(4.9, 4.3, 2.9, 1.2, 10, 1.2, 0.35);

  // =========================================================================
  // 6. MIDGROUND & BACKGROUND ORGANIC BRANCHING WOODLAND (No straight poles!)
  // =========================================================================
  const midTrees: Array<{ x: number; z: number; h: number; r: number; leanX: number }> = [
    { x: -4.1, z: -0.9, h: 9.2, r: 0.36, leanX: 0.55 },
    { x: -5.8, z: -3.2, h: 10.4, r: 0.44, leanX: 0.45 },
    { x: -3.2, z: -5.6, h: 9.6, r: 0.3, leanX: 0.28 },
    { x: -6.8, z: 1.5, h: 9.8, r: 0.4, leanX: 0.65 },
    { x: 4.7, z: -0.6, h: 9.8, r: 0.34, leanX: -0.42 },
    { x: 6.2, z: -2.4, h: 10.6, r: 0.4, leanX: -0.55 },
    { x: 3.9, z: -5.2, h: 9.4, r: 0.28, leanX: -0.32 },
    { x: 7.4, z: 0.9, h: 10.2, r: 0.37, leanX: -0.48 },
    { x: -4.8, z: -9.5, h: 11.5, r: 0.36, leanX: 0.28 },
    { x: -1.9, z: -12.4, h: 11.2, r: 0.3, leanX: -0.22 },
    { x: 1.8, z: -12.8, h: 11.6, r: 0.32, leanX: 0.26 },
    { x: 4.9, z: -9.8, h: 11.0, r: 0.34, leanX: -0.26 },
    { x: 8.6, z: -6.4, h: 11.4, r: 0.38, leanX: -0.45 },
    { x: -8.2, z: -6.8, h: 11.2, r: 0.4, leanX: 0.45 },
  ];

  for (const mt of midTrees) {
    const by = groundHeightAt(mt.x, mt.z) - 0.2;
    const midSwirlX = (rng() - 0.5) * 0.65;
    addBranch(
      [
        [mt.x, by, mt.z],
        [mt.x + mt.leanX * 0.35 + midSwirlX, by + mt.h * 0.36, mt.z + (rng() - 0.5) * 0.45],
        [mt.x + mt.leanX * 0.85, by + mt.h * 0.7, mt.z + (rng() - 0.5) * 0.5],
        [mt.x + mt.leanX * 1.25, by + mt.h, mt.z],
      ],
      mt.r,
      mt.r * 0.2,
      bgBarkMat,
      14,
      0.5
    );
    // Two organic branching boughs per midground tree
    const dir = mt.x > 0 ? -1 : 1;
    addBranch(
      [
        [mt.x + mt.leanX * 0.6, by + mt.h * 0.48, mt.z],
        [mt.x + mt.leanX * 1.1 + dir * 1.2, by + mt.h * 0.63, mt.z + 0.35],
        [mt.x + mt.leanX * 1.4 + dir * 2.1, by + mt.h * 0.74, mt.z + 0.55],
      ],
      mt.r * 0.44,
      mt.r * 0.08,
      bgBarkMat,
      10,
      0
    );
    addBranch(
      [
        [mt.x + mt.leanX * 0.8, by + mt.h * 0.62, mt.z],
        [mt.x + mt.leanX * 1.2 - dir * 1.0, by + mt.h * 0.78, mt.z - 0.4],
      ],
      mt.r * 0.36,
      mt.r * 0.07,
      bgBarkMat,
      8,
      0
    );
    pushCanopyCluster(mt.x + mt.leanX, by + mt.h * 0.78, mt.z, 2.2, 10, 1.65, 0.35);
  }

  // Instanced organic crooked background forest (2 distinct forked tree meshes x 36 instances = 72 trees)
  const bgTreeVariants = [
    createOrganicBackgroundTreeGeometry(1),
    createOrganicBackgroundTreeGeometry(2),
  ];
  disposables.push(...bgTreeVariants);

  const dummy = new THREE.Object3D();
  const instCol = new THREE.Color();

  for (let vIdx = 0; vIdx < bgTreeVariants.length; vIdx++) {
    const countPerVariant = 36;
    const bgMesh = new THREE.InstancedMesh(bgTreeVariants[vIdx], bgBarkMat, countPerVariant);
    bgMesh.name = `DistantWoodlandRing_${vIdx}`;

    let placed = 0;
    let attempts = 0;
    while (placed < countPerVariant && attempts < 260) {
      attempts++;
      const angle = rng() * Math.PI * 2;
      const radius = 10.5 + rng() * 19.5;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius - 1.5;

      // Keep camera start cone & foreground stream corridor completely clear
      if (z > 6.0 && Math.abs(x) < 4.8) continue;
      if (Math.abs(x) < 2.2 && z > -10.5 && z < 8.0) continue;

      const by = groundHeightAt(x, z) - 0.35;
      const sY = 0.8 + rng() * 0.65;
      const sXZ = 0.72 + rng() * 0.68;
      dummy.position.set(x, by, z);
      dummy.rotation.set((rng() - 0.5) * 0.1, rng() * Math.PI * 2, (rng() - 0.5) * 0.12);
      dummy.scale.set(sXZ, sY, sXZ);
      dummy.updateMatrix();
      bgMesh.setMatrixAt(placed, dummy.matrix);

      instCol.setHex(0x886a70).offsetHSL((rng() - 0.5) * 0.03, 0, (rng() - 0.5) * 0.08);
      bgMesh.setColorAt(placed, instCol);

      if (placed < 22) {
        pushCanopyCluster(x, by + 9.0 * sY, z, 2.3, 3, 2.05, 0.25);
      }
      placed++;
    }
    bgMesh.instanceMatrix.needsUpdate = true;
    if (bgMesh.instanceColor) bgMesh.instanceColor.needsUpdate = true;
    bgMesh.computeBoundingSphere();
    group.add(bgMesh);
  }

  // =========================================================================
  // 7. BATCHED INSTANCED REALISTIC AUTUMN MAPLE & WOODLAND CANOPY
  // =========================================================================
  const leafCardGeo = createVolumetricCanopyCardGeometry(1.62);
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.leafClusterMap,
    alphaTest: 0.36,
    side: THREE.DoubleSide,
    roughness: 0.76,
    metalness: 0.02,
    emissive: new THREE.Color('#42100a'),
    emissiveIntensity: 0.42,
  });
  disposables.push(leafCardGeo, leafMat);

  const canopyInstanced = new THREE.InstancedMesh(leafCardGeo, leafMat, canopyClusters.length);
  canopyInstanced.name = 'AutumnCanopyFoliage';

  for (let i = 0; i < canopyClusters.length; i++) {
    const c = canopyClusters[i];
    dummy.position.copy(c.pos);
    dummy.rotation.set((rng() - 0.5) * 0.42, c.rotY, c.rotZ);
    dummy.scale.setScalar(c.scale);
    dummy.updateMatrix();
    canopyInstanced.setMatrixAt(i, dummy.matrix);
    canopyInstanced.setColorAt(i, c.color);
  }
  canopyInstanced.instanceMatrix.needsUpdate = true;
  if (canopyInstanced.instanceColor) canopyInstanced.instanceColor.needsUpdate = true;
  canopyInstanced.computeBoundingSphere();
  group.add(canopyInstanced);

  // =========================================================================
  // 8. SUNLIT CANOPY SKY GAPS & VOLUMETRIC DUSKY VIOLET-GOLD ATMOSPHERIC MIST
  // =========================================================================
  const canopyGlowSpecs: Array<[number, number, number, number, string, number]> = [
    [6.4, 4.9, -4.5, 5.8, '#ff9f4a', 0.48],
    [7.8, 3.2, -3.2, 5.0, '#ffb65c', 0.44],
    [-5.8, 6.2, -2.5, 4.8, '#ff8e38', 0.4],
    [-6.6, 2.8, -1.6, 3.6, '#ff7d2c', 0.34],
    [4.4, 7.2, -1.8, 4.2, '#ffa84a', 0.38],
  ];
  for (const [gx, gy, gz, gScale, gColor, gOpacity] of canopyGlowSpecs) {
    const sMat = new THREE.SpriteMaterial({
      map: textures.glowSpriteMap,
      color: new THREE.Color(gColor),
      transparent: true,
      opacity: gOpacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    disposables.push(sMat);
    const sp = new THREE.Sprite(sMat);
    sp.position.set(gx, gy, gz);
    sp.scale.set(gScale, gScale * 0.85, 1);
    sp.renderOrder = 3;
    group.add(sp);
  }

  const mistCloudSpecs: Array<[number, number, number, number, number, string, number]> = [
    [-3.8, 1.9, -5.2, 9.5, 4.2, '#8b3c5e', 0.4],
    [3.6, 1.8, -4.8, 9.0, 4.0, '#8a3e62', 0.42],
    [0.0, 1.5, -7.8, 14.0, 4.8, '#9e455c', 0.44],
    [-6.2, 2.2, -3.2, 7.5, 3.8, '#7a3354', 0.34],
    [6.4, 2.0, -2.6, 7.5, 3.8, '#96445e', 0.34],
    [0.2, 0.9, -1.2, 6.8, 2.4, '#ff7434', 0.22],
    [2.6, 1.6, -1.4, 5.4, 3.2, '#a34c6c', 0.32],
  ];
  for (const [mx, my, mz, mw, mh, mColor, mOpacity] of mistCloudSpecs) {
    const mMat = new THREE.SpriteMaterial({
      map: textures.glowSpriteMap,
      color: new THREE.Color(mColor),
      transparent: true,
      opacity: mOpacity,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });
    disposables.push(mMat);
    const mistSprite = new THREE.Sprite(mMat);
    mistSprite.position.set(mx, my, mz);
    mistSprite.scale.set(mw, mh, 1);
    mistSprite.renderOrder = 2;
    group.add(mistSprite);
  }

  // =========================================================================
  // 9. REALISTIC SMOOTH-SHADED WET MOSSY BASALT BOULDERS & RIVER COBBLES
  // (3 indexed sculpted geological variants with photo albedo + Sobel normal/roughness!)
  // =========================================================================
  const rockVariants = [
    createRealisticBoulderGeometry(0),
    createRealisticBoulderGeometry(1),
    createRealisticBoulderGeometry(2),
  ];
  const rockMat = createRimSilhouettedMaterial({
    color: '#ffffff',
    roughness: 0.62,
    metalness: 0.1,
    rimColor: '#ff7a2e',
    rimPower: 3.4,
    rimStrength: 0.58,
    map: textures.rockColor,
    normalMap: textures.rockNormal,
    normalScale: 1.55,
    roughnessMap: textures.rockRoughness,
  });
  disposables.push(...rockVariants, rockMat);

  interface RockInstanceSpec {
    variant: number;
    pos: THREE.Vector3;
    rot: THREE.Euler;
    scale: THREE.Vector3;
    tint: THREE.Color;
  }
  const rockSpecs: RockInstanceSpec[] = [];

  for (let i = 0; i < 110; i++) {
    let rx: number;
    let rz: number;
    let scaleX: number;
    let scaleY: number;
    let scaleZ: number;
    const variant = i % 3;

    if (i < 48) {
      // Natural mossy boulders lining both stream banks outside the glowing central mirror
      rz = -2.5 + rng() * 10.8;
      const cx = streamCenterX(rz);
      const side = rng() > 0.5 ? 1 : -1;
      const offset = 1.15 + rng() * 2.25;
      rx = cx + side * offset;
      scaleX = 0.62 + rng() * 1.15;
      scaleY = 0.45 + rng() * 0.72;
      scaleZ = 0.62 + rng() * 1.1;
    } else if (i < 82) {
      // Smaller wet river cobbles & natural shoreline pebbles clustering around big boulders
      rz = 1.0 + rng() * 7.5;
      const cx = streamCenterX(rz);
      const side = rng() > 0.5 ? 1 : -1;
      rx = cx + side * (0.55 + rng() * 1.45);
      scaleX = 0.24 + rng() * 0.36;
      scaleY = 0.16 + rng() * 0.24;
      scaleZ = 0.24 + rng() * 0.35;
    } else {
      // Large grounded woodland boulders framing tree roots & outer clearing
      const a = rng() * Math.PI * 2;
      const rad = 3.2 + rng() * 5.0;
      rx = Math.cos(a) * rad;
      rz = Math.sin(a) * rad + 0.8;
      if (Math.hypot(rx - STAG_ANCHOR.x, rz - STAG_ANCHOR.z) < 1.3) {
        rx += 1.45;
      }
      scaleX = 0.85 + rng() * 1.3;
      scaleY = 0.58 + rng() * 0.85;
      scaleZ = 0.8 + rng() * 1.25;
    }

    const ry = Math.max(groundHeightAt(rx, rz), WATER_LEVEL - 0.14) + scaleY * 0.04;
    const tint = new THREE.Color('#8e7a80').offsetHSL(
      (rng() - 0.5) * 0.03,
      (rng() - 0.5) * 0.06,
      (rng() - 0.5) * 0.14
    );
    rockSpecs.push({
      variant,
      pos: new THREE.Vector3(rx, ry, rz),
      rot: new THREE.Euler((rng() - 0.5) * 0.24, rng() * Math.PI * 2, (rng() - 0.5) * 0.24),
      scale: new THREE.Vector3(scaleX, scaleY, scaleZ),
      tint,
    });
  }

  for (let v = 0; v < 3; v++) {
    const subset = rockSpecs.filter((s) => s.variant === v);
    const inst = new THREE.InstancedMesh(rockVariants[v], rockMat, subset.length);
    inst.name = `MossyBasaltRocks_${v}`;
    inst.castShadow = true;
    inst.receiveShadow = true;
    for (let i = 0; i < subset.length; i++) {
      const s = subset[i];
      dummy.position.copy(s.pos);
      dummy.rotation.copy(s.rot);
      dummy.scale.copy(s.scale);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, s.tint);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    group.add(inst);
  }

  // =========================================================================
  // 10. REALISTIC 3D GRASS TUFTS, ARCHED FERN ROSETTES, CUPPED BROADLEAF SHRUBS & 3D FLOWERS
  // =========================================================================

  // 10A. 3D Curved Woodland Grass & Autumn Sedge Tufts (280 instanced multi-blade tufts)
  const grassGeo = create3DGrassTuftGeometry();
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 0.72,
    metalness: 0.02,
  });
  disposables.push(grassGeo, grassMat);

  const grassCount = 280;
  const grassInstanced = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  grassInstanced.name = 'WoodlandGrassTufts';
  const grassPalette = [
    new THREE.Color('#42612b'), // deep damp moss green
    new THREE.Color('#5a7532'), // olive forest grass
    new THREE.Color('#344e2b'), // shady emerald sedge
    new THREE.Color('#8c3c22'), // warm autumn russet grass
    new THREE.Color('#a85624'), // ember-lit golden sedge
    new THREE.Color('#3c575e'), // cool slate-green shoreline sedge
  ];

  let gPlaced = 0;
  let gAttempts = 0;
  while (gPlaced < grassCount && gAttempts < 900) {
    gAttempts++;
    const gx = (rng() - 0.5) * 11.2;
    const gz = -3.8 + rng() * 12.6;
    // Don't grow grass underwater inside the reflective stream center
    if (streamChannelFactor(gx, gz) > 0.35) continue;

    const gy = groundHeightAt(gx, gz) - 0.03;
    const s = 0.75 + rng() * 0.95;
    dummy.position.set(gx, gy, gz);
    dummy.rotation.set((rng() - 0.5) * 0.14, rng() * Math.PI * 2, (rng() - 0.5) * 0.14);
    dummy.scale.set(s * (0.85 + rng() * 0.35), s * (0.8 + rng() * 0.55), s * (0.85 + rng() * 0.35));
    dummy.updateMatrix();
    grassInstanced.setMatrixAt(gPlaced, dummy.matrix);

    // Near the orb clearing center -> warmer sunlit autumn sedge; outer foreground -> lush mossy/cool green
    const nearCenter = Math.hypot(gx, gz - 1.5) < 3.6;
    const colIdx = nearCenter && rng() < 0.55 ? 3 + Math.floor(rng() * 2) : Math.floor(rng() * 4);
    instCol.copy(grassPalette[colIdx]).offsetHSL((rng() - 0.5) * 0.03, 0, (rng() - 0.5) * 0.08);
    grassInstanced.setColorAt(gPlaced, instCol);
    gPlaced++;
  }
  grassInstanced.count = gPlaced;
  grassInstanced.instanceMatrix.needsUpdate = true;
  if (grassInstanced.instanceColor) grassInstanced.instanceColor.needsUpdate = true;
  grassInstanced.computeBoundingSphere();
  group.add(grassInstanced);

  // 10B. 3D Arched Pinnate Woodland Fern Rosettes (24 rosettes x 6 arching fronds = 144 fronds)
  const fernGeo = createArchedFernFrondGeometry();
  const fernMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.fernFrondMap,
    alphaTest: 0.32,
    side: THREE.DoubleSide,
    roughness: 0.68,
    metalness: 0.03,
  });
  disposables.push(fernGeo, fernMat);

  const fernRosetteAnchors: Array<[number, number, number, string]> = [
    // Foreground left & right corners
    [-2.55, 7.55, 1.05, '#426b36'],
    [-3.35, 7.95, 1.15, '#3b5c4d'],
    [-1.75, 8.15, 0.85, '#4b7438'],
    [2.65, 7.5, 1.1, '#436e38'],
    [3.45, 7.9, 1.18, '#3d6152'],
    [1.85, 8.1, 0.88, '#4e783a'],
    // Midground rocky stream banks & under tree roots
    [-3.1, 5.2, 1.0, '#4f642c'],
    [-2.4, 3.8, 0.92, '#7d3a22'],
    [-3.6, 2.4, 1.05, '#594a24'],
    [3.2, 4.7, 0.98, '#4c6930'],
    [3.55, 2.7, 0.95, '#8a3922'],
    [2.85, 0.5, 0.88, '#7a3520'],
    [-2.2, 1.6, 0.85, '#8c3b20'],
    [-4.1, 6.2, 1.15, '#3f6234'],
    [4.1, 5.8, 1.1, '#3e6336'],
    [1.55, 6.8, 0.78, '#4f763a'],
    [-1.45, 6.9, 0.78, '#4e7238'],
    [2.3, 6.1, 0.9, '#5c6930'],
    [-2.35, 6.1, 0.9, '#56642e'],
    [3.9, 3.8, 1.02, '#694626'],
  ];

  const frondsPerRosette = 6;
  const fernInstanced = new THREE.InstancedMesh(
    fernGeo,
    fernMat,
    fernRosetteAnchors.length * frondsPerRosette
  );
  fernInstanced.name = 'WoodlandFerns';

  let fIdx = 0;
  for (const [fx, fz, fScale, fHex] of fernRosetteAnchors) {
    const fy = Math.max(groundHeightAt(fx, fz), WATER_LEVEL + 0.02) - 0.04;
    const baseRotY = rng() * Math.PI * 2;
    for (let k = 0; k < frondsPerRosette; k++) {
      const a = baseRotY + (k / frondsPerRosette) * Math.PI * 2 + (rng() - 0.5) * 0.32;
      const s = fScale * (0.78 + rng() * 0.42);
      dummy.position.set(fx + Math.cos(a) * 0.05, fy, fz + Math.sin(a) * 0.05);
      dummy.rotation.set(0.32 + rng() * 0.35, a, (rng() - 0.5) * 0.22);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      fernInstanced.setMatrixAt(fIdx, dummy.matrix);

      instCol.set(fHex).offsetHSL((rng() - 0.5) * 0.03, (rng() - 0.5) * 0.08, (rng() - 0.5) * 0.08);
      fernInstanced.setColorAt(fIdx, instCol);
      fIdx++;
    }
  }
  fernInstanced.instanceMatrix.needsUpdate = true;
  if (fernInstanced.instanceColor) fernInstanced.instanceColor.needsUpdate = true;
  fernInstanced.computeBoundingSphere();
  group.add(fernInstanced);

  // 10C. 3D Cupped Broadleaf Woodland Shrubs (Cool Slate-Blue/Teal & Autumn Crimson Foreground Frame)
  const shrubGeo = create3DBroadleafClusterGeometry();
  const shrubMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.broadLeafMap,
    alphaTest: 0.36,
    side: THREE.DoubleSide,
    roughness: 0.54,
    metalness: 0.04,
  });
  disposables.push(shrubGeo, shrubMat);

  const shrubPalette = [
    new THREE.Color('#3b5f73'), // reference cool slate-blue teal
    new THREE.Color('#2c495e'), // deep twilight indigo-teal
    new THREE.Color('#537986'), // misty eucalyptus blue-green
    new THREE.Color('#375d2e'), // deep forest green
    new THREE.Color('#a61e28'), // rich crimson woodland foliage
    new THREE.Color('#c43524'), // warm scarlet undergrowth
  ];

  const shrubZones: Array<{ x: number; z: number; spread: number; count: number; bias: 'cool' | 'crimson' }> = [
    // Lower-right camera corner (cool slate-blue/teal leaves + crimson accents matching reference)
    { x: 1.85, z: 6.55, spread: 0.78, count: 16, bias: 'cool' },
    { x: 2.65, z: 6.15, spread: 0.72, count: 14, bias: 'crimson' },
    // Lower-left camera corner (cool slate-blue/teal leaves + crimson accents matching reference)
    { x: -1.9, z: 6.55, spread: 0.78, count: 16, bias: 'cool' },
    { x: -2.7, z: 6.1, spread: 0.72, count: 14, bias: 'crimson' },
    // Midground rocky clearing flanks
    { x: 3.35, z: 3.1, spread: 0.95, count: 10, bias: 'crimson' },
    { x: -2.85, z: 3.4, spread: 0.95, count: 10, bias: 'crimson' },
  ];

  const totalShrubs = shrubZones.reduce((acc, z) => acc + z.count, 0);
  const shrubInstanced = new THREE.InstancedMesh(shrubGeo, shrubMat, totalShrubs);
  shrubInstanced.name = 'ForegroundBroadleafShrubs';

  let sIdx = 0;
  for (const sz of shrubZones) {
    for (let i = 0; i < sz.count; i++) {
      const px = sz.x + (rng() - 0.5) * sz.spread * 2;
      const pz = sz.z + (rng() - 0.5) * sz.spread * 1.4;
      const py = Math.max(groundHeightAt(px, pz), WATER_LEVEL + 0.02) - 0.05;
      const s = 0.72 + rng() * 0.72;
      dummy.position.set(px, py, pz);
      dummy.rotation.set((rng() - 0.5) * 0.25, rng() * Math.PI * 2, (rng() - 0.5) * 0.25);
      dummy.scale.set(s, s * (0.85 + rng() * 0.4), s);
      dummy.updateMatrix();
      shrubInstanced.setMatrixAt(sIdx, dummy.matrix);

      const col =
        sz.bias === 'cool'
          ? shrubPalette[rng() < 0.74 ? Math.floor(rng() * 3) : 3].clone()
          : shrubPalette[rng() < 0.68 ? 4 + Math.floor(rng() * 2) : Math.floor(rng() * 3)].clone();
      col.offsetHSL((rng() - 0.5) * 0.03, (rng() - 0.5) * 0.06, (rng() - 0.5) * 0.08);
      shrubInstanced.setColorAt(sIdx, col);
      sIdx++;
    }
  }
  shrubInstanced.instanceMatrix.needsUpdate = true;
  if (shrubInstanced.instanceColor) shrubInstanced.instanceColor.needsUpdate = true;
  shrubInstanced.computeBoundingSphere();
  group.add(shrubInstanced);

  // 10D. 3D Sculpted Woodland Wildflowers (Slender curved stems + cupped 5-petal 3D blossoms)
  const flowerHeadGeo = create3DWildflowerHeadGeometry();
  const flowerHeadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.flowerPetalMap,
    alphaTest: 0.3,
    side: THREE.DoubleSide,
    roughness: 0.48,
    emissive: new THREE.Color('#4d1030'),
    emissiveIntensity: 0.36,
  });
  const flowerStemGeo = new THREE.CylinderGeometry(0.008, 0.013, 0.34, 5);
  flowerStemGeo.translate(0, 0.17, 0);
  const flowerStemMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2c4726'),
    roughness: 0.8,
  });
  const stamenGeo = new THREE.SphereGeometry(0.024, 8, 6);
  const stamenMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffd466'),
    emissive: new THREE.Color('#cc8822'),
    emissiveIntensity: 0.45,
    roughness: 0.5,
  });
  disposables.push(flowerHeadGeo, flowerHeadMat, flowerStemGeo, flowerStemMat, stamenGeo, stamenMat);

  const flowerZones: Array<[number, number, number, string]> = [
    // Lower-right foreground framing corner
    [1.8, 6.65, 0.72, '#e23a82'],
    [2.45, 6.25, 0.62, '#8b5cd6'],
    // Lower-left foreground framing corner
    [-1.85, 6.65, 0.72, '#db3b7d'],
    [-2.5, 6.2, 0.6, '#9060db'],
    // Close shoreline & foreground flower clusters
    [-1.15, 7.05, 0.45, '#ec458c'],
    [1.35, 6.95, 0.48, '#8562d6'],
  ];
  const flowerCount = 72;
  const flowerHeads = new THREE.InstancedMesh(flowerHeadGeo, flowerHeadMat, flowerCount);
  const flowerStems = new THREE.InstancedMesh(flowerStemGeo, flowerStemMat, flowerCount);
  const flowerStamens = new THREE.InstancedMesh(stamenGeo, stamenMat, flowerCount);
  flowerHeads.name = 'ForegroundWildflowers';

  for (let i = 0; i < flowerCount; i++) {
    const zSpec = flowerZones[i % flowerZones.length];
    const fx = zSpec[0] + (rng() - 0.5) * zSpec[2] * 2;
    const fz = zSpec[1] + (rng() - 0.5) * zSpec[2] * 1.3;
    const groundY = Math.max(groundHeightAt(fx, fz), WATER_LEVEL + 0.04) - 0.02;
    const stemScale = 0.7 + rng() * 0.75;
    const tiltX = (rng() - 0.5) * 0.4;
    const tiltZ = (rng() - 0.5) * 0.4;
    const rotY = rng() * Math.PI * 2;

    // Stem anchored cleanly in earth
    dummy.position.set(fx, groundY, fz);
    dummy.rotation.set(tiltX, rotY, tiltZ);
    dummy.scale.set(1, stemScale, 1);
    dummy.updateMatrix();
    flowerStems.setMatrixAt(i, dummy.matrix);

    // Blossom head perched at stem tip tilted gently toward clearing light
    const tipY = groundY + 0.33 * stemScale;
    const tipX = fx + Math.sin(tiltZ) * -0.32 * stemScale;
    const tipZ = fz + Math.sin(tiltX) * 0.32 * stemScale;
    const headScale = 0.78 + rng() * 0.65;
    dummy.position.set(tipX, tipY, tipZ);
    dummy.rotation.set(-0.45 + (rng() - 0.5) * 0.55, rotY, (rng() - 0.5) * 0.4);
    dummy.scale.setScalar(headScale);
    dummy.updateMatrix();
    flowerHeads.setMatrixAt(i, dummy.matrix);
    flowerStamens.setMatrixAt(i, dummy.matrix);

    instCol.set(zSpec[3]).offsetHSL((rng() - 0.5) * 0.04, 0, (rng() - 0.5) * 0.1);
    flowerHeads.setColorAt(i, instCol);
  }
  flowerHeads.instanceMatrix.needsUpdate = true;
  if (flowerHeads.instanceColor) flowerHeads.instanceColor.needsUpdate = true;
  flowerStems.instanceMatrix.needsUpdate = true;
  flowerStamens.instanceMatrix.needsUpdate = true;
  flowerHeads.computeBoundingSphere();
  flowerStems.computeBoundingSphere();
  flowerStamens.computeBoundingSphere();
  group.add(flowerStems, flowerHeads, flowerStamens);

  // =========================================================================
  // 11. SOFT GLOWING GROUND EMBER SPARKS
  // =========================================================================
  const groundEmberCount = 68;
  const gEmberPos = new Float32Array(groundEmberCount * 3);
  const gEmberCol = new Float32Array(groundEmberCount * 3);
  for (let i = 0; i < groundEmberCount; i++) {
    const tx = (rng() - 0.5) * 7.2;
    const tz = -1.8 + rng() * 8.6;
    const ty = Math.max(groundHeightAt(tx, tz), WATER_LEVEL + 0.04) + 0.08 + rng() * 0.18;
    gEmberPos[i * 3] = tx;
    gEmberPos[i * 3 + 1] = ty;
    gEmberPos[i * 3 + 2] = tz;

    const pick = rng();
    const c =
      pick < 0.35
        ? new THREE.Color('#ffda75')
        : pick < 0.72
          ? new THREE.Color('#ff7b24')
          : new THREE.Color('#ff3e14');
    gEmberCol[i * 3] = c.r;
    gEmberCol[i * 3 + 1] = c.g;
    gEmberCol[i * 3 + 2] = c.b;
  }
  const gEmberGeo = new THREE.BufferGeometry();
  gEmberGeo.setAttribute('position', new THREE.BufferAttribute(gEmberPos, 3));
  gEmberGeo.setAttribute('color', new THREE.BufferAttribute(gEmberCol, 3));
  const gEmberMat = new THREE.PointsMaterial({
    map: textures.glowSpriteMap,
    vertexColors: true,
    size: 0.38,
    transparent: true,
    opacity: 0.76,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  disposables.push(gEmberGeo, gEmberMat);
  const groundEmberPoints = new THREE.Points(gEmberGeo, gEmberMat);
  groundEmberPoints.name = 'GroundEmberGlows';
  groundEmberPoints.renderOrder = 4;
  group.add(groundEmberPoints);

  // =========================================================================
  // 12. FLOATING GOLDEN EMBERS, FIREFLIES & GLOWING CRIMSON PETALS
  // =========================================================================
  const particleCount = 340;
  const pPositions = new Float32Array(particleCount * 3);
  const pColors = new Float32Array(particleCount * 3);
  const pMeta = new Float32Array(particleCount * 4);

  const emberColors = [
    new THREE.Color('#ffea8a'),
    new THREE.Color('#ffaa38'),
    new THREE.Color('#ff551c'),
    new THREE.Color('#e02424'),
  ];

  for (let i = 0; i < particleCount; i++) {
    const px = (rng() - 0.5) * 14.5;
    const py = 0.25 + rng() * 8.2;
    const pz = -5.8 + rng() * 14.0;

    pPositions[i * 3] = px;
    pPositions[i * 3 + 1] = py;
    pPositions[i * 3 + 2] = pz;

    pMeta[i * 4] = px;
    pMeta[i * 4 + 1] = py;
    pMeta[i * 4 + 2] = pz;
    pMeta[i * 4 + 3] = 0.14 + rng() * 0.34;

    const c = emberColors[Math.floor(rng() * emberColors.length)];
    pColors[i * 3] = c.r;
    pColors[i * 3 + 1] = c.g;
    pColors[i * 3 + 2] = c.b;
  }

  const particleGeo = new THREE.BufferGeometry();
  const pPosAttr = new THREE.BufferAttribute(pPositions, 3);
  particleGeo.setAttribute('position', pPosAttr);
  particleGeo.setAttribute('color', new THREE.BufferAttribute(pColors, 3));

  const particleMat = new THREE.PointsMaterial({
    map: textures.glowSpriteMap,
    vertexColors: true,
    size: 0.2,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  disposables.push(particleGeo, particleMat);

  const particles = new THREE.Points(particleGeo, particleMat);
  particles.name = 'FloatingEmbers';
  particles.renderOrder = 8;
  group.add(particles);

  // =========================================================================
  // PER-FRAME ANIMATION UPDATE (Zero GC allocations)
  // =========================================================================
  const update = (
    elapsed: number,
    energyMultiplier: number,
    fogColor: THREE.Color,
    fogDensity: number
  ) => {
    skyMat.uniforms.uTime.value = elapsed;
    waterMat.uniforms.uTime.value = elapsed;
    waterMat.uniforms.uOrbEnergy.value = energyMultiplier;
    waterMat.uniforms.uFogColor.value.copy(fogColor);
    waterMat.uniforms.uFogDensity.value = fogDensity;

    // Gentle organic wind breeze on foliage, ferns, grass, and wildflowers
    const breeze = Math.sin(elapsed * 0.9);
    shrubInstanced.rotation.z = breeze * 0.006;
    fernInstanced.rotation.z = breeze * 0.005;
    grassInstanced.rotation.z = Math.sin(elapsed * 1.15) * 0.009;
    canopyInstanced.rotation.z = Math.sin(elapsed * 0.45) * 0.004;

    const arr = pPosAttr.array as Float32Array;
    for (let i = 0; i < particleCount; i++) {
      const bx = pMeta[i * 4];
      const by = pMeta[i * 4 + 1];
      const bz = pMeta[i * 4 + 2];
      const spd = pMeta[i * 4 + 3];

      const cycleY = ((by + elapsed * spd) % 8.4) + 0.15;
      arr[i * 3] = bx + Math.sin(elapsed * 0.7 + i * 0.43) * 0.35;
      arr[i * 3 + 1] = cycleY;
      arr[i * 3 + 2] = bz + Math.cos(elapsed * 0.55 + i * 0.37) * 0.28;
    }
    pPosAttr.needsUpdate = true;
    particleMat.opacity = Math.min(1.0, 0.72 + energyMultiplier * 0.18);
  };

  const dispose = () => {
    for (const d of disposables) {
      d.dispose();
    }
  };

  return { group, skyMat, waterMat, update, dispose };
}
