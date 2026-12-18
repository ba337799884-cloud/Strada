# STRADA — World Explorer

A separate, vehicle-free 3D viewer for the large island world in the STRADA project.

This project is deliberately **map only**. It has no cars, driving physics, racing, traffic, garage, or gameplay HUD. It keeps the 24 km STRADA route survey and the wider island layout, then renders terrain, coastline, water, the main road, ten island roads, twenty-six cross-island connections, vegetation, meadows, alpine rock fields, settlements, bridge supports, tunnel portals, and a lighthouse.

## Start

From this folder:

```bash
npm install
npm run dev
```

Open the local Vite address printed in the terminal. For a production build:

```bash
npm run build
npm run preview
```

## Camera

- Drag the mouse to orbit the island.
- Use the mouse wheel to zoom.
- Select a region on the left to jump to it.
- Choose **Fly Camera**, then use W/A/S/D to move, Q/E to descend or rise, the mouse to look, and Shift to move faster.
- Press Escape to leave flight mode and O to return to the island overview.
- Number keys 1–6 jump to the six regions.

## World data and credits

The island route, coast profile, terrain survey, and road-network station data are adapted from the STRADA repository and this account's STRADA working copy:

- https://github.com/Leonxlnx/Strada
- https://github.com/ba337799884-cloud/Strada

The upstream STRADA project is distributed under the MIT License. Its copyright notice is preserved in [LICENSE](./LICENSE). The standalone viewer code and its procedural environment additions are separate from STRADA's vehicle and racing systems.

The viewer uses Three.js 0.180.0, also distributed under the MIT License. No original car models, music, or game-driving code are loaded by this map-only project.

## Scope note

The terrain uses STRADA's surveyed route and island coast/height functions. Vegetation, roads, settlement silhouettes, water presentation, and the spectator controls are rendered by this map-only viewer; they are not a byte-for-byte export of every original game asset or a claim that the whole original renderer has been ported.
