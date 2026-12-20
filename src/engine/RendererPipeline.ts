import * as THREE from 'three';
import {
  BloomEffect,
  EffectComposer,
  EffectPass,
  GodRaysEffect,
  KernelSize,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import type { EnvironmentPreset } from './types';

/**
 * AAA-style Three.js rendering pipeline:
 * - WebGLRenderer with 2048px PCFSoft shadows
 * - N8AOPostPass (real-time contact ambient occlusion)
 * - True Screen-Space Occluded GodRaysEffect (3D trees physically slice sunbeams!)
 * - BloomEffect + VignetteEffect + ACES Filmic ToneMapping
 */
export class RendererPipeline {
  public renderer: THREE.WebGLRenderer;
  public composer: EffectComposer;
  public sunLight: THREE.DirectionalLight;
  public hemiLight: THREE.HemisphereLight;
  public fillLight: THREE.DirectionalLight;
  public sunMesh: THREE.Mesh;
  public godRays: GodRaysEffect;
  public n8ao: N8AOPostPass;

  constructor(canvas: HTMLCanvasElement, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      powerPreference: 'high-performance',
      antialias: false,
      stencil: false,
      depth: true
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping; // Handled by ToneMappingEffect

    // Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0xaad8ff, 0x3b485e, 0.85);
    scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffdfba, 2.2);
    this.sunLight.position.set(16, 24, -36);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 115;
    this.sunLight.shadow.camera.left = -28;
    this.sunLight.shadow.camera.right = 28;
    this.sunLight.shadow.camera.top = 28;
    this.sunLight.shadow.camera.bottom = -28;
    this.sunLight.shadow.bias = -0.0005;
    scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight(0x88c8ff, 0.45);
    this.fillLight.position.set(-14, 12, 20);
    scene.add(this.fillLight);

    // Physical Sun Disc Mesh for True Occluded God-Rays!
    this.sunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(12, 24, 24),
      new THREE.MeshBasicMaterial({ color: 0xffe4b5, transparent: true, fog: false })
    );
    this.sunMesh.position.set(24, 34, -155);
    scene.add(this.sunMesh);

    // Post-Processing Composer
    this.composer = new EffectComposer(this.renderer, { frameBufferType: THREE.HalfFloatType });
    this.composer.addPass(new RenderPass(scene, camera));

    // Real-time Screen-Space Ambient Occlusion (grounds trees, rocks, cabins & characters!)
    this.n8ao = new N8AOPostPass(scene, camera, window.innerWidth, window.innerHeight);
    this.n8ao.configuration.aoRadius = 1.6;
    this.n8ao.configuration.intensity = 1.85;
    this.n8ao.configuration.distanceFalloff = 1.2;
    this.n8ao.configuration.halfRes = true;
    this.composer.addPass(this.n8ao);

    // True Occluded God-Rays + Bloom + Vignette + ACES ToneMapping
    this.godRays = new GodRaysEffect(camera, this.sunMesh, {
      density: 0.94,
      decay: 0.93,
      weight: 0.36,
      exposure: 0.48,
      samples: 45,
      clampMax: 0.92,
      kernelSize: KernelSize.SMALL,
      resolutionScale: 0.5
    });

    const bloom = new BloomEffect({
      mipmapBlur: true,
      luminanceThreshold: 0.88,
      intensity: 0.48,
      radius: 0.62
    });

    const vignette = new VignetteEffect({ offset: 0.24, darkness: 0.46 });
    const toneMapping = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });

    this.composer.addPass(new EffectPass(camera, this.godRays, bloom, vignette, toneMapping));
  }

  applyPreset(p: EnvironmentPreset): void {
    this.sunLight.color.setHex(p.sunColor);
    this.sunLight.position.set(p.sunPosition[0] * 0.25, p.sunPosition[1] * 0.7, p.sunPosition[2] * 0.25);
    this.sunMesh.position.set(...p.sunPosition);
    (this.sunMesh.material as THREE.MeshBasicMaterial).color.setHex(p.sunColor);
    this.godRays.godRaysMaterial.uniforms.exposure.value = p.godRaysExposure;
    this.hemiLight.color.setHex(p.horizon);
    this.hemiLight.groundColor.setHex(p.groundColor);
  }

  resize(width: number, height: number): void {
    this.renderer.setSize(width, height);
    this.composer.setSize(width, height);
  }

  render(): void {
    this.composer.render();
  }
}
