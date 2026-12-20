import * as THREE from 'three';
import { AssetLoader } from '../engine/AssetLoader';
import { AudioEngine } from '../engine/AudioEngine';
import { InputManager } from '../engine/InputManager';
import { InstancedFoliageSystem } from '../engine/InstancedFoliage';
import { ParticlePool } from '../engine/ParticlePool';
import { RendererPipeline } from '../engine/RendererPipeline';
import { TerrainSplatMaterial } from '../engine/TerrainSplat';
import { applyWorldCurve, worldCurveUniforms } from '../engine/WorldCurve';
import type { CameraMode, EnvironmentPreset } from '../engine/types';
import { ENVIRONMENT_PRESETS } from './presets';
import { SkyAndMountains } from './SkyDome';

const LANES = [-2.65, 0, 2.65];
const SEG_LEN = 22;
const NUM_SEGS = 12;

interface Segment {
  group: THREE.Group;
  items: THREE.Group;
  bells: { mesh: THREE.Object3D; zLocal: number; collected: boolean }[];
  obstacles: { mesh: THREE.Object3D; lane: number; zLocal: number; kind: 'low' | 'full'; hit: boolean }[];
}

export class NordicDashHD {
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 340);
  private pipeline: RendererPipeline;
  private assets: AssetLoader;
  private terrainMat: TerrainSplatMaterial;
  private foliage: InstancedFoliageSystem;
  private particles: ParticlePool;
  private audio = new AudioEngine();
  private sky: SkyAndMountains;

  private segments: Segment[] = [];
  private playerRoot = new THREE.Group();
  private playerBody = new THREE.Group();
  private leftLeg = new THREE.Group();
  private rightLeg = new THREE.Group();
  private bellGeo: THREE.LatheGeometry;
  private goldMat: THREE.MeshStandardMaterial;
  private woodMat: THREE.MeshStandardMaterial;
  private rockMat: THREE.MeshStandardMaterial;

  private presetIdx = 0;
  private camMode: CameraMode = 'chase-3p';
  private mode: 'title' | 'playing' | 'paused' | 'gameover' = 'title';
  private speed = 22;
  private distance = 0;
  private score = 0;
  private bells = 0;
  private lane = 1;
  private x = 0;
  private vx = 0;
  private y = 0;
  private vy = 0;
  private isJumping = false;
  private jumpBuffer = 0;
  private stepAccum = 0;
  private stepSide = 1;
  private puffAccum = 0;
  private clock = new THREE.Clock();

  private uiScore!: HTMLElement;
  private uiDist!: HTMLElement;
  private uiBells!: HTMLElement;
  private uiOverlay!: HTMLElement;
  private uiPresetBadge!: HTMLElement;

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.scene.fog = new THREE.FogExp2(ENVIRONMENT_PRESETS[0].fogColor, ENVIRONMENT_PRESETS[0].fogDensity);
    this.pipeline = new RendererPipeline(canvas, this.scene, this.camera);
    this.assets = new AssetLoader(this.pipeline.renderer);
    this.terrainMat = new TerrainSplatMaterial();
    this.foliage = new InstancedFoliageSystem();
    this.particles = new ParticlePool(this.scene);
    this.sky = new SkyAndMountains(this.scene);

    // Shared curved materials & LatheGeometry Yule Bell
    this.goldMat = applyWorldCurve(
      new THREE.MeshStandardMaterial({ color: 0xffcf40, metalness: 0.88, roughness: 0.2, emissive: 0x8a5200, emissiveIntensity: 0.42 })
    );
    this.woodMat = applyWorldCurve(new THREE.MeshStandardMaterial({ color: 0x5c3c24, roughness: 0.88 }));
    this.rockMat = applyWorldCurve(new THREE.MeshStandardMaterial({ color: 0x626c78, roughness: 0.92 }));
    this.bellGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.36), new THREE.Vector2(0.14, 0.34), new THREE.Vector2(0.22, 0.16),
        new THREE.Vector2(0.26, 0.0), new THREE.Vector2(0.38, -0.18), new THREE.Vector2(0.32, -0.22)
      ],
      18
    );

    this.buildPlayer();
    this.buildSegments();
    this.buildUI(uiRoot);
    this.applyPreset(ENVIRONMENT_PRESETS[0]);

    new InputManager({
      onLane: dir => { if (this.mode === 'playing') this.lane = Math.max(0, Math.min(2, this.lane + dir)); },
      onJump: () => {
        if (this.mode === 'title' || this.mode === 'gameover') { this.startRun(); return; }
        if (this.mode !== 'playing') return;
        if (!this.isJumping) { this.isJumping = true; this.vy = 16.5; this.audio.playJump(); }
        else this.jumpBuffer = 0.14;
      },
      onSlide: () => { if (this.mode === 'playing' && this.isJumping) this.vy = -26; },
      onPause: () => { if (this.mode === 'playing') this.mode = 'paused'; else if (this.mode === 'paused') this.mode = 'playing'; },
      onStartOrRestart: () => { if (this.mode !== 'playing') this.startRun(); }
    });

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.pipeline.resize(window.innerWidth, window.innerHeight);
    });

    this.animate();
  }

  private buildPlayer(): void {
    this.playerRoot.add(this.playerBody);
    const tunicMat = new THREE.MeshStandardMaterial({ color: 0x216e7d, roughness: 0.78 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xc92c34, roughness: 0.7 });
    const furMat = new THREE.MeshStandardMaterial({ color: 0xf7f4eb, roughness: 0.94 });
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x57331d, roughness: 0.65 });

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.52, 0.84, 18), tunicMat);
    torso.position.y = 0.88; torso.castShadow = true;
    const hem = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.085, 10, 20), furMat);
    hem.rotation.x = Math.PI / 2; hem.position.y = 0.5;
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.56, 0.26), leatherMat);
    pack.position.set(0, 0.96, 0.43); pack.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.4, 20, 16), new THREE.MeshStandardMaterial({ color: 0xffc6a3, roughness: 0.65 }));
    head.position.y = 1.54; head.castShadow = true;
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.85, 16), redMat);
    hat.position.set(0, 2.02, 0.08); hat.rotation.x = 0.25; hat.castShadow = true;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), furMat);
    pom.position.set(0, 2.42, 0.22);
    const lanternLight = new THREE.PointLight(0xffb44c, 2.6, 15, 1.5);
    lanternLight.position.set(0.5, 0.65, 0);

    const bootGeo = new THREE.BoxGeometry(0.24, 0.24, 0.36);
    const lBoot = new THREE.Mesh(bootGeo, leatherMat); lBoot.position.set(0, -0.35, -0.04); lBoot.castShadow = true;
    this.leftLeg.position.set(-0.21, 0.5, 0); this.leftLeg.add(lBoot);
    const rBoot = lBoot.clone();
    this.rightLeg.position.set(0.21, 0.5, 0); this.rightLeg.add(rBoot);

    this.playerBody.add(torso, hem, pack, head, hat, pom, lanternLight, this.leftLeg, this.rightLeg);
    this.scene.add(this.playerRoot);
  }

  private buildSegments(): void {
    const terrainGeo = TerrainSplatMaterial.createSeamlessTerrainGeo(84, SEG_LEN);
    for (let i = 0; i < NUM_SEGS; i++) {
      const group = new THREE.Group();
      const terrain = new THREE.Mesh(terrainGeo, this.terrainMat.material);
      terrain.receiveShadow = true;
      group.add(terrain);

      // Dense alpha-cutout instanced forest flanking the trail (casts real dappled shadows & slices God-Rays!)
      const trees: { x: number; y: number; z: number; scale: number; rotY: number }[] = [];
      for (const side of [-1, 1]) {
        for (let t = 0; t < 7; t++) {
          const dist = 6.2 + (t % 3) * 4.2 + Math.random() * 2.2;
          const yLift = Math.pow(Math.max(0, dist - 4.6) / 18, 1.42) * 6.0;
          trees.push({
            x: side * dist,
            y: yLift - 0.15,
            z: -SEG_LEN / 2 + (t / 7) * SEG_LEN + (Math.random() - 0.5) * 2.2,
            scale: 0.95 + Math.random() * 0.65,
            rotY: Math.random() * Math.PI * 2
          });
        }
      }
      group.add(this.foliage.createForestChunk(trees));

      const items = new THREE.Group();
      group.add(items);
      group.position.z = -i * SEG_LEN;
      this.scene.add(group);

      const seg: Segment = { group, items, bells: [], obstacles: [] };
      if (i >= 2) this.populateItems(seg);
      this.segments.push(seg);
    }
  }

  private populateItems(seg: Segment): void {
    while (seg.items.children.length) seg.items.remove(seg.items.children[0]);
    seg.bells = [];
    seg.obstacles = [];

    const obsLane = Math.floor(Math.random() * 3);
    const isLow = Math.random() < 0.55;
    const obsMesh = isLow
      ? new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 2.3, 12), this.woodMat)
      : new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 1), this.rockMat);
    if (isLow) { obsMesh.rotation.z = Math.PI / 2; obsMesh.position.set(LANES[obsLane], 0.45, 0); }
    else { obsMesh.scale.set(1.05, 1.35, 1.0); obsMesh.position.set(LANES[obsLane], 1.0, 0); }
    obsMesh.castShadow = true;
    obsMesh.receiveShadow = true;
    seg.items.add(obsMesh);
    seg.obstacles.push({ mesh: obsMesh, lane: obsLane, zLocal: 0, kind: isLow ? 'low' : 'full', hit: false });

    const bellLane = (obsLane + 1 + Math.floor(Math.random() * 2)) % 3;
    for (let k = -2; k <= 2; k++) {
      const bell = new THREE.Mesh(this.bellGeo, this.goldMat);
      bell.position.set(LANES[bellLane], 1.05, k * 2.8);
      bell.castShadow = true;
      seg.items.add(bell);
      seg.bells.push({ mesh: bell, zLocal: k * 2.8, collected: false });
    }
  }

  private applyPreset(p: EnvironmentPreset): void {
    this.scene.fog = new THREE.FogExp2(p.fogColor, p.fogDensity);
    this.scene.environment = this.assets.buildProceduralIBL(p.skyTop, p.horizon, p.sunColor);
    this.pipeline.applyPreset(p);
    this.terrainMat.applyPreset(p);
    this.foliage.applyPreset(p);
    this.particles.applyPreset(p);
    this.sky.applyPreset(p);
    if (this.uiPresetBadge) this.uiPresetBadge.textContent = p.badge;
  }

  private buildUI(root: HTMLElement): void {
    root.innerHTML = `
      <div class="hud">
        <div class="hud-pill">
          <div class="stat"><span>Score</span><strong id="v-score">0</strong></div>
          <div class="stat"><span>Dist</span><strong id="v-dist">0m</strong></div>
          <div class="stat"><span>Bells</span><strong id="v-bells">0</strong></div>
        </div>
        <div class="toolbar">
          <span class="badge" id="v-badge">❄️ Arctic Twilight</span>
          <button class="chip" id="btn-season">Switch Season</button>
          <button class="chip" id="btn-cam">Cam: 3rd Person</button>
          <button class="chip" id="btn-mute">🔊</button>
        </div>
      </div>
      <div class="overlay" id="v-overlay">
        <div class="card">
          <div class="eyebrow">Three.js Hyper-Realism Starter Template</div>
          <h1>Nordic Dash HD</h1>
          <p>Live showcase of <b>N8AO Contact Shadows</b>, <b>True Occluded God-Rays</b>, <b>Alpha-Cutout Instanced Foliage</b>, and <b>4-Layer PBR Terrain Splatting</b>. Try switching Seasons or Camera live!</p>
          <button class="btn-play" id="btn-play">Start Run</button>
          <div class="hint">← → / A D: Steer &nbsp;·&nbsp; Space / ↑: Jump &nbsp;·&nbsp; Swap Seasons anytime top-right</div>
        </div>
      </div>
    `;
    this.uiScore = document.getElementById('v-score')!;
    this.uiDist = document.getElementById('v-dist')!;
    this.uiBells = document.getElementById('v-bells')!;
    this.uiOverlay = document.getElementById('v-overlay')!;
    this.uiPresetBadge = document.getElementById('v-badge')!;

    document.getElementById('btn-play')!.addEventListener('click', () => this.startRun());
    document.getElementById('btn-season')!.addEventListener('click', () => {
      this.presetIdx = (this.presetIdx + 1) % ENVIRONMENT_PRESETS.length;
      this.applyPreset(ENVIRONMENT_PRESETS[this.presetIdx]);
    });
    document.getElementById('btn-cam')!.addEventListener('click', e => {
      this.camMode = this.camMode === 'chase-3p' ? 'first-person' : 'chase-3p';
      (e.currentTarget as HTMLButtonElement).textContent =
        this.camMode === 'chase-3p' ? 'Cam: 3rd Person' : 'Cam: 1st Person (MTB)';
      this.playerRoot.visible = this.camMode === 'chase-3p';
    });
    document.getElementById('btn-mute')!.addEventListener('click', e => {
      this.audio.init();
      (e.currentTarget as HTMLButtonElement).textContent = this.audio.toggleMute() ? '🔇' : '🔊';
    });
  }

  private startRun(): void {
    this.audio.init();
    this.audio.startAmbient(() => this.mode === 'playing');
    this.mode = 'playing';
    this.speed = 22; this.distance = 0; this.score = 0; this.bells = 0;
    this.lane = 1; this.x = 0; this.y = 0; this.vy = 0; this.isJumping = false;
    this.uiOverlay.classList.add('hidden');
    this.segments.forEach((s, i) => {
      s.group.position.z = -i * SEG_LEN;
      while (s.items.children.length) s.items.remove(s.items.children[0]);
      s.bells = []; s.obstacles = [];
      if (i >= 2) this.populateItems(s);
    });
  }

  private animate = (): void => {
    requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;
    worldCurveUniforms.uTime.value = t;
    this.sky.skyUniforms.uTime.value = t;

    const activeSpeed = this.mode === 'playing' ? this.speed : 4;
    this.particles.update(dt, t, activeSpeed);

    if (this.mode !== 'playing') {
      worldCurveUniforms.uCurveX.value = 0;
      const a = Math.sin(t * 0.35) * 0.55;
      this.camera.position.set(Math.sin(a) * 5.2, 2.5, -5.2 * Math.cos(a));
      this.camera.lookAt(0, 1.3, 0);
      this.pipeline.render();
      return;
    }

    const dz = this.speed * dt;
    this.distance += dz * 0.55;
    this.score += dz * 2.0;
    this.speed = Math.min(40, 22 + this.distance * 0.012);
    worldCurveUniforms.uCurveX.value = Math.sin(this.distance * 0.009) * 0.00044;

    const prevX = this.x;
    this.x = THREE.MathUtils.lerp(this.x, LANES[this.lane], Math.min(1, dt * 13));
    this.vx = (this.x - prevX) / Math.max(0.001, dt);

    if (this.jumpBuffer > 0) this.jumpBuffer -= dt;
    if (this.isJumping) {
      this.vy += -44 * dt;
      this.y += this.vy * dt;
      if (this.y <= 0) {
        this.y = 0; this.vy = 0; this.isJumping = false;
        if (this.jumpBuffer > 0) { this.jumpBuffer = 0; this.isJumping = true; this.vy = 16.5; this.audio.playJump(); }
      }
    }

    this.playerRoot.position.set(this.x, this.y, 0);
    const swing = Math.sin(t * this.speed * 0.62) * 0.9;
    this.leftLeg.rotation.x = swing;
    this.rightLeg.rotation.x = -swing;
    this.playerBody.position.y = this.isJumping ? 0 : Math.abs(Math.sin(t * this.speed * 0.62)) * 0.14;
    this.playerBody.rotation.z = THREE.MathUtils.lerp(this.playerBody.rotation.z, -this.vx * 0.03, dt * 10);

    if (this.y < 0.2) {
      this.puffAccum += dt;
      if (this.puffAccum > 0.075) {
        this.puffAccum = 0;
        this.particles.spawnPuff(this.x, 0, 0.25, 0.8, ENVIRONMENT_PRESETS[this.presetIdx].trackColor);
      }
      this.stepAccum += dz;
      if (this.stepAccum > 1.35) {
        this.stepAccum = 0; this.stepSide = -this.stepSide;
        this.particles.spawnFootprint(this.x + this.stepSide * 0.22, 0.25);
      }
    }

    for (const seg of this.segments) {
      seg.group.position.z += dz;
      for (const b of seg.bells) {
        if (b.collected) continue;
        b.mesh.rotation.y += dt * 2.2;
        const wz = seg.group.position.z + b.zLocal;
        if (Math.abs(wz) < 1.35 && Math.abs(b.mesh.position.x - this.x) < 1.25 && Math.abs(1.05 - (this.y + 1.0)) < 1.7) {
          b.collected = true; b.mesh.visible = false; this.bells++; this.score += 50;
          this.audio.playPickup(this.bells);
          this.particles.spawnBurst(new THREE.Vector3(this.x, this.y + 1.1, 0), 0xffd978, 8);
        }
      }
      for (const o of seg.obstacles) {
        if (o.hit) continue;
        const wz = seg.group.position.z + o.zLocal;
        const dx = Math.abs(LANES[o.lane] - this.x);
        const zLim = o.kind === 'low' ? 0.45 : 0.72;
        if (Math.abs(wz) < zLim && dx < 0.92 && !(o.kind === 'low' && this.y > 0.48)) {
          o.hit = true; this.mode = 'gameover'; this.audio.playCrash();
          this.uiOverlay.classList.remove('hidden');
        }
      }
      if (seg.group.position.z > SEG_LEN + 6) {
        let minZ = Infinity;
        for (const s of this.segments) if (s.group.position.z < minZ) minZ = s.group.position.z;
        seg.group.position.z = minZ - SEG_LEN;
        this.populateItems(seg);
      }
    }

    if (this.camMode === 'first-person') {
      this.camera.position.set(this.x, this.y + 1.75, -0.2);
      this.camera.lookAt(this.x * 0.7, this.y + 1.35, -20);
      this.camera.rotation.z = THREE.MathUtils.lerp(this.camera.rotation.z, -this.vx * 0.012, dt * 8);
    } else {
      this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, this.x * 0.68, dt * 7);
      this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, 4.1 + this.y * 0.3, dt * 7);
      this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, 8.1, dt * 5);
      this.camera.lookAt(this.x * 0.35, this.y + 1.5, -16);
      this.camera.rotation.z = THREE.MathUtils.lerp(this.camera.rotation.z, -this.vx * 0.0055, dt * 8);
    }

    this.uiScore.textContent = Math.floor(this.score).toLocaleString();
    this.uiDist.textContent = Math.floor(this.distance) + 'm';
    this.uiBells.textContent = String(this.bells);
    this.pipeline.render();
  };
}
