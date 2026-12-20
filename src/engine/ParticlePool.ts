import * as THREE from 'three';
import { AssetLoader } from './AssetLoader';
import type { EnvironmentPreset } from './types';

interface Puff {
  sprite: THREE.Sprite;
  active: boolean;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  baseScale: number;
}

interface Shard {
  mesh: THREE.Mesh;
  active: boolean;
  vel: THREE.Vector3;
  life: number;
}

interface Footprint {
  mesh: THREE.Mesh;
  active: boolean;
  life: number;
}

/**
 * Zero-GC pooled particle system supporting weather (snow/pollen/leaves/dust),
 * ground-kick dust/snow clouds, footprints/tire tracks, and pickup bursts.
 */
export class ParticlePool {
  private weatherGeo: THREE.BufferGeometry;
  private weatherMat: THREE.PointsMaterial;
  private weatherCount = 820;

  private puffs: Puff[] = [];
  private puffCursor = 0;
  private shards: Shard[] = [];
  private shardCursor = 0;
  private prints: Footprint[] = [];
  private printCursor = 0;
  private footprintColor = new THREE.Color(0x6a90b8);

  constructor(scene: THREE.Scene) {
    const softPuff = AssetLoader.makeCanvasTex(64, 64, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,0.92)');
      g.addColorStop(0.42, 'rgba(235,245,255,0.45)');
      g.addColorStop(1, 'rgba(220,235,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });

    // Weather Points
    const arr = new Float32Array(this.weatherCount * 3);
    for (let i = 0; i < this.weatherCount; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 60;
      arr[i * 3 + 1] = Math.random() * 26;
      arr[i * 3 + 2] = -Math.random() * 90 + 14;
    }
    this.weatherGeo = new THREE.BufferGeometry();
    this.weatherGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    this.weatherMat = new THREE.PointsMaterial({
      map: softPuff,
      color: 0xffffff,
      size: 0.42,
      transparent: true,
      opacity: 0.82,
      depthWrite: false
    });
    scene.add(new THREE.Points(this.weatherGeo, this.weatherMat));

    // Ground-Kick Puffs
    for (let i = 0; i < 60; i++) {
      const s = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: softPuff, color: 0xeaf4ff, transparent: true, opacity: 0, depthWrite: false })
      );
      s.visible = false;
      scene.add(s);
      this.puffs.push({ sprite: s, active: false, vx: 0, vy: 0, life: 0, maxLife: 0.55, baseScale: 0.8 });
    }

    // Burst Shards
    const shardGeo = new THREE.DodecahedronGeometry(0.14);
    for (let i = 0; i < 72; i++) {
      const m = new THREE.Mesh(shardGeo, new THREE.MeshBasicMaterial({ color: 0xffd978 }));
      m.visible = false;
      scene.add(m);
      this.shards.push({ mesh: m, active: false, vel: new THREE.Vector3(), life: 0 });
    }

    // Footprints / Skid Tracks
    const printGeo = new THREE.PlaneGeometry(0.32, 0.52);
    printGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 40; i++) {
      const m = new THREE.Mesh(
        printGeo,
        new THREE.MeshBasicMaterial({ color: 0x6a90b8, transparent: true, opacity: 0, depthWrite: false })
      );
      m.visible = false;
      scene.add(m);
      this.prints.push({ mesh: m, active: false, life: 0 });
    }
  }

  applyPreset(p: EnvironmentPreset): void {
    this.weatherMat.color.setHex(p.weatherColor);
    this.weatherMat.size = p.weather === 'pollen' ? 0.28 : p.weather === 'leaves' ? 0.52 : 0.42;
    this.footprintColor.setHex(p.footprintColor);
    for (const pr of this.prints) (pr.mesh.material as THREE.MeshBasicMaterial).color.copy(this.footprintColor);
  }

  spawnPuff(x: number, y: number, z: number, scale = 0.78, colorHex = 0xeaf4ff): void {
    const p = this.puffs[this.puffCursor];
    this.puffCursor = (this.puffCursor + 1) % this.puffs.length;
    p.active = true;
    p.life = 0.55;
    p.maxLife = 0.55;
    p.baseScale = scale;
    p.vx = (Math.random() - 0.5) * 1.4;
    p.vy = 0.85 + Math.random() * 1.05;
    p.sprite.position.set(x + (Math.random() - 0.5) * 0.4, y + 0.16, z + 0.2);
    p.sprite.scale.setScalar(scale);
    p.sprite.material.color.setHex(colorHex);
    p.sprite.material.opacity = 0.45;
    p.sprite.visible = true;
  }

  spawnBurst(pos: THREE.Vector3, colorHex: number, count = 12): void {
    for (let i = 0; i < count; i++) {
      const b = this.shards[this.shardCursor];
      this.shardCursor = (this.shardCursor + 1) % this.shards.length;
      b.active = true;
      b.life = 0.5 + Math.random() * 0.3;
      b.mesh.position.copy(pos);
      (b.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
      b.mesh.scale.setScalar(1);
      b.mesh.visible = true;
      b.vel.set((Math.random() - 0.5) * 10, 4 + Math.random() * 7, (Math.random() - 0.5) * 8);
    }
  }

  spawnFootprint(x: number, z: number, wide = false): void {
    const p = this.prints[this.printCursor];
    this.printCursor = (this.printCursor + 1) % this.prints.length;
    p.active = true;
    p.life = 1.1;
    p.mesh.position.set(x, 0.025, z);
    p.mesh.scale.set(wide ? 0.55 : 1.0, 1, wide ? 2.8 : 1.0);
    (p.mesh.material as THREE.MeshBasicMaterial).opacity = 0.34;
    p.mesh.visible = true;
  }

  update(dt: number, elapsed: number, worldSpeed: number, windPush = 0): void {
    const arr = this.weatherGeo.attributes.position.array as Float32Array;
    const wx = windPush !== 0 ? windPush : Math.sin(elapsed * 0.5) * 2.0;
    for (let i = 0; i < this.weatherCount; i++) {
      arr[i * 3] += wx * dt;
      arr[i * 3 + 1] -= (2.4 + (i % 4) * 0.45) * dt;
      arr[i * 3 + 2] += worldSpeed * 0.8 * dt;
      if (arr[i * 3 + 1] < 0) arr[i * 3 + 1] = 25;
      if (arr[i * 3 + 2] > 16) arr[i * 3 + 2] = -82;
      if (arr[i * 3] > 32) arr[i * 3] = -32;
      if (arr[i * 3] < -32) arr[i * 3] = 32;
    }
    this.weatherGeo.attributes.position.needsUpdate = true;

    for (const p of this.puffs) {
      if (!p.active) continue;
      p.life -= dt;
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.z += worldSpeed * 0.45 * dt;
      const prog = 1 - p.life / p.maxLife;
      p.sprite.scale.setScalar(p.baseScale * (1 + prog * 1.8));
      p.sprite.material.opacity = Math.max(0, (1 - prog) * 0.44);
      if (p.life <= 0) { p.active = false; p.sprite.visible = false; }
    }

    for (const b of this.shards) {
      if (!b.active) continue;
      b.life -= dt;
      b.vel.y -= 18 * dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      b.mesh.rotation.x += dt * 6;
      b.mesh.rotation.y += dt * 5;
      b.mesh.scale.setScalar(Math.max(0.01, b.life * 1.35));
      if (b.life <= 0) { b.active = false; b.mesh.visible = false; }
    }

    for (const pr of this.prints) {
      if (!pr.active) continue;
      pr.life -= dt;
      pr.mesh.position.z += worldSpeed * dt;
      (pr.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (pr.life / 1.1) * 0.34);
      if (pr.life <= 0 || pr.mesh.position.z > 12) { pr.active = false; pr.mesh.visible = false; }
    }
  }
}
