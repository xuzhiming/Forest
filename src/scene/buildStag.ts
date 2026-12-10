import * as THREE from 'three';
import { createRimSilhouettedMaterial } from './proceduralMaterials';
import { groundHeightAt, STAG_ANCHOR } from './sceneConfig';

export interface StagController {
  group: THREE.Group;
  update: (elapsed: number) => void;
  dispose: () => void;
}

/**
 * Helper to create a smooth tapered limb along a 3D CatmullRomCurve3.
 */
function createTaperedTube(
  points: THREE.Vector3[],
  radiusStart: number,
  radiusEnd: number,
  tubularSegments = 16,
  radialSegments = 10
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const P = new THREE.Vector3();
  const N = new THREE.Vector3();
  const vertex = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const u = i / tubularSegments;
    curve.getPointAt(u, P);
    const radius = THREE.MathUtils.lerp(radiusStart, radiusEnd, u);
    const normal = frames.normals[i];
    const binormal = frames.binormals[i];

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);

      N.x = cos * normal.x + sin * binormal.x;
      N.y = cos * normal.y + sin * binormal.y;
      N.z = cos * normal.z + sin * binormal.z;
      N.normalize();

      vertex.x = P.x + radius * N.x;
      vertex.y = P.y + radius * N.y;
      vertex.z = P.z + radius * N.z;

      positions.push(vertex.x, vertex.y, vertex.z);
      normals.push(N.x, N.y, N.z);
      uvs.push(u, j / radialSegments);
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
 * Builds the iconic silhouetted forest stag standing on the right-center knoll
 * gazing up toward the floating solar orb.
 * Composite 12+ part anatomical sculpture pivoted at bottom-center (y = 0 at hooves).
 */
