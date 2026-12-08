# Procedural 3D Models & Geometry (`frontend/public/assets/models/`)

PARADOX constructs all 3D investigative environments, props, and stylized noir character silhouettes via **procedural Three.js / React Three Fiber geometry** (`THREE.BoxGeometry`, `CylinderGeometry`, `LatheGeometry`, `ExtrudeGeometry`, `TubeGeometry`) rather than external `.glb`/`.gltf` model downloads.

## Procedural Scene Asset Inventory

- **Detective Office & Interrogation Room**: Walls, baseboard trim, frosted glass door (`door_creak` spatial anchor), rain-streaked mullion window (`rain_window` spatial anchor), filing cabinets, Venetian blinds.
- **Investigator Desk & Props**: Desk surface, banker's/overhead lamp (`fluorescent_hum` spatial anchor), ticking analog desk clock (`clock_tick` spatial anchor), evidence folders (`paper_rustle`), rotary telephone, magnifying glass, crime scene markers.
- **Stylized Noir Character Silhouettes**: Articulated minimal head/torso/shoulders silhouettes with expressive lighting, posture tilt, and subtle procedural idle/speaking motion synced via `VoiceSynth` progress callbacks (no fake phoneme lip-sync).

## License

Original procedural 3D geometry created for PARADOX — MIT / CC0 1.0. Zero external copyrighted 3D meshes.
