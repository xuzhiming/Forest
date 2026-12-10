import * as THREE from 'three';
import { createSeededRandom, ORB_CENTER, ORB_RADIUS } from './sceneConfig';

export interface HeroOrbController {
  group: THREE.Group;
  update: (elapsed: number, energyMultiplier: number) => void;
  dispose: () => void;
}

/**
 * Creates a smooth organic sculpted 3D geometry by displacing an indexed sphere
 * with multi-octave trigonometric folds (zero flat facets, continuous smooth normals).
 */
function createOrganicSculptedGeo(
  radius: number,
  widthSegs: number,
  heightSegs: number,
  seed: number,
  foldAmp: number
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, widthSegs, heightSegs);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const len = v.length();
    if (len < 1e-5) continue;
    const nx = v.x / len;
    const ny = v.y / len;
    const nz = v.z / len;

    // Swirling organic flame/petal ridges
    const swirl = Math.sin(nx * 3.8 + ny * 2.6 + seed) * Math.cos(nz * 3.4 - ny * 2.2 + seed * 1.7);
    const wave = Math.sin(ny * 5.2 - nx * 3.1 + seed * 0.6) * 0.55;
    const detail = Math.cos(nx * 6.8 + nz * 5.9 + ny * 4.3 + seed * 2.3) * 0.28;
    const disp = 1.0 + (swirl * 0.65 + wave * 0.35 + detail) * foldAmp;

    // Subtle organic teardrop elongation upward
    const yStretch = 1.0 + Math.max(0, ny) * foldAmp * 0.45;
    pos.setXYZ(i, v.x * disp, v.y * disp * yStretch, v.z * disp);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a gracefully twisting 3D silk/flame ribbon curving inside the crystal orb cavity.
 */
function createRubyRibbonGeometry(
  curvePoints: Array<[number, number, number]>,
  width: number
): THREE.BufferGeometry {
  const pts = curvePoints.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const curve = new THREE.CatmullRomCurve3(pts);
  const segs = 36;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const up = new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const binormal = new THREE.Vector3();

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = curve.getPoint(t);
    curve.getTangent(t, tangent).normalize();

    side.crossVectors(tangent, up);
    if (side.lengthSq() < 0.01) {
      side.set(1, 0, 0);
    } else {
      side.normalize();
    }
    binormal.crossVectors(tangent, side).normalize();

    // Organic twist & taper at both ends like a floating crimson silk petal
    const twist = t * Math.PI * 1.35;
    const halfW = width * Math.sin(t * Math.PI) * (0.72 + 0.28 * Math.sin(t * Math.PI * 2.0));
    const dirX = side.x * Math.cos(twist) + binormal.x * Math.sin(twist);
    const dirY = side.y * Math.cos(twist) + binormal.y * Math.sin(twist);
    const dirZ = side.z * Math.cos(twist) + binormal.z * Math.sin(twist);

    positions.push(p.x - dirX * halfW, p.y - dirY * halfW, p.z - dirZ * halfW);
    positions.push(p.x + dirX * halfW, p.y + dirY * halfW, p.z + dirZ * halfW);
    uvs.push(t, 0, t, 1);
  }

  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Rebuilds the iconic suspended crystal-glass orb from the reference image:
 * - Zero milky haze: crystal-clear outer glass shell with razor-crisp Fresnel contour & glossy curved reflections
 * - Real 3D sculptural ruby-crimson folded heart + floating silk flame ribbons inside the bubble
 * - Real 3D glowing golden-amber molten pocket on the inner-right side
 * - Organic molten-gold liquid crest hugging the upper-right glass arc + left-rim caustic flare & gold flecks
 */
