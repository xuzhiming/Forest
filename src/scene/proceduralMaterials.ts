import * as THREE from 'three';
import { createSeededRandom, ORB_CENTER } from './sceneConfig';
import BARK_TEXTURE_URL from '../assets/images/tex_ancient_bark_1796889005432.jpg';
import ROCK_TEXTURE_URL from '../assets/images/tex_mossy_basalt_1796889006536.jpg';
import FLOOR_TEXTURE_URL from '../assets/images/tex_forest_floor_1796889006859.jpg';

export interface ProceduralTextureBundle {
  barkColor: THREE.Texture;
  barkNormal: THREE.CanvasTexture;
  barkRoughness: THREE.CanvasTexture;
  rockColor: THREE.Texture;
  rockNormal: THREE.CanvasTexture;
  rockRoughness: THREE.CanvasTexture;
  groundColor: THREE.Texture;
  groundNormal: THREE.CanvasTexture;
  groundRoughness: THREE.CanvasTexture;
  leafClusterMap: THREE.CanvasTexture;
  fernFrondMap: THREE.CanvasTexture;
  broadLeafMap: THREE.CanvasTexture;
  flowerPetalMap: THREE.CanvasTexture;
  glowSpriteMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

function configureTexture<T extends THREE.Texture>(
  tex: T,
  anisotropy: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1
): T {
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  if (tex instanceof THREE.CanvasTexture || tex.image) {
    tex.needsUpdate = true;
  }
  return tex;
}

/**
 * Derives a tangent-space normal map and roughness map directly from a loaded
 * photographic albedo image using a Sobel height-gradient filter so surface relief
 * matches every bark fissure, mossy stone crack, and fallen leaf pixel-for-pixel.
 */
function populateDerivedMapsFromImage(
  img: HTMLImageElement,
  normalCanvas: HTMLCanvasElement,
  roughCanvas: HTMLCanvasElement,
  normalTex: THREE.CanvasTexture,
  roughTex: THREE.CanvasTexture,
  normalStrength: number,
  roughBase: number,
  roughVariance: number
): void {
  const size = normalCanvas.width;
  const tmpCanvas = document.createElement('canvas');
  tmpCanvas.width = size;
  tmpCanvas.height = size;
  const tmpCtx = tmpCanvas.getContext('2d')!;
  tmpCtx.drawImage(img, 0, 0, size, size);
  const src = tmpCtx.getImageData(0, 0, size, size).data;

  const height = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    const r = src[i * 4] / 255;
    const g = src[i * 4 + 1] / 255;
    const b = src[i * 4 + 2] / 255;
    height[i] = r * 0.299 + g * 0.587 + b * 0.114;
  }

