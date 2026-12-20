import * as THREE from 'three';
import type { EnvironmentPreset } from '../engine/types';

export class SkyAndMountains {
  public skyUniforms = {
    uTime: { value: 0 },
    uTopColor: { value: new THREE.Color(0x0b1a36) },
    uMidColor: { value: new THREE.Color(0x3b5378) },
    uHorizonColor: { value: new THREE.Color(0xe6a87c) },
    uSunColor: { value: new THREE.Color(0xffd7a3) },
    uAurora: { value: 1.0 }
  };

  private ridgeMat: THREE.MeshStandardMaterial;

  constructor(scene: THREE.Scene) {
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: this.skyUniforms,
      vertexShader: `varying vec3 vPos; void main() { vPos = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform float uTime; uniform vec3 uTopColor; uniform vec3 uMidColor; uniform vec3 uHorizonColor; uniform vec3 uSunColor; uniform float uAurora;
        varying vec3 vPos;
        void main() {
          float h = clamp(vPos.y, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
          col = mix(col, uTopColor, smoothstep(0.24, 0.85, h));
          vec3 sunDir = normalize(vec3(0.14, 0.20, -0.97));
          float sd = max(0.0, dot(vPos, sunDir));
          col += uSunColor * pow(sd, 9.0) * 0.55;

          if (uAurora > 0.01) {
            float mask = smoothstep(-0.1, -0.82, vPos.z) * smoothstep(0.16, 0.36, h) * smoothstep(0.92, 0.42, h);
            float w1 = sin(vPos.x * 4.8 + uTime * 0.36 + sin(vPos.x * 2.0 - uTime * 0.22) * 1.4);
            float r1 = exp(-pow((h - 0.44 - w1 * 0.08) * 11.0, 2.0));
            vec3 a1 = mix(vec3(0.14, 0.98, 0.65), vec3(0.22, 0.85, 1.0), clamp(h * 1.6, 0.0, 1.0));
            col += a1 * r1 * mask * 0.85 * uAurora;
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(265, 36, 20), skyMat));

    // Continuous sculpted alpine ridge ring (zero primitive pyramids!)
    const geo = new THREE.CylinderGeometry(165, 165, 48, 128, 10, true);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const ang = Math.atan2(z, x);
      const t = (y + 24) / 48;
      const n = (1 - Math.abs(Math.sin(ang * 5 + 0.7))) + (1 - Math.abs(Math.sin(ang * 11 - 1.2))) * 0.45;
      const gap = 1.0 - 0.32 * Math.exp(-Math.pow(ang + Math.PI / 2, 2) * 14.0);
      pos.setY(i, -12 + t * (16 + n * 28 * gap));
    }
    geo.computeVertexNormals();
    this.ridgeMat = new THREE.MeshStandardMaterial({ color: 0x3b4e68, roughness: 0.92, side: THREE.BackSide, flatShading: true });
    scene.add(new THREE.Mesh(geo, this.ridgeMat));
  }

  applyPreset(p: EnvironmentPreset): void {
    this.skyUniforms.uTopColor.value.setHex(p.skyTop);
    this.skyUniforms.uMidColor.value.setHex(p.skyMid);
    this.skyUniforms.uHorizonColor.value.setHex(p.horizon);
    this.skyUniforms.uSunColor.value.setHex(p.sunColor);
    this.skyUniforms.uAurora.value = p.auroraIntensity;
    this.ridgeMat.color.setHex(p.cliffColor);
  }
}