export function buildStag(contactShadowMap: THREE.Texture): StagController {
  const group = new THREE.Group();
  group.name = 'HeroForestStag';

  const groundY = groundHeightAt(STAG_ANCHOR.x, STAG_ANCHOR.z);
  group.position.set(STAG_ANCHOR.x, groundY, STAG_ANCHOR.z);
  // Orient stag in stately three-quarter rear-left profile gazing up toward the orb (matching reference!)
  group.rotation.y = -Math.PI * 0.82;

  const disposables: Array<{ dispose: () => void }> = [];

  // Dark silhouetted mahogany-crimson hide with warm fiery rim highlight
  const bodyMat = createRimSilhouettedMaterial({
    color: '#200608',
    roughness: 0.84,
    metalness: 0.02,
    rimColor: '#ff7026',
    rimPower: 3.3,
    rimStrength: 0.65,
  });

  // Slightly glossier dark bone/antler material (roughness delta >= 0.35 for contrast)
  const antlerMat = createRimSilhouettedMaterial({
    color: '#280a0c',
    roughness: 0.42,
    metalness: 0.1,
    rimColor: '#ffaa44',
    rimPower: 2.5,
    rimStrength: 0.95,
  });

  // Dark hooves
  const hoofMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#120406'),
    roughness: 0.35,
    metalness: 0.12,
  });
  disposables.push(bodyMat, antlerMat, hoofMat);

  // Soft contact shadow disc directly beneath the hooves
  const shadowGeo = new THREE.CircleGeometry(0.75, 24);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowMap,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  disposables.push(shadowGeo, shadowMat);
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.set(0, 0.025, 0);
  group.add(contactShadow);

  // --- 1. Sleek Sculpted Deer Torso (athletic chest, narrow flank, clean haunch) ---
  const torsoProfile = [
    new THREE.Vector2(0.01, -0.52),
    new THREE.Vector2(0.14, -0.48),
    new THREE.Vector2(0.22, -0.28), // sleek haunch
    new THREE.Vector2(0.185, -0.02), // narrow deer flank
    new THREE.Vector2(0.23, 0.25),  // athletic chest
    new THREE.Vector2(0.20, 0.44),  // shoulders
    new THREE.Vector2(0.12, 0.54),
    new THREE.Vector2(0.01, 0.58),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoProfile, 22);
  torsoGeo.rotateX(Math.PI / 2);
  torsoGeo.scale(0.76, 1.04, 1.04);
  disposables.push(torsoGeo);

  const torsoMesh = new THREE.Mesh(torsoGeo, bodyMat);
  torsoMesh.position.set(0, 1.18, 0.0);
  torsoMesh.rotation.x = -0.1;
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  group.add(torsoMesh);

  // Smooth shoulder transition cone blending into neck cleanly
  const chestBlendGeo = new THREE.SphereGeometry(0.19, 16, 16);
  chestBlendGeo.scale(0.76, 1.18, 0.96);
  disposables.push(chestBlendGeo);
  const chestBlendMesh = new THREE.Mesh(chestBlendGeo, bodyMat);
  chestBlendMesh.position.set(0, 1.24, 0.28);
  chestBlendMesh.castShadow = true;
  group.add(chestBlendMesh);

  // Small delicate deer tail
  const tailGeo = createTaperedTube(
    [
      new THREE.Vector3(0, 1.18, -0.50),
      new THREE.Vector3(0, 1.11, -0.58),
      new THREE.Vector3(0, 1.01, -0.59),
    ],
    0.042,
    0.012,
    8,
    8
  );
  disposables.push(tailGeo);
  const tailMesh = new THREE.Mesh(tailGeo, bodyMat);
  group.add(tailMesh);

  // --- 2. Four Slender Articulated Deer Legs + Hooves (planted at y = 0) ---
  const legDefs = [
    // Front-left
    {
      pts: [
        new THREE.Vector3(-0.11, 1.16, 0.30),
        new THREE.Vector3(-0.12, 0.74, 0.33),
        new THREE.Vector3(-0.11, 0.38, 0.31),
        new THREE.Vector3(-0.11, 0.04, 0.33),
      ],
      rTop: 0.072,
      rBot: 0.022,
      hoofPos: new THREE.Vector3(-0.11, 0.025, 0.33),
    },
    // Front-right
    {
      pts: [
        new THREE.Vector3(0.11, 1.16, 0.27),
        new THREE.Vector3(0.12, 0.72, 0.26),
        new THREE.Vector3(0.11, 0.36, 0.25),
        new THREE.Vector3(0.11, 0.04, 0.26),
      ],
      rTop: 0.072,
      rBot: 0.022,
      hoofPos: new THREE.Vector3(0.11, 0.025, 0.26),
    },
    // Back-left (graceful deer hock bend)
    {
      pts: [
        new THREE.Vector3(-0.12, 1.12, -0.28),
        new THREE.Vector3(-0.13, 0.76, -0.37),
        new THREE.Vector3(-0.12, 0.43, -0.44),
        new THREE.Vector3(-0.11, 0.04, -0.37),
      ],
      rTop: 0.095,
      rBot: 0.022,
      hoofPos: new THREE.Vector3(-0.11, 0.025, -0.37),
    },
    // Back-right
    {
      pts: [
        new THREE.Vector3(0.12, 1.12, -0.26),
        new THREE.Vector3(0.13, 0.75, -0.34),
        new THREE.Vector3(0.12, 0.42, -0.40),
        new THREE.Vector3(0.12, 0.04, -0.33),
      ],
      rTop: 0.095,
      rBot: 0.022,
      hoofPos: new THREE.Vector3(0.12, 0.025, -0.33),
    },
  ];

  const hoofGeo = new THREE.CylinderGeometry(0.024, 0.032, 0.055, 10);
  disposables.push(hoofGeo);

  for (const leg of legDefs) {
    const legGeo = createTaperedTube(leg.pts, leg.rTop, leg.rBot, 16, 10);
    disposables.push(legGeo);
    const legMesh = new THREE.Mesh(legGeo, bodyMat);
    legMesh.castShadow = true;
    group.add(legMesh);

    const hoof = new THREE.Mesh(hoofGeo, hoofMat);
    hoof.position.copy(leg.hoofPos);
    group.add(hoof);
  }

  // --- 3. Seamless Slender Arched Neck, Expressive Head, Alert Ears & Crown Antlers ---
  const neckHeadGroup = new THREE.Group();
  neckHeadGroup.name = 'StagNeckAndHead';
  neckHeadGroup.position.set(0, 1.24, 0.30);
  group.add(neckHeadGroup);

  // Seamless neck emerging smoothly from within the chest blend
  const neckGeo = createTaperedTube(
    [
      new THREE.Vector3(0, -0.10, -0.06),
      new THREE.Vector3(0, 0.20, 0.04),
      new THREE.Vector3(0, 0.50, 0.09),
      new THREE.Vector3(0, 0.68, 0.11),
    ],
    0.142,
    0.068,
    16,
    12
  );
  disposables.push(neckGeo);
  const neckMesh = new THREE.Mesh(neckGeo, bodyMat);
  neckMesh.castShadow = true;
  neckHeadGroup.add(neckMesh);

  // Head pivot tilted slightly up toward the floating orb
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.69, 0.12);
  headGroup.rotation.x = -0.14;
  neckHeadGroup.add(headGroup);

  const craniumGeo = new THREE.SphereGeometry(0.09, 16, 14);
  craniumGeo.scale(0.84, 0.92, 1.15);
  disposables.push(craniumGeo);
  const craniumMesh = new THREE.Mesh(craniumGeo, bodyMat);
  craniumMesh.castShadow = true;
  headGroup.add(craniumMesh);

  const muzzleGeo = createTaperedTube(
    [
      new THREE.Vector3(0, -0.01, 0.03),
      new THREE.Vector3(0, -0.04, 0.16),
      new THREE.Vector3(0, -0.065, 0.25),
    ],
    0.064,
    0.028,
    10,
    10
  );
  disposables.push(muzzleGeo);
  const muzzleMesh = new THREE.Mesh(muzzleGeo, bodyMat);
  muzzleMesh.castShadow = true;
  headGroup.add(muzzleMesh);

  // Alert pointed ears flared neatly to the sides
  const earShape = new THREE.Shape();
  earShape.moveTo(0, 0);
  earShape.quadraticCurveTo(0.048, 0.065, 0.018, 0.165);
  earShape.quadraticCurveTo(0, 0.19, -0.018, 0.165);
  earShape.quadraticCurveTo(-0.048, 0.065, 0, 0);
  const earGeo = new THREE.ExtrudeGeometry(earShape, {
    depth: 0.015,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  earGeo.center();
  disposables.push(earGeo);

  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, bodyMat);
    ear.position.set(side * 0.115, 0.068, -0.025);
    ear.rotation.z = -side * 0.96;
    ear.rotation.y = side * 0.28;
    ear.rotation.x = -0.12;
    headGroup.add(ear);
  }

  // Grand Symmetrical Branching Antlers (wide lyre silhouette matching reference!)
  for (const side of [-1, 1]) {
    const antlerSideGroup = new THREE.Group();
    antlerSideGroup.position.set(side * 0.048, 0.082, -0.01);
    headGroup.add(antlerSideGroup);

    const mainBeamPts = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * 0.19, 0.15, -0.05),
      new THREE.Vector3(side * 0.38, 0.35, -0.06),
      new THREE.Vector3(side * 0.45, 0.56, -0.01),
      new THREE.Vector3(side * 0.40, 0.72, 0.06),
    ];
    const mainBeamGeo = createTaperedTube(mainBeamPts, 0.022, 0.006, 18, 7);
    disposables.push(mainBeamGeo);
    antlerSideGroup.add(new THREE.Mesh(mainBeamGeo, antlerMat));

    const browTineGeo = createTaperedTube(
      [
        new THREE.Vector3(side * 0.10, 0.08, -0.025),
        new THREE.Vector3(side * 0.13, 0.19, 0.09),
        new THREE.Vector3(side * 0.11, 0.29, 0.13),
      ],
      0.014,
      0.004,
      10,
      6
    );
    disposables.push(browTineGeo);
    antlerSideGroup.add(new THREE.Mesh(browTineGeo, antlerMat));

    const trezTineGeo = createTaperedTube(
      [
        new THREE.Vector3(side * 0.25, 0.24, -0.055),
        new THREE.Vector3(side * 0.27, 0.42, 0.02),
        new THREE.Vector3(side * 0.24, 0.56, 0.08),
      ],
      0.014,
      0.004,
      10,
      6
    );
    disposables.push(trezTineGeo);
    antlerSideGroup.add(new THREE.Mesh(trezTineGeo, antlerMat));

    const crownInnerGeo = createTaperedTube(
      [
        new THREE.Vector3(side * 0.38, 0.39, -0.055),
        new THREE.Vector3(side * 0.34, 0.56, -0.03),
        new THREE.Vector3(side * 0.28, 0.69, 0.01),
      ],
      0.013,
      0.004,
      10,
      6
    );
    disposables.push(crownInnerGeo);
    antlerSideGroup.add(new THREE.Mesh(crownInnerGeo, antlerMat));

    const crownOuterGeo = createTaperedTube(
      [
        new THREE.Vector3(side * 0.43, 0.50, -0.03),
        new THREE.Vector3(side * 0.53, 0.63, -0.05),
        new THREE.Vector3(side * 0.56, 0.74, -0.01),
      ],
      0.011,
      0.004,
      10,
      6
    );
    disposables.push(crownOuterGeo);
    antlerSideGroup.add(new THREE.Mesh(crownOuterGeo, antlerMat));
  }

  // Balanced majestic scale (~1.95m tall to antler tips) standing cleanly on right knoll
  group.scale.setScalar(0.88);

  const update = (elapsed: number) => {
    // Subtle alive breathing & gentle attentive head turn toward the orb
    neckHeadGroup.rotation.x = Math.sin(elapsed * 0.75) * 0.028;
    neckHeadGroup.rotation.z = Math.sin(elapsed * 0.48 + 0.6) * 0.018;
    headGroup.rotation.y = Math.sin(elapsed * 0.42) * 0.045;
  };

  const dispose = () => {
    for (const d of disposables) {
      d.dispose();
    }
  };

  return { group, update, dispose };
}
