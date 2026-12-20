import * as THREE from 'three';
import { AssetLoader } from './AssetLoader';
import { worldCurveUniforms } from './WorldCurve';
import type { EnvironmentPreset } from './types';

/**
 * Generic 4-Layer PBR Terrain Splatmap Shader:
 * Blends Track/Road -> Shoulder -> Off-Road Ground -> Steep Cliff Rock seamlessly
 * using distance from track center, organic FBM noise, and surface slope normal,
 * plus optional diamond snow micro-sparkles and horizon curvature!
 */
export class TerrainSplatMaterial {
  public material: THREE.MeshStandardMaterial;
  public uniforms = {
    uTrackColor: { value: new THREE.Color(0xe6f2fc) },
    uShoulderColor: { value: new THREE.Color(0xb8d4eb) },
    uGroundColor: { value: new THREE.Color(0xdcebf7) },
    uCliffColor: { value: new THREE.Color(0x3a4d66) },
    uSparkle: { value: 0.9 },
    uCurveX: worldCurveUniforms.uCurveX,
    uCurveY: worldCurveUniforms.uCurveY,
    uTime: worldCurveUniforms.uTime
  };

  constructor() {
    const normalMap = AssetLoader.makeNormalMapFromHeight(
      256,
      (u, v) =>
        Math.sin(u * Math.PI * 12) * Math.cos(v * Math.PI * 12) * 0.35 +
        Math.sin((u + v) * Math.PI * 26) * 0.25 +
        Math.sin(u * Math.PI * 52 - v * Math.PI * 44) * 0.15,
      2.6,
      6
    );

    this.material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.78,
      metalness: 0.04
    });

    this.material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader =
        `uniform float uCurveX;\nuniform float uCurveY;\nvarying vec3 vSplatWorld;\nvarying vec3 vSplatNormal;\n` +
        shader.vertexShader;

      shader.vertexShader = shader.vertexShader.replace(
        '#include <project_vertex>',
        `
        vec4 mvPosition = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
        #endif
        vSplatWorld = (modelMatrix * mvPosition).xyz;
        vSplatNormal = normalize(mat3(modelMatrix) * objectNormal);
        mvPosition = modelViewMatrix * mvPosition;
        float curveDz = min(0.0, mvPosition.z);
        float dz2 = curveDz * curveDz;
        mvPosition.y -= uCurveY * dz2;
        mvPosition.x += uCurveX * dz2;
        gl_Position = projectionMatrix * mvPosition;
        `
      );

      shader.fragmentShader =
        `uniform vec3 uTrackColor;\nuniform vec3 uShoulderColor;\nuniform vec3 uGroundColor;\nuniform vec3 uCliffColor;\nuniform float uSparkle;\nuniform float uTime;\nvarying vec3 vSplatWorld;\nvarying vec3 vSplatNormal;\n` +
        shader.fragmentShader;

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        float absX = abs(vSplatWorld.x);
        float n1 = sin(vSplatWorld.x * 0.45 + vSplatWorld.z * 0.32) * 0.5 + 0.5;
        float n2 = sin(vSplatWorld.x * 1.4 - vSplatWorld.z * 1.1) * 0.5 + 0.5;
        float edgeNoise = (n1 * 0.65 + n2 * 0.35 - 0.5) * 1.15;

        // Track -> Shoulder -> Off-road Ground -> Steep Cliff Rock
        float tShoulder = smoothstep(3.9 + edgeNoise * 0.5, 5.4 + edgeNoise, absX);
        float tGround   = smoothstep(5.4 + edgeNoise, 8.8 + edgeNoise * 1.4, absX);
        float tCliff    = smoothstep(0.84, 0.58, vSplatNormal.y);

        // Subtle lane-rut darkening inside the track
        float rut = (1.0 - smoothstep(0.0, 0.55, abs(absX - 2.68))) * 0.08 + (1.0 - smoothstep(0.0, 0.55, absX)) * 0.06;
        vec3 col = uTrackColor * (1.0 - rut);
        col = mix(col, uShoulderColor, tShoulder);
        col = mix(col, uGroundColor * (0.92 + 0.16 * n1), tGround);
        col = mix(col, uCliffColor, tCliff);

        // Optional glistening snow micro-sparkles
        if (uSparkle > 0.01) {
          vec2 cell = floor(vSplatWorld.xz * 7.5);
          float h = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
          float tw = pow(max(0.0, sin(uTime * 4.2 + h * 44.0)), 18.0);
          col += vec3(0.95, 0.98, 1.0) * step(0.92, h) * tw * uSparkle * smoothstep(-58.0, -2.0, vSplatWorld.z);
        }
        diffuseColor.rgb *= col;
        `
      );
    };
  }

  applyPreset(p: EnvironmentPreset): void {
    this.uniforms.uTrackColor.value.setHex(p.trackColor);
    this.uniforms.uShoulderColor.value.setHex(p.shoulderColor);
    this.uniforms.uGroundColor.value.setHex(p.groundColor);
    this.uniforms.uCliffColor.value.setHex(p.cliffColor);
    this.uniforms.uSparkle.value = p.snowSparkle;
  }

  /**
   * Builds a single unified, seamlessly tiling terrain strip (road + rolling banks + canyon walls)
   * with strictly periodic Z-undulation so zero horizon cracks ever appear.
   */
  static createSeamlessTerrainGeo(width: number, segmentLength: number): THREE.PlaneGeometry {
    const geo = new THREE.PlaneGeometry(width, segmentLength + 0.25, 44, 10);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const absX = Math.abs(x);
      const zPhase = (z / segmentLength) * Math.PI * 2;
      let y = 0;
      if (absX > 4.6) {
        const d = absX - 4.6;
        const berm = Math.exp(-Math.pow(d - 1.1, 2) * 0.55) * 0.34;
        const hill = Math.pow(d / 18, 1.42) * 6.8;
        const wave = Math.sin(x * 0.18 + zPhase) * 0.72 * Math.min(1, d / 6);
        y = berm + hill + wave;
      }
      pos.setY(i, y);
    }
    geo.computeVertexNormals();
    return geo;
  }
}
