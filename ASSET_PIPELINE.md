# ASSET_PIPELINE.md — Dropping In 3D Models, HDRIs & PBR Textures

Any 3D tool that exports **glTF 2.0 (`.glb`)** works out of the box with `src/engine/AssetLoader.ts`.

## Supported Tools & Export Settings
- **Blender:** `File -> Export -> glTF 2.0 (.glb)` · Check **+Y Up**, **Apply Modifiers**, and **Draco Mesh Compression**.
- **Womp (`womp.3d`):** Export `.glb`. If triangle count exceeds ~30k, run a quick decimate pass in Blender or `gltf-transform optimize`.
- **Blockbench:** `File -> Export -> Export glTF Model (.glb)`.
- **Sculta (`wrong-nebula/sculta`):** Export `.glb` directly from your pipe script.
- **Poly Haven / AmbientCG:** Download 1K–2K `.hdr` skies into `public/assets/hdri/` and PBR texture sets (`_diff`, `_nor_gl`, `_rough`) into `public/assets/textures/`.

## Folder Conventions
```text
public/assets/
├── models/    # e.g. player.glb, pine_tree.glb, cabin.glb
├── textures/  # e.g. snow_albedo.jpg, snow_normal.jpg, snow_rough.jpg
└── hdri/      # e.g. arctic_twilight_1k.hdr
```

## Optimization Checklist (60 FPS Target)
- Keep hero characters `< 15k` tris and background props `< 3k` tris.
- Use `InstancedMesh` for repeated trees, rocks, fences, and grass.
- Compress `.glb` files with Draco (`npx @gltf-transform/cli optimize in.glb out.glb --compress draco`).