  const nCtx = normalCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(size, size);
  const nData = nImg.data;

  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);
  const rData = rImg.data;

  const sample = (x: number, y: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return height[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const c = sample(x, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * normalStrength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * normalStrength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      nData[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      nData[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      nData[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      nData[idx + 3] = 255;

      // Greenish moss patches are rougher; darker wet rock/bark ridges are glossier
      const greenness = Math.max(0, src[idx + 1] - Math.max(src[idx], src[idx + 2])) / 255;
      const roughVal = THREE.MathUtils.clamp(
        roughBase + (0.5 - c) * roughVariance + greenness * 0.45,
        0.18,
        0.96
      );
      const rv = Math.round(roughVal * 255);
      rData[idx] = rv;
      rData[idx + 1] = rv;
      rData[idx + 2] = rv;
      rData[idx + 3] = 255;
    }
  }

  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  normalTex.needsUpdate = true;
  roughTex.needsUpdate = true;
}

function createMaterialTextureSet(
  loader: THREE.TextureLoader,
  url: string,
  anisotropy: number,
  repeatX: number,
  repeatY: number,
  normalStrength: number,
  roughBase: number,
  roughVariance: number
): {
  color: THREE.Texture;
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const mapSize = 256;
  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = mapSize;
  normalCanvas.height = mapSize;
  const nCtx = normalCanvas.getContext('2d')!;
  nCtx.fillStyle = '#8080ff';
  nCtx.fillRect(0, 0, mapSize, mapSize);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = mapSize;
  roughCanvas.height = mapSize;
  const rCtx = roughCanvas.getContext('2d')!;
  const rv = Math.round(roughBase * 255);
  rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
  rCtx.fillRect(0, 0, mapSize, mapSize);

  const normal = configureTexture(
    new THREE.CanvasTexture(normalCanvas),
    anisotropy,
    false,
    repeatX,
    repeatY
  );
  const roughness = configureTexture(
    new THREE.CanvasTexture(roughCanvas),
    anisotropy,
    false,
    repeatX,
    repeatY
  );

  const color = loader.load(url, (loadedTex) => {
    const img = loadedTex.image as HTMLImageElement | undefined;
    if (img && img.width > 0) {
      populateDerivedMapsFromImage(
        img,
        normalCanvas,
        roughCanvas,
        normal,
        roughness,
        normalStrength,
        roughBase,
        roughVariance
      );
    }
  });
  configureTexture(color, anisotropy, true, repeatX, repeatY);

  return { color, normal, roughness };
}

/**
 * Draws a single realistic botanical lobed autumn maple/oak leaf with serrated contour and venation.
 */
function drawRealisticAutumnLeaf(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  rot: number,
  lum: number,
  isMaple: boolean
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.scale(scale, scale);

  const grad = ctx.createRadialGradient(0, 4, 2, 0, -4, 34);
  grad.addColorStop(0, `rgb(${Math.max(85, lum - 62)}, ${Math.max(75, lum - 68)}, ${Math.max(70, lum - 72)})`);
  grad.addColorStop(0.55, `rgb(${lum}, ${Math.max(90, lum - 12)}, ${Math.max(85, lum - 18)})`);
  grad.addColorStop(1, `rgb(${Math.min(255, lum + 32)}, ${Math.min(255, lum + 24)}, ${Math.min(255, lum + 16)})`);
  ctx.fillStyle = grad;

  ctx.beginPath();
  if (isMaple) {
    // Authentic 5-lobed palmate maple leaf silhouette
    ctx.moveTo(0, 14);
    ctx.lineTo(-10, 12);
    ctx.lineTo(-22, 16);
    ctx.lineTo(-16, 4);
    ctx.lineTo(-30, -2);
    ctx.lineTo(-14, -8);
    ctx.lineTo(-18, -22);
    ctx.lineTo(-6, -15);
    ctx.lineTo(0, -34);
    ctx.lineTo(6, -15);
    ctx.lineTo(18, -22);
    ctx.lineTo(14, -8);
    ctx.lineTo(30, -2);
    ctx.lineTo(16, 4);
    ctx.lineTo(22, 16);
    ctx.lineTo(10, 12);
    ctx.closePath();
  } else {
    // Organic serrated forest beech/birch leaf
    ctx.moveTo(0, 22);
    ctx.bezierCurveTo(-18, 12, -20, -10, 0, -30);
    ctx.bezierCurveTo(20, -10, 18, 12, 0, 22);
    ctx.closePath();
  }
  ctx.fill();

  // Subtle dark leaf outline & fine botanical veins for crisp depth
  ctx.strokeStyle = 'rgba(42, 16, 12, 0.36)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 240, 220, 0.32)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(0, 14);
  ctx.lineTo(0, -28);
  ctx.moveTo(0, 2);
  ctx.lineTo(-18, -4);
  ctx.moveTo(0, 2);
  ctx.lineTo(18, -4);
  ctx.moveTo(0, -8);
  ctx.lineTo(-12, -18);
  ctx.moveTo(0, -8);
  ctx.lineTo(12, -18);
  ctx.stroke();

  ctx.restore();
}

export function createProceduralTextures(
  renderer: THREE.WebGLRenderer
): ProceduralTextureBundle {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const rng = createSeededRandom(91337);
  const loader = new THREE.TextureLoader();

  // 1. Photorealistic Hosted PBR Material Textures + Derived Normal & Roughness Maps
  const barkSet = createMaterialTextureSet(
    loader,
    BARK_TEXTURE_URL,
    maxAniso,
    2,
    4,
    3.6,
    0.86,
    0.22
  );
  const rockSet = createMaterialTextureSet(
    loader,
    ROCK_TEXTURE_URL,
    maxAniso,
    1.5,
    1.5,
    3.2,
    0.42,
    0.34
  );
  const groundSet = createMaterialTextureSet(
    loader,
    FLOOR_TEXTURE_URL,
    maxAniso,
    14,
    14,
    2.8,
    0.82,
    0.24
  );

  // 2. High-Resolution 512x512 Botanical Autumn Branchlet Spray (Realistic Lobed Leaves + Woody Twigs)
  const leafSize = 512;
  const leafCanvas = document.createElement('canvas');
  leafCanvas.width = leafSize;
  leafCanvas.height = leafSize;
  const lCtx = leafCanvas.getContext('2d')!;
  lCtx.clearRect(0, 0, leafSize, leafSize);

  // Fine branching woody twigs underneath the leaves
  lCtx.strokeStyle = 'rgba(38, 16, 15, 0.92)';
  lCtx.lineCap = 'round';
  const twigLines: Array<[number, number, number, number, number]> = [
    [256, 490, 256, 72, 7],
    [256, 370, 118, 240, 4.5],
    [256, 355, 392, 232, 4.5],
    [256, 260, 128, 130, 3.5],
    [256, 245, 384, 120, 3.5],
    [168, 290, 82, 295, 2.5],
    [344, 280, 434, 286, 2.5],
  ];
  for (const [x1, y1, x2, y2, w] of twigLines) {
    lCtx.lineWidth = w;
    lCtx.beginPath();
    lCtx.moveTo(x1, y1);
    lCtx.quadraticCurveTo((x1 + x2) * 0.5 + (rng() - 0.5) * 28, (y1 + y2) * 0.5, x2, y2);
    lCtx.stroke();
  }

  // 56 layered realistic lobed maple & woodland leaves distributed organically along twigs
  for (let i = 0; i < 56; i++) {
    const angle = rng() * Math.PI * 2;
    const rad = Math.pow(rng(), 0.68) * 195;
    const cx = 256 + Math.cos(angle) * rad;
    const cy = 248 + Math.sin(angle) * rad * 0.96;
    const scale = 0.72 + rng() * 0.72;
    const rot = angle + Math.PI * 0.5 + (rng() - 0.5) * 1.1;
    const lum = Math.floor(155 + rng() * 92);
    drawRealisticAutumnLeaf(lCtx, cx, cy, scale, rot, lum, rng() > 0.3);
  }

  const leafClusterMap = new THREE.CanvasTexture(leafCanvas);
  leafClusterMap.colorSpace = THREE.SRGBColorSpace;
  leafClusterMap.anisotropy = maxAniso;
  leafClusterMap.needsUpdate = true;

  // 3. High-Res 512x512 Photorealistic Pinnate Forest Fern Frond Texture
  const fernCanvas = document.createElement('canvas');
  fernCanvas.width = 512;
  fernCanvas.height = 512;
  const fCtx = fernCanvas.getContext('2d')!;
  fCtx.clearRect(0, 0, 512, 512);

  // Central rachis stem tapering to apex
  const stemGrad = fCtx.createLinearGradient(256, 504, 256, 18);
  stemGrad.addColorStop(0, '#5a6345');
  stemGrad.addColorStop(0.5, '#96a882');
  stemGrad.addColorStop(1, '#d2dfc2');
  fCtx.strokeStyle = stemGrad;
  fCtx.lineCap = 'round';
  for (let s = 0; s < 16; s++) {
    const t0 = s / 16;
    const t1 = (s + 1) / 16;
    fCtx.lineWidth = THREE.MathUtils.lerp(7, 1.5, t0);
    fCtx.beginPath();
    fCtx.moveTo(256 + Math.sin(t0 * 2.2) * 5, THREE.MathUtils.lerp(502, 20, t0));
    fCtx.lineTo(256 + Math.sin(t1 * 2.2) * 5, THREE.MathUtils.lerp(502, 20, t1));
    fCtx.stroke();
  }

  // 26 pairs of finely serrated fern pinnae tapering gracefully toward the tip
  const pinnaPairs = 26;
  for (let i = 0; i < pinnaPairs; i++) {
    const t = i / (pinnaPairs - 1);
    const y = THREE.MathUtils.lerp(468, 34, t);
    const xBase = 256 + Math.sin(t * 2.2) * 5;
    // Natural fern silhouette envelope (widest around lower-mid third, tapering cleanly to tip)
    const envelope = Math.sin(Math.pow(t, 0.72) * Math.PI) * (1 - t * 0.25) + (1 - t) * 0.14;
    const len = 18 + envelope * 195;

    for (const side of [-1, 1]) {
      const tilt = side * (1.26 - t * 0.45);
      fCtx.save();
      fCtx.translate(xBase, y);
      fCtx.rotate(tilt);

      // Pinna sub-stem
      fCtx.strokeStyle = 'rgba(130, 148, 118, 0.75)';
      fCtx.lineWidth = Math.max(1, 2.2 * (1 - t * 0.6));
      fCtx.beginPath();
      fCtx.moveTo(0, 0);
      fCtx.lineTo(0, -len);
      fCtx.stroke();

      // Tiny serrated pinnule lobes along each pinna
      const subLobes = Math.max(3, Math.floor(len / 13));
      for (let k = 0; k < subLobes; k++) {
        const u = k / subLobes;
        const ly = -u * len;
        const lw = (1 - u * 0.78) * (7.5 + (1 - t) * 4.5);
        const lh = (1 - u * 0.65) * 9.5;
        const shade = Math.floor(175 + u * 55 + (1 - t) * 20);
        fCtx.fillStyle = `rgb(${shade}, ${Math.min(255, shade + 12)}, ${Math.max(130, shade - 8)})`;

        for (const subSide of [-1, 1]) {
          fCtx.beginPath();
          fCtx.ellipse(subSide * lw * 0.55, ly, lw * 0.65, lh * 0.46, subSide * 0.35, 0, Math.PI * 2);
          fCtx.fill();
        }
      }
      fCtx.restore();
    }
  }

  const fernFrondMap = new THREE.CanvasTexture(fernCanvas);
  fernFrondMap.colorSpace = THREE.SRGBColorSpace;
  fernFrondMap.anisotropy = maxAniso;
  fernFrondMap.needsUpdate = true;

  // 4. High-Res 512x512 Photorealistic Single Botanical Broadleaf (for 3D cupped/arched shrub foliage)
  const blCanvas = document.createElement('canvas');
  blCanvas.width = 512;
  blCanvas.height = 512;
  const blCtx = blCanvas.getContext('2d')!;
  blCtx.clearRect(0, 0, 512, 512);

  // Petiole stem
  blCtx.strokeStyle = '#6c767c';
  blCtx.lineWidth = 10;
  blCtx.lineCap = 'round';
  blCtx.beginPath();
  blCtx.moveTo(256, 504);
  blCtx.lineTo(256, 435);
  blCtx.stroke();

  // Realistic organic broadleaf blade with subtly wavy botanical margins
  const blGrad = blCtx.createLinearGradient(110, 445, 390, 40);
  blGrad.addColorStop(0, '#78848c');
  blGrad.addColorStop(0.32, '#bbc8d0');
  blGrad.addColorStop(0.68, '#e3ecef');
  blGrad.addColorStop(1, '#ffffff');
  blCtx.fillStyle = blGrad;

  blCtx.beginPath();
  blCtx.moveTo(256, 444);
  blCtx.bezierCurveTo(132, 412, 86, 265, 134, 152);
  blCtx.bezierCurveTo(166, 78, 224, 42, 256, 18);
  blCtx.bezierCurveTo(288, 42, 346, 78, 378, 152);
  blCtx.bezierCurveTo(426, 265, 380, 412, 256, 444);
  blCtx.closePath();
  blCtx.fill();

  // Subtle botanical edge shading
  blCtx.strokeStyle = 'rgba(40, 52, 60, 0.35)';
  blCtx.lineWidth = 4;
  blCtx.stroke();

  // Fine midrib and curving pinnate lateral veins
  blCtx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  blCtx.lineWidth = 5;
  blCtx.beginPath();
  blCtx.moveTo(256, 440);
  blCtx.lineTo(256, 36);
  blCtx.stroke();

  blCtx.lineWidth = 2.4;
  blCtx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  for (let v = 0; v < 7; v++) {
    const vy = 400 - v * 52;
    const span = Math.sin(((v + 0.8) / 8) * Math.PI) * 124;
    for (const side of [-1, 1]) {
      blCtx.beginPath();
      blCtx.moveTo(256, vy);
      blCtx.quadraticCurveTo(256 + side * span * 0.55, vy - 18, 256 + side * span, vy - 54);
      blCtx.stroke();
    }
  }

  const broadLeafMap = new THREE.CanvasTexture(blCanvas);
  broadLeafMap.colorSpace = THREE.SRGBColorSpace;
  broadLeafMap.anisotropy = maxAniso;
  broadLeafMap.needsUpdate = true;

  // 5. Realistic Veined Wildflower Petal Texture (used on 3D cupped flower petals)
  const flCanvas = document.createElement('canvas');
  flCanvas.width = 256;
  flCanvas.height = 256;
  const flCtx = flCanvas.getContext('2d')!;
  flCtx.clearRect(0, 0, 256, 256);

  const pGrad = flCtx.createLinearGradient(128, 246, 128, 16);
  pGrad.addColorStop(0, '#805270');
  pGrad.addColorStop(0.28, '#d4b8c8');
  pGrad.addColorStop(0.75, '#f6ecf2');
  pGrad.addColorStop(1, '#ffffff');
  flCtx.fillStyle = pGrad;

  flCtx.beginPath();
  flCtx.moveTo(128, 244);
  flCtx.bezierCurveTo(60, 200, 32, 92, 86, 30);
  flCtx.quadraticCurveTo(128, 8, 170, 30);
  flCtx.bezierCurveTo(224, 92, 196, 200, 128, 244);
  flCtx.closePath();
  flCtx.fill();

  // Delicate petal veins
  flCtx.strokeStyle = 'rgba(255,255,255,0.34)';
  flCtx.lineWidth = 2;
  for (let i = -2; i <= 2; i++) {
    flCtx.beginPath();
    flCtx.moveTo(128, 240);
    flCtx.quadraticCurveTo(128 + i * 22, 130, 128 + i * 34, 34);
    flCtx.stroke();
  }

  const flowerPetalMap = new THREE.CanvasTexture(flCanvas);
  flowerPetalMap.colorSpace = THREE.SRGBColorSpace;
  flowerPetalMap.anisotropy = maxAniso;
  flowerPetalMap.needsUpdate = true;

  // 6. Smooth Radial Glow Sprite (for orb corona, canopy sun-gaps, embers)
  const glCanvas = document.createElement('canvas');
  glCanvas.width = 256;
  glCanvas.height = 256;
  const glCtx = glCanvas.getContext('2d')!;
  const radGrad = glCtx.createRadialGradient(128, 128, 0, 128, 128, 128);
  radGrad.addColorStop(0.0, 'rgba(255, 255, 240, 1.0)');
  radGrad.addColorStop(0.18, 'rgba(255, 214, 130, 0.82)');
  radGrad.addColorStop(0.45, 'rgba(255, 118, 42, 0.34)');
  radGrad.addColorStop(0.74, 'rgba(186, 46, 52, 0.1)');
  radGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  glCtx.fillStyle = radGrad;
  glCtx.fillRect(0, 0, 256, 256);

  const glowSpriteMap = new THREE.CanvasTexture(glCanvas);
  glowSpriteMap.colorSpace = THREE.SRGBColorSpace;
  glowSpriteMap.needsUpdate = true;

  // 7. Contact Shadow Disc
  const csCanvas = document.createElement('canvas');
  csCanvas.width = 128;
  csCanvas.height = 128;
  const csCtx = csCanvas.getContext('2d')!;
  const csGrad = csCtx.createRadialGradient(64, 64, 4, 64, 64, 60);
  csGrad.addColorStop(0, 'rgba(8, 2, 5, 0.85)');
  csGrad.addColorStop(0.55, 'rgba(12, 3, 7, 0.38)');
  csGrad.addColorStop(1, 'rgba(12, 3, 7, 0)');
  csCtx.fillStyle = csGrad;
  csCtx.fillRect(0, 0, 128, 128);

  const contactShadowMap = new THREE.CanvasTexture(csCanvas);
  contactShadowMap.needsUpdate = true;

  return {
    barkColor: barkSet.color,
    barkNormal: barkSet.normal,
    barkRoughness: barkSet.roughness,
    rockColor: rockSet.color,
    rockNormal: rockSet.normal,
    rockRoughness: rockSet.roughness,
    groundColor: groundSet.color,
    groundNormal: groundSet.normal,
    groundRoughness: groundSet.roughness,
    leafClusterMap,
    fernFrondMap,
    broadLeafMap,
    flowerPetalMap,
    glowSpriteMap,
    contactShadowMap,
    dispose: () => {
      barkSet.color.dispose();
      barkSet.normal.dispose();
      barkSet.roughness.dispose();
      rockSet.color.dispose();
      rockSet.normal.dispose();
      rockSet.roughness.dispose();
      groundSet.color.dispose();
      groundSet.normal.dispose();
      groundSet.roughness.dispose();
      leafClusterMap.dispose();
      fernFrondMap.dispose();
      broadLeafMap.dispose();
      flowerPetalMap.dispose();
      glowSpriteMap.dispose();
      contactShadowMap.dispose();
    },
  };
}

/**
 * Dusky Violet-Plum & Sunset Apricot Forest Sky Dome Shader.
 */
export function createSkyDomeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTopColor: { value: new THREE.Color('#251026') },
      uMidColor: { value: new THREE.Color('#6d2a44') },
      uHorizonColor: { value: new THREE.Color('#e86f3a') },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform float uTime;
      varying vec3 vWorldDir;

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y * 0.95 + 0.14, 0.0, 1.0);

        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.02, 0.38, h));
        col = mix(col, uTopColor, smoothstep(0.32, 0.85, h));

        vec3 centerGlowDir = normalize(vec3(-0.04, 0.22, -1.0));
        float centerGlow = pow(max(0.0, dot(d, centerGlowDir)), 5.0);
        col += vec3(1.0, 0.56, 0.26) * centerGlow * 0.42;

        vec3 rightSunsetDir = normalize(vec3(0.58, 0.16, -0.8));
        float rightGlow = pow(max(0.0, dot(d, rightSunsetDir)), 7.0);
        col += vec3(1.0, 0.66, 0.36) * rightGlow * 0.55;

        vec3 leftCanopyDir = normalize(vec3(-0.55, 0.46, -0.68));
        float leftGlow = pow(max(0.0, dot(d, leftCanopyDir)), 8.0);
        col += vec3(1.0, 0.58, 0.22) * leftGlow * 0.35;

        float mistBand = sin(d.y * 16.0 + d.x * 3.0 + uTime * 0.08) * 0.5 + 0.5;
        col += uMidColor * mistBand * (1.0 - smoothstep(0.0, 0.42, h)) * 0.08;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Custom GLSL reflective forest stream shader.
 */
