# AGENTS.md — AI Agent Playbook for `threejs-hyperreal-template`

This repository is a **reusable, genre-flexible Modern Three.js 3D game template** engineered for *Treeline*-style atmospheric realism at 60 FPS in the browser.

## Architectural Boundary (Follow Strictly!)
- **`src/engine/` is 100% game-agnostic.** Never put Christmas, Nordic, or game-specific logic inside `src/engine/`.
- **`src/game/` holds your specific game** (biomes, player character/vehicle, obstacles, UI, rules). To start a new game from this template, replace or duplicate `src/game/` while keeping `src/engine/` intact.

## Reusable Engine Modules (`src/engine/`)
1. **`RendererPipeline.ts`** — `WebGLRenderer` (ACES Filmic, 2048px PCFSoft shadows) + `postprocessing` `EffectComposer` with:
   - **`N8AOPostPass`** (real-time Screen-Space Ambient Occlusion for crisp ground-contact shadows)
   - **True Occluded `GodRaysEffect`** (3D trees & props physically slice the sunbeams!)
   - **`BloomEffect`** (luminance-thresholded glow on sun, windows, pickups)
   - **`VignetteEffect`** + **`ToneMappingEffect`**
2. **`TerrainSplat.ts`** — Generic **4-layer PBR Terrain Splatmap Shader** (`onBeforeCompile` on `MeshStandardMaterial`) blending *Track/Road*, *Shoulder*, *Off-Road Ground*, and *Steep Slope Rock* seamlessly via distance-from-track + noise + surface normal.
3. **`InstancedFoliage.ts`** — High-density `THREE.InstancedMesh` forest & undergrowth renderer using **alpha-cutout branch/needle cards** (`alphaTest: 0.45`) with **alpha-tested shadow casting** (`customDepthMaterial`) for real dappled canopy shadows across the trail.
4. **`AssetLoader.ts`** — Unified drop-in loader for Draco-compressed `.glb` models, `.hdr` IBL skies (`RGBELoader` + `PMREMGenerator`), and PBR texture sets, with graceful procedural fallbacks when `public/assets/` is empty.
5. **`WorldCurve.ts`** — Shared `onBeforeCompile` vertex-shader horizon roll + sweeping S-curve bend (works with any `MeshStandardMaterial` / `MeshDepthMaterial`).
6. **`ParticlePool.ts`** — Zero-GC object pools for weather (snow/rain/leaves/dust), ground-kick puffs, footprints/skid-tracks, and sparkle bursts.
7. **`AudioEngine.ts`** — Convolver-reverbed procedural ambient pad + felt-piano + non-fatiguing SFX engine.
8. **`InputManager.ts`** — Unified Keyboard + Touch Swipe + 140ms Input Buffering.

## How to Build a New Game From This Template
1. Add a new `EnvironmentPreset` in `src/game/presets.ts` (4 splat colors/textures, foliage palette, sun direction/color, weather type, fog).
2. Drop any `.glb` models (from Blender, Womp, Blockbench, Sculta, or Poly Haven) into `public/assets/models/` and load them via `AssetLoader.loadGLB()`.
3. Implement your gameplay loop in `src/game/` using `EngineContext`.
4. Verify with `npm run build` (TypeScript + Vite production bundle).
