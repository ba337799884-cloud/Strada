# STRADA — World Explorer

A separate, vehicle-free 3D explorer for the full 24 km STRADA island world.

This project is **world only**. It has no playable cars, driving physics, traffic, races, garage, or driving HUD. The wide overview shows the entire island, the main mountain route, ten secondary island roads, twenty-six cross-island connections, coastline, meadows, forests, and alpine terrain.

When you select a region, the viewer loads STRADA's **original authored environment systems** from this repository: detailed road/verge geometry, the surveyed high-resolution ground, forest and undergrowth instances, village and harbour structures, bridges, tunnels, the fort, cableway, waterfall, observatory, and Punta Stella lighthouse. The original surface maps and environment model data are stored under this project's public directory. The standalone viewer never imports the car, cockpit, vehicle physics, traffic, or racing systems.

## Start in GitHub Codespaces

Open a terminal in this folder and run:

    npm install
    npm run dev

Open the forwarded Vite port **5173** in the Ports tab. The original STRADA environment detail is loaded the first time you choose one of the six regions.

For a production build:

    npm run build
    npm run preview

## Camera

- Drag the mouse to orbit the island.
- Use the mouse wheel to zoom.
- Select a region on the left to inspect its detailed environment.
- Choose **Fly Camera**, then use W/A/S/D to move, Q/E to descend or rise, the mouse to look, and Shift to move faster.
- Press Escape to leave flight mode and O to return to the island overview.
- Number keys 1–6 jump to the six regions.

## World data and credits

The world route, terrain/coast survey, regional placements, original environment models, and surface maps are adapted from the STRADA repository and this account's STRADA working copy:

- https://github.com/Leonxlnx/Strada
- https://github.com/ba337799884-cloud/Strada

The upstream STRADA project is distributed under the MIT License. Its copyright notice is preserved in LICENSE. The copied model and surface files retain the upstream repository's license notice and attribution. Three.js 0.180.0 is also distributed under the MIT License.

## Scope note

This is a dedicated scene viewer built around STRADA's world data and authored environment modules. It does not claim to be a byte-for-byte port of the full driving game renderer: car models, cockpit assets, driving simulation, traffic, racing, audio, and gameplay interface are intentionally excluded.
