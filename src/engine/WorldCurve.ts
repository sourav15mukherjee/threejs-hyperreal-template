import * as THREE from 'three';

export const worldCurveUniforms = {
  uCurveX: { value: 0.0 },
  uCurveY: { value: 0.00048 },
  uTime: { value: 0.0 }
};

/**
 * Injects gentle horizon roll & sweeping S-curves into any Three.js material
 * while keeping gameplay collision math 100% straight and deterministic.
 */
export function applyWorldCurve<T extends THREE.Material>(mat: T): T {
  if ((mat.userData as Record<string, unknown>).worldCurved) return mat;
  (mat.userData as Record<string, unknown>).worldCurved = true;

  const prevCompile = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile(shader, renderer);
    shader.uniforms.uCurveX = worldCurveUniforms.uCurveX;
    shader.uniforms.uCurveY = worldCurveUniforms.uCurveY;
    shader.vertexShader =
      `uniform float uCurveX;\nuniform float uCurveY;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `
      vec4 mvPosition = vec4( transformed, 1.0 );
      #ifdef USE_INSTANCING
        mvPosition = instanceMatrix * mvPosition;
      #endif
      mvPosition = modelViewMatrix * mvPosition;
      float curveDz = min(0.0, mvPosition.z);
      float dz2 = curveDz * curveDz;
      mvPosition.y -= uCurveY * dz2;
      mvPosition.x += uCurveX * dz2;
      gl_Position = projectionMatrix * mvPosition;
      `
    );
  };
  return mat;
}
