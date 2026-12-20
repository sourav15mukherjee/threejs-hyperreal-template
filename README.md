# 🌲 Three.js Hyper-Real Game Template

A reusable, **agent-ready Modern Three.js starter template** built with **Vite + TypeScript + Three.js + `postprocessing` + `n8ao`**, featuring **Nordic Dash HD** (plus a live **Winter / Sunlit Forest / Autumn Canyon** preset switcher) as its experimental showcase.

## ✨ Engine Capabilities (`src/engine/`)
- **True Occluded Screen-Space God-Rays (`GodRaysEffect`)** — 3D tree trunks & canopies physically slice the sunlight into dancing shafts.
- **Real-Time Contact Shadows (`N8AOPostPass`)** — Screen-space ambient occlusion grounds trees, boulders, cabins, and characters into the terrain.
- **Alpha-Cutout Instanced Foliage (`InstancedFoliage.ts`)** — Thousands of feathery branch cards rendered in minimal GPU draw calls with **alpha-tested dappled canopy shadows**.
- **4-Layer PBR Terrain Splatting (`TerrainSplat.ts`)** — Seamlessly blends Track/Road, Shoulder, Off-Road Ground, and Cliff Rock with zero hard seams.
- **Drop-In `.glb` (Draco) + `.hdr` + PBR Asset Pipeline (`AssetLoader.ts`)** — Compatible with **Blender, Womp, Blockbench, Sculta, and Poly Haven**, with automatic procedural fallbacks.
- **Zero-GC Particle Pools, Horizon Curvature Shader, Buffered Input & Reverbed Web Audio**.

## 🚀 Quick Start
```bash
npm install
npm run dev
npm run build
```

See [AGENTS.md](./AGENTS.md) for the AI-agent extension playbook and [ASSET_PIPELINE.md](./ASSET_PIPELINE.md) for dropping in external 3D models & HDRIs.
