import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildForestWorld, ForestWorldController } from './buildForestWorld';
import { buildHeroOrb, HeroOrbController } from './buildHeroOrb';
import { buildStag, StagController } from './buildStag';
import { createProceduralTextures, ProceduralTextureBundle } from './proceduralMaterials';
import {
  AtmospherePresetId,
  CameraPresetId,
  clampOrbitTarget,
  computeOrbPulse,
  getAtmospherePreset,
  getCameraPreset,
  ORB_CENTER,
} from './sceneConfig';

export interface SceneControllerCallbacks {
  onReady?: () => void;
  onUserOrbit?: () => void;
  onContextLost?: (lost: boolean) => void;
}

// Reusable scratch math objects (zero per-frame GC)
const _targetFogColor = new THREE.Color();
const _targetSkyTop = new THREE.Color();
const _targetSkyMid = new THREE.Color();
const _targetSkyHorizon = new THREE.Color();
const _targetOrbLight = new THREE.Color();
const _targetKeyLight = new THREE.Color();
const _targetHemiSky = new THREE.Color();
const _targetHemiGround = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class ForestSceneController {
  private container: HTMLElement;
  private callbacks: SceneControllerCallbacks;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;

  private textures: ProceduralTextureBundle;
  private forestWorld: ForestWorldController;
  private heroOrb: HeroOrbController;
  private stag: StagController;

  // Lights
  private orbPointLight: THREE.PointLight;
  private keyDirLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fgBotanicalFill: THREE.PointLight;
  private streamBounceLight: THREE.PointLight;

  // Animation & state
  private frameId = 0;
  private disposed = false;
  private isPaused = false;
  private elapsed = 0;
  private lastNow = performance.now();
  private orbEnergy = 1.0;

  private activeAtmosphereId: AtmospherePresetId = 'dusk';
  private activeCameraId: CameraPresetId = 'reference';
  private isTransitioningCamera = false;
  private autoDriftActive = false;

  private desiredCamPos = new THREE.Vector3();
  private desiredCamTarget = new THREE.Vector3();
  private desiredFov = 44;

  constructor(container: HTMLElement, callbacks: SceneControllerCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    // 1. Renderer setup with ACESFilmic tone mapping & SRGB pipeline
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // 2. Scene, Fog & Studio Environment Reflections (every device)
    const initialAtmo = getAtmospherePreset('dusk');
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(initialAtmo.fogColor);
    this.scene.fog = new THREE.FogExp2(initialAtmo.fogColor, initialAtmo.fogDensity);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // 3. Camera framed identically to reference image
    const refPreset = getCameraPreset('reference');
    this.camera = new THREE.PerspectiveCamera(refPreset.fov, width / height, 0.1, 130);
    this.camera.position.set(
      refPreset.position.x,
      refPreset.position.y,
      refPreset.position.z
    );
    this.desiredCamPos.copy(this.camera.position);
    this.desiredCamTarget.set(
      refPreset.target.x,
      refPreset.target.y,
      refPreset.target.z
    );
    this.desiredFov = refPreset.fov;

    // 4. OrbitControls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(this.desiredCamTarget);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = true;
    this.controls.panSpeed = 0.55;
    this.controls.rotateSpeed = 0.65;
    this.controls.zoomSpeed = 0.85;
    this.controls.minDistance = 3.2;
    this.controls.maxDistance = 17.5;
    this.controls.minPolarAngle = Math.PI * 0.18;
    this.controls.maxPolarAngle = Math.PI * 0.54;
    this.controls.update();

    this.controls.addEventListener('start', this.handleControlsStart);

    // 5. Balanced Lighting Rig (warm fiery orb & key vs cool violet-plum hemisphere fill)
    this.hemiLight = new THREE.HemisphereLight(
      initialAtmo.hemiSkyColor,
      initialAtmo.hemiGroundColor,
      initialAtmo.hemiIntensity
    );
    this.scene.add(this.hemiLight);

    // Primary shadow-casting warm canopy key light
    this.keyDirLight = new THREE.DirectionalLight(
      initialAtmo.keyLightColor,
      initialAtmo.keyLightIntensity
    );
    this.keyDirLight.position.set(6.5, 11.5, -5.5);
    this.keyDirLight.castShadow = !this.isSoftwareGl;
    this.keyDirLight.shadow.mapSize.set(1024, 1024);
    this.keyDirLight.shadow.camera.near = 1;
    this.keyDirLight.shadow.camera.far = 32;
    const d = 11;
    this.keyDirLight.shadow.camera.left = -d;
    this.keyDirLight.shadow.camera.right = d;
    this.keyDirLight.shadow.camera.top = d;
    this.keyDirLight.shadow.camera.bottom = -d;
    this.keyDirLight.shadow.bias = -0.0005;
    this.keyDirLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyDirLight);

    // Central molten orb radial point light illuminating trees, clearing, and wet stones
    this.orbPointLight = new THREE.PointLight(
      initialAtmo.orbLightColor,
      initialAtmo.orbLightIntensity,
      26,
      1.65
    );
    this.orbPointLight.position.set(ORB_CENTER.x, ORB_CENTER.y, ORB_CENTER.z);
    this.scene.add(this.orbPointLight);

    // Subtle warm upward bounce light from the twilight forest stream onto shoreline rocks
    this.streamBounceLight = new THREE.PointLight('#d9581c', 6.5, 11, 1.85);
    this.streamBounceLight.position.set(-0.1, 0.45, 3.8);
    this.scene.add(this.streamBounceLight);

    // Subtle cool twilight fill light grazing foreground botanical leaves & magenta flowers
    this.fgBotanicalFill = new THREE.PointLight('#8ab0d4', 11, 10, 1.7);
    this.fgBotanicalFill.position.set(0.4, 2.2, 9.6);
    this.scene.add(this.fgBotanicalFill);

    // 6. Procedural Textures & World Assembly
    this.textures = createProceduralTextures(this.renderer);
    this.forestWorld = buildForestWorld(this.textures);
    this.heroOrb = buildHeroOrb(this.textures.glowSpriteMap);
    this.stag = buildStag(this.textures.contactShadowMap);

    this.scene.add(this.forestWorld.group);
    this.scene.add(this.heroOrb.group);
    this.scene.add(this.stag.group);

    // 7. Selective GPU Post-Processing (Bloom for hardware GPUs; skipped cleanly on software WebGL)
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.28,
        0.48,
        0.86
      );
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
      this.renderer.compile(this.scene, this.camera);
    }

    // 8. Listeners for resize & WebGL context recovery
    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    // Render initial frame and notify ready
    this.updateScene(0);
    this.renderFrame();
    this.callbacks.onReady?.();

    // Start paced animation loop
    this.lastNow = performance.now();
    this.scheduleNextFrame();
  }

  public setCameraPreset(id: CameraPresetId): void {
    const preset = getCameraPreset(id);
    this.activeCameraId = id;
    this.desiredCamPos.set(preset.position.x, preset.position.y, preset.position.z);
    this.desiredCamTarget.set(preset.target.x, preset.target.y, preset.target.z);
    this.desiredFov = preset.fov;
    this.autoDriftActive = Boolean(preset.autoDrift);
    this.isTransitioningCamera = true;
  }

  public resetCamera(): void {
    this.setCameraPreset('reference');
  }

  public setAtmosphere(id: AtmospherePresetId): void {
    this.activeAtmosphereId = id;
  }

  public setOrbEnergy(value: number): void {
    this.orbEnergy = THREE.MathUtils.clamp(value, 0.4, 1.6);
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
    if (!paused) {
      this.lastNow = performance.now();
    }
  }

  private handleControlsStart = (): void => {
    this.isTransitioningCamera = false;
    this.autoDriftActive = false;
    this.callbacks.onUserOrbit?.();
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLost?.(true);
  };

  private handleContextRestored = (): void => {
    this.callbacks.onContextLost?.(false);
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(width, height);
    }
  };

  private updateScene(dt: number): void {
    if (!this.isPaused) {
      this.elapsed += dt;
    }

    // 1. Smoothly interpolate atmosphere parameters
    const atmo = getAtmospherePreset(this.activeAtmosphereId);
    const atmoBlend = dt > 0 ? 1 - Math.exp(-3.4 * dt) : 1;

    _targetFogColor.set(atmo.fogColor);
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.lerp(_targetFogColor, atmoBlend);
    fog.density = THREE.MathUtils.lerp(fog.density, atmo.fogDensity, atmoBlend);
    (this.scene.background as THREE.Color).copy(fog.color);

    _targetSkyTop.set(atmo.skyTopColor);
    _targetSkyMid.set(atmo.skyMidColor);
    _targetSkyHorizon.set(atmo.skyHorizonColor);
    this.forestWorld.skyMat.uniforms.uTopColor.value.lerp(_targetSkyTop, atmoBlend);
    this.forestWorld.skyMat.uniforms.uMidColor.value.lerp(_targetSkyMid, atmoBlend);
    this.forestWorld.skyMat.uniforms.uHorizonColor.value.lerp(_targetSkyHorizon, atmoBlend);

    _targetOrbLight.set(atmo.orbLightColor);
    _targetKeyLight.set(atmo.keyLightColor);
    _targetHemiSky.set(atmo.hemiSkyColor);
    _targetHemiGround.set(atmo.hemiGroundColor);

    this.orbPointLight.color.lerp(_targetOrbLight, atmoBlend);
    this.keyDirLight.color.lerp(_targetKeyLight, atmoBlend);
    this.keyDirLight.intensity = THREE.MathUtils.lerp(
      this.keyDirLight.intensity,
      atmo.keyLightIntensity,
      atmoBlend
    );
    this.hemiLight.color.lerp(_targetHemiSky, atmoBlend);
    this.hemiLight.groundColor.lerp(_targetHemiGround, atmoBlend);
    this.hemiLight.intensity = THREE.MathUtils.lerp(
      this.hemiLight.intensity,
      atmo.hemiIntensity,
      atmoBlend
    );
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(
      this.renderer.toneMappingExposure,
      atmo.exposure,
      atmoBlend
    );

    // 2. Orb pulse & animated scene elements
    const pulseEnergy = computeOrbPulse(this.elapsed, this.orbEnergy);
    this.orbPointLight.intensity = THREE.MathUtils.lerp(
      this.orbPointLight.intensity,
      atmo.orbLightIntensity * pulseEnergy,
      dt > 0 ? 1 - Math.exp(-6 * dt) : 1
    );
    this.orbPointLight.position.y = ORB_CENTER.y + Math.sin(this.elapsed * 0.85) * 0.11;
    this.streamBounceLight.intensity = 6.5 * pulseEnergy;

    this.heroOrb.update(this.elapsed, pulseEnergy);
    this.stag.update(this.elapsed);
    this.forestWorld.update(this.elapsed, pulseEnergy, fog.color, fog.density);

    // 3. Smooth exponential damping for camera presets or gentle forest drift
    if (this.autoDriftActive && !this.isPaused) {
      const driftAngle = Math.sin(this.elapsed * 0.22) * 0.36;
      const driftRadius = 11.4;
      const targetX = Math.sin(driftAngle) * driftRadius;
      const targetZ = Math.cos(driftAngle) * driftRadius - 1.4;
      const targetY = 2.15 + Math.sin(this.elapsed * 0.31) * 0.48;
      this.desiredCamPos.set(targetX, targetY, targetZ);
      this.desiredCamTarget.set(0.05, 3.18, -2.2);
      this.isTransitioningCamera = true;
    }

    if (this.isTransitioningCamera && dt > 0) {
      const lambda = this.autoDriftActive ? 1.8 : 4.6;
      this.camera.position.x = THREE.MathUtils.damp(
        this.camera.position.x,
        this.desiredCamPos.x,
        lambda,
        dt
      );
      this.camera.position.y = THREE.MathUtils.damp(
        this.camera.position.y,
        this.desiredCamPos.y,
        lambda,
        dt
      );
      this.camera.position.z = THREE.MathUtils.damp(
        this.camera.position.z,
        this.desiredCamPos.z,
        lambda,
        dt
      );

      this.controls.target.x = THREE.MathUtils.damp(
        this.controls.target.x,
        this.desiredCamTarget.x,
        lambda,
        dt
      );
      this.controls.target.y = THREE.MathUtils.damp(
        this.controls.target.y,
        this.desiredCamTarget.y,
        lambda,
        dt
      );
      this.controls.target.z = THREE.MathUtils.damp(
        this.controls.target.z,
        this.desiredCamTarget.z,
        lambda,
        dt
      );

      if (Math.abs(this.camera.fov - this.desiredFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, this.desiredFov, lambda, dt);
        this.camera.updateProjectionMatrix();
      }

      if (
        !this.autoDriftActive &&
        this.camera.position.distanceToSquared(this.desiredCamPos) < 0.0012 &&
        this.controls.target.distanceToSquared(this.desiredCamTarget) < 0.0012
      ) {
        this.isTransitioningCamera = false;
      }
    }

    // Clamp OrbitControls target safely inside the clearing
    const clamped = clampOrbitTarget({
      x: this.controls.target.x,
      y: this.controls.target.y,
      z: this.controls.target.z,
    });
    this.controls.target.set(clamped.x, clamped.y, clamped.z);
    this.controls.update();
  }

  private renderFrame(): void {
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  /**
   * Software-WebGL fence pacing so headless Chromium / SwiftShader never starves the UI thread.
   */
  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.1, Math.max(0.001, (now - this.lastNow) / 1000));
    this.lastNow = now;

    this.updateScene(dt);
    this.renderFrame();
    this.scheduleNextFrame();
  };

  public getActiveCameraId(): CameraPresetId {
    return this.activeCameraId;
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    this.controls.removeEventListener('start', this.handleControlsStart);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener(
      'webglcontextrestored',
      this.handleContextRestored
    );

    this.controls.dispose();
    this.heroOrb.dispose();
    this.stag.dispose();
    this.forestWorld.dispose();
    this.textures.dispose();
    this.envRenderTarget?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
