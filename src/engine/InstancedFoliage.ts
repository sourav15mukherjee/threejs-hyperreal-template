import * as THREE from 'three';
import { AssetLoader } from './AssetLoader';
import { applyWorldCurve } from './WorldCurve';
import type { EnvironmentPreset } from './types';

/**
 * Alpha-Cutout Instanced Foliage System (Treeline-style!).
 * Renders dense, feathery pine/forest canopies using intersecting alpha-tested
 * branch cards + custom alpha-tested shadow depth material so real dappled
 * sunlight filters through the branches onto the trail!
 */
export class InstancedFoliageSystem {
  public trunkMat: THREE.MeshStandardMaterial;
  public leafMat: THREE.MeshStandardMaterial;
  public leafDepthMat: THREE.MeshDepthMaterial;
  public trunkGeo: THREE.BufferGeometry;
  public cardGeo: THREE.BufferGeometry;

  private branchTex: THREE.CanvasTexture;

  constructor() {
    this.branchTex = this.createPineBranchCardTexture();

    const barkNormal = AssetLoader.makeNormalMapFromHeight(
      128,
      (u, v) => Math.sin(u * Math.PI * 22) * 0.5 + Math.sin(v * Math.PI * 8 + u * 6) * 0.3,
      3.0,
      2
    );
    this.trunkMat = applyWorldCurve(
      new THREE.MeshStandardMaterial({
        color: 0x4b3322,
        normalMap: barkNormal,
        normalScale: new THREE.Vector2(0.8, 0.8),
        roughness: 0.92
      })
    );

    this.leafMat = applyWorldCurve(
      new THREE.MeshStandardMaterial({
        map: this.branchTex,
        alphaTest: 0.42,
        side: THREE.DoubleSide,
        roughness: 0.82,
        color: 0xffffff
      })
    );

    // Alpha-tested shadow depth material so pine needles cast REAL dappled shadows!
    this.leafDepthMat = applyWorldCurve(
      new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking,
        map: this.branchTex,
        alphaTest: 0.42
      })
    );

    // Subtle organic tapered trunk
    this.trunkGeo = new THREE.CylinderGeometry(0.16, 0.34, 7.6, 8);
    this.trunkGeo.translate(0, 3.8, 0);

    // Crossed arched foliage card geometry (2 curved intersecting quads per tier = rich 3D volume!)
    this.cardGeo = this.createBranchClusterGeometry();
  }

  private createPineBranchCardTexture(): THREE.CanvasTexture {
    return AssetLoader.makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      // Central woody twig
      ctx.strokeStyle = '#4a3220';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, h * 0.96);
      ctx.quadraticCurveTo(w * 0.48, h * 0.5, w * 0.5, h * 0.08);
      ctx.stroke();

      // Layered feathery pine needle fronds radiating organically!
      for (let i = 0; i < 190; i++) {
        const t = i / 190;
        const y = h * (0.9 - t * 0.82);
        const spread = (1.0 - t * 0.72) * (w * 0.44);
        const side = i % 2 === 0 ? 1 : -1;
        const len = spread * (0.55 + (i * 37 % 45) / 100);
        const ang = side * (0.45 + (i % 7) * 0.08);

        const shade = 145 + ((i * 29) % 80);
        ctx.strokeStyle = `rgb(${Math.floor(shade * 0.75)}, ${shade}, ${Math.floor(shade * 0.82)})`;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(w * 0.5, y);
        ctx.quadraticCurveTo(
          w * 0.5 + Math.sin(ang) * len * 0.55,
          y - Math.cos(ang) * len * 0.35,
          w * 0.5 + Math.sin(ang) * len,
          y + 10 - Math.cos(ang) * len * 0.2
        );
        ctx.stroke();
      }
      // Bright snow/sunlight frost tips at upper edges
      ctx.fillStyle = 'rgba(245, 252, 255, 0.72)';
      for (let i = 0; i < 36; i++) {
        const rx = w * (0.24 + ((i * 53) % 52) / 100);
        const ry = h * (0.12 + ((i * 31) % 58) / 100);
        ctx.beginPath();
        ctx.arc(rx, ry, 5 + (i % 6), 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }

  private createBranchClusterGeometry(): THREE.BufferGeometry {
    // 5 stacked tiers of crossed drooping branch cards merged into one crisp BufferGeometry
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    let vOffset = 0;

    const addCard = (yBase: number, radius: number, height: number, rotY: number, tilt: number) => {
      const cos = Math.cos(rotY);
      const sin = Math.sin(rotY);
      const pts: [number, number, number, number, number][] = [
        [-radius, yBase - tilt, 0, 0, 1],
        [radius, yBase - tilt, 0, 1, 1],
        [radius * 0.72, yBase + height, 0, 1, 0],
        [-radius * 0.72, yBase + height, 0, 0, 0]
      ];
      for (const [px, py, pz, u, v] of pts) {
        positions.push(px * cos - pz * sin, py, px * sin + pz * cos);
        normals.push(0, 0.7, 0.7);
        uvs.push(u, v);
      }
      indices.push(vOffset, vOffset + 1, vOffset + 2, vOffset, vOffset + 2, vOffset + 3);
      vOffset += 4;
    };

    const tiers = [
      { y: 1.8, r: 2.35, h: 2.0 },
      { y: 3.1, r: 2.0, h: 1.9 },
      { y: 4.3, r: 1.62, h: 1.75 },
      { y: 5.4, r: 1.22, h: 1.6 },
      { y: 6.4, r: 0.85, h: 1.45 }
    ];
    tiers.forEach((t, ti) => {
      for (let c = 0; c < 3; c++) {
        addCard(t.y, t.r, t.h, (c * Math.PI) / 3 + ti * 0.45, 0.25);
      }
    });

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  /** Creates a 2-draw-call InstancedMesh forest chunk for a track segment */
  createForestChunk(transforms: { x: number; y: number; z: number; scale: number; rotY: number }[]): THREE.Group {
    const group = new THREE.Group();
    const count = transforms.length;
    if (count === 0) return group;

    const trunks = new THREE.InstancedMesh(this.trunkGeo, this.trunkMat, count);
    trunks.castShadow = true;
    trunks.receiveShadow = true;

    const leaves = new THREE.InstancedMesh(this.cardGeo, this.leafMat, count);
    leaves.castShadow = true;
    leaves.receiveShadow = true;
    leaves.customDepthMaterial = this.leafDepthMat;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const t = transforms[i];
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.setScalar(t.scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      leaves.setMatrixAt(i, dummy.matrix);
    }
    trunks.instanceMatrix.needsUpdate = true;
    leaves.instanceMatrix.needsUpdate = true;

    group.add(trunks, leaves);
    return group;
  }

  applyPreset(p: EnvironmentPreset): void {
    this.trunkMat.color.setHex(p.trunkColor);
    this.leafMat.color.setHex(p.foliagePrimary);
  }
}