export function createStreamWaterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uOrbPos: { value: new THREE.Vector3(ORB_CENTER.x, ORB_CENTER.y, ORB_CENTER.z) },
      uOrbEnergy: { value: 1.0 },
      uFogColor: { value: new THREE.Color('#522138') },
      uFogDensity: { value: 0.036 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uOrbPos;
      uniform float uOrbEnergy;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying vec3 vWorldPos;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        float z = vWorldPos.z;
        float cx = sin(z * 0.24 - 0.35) * 0.92 - 0.15;
        float poolExpand = exp(-pow((z - 3.6) / 3.8, 2.0)) * 0.95;
        float hw = 1.35 + poolExpand;

        float edgeDist = abs(vWorldPos.x - cx) / hw;
        float bankMask = 1.0 - smoothstep(0.62, 1.12, edgeDist);
        float zMask = smoothstep(-7.5, -2.5, z) * (1.0 - smoothstep(7.8, 11.5, z));
        float alpha = bankMask * zMask;
        if (alpha < 0.01) discard;

        vec2 flowUv = vWorldPos.xz * vec2(1.35, 1.05) + vec2(0.0, -uTime * 0.42);
        float n1 = fbm(flowUv * 1.6);
        float n2 = fbm(flowUv * 3.1 + vec2(2.7, -uTime * 0.65));
        float ripple = (n1 - 0.5) * 0.55 + (n2 - 0.5) * 0.45;

        vec3 N = normalize(vec3(ripple * 0.36, 1.0, (n2 - 0.5) * 0.42));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 R = reflect(-V, N);

        vec3 toOrb = normalize(uOrbPos - vWorldPos);
        float spec = pow(max(0.0, dot(R, toOrb)), 36.0);
        float broadGlow = pow(max(0.0, dot(R, toOrb)), 5.0);

        // Narrower, ripple-broken reflection ribbon down the stream center
        float xAlign = exp(-pow((vWorldPos.x - cx + ripple * 0.95) * 1.15, 2.0));
        float poolHighlight = xAlign * smoothstep(-3.8, 2.2, z) * (1.0 - smoothstep(7.0, 10.6, z));

        // Broken water wave troughs keep dark reflective water visible between warm glints
        float waveCrest = smoothstep(0.42, 0.78, n1 * 0.5 + n2 * 0.5);
        float crispSparkle = smoothstep(0.64, 0.90, n2 * 0.6 + n1 * 0.4);

        vec3 deepWater = vec3(0.07, 0.025, 0.055);
        vec3 duskSkyReflect = vec3(0.24, 0.10, 0.18);
        vec3 emberReflect = vec3(0.56, 0.13, 0.04);
        vec3 goldReflect = vec3(0.84, 0.42, 0.09);
        vec3 softGlint = vec3(0.95, 0.68, 0.26);

        float fresnel = pow(1.0 - max(0.0, dot(V, N)), 3.2);
        vec3 col = mix(deepWater, duskSkyReflect, fresnel * 0.55 + (1.0 - waveCrest) * 0.12);

        // Subtle crimson-ember reflection diffused into rippling water
        float emberFactor = clamp((broadGlow * 0.52 + poolHighlight * 0.48) * (0.45 + waveCrest * 0.75), 0.0, 0.78);
        col = mix(col, emberReflect, emberFactor);

        // Restrained broken amber-gold wave-crest reflections (never blowing out to solid yellow)
        float energyScale = 0.55 + uOrbEnergy * 0.35;
        col += goldReflect * (poolHighlight * waveCrest * 0.36 + broadGlow * 0.16) * energyScale;
        col += softGlint * (spec * 0.48 + crispSparkle * poolHighlight * 0.42) * energyScale;

        float dist = length(cameraPosition - vWorldPos);
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(col, alpha * 0.9);
      }
    `,
  });
}

/**
 * Creates a PBR material with warm fiery Fresnel rim lighting and full normal/roughness support.
 */
export function createRimSilhouettedMaterial(options: {
  color: string;
  roughness: number;
  metalness?: number;
  rimColor: string;
  rimPower: number;
  rimStrength: number;
  map?: THREE.Texture;
  normalMap?: THREE.Texture;
  normalScale?: number;
  roughnessMap?: THREE.Texture;
  bumpMap?: THREE.Texture;
  bumpScale?: number;
}): THREE.MeshStandardMaterial {
  const matParams: THREE.MeshStandardMaterialParameters = {
    color: new THREE.Color(options.color),
    roughness: options.roughness,
    metalness: options.metalness ?? 0.04,
  };
  if (options.map) matParams.map = options.map;
  if (options.normalMap) {
    matParams.normalMap = options.normalMap;
    const ns = options.normalScale ?? 1.25;
    matParams.normalScale = new THREE.Vector2(ns, ns);
  }
  if (options.roughnessMap) matParams.roughnessMap = options.roughnessMap;
  if (options.bumpMap) {
    matParams.bumpMap = options.bumpMap;
    matParams.bumpScale = options.bumpScale ?? 0.08;
  }

  const mat = new THREE.MeshStandardMaterial(matParams);

  const rimColorVec = new THREE.Color(options.rimColor);
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = { value: rimColorVec };
    shader.uniforms.uRimPower = { value: options.rimPower };
    shader.uniforms.uRimStrength = { value: options.rimStrength };
    shader.uniforms.uOrbDir = { value: new THREE.Vector3(-0.35, 0.55, -0.75).normalize() };
    mat.userData.rimUniforms = shader.uniforms;

    shader.fragmentShader =
      `
      uniform vec3 uRimColor;
      uniform float uRimPower;
      uniform float uRimStrength;
      uniform vec3 uOrbDir;
      ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `
      vec3 viewDirFrag = normalize(vViewPosition);
      float rimFresnel = pow(1.0 - clamp(dot(normal, viewDirFrag), 0.0, 1.0), uRimPower);
      float orbBias = clamp(dot(normal, normalize((viewMatrix * vec4(uOrbDir, 0.0)).xyz)) * 0.55 + 0.65, 0.2, 1.0);
      gl_FragColor.rgb += uRimColor * rimFresnel * orbBias * uRimStrength;
      #include <dithering_fragment>
      `
    );
  };

  return mat;
}
