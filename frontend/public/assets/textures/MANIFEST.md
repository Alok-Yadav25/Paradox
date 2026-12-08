# Procedural Textures & Shader Materials (`frontend/public/assets/textures/`)

PARADOX uses **100% procedural Canvas2D / WebGL / GLSL textures and materials** generated at runtime in the 3D scene layer (`frontend/src/scenes/`), keeping bundle sizes tiny, eliminating external CDN dependencies, and guaranteeing deterministic neo-noir aesthetics.

## Procedural Texture Inventory

- **Walnut Desk & Hardwood Floor Grain**: Deterministic multi-octave value noise + anisotropic wood grain bands generated onto offscreen HTML5 Canvas / `THREE.CanvasTexture` (roughness & diffuse maps).
- **Brushed Brass & Aged Metal**: Fine directional micro-scratch noise maps for desk lamp hardware, magnifier bezel, and clock trim.
- **Dossier Paper & Parchment Grain**: Subtle warm fiber speckle + edge vignette maps (`#E9E3D8` / `#D7BE91` ink/paper tones).
- **Noir Raindrop Window Glass**: Animated GLSL fragment shader / procedural normal streak map simulating rain condensation on the office windowpane.
- **Volumetric Dust Motes & Fog Noise**: Soft radial sprite textures generated procedurally for ambient desk-lamp particles.

## License

Original procedural textures & GLSL shaders created for PARADOX — MIT / CC0 1.0. No third-party image files required.