export function buildHeroOrb(glowSpriteMap: THREE.Texture): HeroOrbController {
  const group = new THREE.Group();
  group.name = 'HeroSolarOrb';
  group.position.set(ORB_CENTER.x, ORB_CENTER.y, ORB_CENTER.z);

  const disposables: Array<{ dispose: () => void }> = [];

  // Container for slowly rotating internal 3D ruby sculpture & molten pocket
  const innerGroup = new THREE.Group();
  innerGroup.name = 'OrbInternalSculpture';
  group.add(innerGroup);

  // =========================================================================
  // 1. SCULPTED 3D TRANSLUCENT RUBY-RED HEART & FLOWING SILK RIBBONS
  // =========================================================================
  const rubyHeartGeo = createOrganicSculptedGeo(ORB_RADIUS * 0.72, 48, 40, 1.3, 0.055);
  disposables.push(rubyHeartGeo);

  const rubyHeartMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      uTime: { value: 0 },
      uEnergy: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalWorld;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uEnergy;
      varying vec3 vNormalWorld;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;

      float hash3(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise3(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(
            mix(hash3(i), hash3(i + vec3(1,0,0)), f.x),
            mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x),
            f.y
          ),
          mix(
            mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x),
            mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x),
            f.y
          ),
          f.z
        );
      }

      float fbm(vec3 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise3(p);
          p = p * 2.06 + vec3(0.27, -0.21, 0.19);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 N = normalize(vNormalWorld);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 P = normalize(vLocalPos);
        float ndotv = clamp(dot(N, V), 0.0, 1.0);

        // Organic silk-like internal crimson folds lit from upper-right molten crest
        vec3 keyDir = normalize(vec3(0.35, 0.85, 0.40));
        float wrapLight = clamp((dot(N, keyDir) + 0.55) / 1.55, 0.0, 1.0);
        float sss = pow(clamp(1.0 - ndotv, 0.0, 1.0), 1.8);

        float n1 = fbm(P * 3.0 + vec3(sin(uTime * 0.25) * 0.2, -uTime * 0.14, cos(uTime * 0.22) * 0.2));
        float n2 = fbm(P * 5.4 + vec3(n1 * 1.1, -n1 * 0.9, uTime * 0.12));

        // Vivid translucent stained-glass ruby palette matching the reference heart
        vec3 deepGarnet = vec3(0.42, 0.015, 0.022);
        vec3 jewelRuby = vec3(0.86, 0.065, 0.028);
        vec3 luminousScarlet = vec3(1.0, 0.22, 0.04);
        vec3 warmAmberRim = vec3(1.0, 0.56, 0.12);

        vec3 col = mix(deepGarnet, jewelRuby, smoothstep(0.18, 0.82, wrapLight * 0.72 + n1 * 0.45));
        col = mix(col, luminousScarlet, smoothstep(0.45, 0.88, n2 * 0.6 + wrapLight * 0.45) * 0.65);
        col = mix(col, warmAmberRim, sss * wrapLight * 0.42);

        // Subtle glass-like glossy highlight on the inner ruby folds
        vec3 H = normalize(keyDir + V);
        float foldSpec = pow(max(0.0, dot(N, H)), 24.0);
        col += vec3(1.0, 0.62, 0.22) * foldSpec * 0.35;

        // Soft feathered edge alpha so the silky ruby heart floats seamlessly inside the crystal bubble
        float edgeFeather = smoothstep(0.08, 0.64, ndotv);
        float alpha = clamp(edgeFeather * (0.58 + n1 * 0.28), 0.0, 0.84);

        float scale = 0.60 + uEnergy * 0.30;
        gl_FragColor = vec4(col * scale, alpha);
      }
    `,
  });
  disposables.push(rubyHeartMat);

  const rubyHeartMesh = new THREE.Mesh(rubyHeartGeo, rubyHeartMat);
  rubyHeartMesh.name = 'OrbRubyHeart';
  rubyHeartMesh.position.set(-0.02 * ORB_RADIUS, -0.04 * ORB_RADIUS, -0.03 * ORB_RADIUS);
  rubyHeartMesh.renderOrder = 5;
  innerGroup.add(rubyHeartMesh);

  // 3 Sculptural Flowing Ruby-Glass Silk Ribbons sweeping inside the orb
  const ribbonMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uEnergy: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalWorld;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uEnergy;
      varying vec2 vUv;
      varying vec3 vNormalWorld;
      varying vec3 vWorldPos;
      void main() {
        vec3 N = normalize(vNormalWorld);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float facing = abs(dot(N, V));
        float edgeFade = sin(vUv.x * 3.14159265) * sin(vUv.y * 3.14159265);
        float rimGlow = pow(1.0 - facing, 1.8);

        vec3 rubyDeep = vec3(0.68, 0.035, 0.025);
        vec3 scarletBright = vec3(1.0, 0.24, 0.04);
        vec3 goldEdge = vec3(1.0, 0.68, 0.18);

        vec3 col = mix(rubyDeep, scarletBright, 0.35 + 0.65 * vUv.x);
        col = mix(col, goldEdge, rimGlow * 0.55);

        float alpha = clamp(edgeFade * (0.48 + rimGlow * 0.38), 0.0, 0.78);
        gl_FragColor = vec4(col * (0.60 + uEnergy * 0.30), alpha);
      }
    `,
  });
  disposables.push(ribbonMat);

  const r = ORB_RADIUS;
  const ribbonSpecs: Array<{ pts: Array<[number, number, number]>; width: number }> = [
    {
      // Lower-left sweeping upward across heart toward top-right crest
      pts: [
        [-0.48 * r, -0.52 * r, 0.12 * r],
        [-0.28 * r, -0.14 * r, 0.36 * r],
        [0.02 * r, 0.24 * r, 0.28 * r],
        [0.32 * r, 0.58 * r, 0.08 * r],
      ],
      width: 0.32 * r,
    },
    {
      // Center-bottom curling gracefully around the right side
      pts: [
        [-0.12 * r, -0.58 * r, -0.18 * r],
        [0.24 * r, -0.26 * r, 0.24 * r],
        [0.44 * r, 0.14 * r, 0.16 * r],
        [0.14 * r, 0.54 * r, -0.16 * r],
      ],
      width: 0.28 * r,
    },
    {
      // Inner deep-crimson back veil adding 3D depth parallax
      pts: [
        [-0.52 * r, 0.18 * r, -0.26 * r],
        [-0.18 * r, -0.22 * r, -0.34 * r],
        [0.26 * r, -0.36 * r, -0.20 * r],
        [0.48 * r, 0.05 * r, -0.22 * r],
      ],
      width: 0.30 * r,
    },
  ];

  for (let i = 0; i < ribbonSpecs.length; i++) {
    const rGeo = createRubyRibbonGeometry(ribbonSpecs[i].pts, ribbonSpecs[i].width);
    disposables.push(rGeo);
    const rMesh = new THREE.Mesh(rGeo, ribbonMat);
    rMesh.name = `OrbRubyRibbon_${i}`;
    rMesh.renderOrder = 5;
    innerGroup.add(rMesh);
  }

  // =========================================================================
  // 2. SIGNATURE INNER-RIGHT GLOWING MOLTEN-GOLD EMBER POCKET (Soft Luminous 3D Cluster)
  // =========================================================================
  const pocketGeo = createOrganicSculptedGeo(ORB_RADIUS * 0.26, 32, 24, 4.7, 0.08);
  disposables.push(pocketGeo);

  const pocketMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uEnergy: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalWorld;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uEnergy;
      varying vec3 vNormalWorld;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }

      void main() {
        vec3 N = normalize(vNormalWorld);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 P = normalize(vLocalPos);
        float ndotv = clamp(dot(N, V), 0.0, 1.0);

        // Effervescent sparkling molten-gold light cluster melting softly into the ruby heart
        float b1 = noise(P * 7.0 + vec3(0.0, -uTime * 0.32, uTime * 0.18));
        float b2 = noise(P * 16.0 + vec3(uTime * 0.18, -uTime * 0.42, 0.0));
        float sparkle = smoothstep(0.58, 0.90, b2);

        float softCore = pow(ndotv, 1.65);
        vec3 orangeGlow = vec3(0.95, 0.36, 0.04);
        vec3 richGold = vec3(1.0, 0.72, 0.18);
        vec3 creamSpark = vec3(1.0, 0.95, 0.70);

        vec3 col = mix(orangeGlow, richGold, smoothstep(0.2, 0.85, b1 * 0.5 + softCore * 0.65));
        col += creamSpark * sparkle * (0.42 + softCore * 0.45);

        float alpha = clamp(softCore * (0.48 + b1 * 0.30) + sparkle * softCore * 0.42, 0.0, 0.85);
        gl_FragColor = vec4(col * (0.48 + uEnergy * 0.28), alpha);
      }
    `,
  });
  disposables.push(pocketMat);

  const pocketMesh = new THREE.Mesh(pocketGeo, pocketMat);
  pocketMesh.name = 'OrbGoldenEmberPocket';
  pocketMesh.position.set(0.38 * r, 0.15 * r, 0.34 * r);
  pocketMesh.scale.set(0.92, 1.15, 0.85);
  pocketMesh.renderOrder = 6;
  innerGroup.add(pocketMesh);

  // =========================================================================
  // 3. INNER GLASS MOLTEN-GOLD CREST, LEFT FLARE & SHATTERED RIM CAUSTICS
  // (100% transparent everywhere else — zero milky veil!)
  // =========================================================================
  const causticShellGeo = new THREE.SphereGeometry(ORB_RADIUS * 0.986, 56, 56);
  disposables.push(causticShellGeo);

  const causticShellMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uEnergy: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalWorld;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uEnergy;
      varying vec3 vNormalWorld;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }

      float fbm(vec3 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.1 + vec3(0.17, -0.23, 0.31);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 N = normalize(vNormalWorld);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 P = normalize(vLocalPos);
        float ndotv = clamp(dot(N, V), 0.0, 1.0);
        float rimBand = pow(1.0 - ndotv, 2.2);

        float nCoarse = fbm(P * 4.5 + vec3(0.0, -uTime * 0.16, uTime * 0.1));
        float nFine = fbm(P * 12.0 + vec3(uTime * 0.1, -uTime * 0.24, 0.0));
        float nSpark = noise(P * 24.0 + vec3(-uTime * 0.15, uTime * 0.18, 0.0));

        // Landmark A: Sculpted organic molten-gold crown hugging the top-right curve of the glass dome
        vec3 crestDir = normalize(vec3(0.24, 0.89, 0.38));
        float crestDot = dot(P, crestDir) + (nCoarse - 0.5) * 0.34 + (nFine - 0.5) * 0.14;
        float crestWarm = smoothstep(0.60, 0.88, crestDot) * (0.42 + rimBand * 0.9);
        float crestHot = smoothstep(0.76, 0.95, crestDot) * (0.55 + rimBand * 0.85);

        // Landmark C: Crisp molten-gold reflection flare along the mid-left glass edge
        vec3 leftDir = normalize(vec3(-0.88, -0.06, 0.46));
        float leftDot = dot(P, leftDir) + (nFine - 0.5) * 0.24;
        float leftFlare = smoothstep(0.78, 0.95, leftDot) * (0.35 + rimBand * 1.25);

        // Landmark D: Scattered golden-amber caustic flecks hugging lower-left & lower-right rim
        vec3 botLeftDir = normalize(vec3(-0.46, -0.78, 0.42));
        vec3 botRightDir = normalize(vec3(0.48, -0.72, 0.48));
        float lowerZone = smoothstep(0.55, 0.92, max(dot(P, botLeftDir), dot(P, botRightDir)));
        float goldFlecks = smoothstep(0.62, 0.88, nFine * 0.55 + nSpark * 0.45) * lowerZone * (0.28 + rimBand * 1.35);

        // Delicate rim micro-caustics along entire glass curvature
        float rimCaustics = smoothstep(0.74, 0.94, nFine) * pow(1.0 - ndotv, 3.2);

        vec3 fieryAmber = vec3(0.98, 0.46, 0.08);
        vec3 moltenGold = vec3(1.0, 0.78, 0.28);
        vec3 creamHighlight = vec3(1.0, 0.94, 0.68);

        vec3 col = fieryAmber * (crestWarm * 0.52 + leftFlare * 0.38);
        col += moltenGold * (crestHot * 0.62 + leftFlare * 0.52 + goldFlecks * 0.78 + rimCaustics * 0.55);
        col += creamHighlight * (pow(crestHot, 2.0) * 0.58 + pow(leftFlare, 2.0) * 0.42 + pow(goldFlecks, 1.8) * 0.45);

        float scale = 0.56 + uEnergy * 0.32;
        float alpha = clamp(
          crestWarm * 0.5 + crestHot * 0.55 + leftFlare * 0.65 + goldFlecks * 0.75 + rimCaustics * 0.5,
          0.0,
          0.95
        );
        gl_FragColor = vec4(col * scale, alpha);
      }
    `,
  });
  disposables.push(causticShellMat);

  const causticShellMesh = new THREE.Mesh(causticShellGeo, causticShellMat);
  causticShellMesh.name = 'OrbMoltenGlassCaustics';
  causticShellMesh.renderOrder = 7;
  group.add(causticShellMesh);

  // =========================================================================
  // 4. OPTICALLY CLEAR, HIGH-GLOSS CRYSTAL BUBBLE OUTER GLASS SHELL
  // (0% milky haze in center! Crisp wet-glass reflections + razor Fresnel rim)
  // =========================================================================
  const glassShellGeo = new THREE.SphereGeometry(ORB_RADIUS, 64, 64);
  disposables.push(glassShellGeo);

  const glassShellMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    blending: THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uEnergy: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalWorld;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uEnergy;
      varying vec3 vNormalWorld;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;

      void main() {
        vec3 N = normalize(vNormalWorld);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 R = reflect(-V, N);
        float ndotv = clamp(dot(N, V), 0.0, 1.0);

        // Authentic Schlick Fresnel for clear blown glass (IOR 1.52 -> F0 = 0.043)
        float fresnelBroad = pow(1.0 - ndotv, 3.4);
        float fresnelRazor = pow(1.0 - ndotv, 7.5);
        // Subtle inner refractive glass wall band right inside the outer contour
        float glassWallRing = smoothstep(0.06, 0.24, 1.0 - ndotv) * smoothstep(0.62, 0.16, ndotv);

        // Sleek curved glossy glass canopy reflections (environment-driven, NOT a flat studio dot!)
        // Curved arc 1: glossy upper-left twilight sky gleam hugging the glass bubble curve
        float skyArcLeft = smoothstep(0.58, 0.94, dot(R, normalize(vec3(-0.62, 0.64, 0.45)))) * (0.16 + fresnelBroad * 0.95);
        // Curved arc 2: sharp glossy upper-right amber-gold sky reflection
        float skyArcRight = smoothstep(0.68, 0.96, dot(R, normalize(vec3(0.32, 0.86, 0.39)))) * (0.22 + fresnelBroad * 0.9);
        // Subtle horizon/stream bounce reflection along bottom glass curve
        float streamBounce = smoothstep(0.55, 0.92, dot(R, normalize(vec3(-0.08, -0.78, 0.62)))) * fresnelBroad;

        // Crisp glossy wet-glass specular sheen
        vec3 keyLight = normalize(vec3(0.28, 0.86, 0.44));
        vec3 H1 = normalize(keyLight + V);
        float wetSpec = pow(max(0.0, dot(N, H1)), 140.0);

        // Subtle warm-ivory/gold-rose crystal dispersion along the razor-sharp glass contour
        vec3 glassEdgeWarm = vec3(1.0, 0.84, 0.54);
        vec3 glassWallTint = vec3(0.95, 0.48, 0.24);
        vec3 skySheenCol = vec3(1.0, 0.92, 0.78);

        vec3 col = glassWallTint * (glassWallRing * 0.38 + fresnelBroad * 0.45);
        col += glassEdgeWarm * (fresnelRazor * 1.15 + streamBounce * 0.55);
        col += skySheenCol * (skyArcLeft * 0.55 + skyArcRight * 0.68 + wetSpec * 0.95);

        // Optically crystal clear center (alpha ~ 0.0), rising sharply ONLY on glossy reflections & glass rim!
        float alpha = clamp(
          glassWallRing * 0.12 +
          fresnelBroad * 0.28 +
          fresnelRazor * 0.78 +
          skyArcLeft * 0.34 +
          skyArcRight * 0.42 +
          streamBounce * 0.24 +
          wetSpec * 0.75,
          0.0,
          0.92
        );

        float scale = 0.62 + uEnergy * 0.30;
        gl_FragColor = vec4(col * scale, alpha);
      }
    `,
  });
  disposables.push(glassShellMat);

  const glassShellMesh = new THREE.Mesh(glassShellGeo, glassShellMat);
  glassShellMesh.name = 'OrbCrystalGlassShell';
  glassShellMesh.renderOrder = 8;
  group.add(glassShellMesh);

  // =========================================================================
  // 5. SUSPENDED INTERNAL & RIM GOLDEN SPARKLE FLECKS
  // =========================================================================
  const sparkCount = 116;
  const rng = createSeededRandom(314159);
  const sparkPositions = new Float32Array(sparkCount * 3);
  const sparkBaseAngles = new Float32Array(sparkCount * 3);
  const sparkRadii = new Float32Array(sparkCount);

  for (let i = 0; i < sparkCount; i++) {
    const theta = rng() * Math.PI * 2;
    const phi = Math.acos(2 * rng() - 1);
    // Mix of interior suspended gold motes (0.68..0.94 R) and delicate rim sparks (0.98..1.16 R)
    const isInternal = i < 52;
    const radius = isInternal
      ? ORB_RADIUS * (0.66 + rng() * 0.28)
      : ORB_RADIUS * (0.98 + rng() * 0.2);

    sparkBaseAngles[i * 3] = theta;
    sparkBaseAngles[i * 3 + 1] = phi;
    sparkBaseAngles[i * 3 + 2] = (rng() * 0.28 + 0.08) * (rng() > 0.5 ? 1 : -1);
    sparkRadii[i] = radius;

    sparkPositions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    sparkPositions[i * 3 + 1] = radius * Math.cos(phi);
    sparkPositions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
  }

  const sparkGeo = new THREE.BufferGeometry();
  const sparkPosAttr = new THREE.BufferAttribute(sparkPositions, 3);
  sparkGeo.setAttribute('position', sparkPosAttr);
  disposables.push(sparkGeo);

  const sparkMat = new THREE.PointsMaterial({
    map: glowSpriteMap,
    color: new THREE.Color('#ffd36e'),
    size: 0.12,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  disposables.push(sparkMat);

  const sparks = new THREE.Points(sparkGeo, sparkMat);
  sparks.renderOrder = 9;
  group.add(sparks);

  // =========================================================================
  // 6. SUBTLE VOLUMETRIC ROSE-AMBER ATMOSPHERIC HALO BEHIND THE GLASS ORB
  // =========================================================================
  const innerHaloMat = new THREE.SpriteMaterial({
    map: glowSpriteMap,
    color: new THREE.Color('#d45a1a'),
    transparent: true,
    opacity: 0.26,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(innerHaloMat);
  const innerHalo = new THREE.Sprite(innerHaloMat);
  innerHalo.scale.set(ORB_RADIUS * 3.9, ORB_RADIUS * 3.9, 1);
  innerHalo.position.set(0.08, 0.18, -0.35);
  innerHalo.renderOrder = 4;
  group.add(innerHalo);

  const outerAuraMat = new THREE.SpriteMaterial({
    map: glowSpriteMap,
    color: new THREE.Color('#a82e24'),
    transparent: true,
    opacity: 0.18,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(outerAuraMat);
  const outerAura = new THREE.Sprite(outerAuraMat);
  outerAura.scale.set(ORB_RADIUS * 8.4, ORB_RADIUS * 7.6, 1);
  outerAura.position.set(0, 0.15, -0.65);
  outerAura.renderOrder = 3;
  group.add(outerAura);

  // =========================================================================
  // PER-FRAME ANIMATION UPDATE
  // =========================================================================
  const update = (elapsed: number, energyMultiplier: number) => {
    rubyHeartMat.uniforms.uTime.value = elapsed;
    rubyHeartMat.uniforms.uEnergy.value = energyMultiplier;
    ribbonMat.uniforms.uTime.value = elapsed;
    ribbonMat.uniforms.uEnergy.value = energyMultiplier;
    pocketMat.uniforms.uTime.value = elapsed;
    pocketMat.uniforms.uEnergy.value = energyMultiplier;
    causticShellMat.uniforms.uTime.value = elapsed;
    causticShellMat.uniforms.uEnergy.value = energyMultiplier;
    glassShellMat.uniforms.uTime.value = elapsed;
    glassShellMat.uniforms.uEnergy.value = energyMultiplier;

    // Gentle weightless levitation & subtle inner-sculpture breathing motion
    group.position.y = ORB_CENTER.y + Math.sin(elapsed * 0.85) * 0.085;
    innerGroup.rotation.y = Math.sin(elapsed * 0.24) * 0.18;
    innerGroup.rotation.z = Math.cos(elapsed * 0.19) * 0.06;

    const haloScale = 1 + Math.sin(elapsed * 1.4) * 0.03;
    innerHalo.scale.set(
      ORB_RADIUS * 3.9 * haloScale * (0.88 + energyMultiplier * 0.12),
      ORB_RADIUS * 3.9 * haloScale * (0.88 + energyMultiplier * 0.12),
      1
    );
    innerHaloMat.opacity = Math.min(0.42, 0.25 * energyMultiplier);
    outerAuraMat.opacity = Math.min(0.3, 0.17 * energyMultiplier);

    const arr = sparkPosAttr.array as Float32Array;
    for (let i = 0; i < sparkCount; i++) {
      const theta = sparkBaseAngles[i * 3] + elapsed * sparkBaseAngles[i * 3 + 2];
      const phi = sparkBaseAngles[i * 3 + 1] + Math.sin(elapsed * 0.55 + i) * 0.09;
      const rad = sparkRadii[i] + Math.sin(elapsed * 1.15 + i * 0.7) * 0.04;
      arr[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
      arr[i * 3 + 1] = rad * Math.cos(phi);
      arr[i * 3 + 2] = rad * Math.sin(phi) * Math.sin(theta);
    }
    sparkPosAttr.needsUpdate = true;
  };

  const dispose = () => {
    for (const d of disposables) {
      d.dispose();
    }
  };

  return { group, update, dispose };
}
