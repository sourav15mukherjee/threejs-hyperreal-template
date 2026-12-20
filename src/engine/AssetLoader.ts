import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';

/**
 * Unified drop-in Asset Loader for Draco .glb models, .hdr IBL skies,
 * and procedural high-detail PBR CanvasTextures (with normal-map generation).
 */
export class AssetLoader {
  private gltfLoader: GLTFLoader;
  private rgbeLoader: RGBELoader;
  private texLoader: THREE.TextureLoader;
  private pmrem: THREE.PMREMGenerator;

  constructor(renderer: THREE.WebGLRenderer) {
    this.gltfLoader = new GLTFLoader();
    const draco = new DRACOLoader();
    draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
    this.gltfLoader.setDRACOLoader(draco);
    this.rgbeLoader = new RGBELoader();
    this.texLoader = new THREE.TextureLoader();
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();
  }

  /** Load a Draco-compressed .glb model from public/assets/models/ */
  async loadGLB(url: string): Promise<GLTF> {
    return this.gltfLoader.loadAsync(url);
  }

  /** Load a real .hdr sky environment map (e.g. from Poly Haven) into an IBL texture */
  async loadHDRI(url: string): Promise<THREE.Texture> {
    const hdr = await this.rgbeLoader.loadAsync(url);
    const envTex = this.pmrem.fromEquirectangular(hdr).texture;
    hdr.dispose();
    return envTex;
  }

  async loadTexture(url: string, isColor = true): Promise<THREE.Texture> {
    const tex = await this.texLoader.loadAsync(url);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  /** Procedural HDR-like IBL cubemap generated directly from sky/sun colors */
  buildProceduralIBL(topHex: number, horizonHex: number, sunHex: number): THREE.Texture {
    const envScene = new THREE.Scene();
    const cTop = new THREE.Color(topHex);
    const cHor = new THREE.Color(horizonHex);
    const cSun = new THREE.Color(sunHex);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(50, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: {
          uTop: { value: cTop },
          uHor: { value: cHor },
          uSun: { value: cSun }
        },
        vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `
          uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uSun;
          varying vec3 vP;
          void main() {
            float h = clamp(vP.y * 0.5 + 0.5, 0.0, 1.0);
            vec3 col = mix(uHor * 0.55, uHor * 1.1, smoothstep(0.35, 0.52, h));
            col = mix(col, uTop, smoothstep(0.52, 0.95, h));
            float sun = pow(max(0.0, dot(vP, normalize(vec3(0.18, 0.22, -1.0)))), 8.0);
            col += uSun * sun * 1.35;
            gl_FragColor = vec4(col, 1.0);
          }
        `
      })
    );
    envScene.add(dome);
    const tex = this.pmrem.fromScene(envScene, 0.04).texture;
    dome.geometry.dispose();
    (dome.material as THREE.Material).dispose();
    return tex;
  }

  static makeCanvasTex(
    w: number,
    h: number,
    drawFn: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
    repeatX = 1,
    repeatY = 1,
    isColor = true
  ): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    drawFn(ctx, w, h);
    const tex = new THREE.CanvasTexture(c);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    if (repeatX > 1 || repeatY > 1) {
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
    }
    return tex;
  }

  /** Converts a grayscale height canvas into a true tangent-space RGB Normal Map */
  static makeNormalMapFromHeight(
    size: number,
    heightFn: (x: number, y: number) => number,
    strength = 2.2,
    repeat = 2
  ): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(size, size);
    const h = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        h[y * size + x] = heightFn(x / size, y / size);
      }
    }
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const xm = (x - 1 + size) % size;
        const xp = (x + 1) % size;
        const ym = (y - 1 + size) % size;
        const yp = (y + 1) % size;
        const dx = (h[y * size + xp] - h[y * size + xm]) * strength;
        const dy = (h[yp * size + x] - h[ym * size + x]) * strength;
        const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
        const idx = (y * size + x) * 4;
        img.data[idx] = Math.floor((-dx * inv * 0.5 + 0.5) * 255);
        img.data[idx + 1] = Math.floor((-dy * inv * 0.5 + 0.5) * 255);
        img.data[idx + 2] = Math.floor((inv * 0.5 + 0.5) * 255);
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    return tex;
  }

  dispose(): void {
    this.pmrem.dispose();
  }
}
