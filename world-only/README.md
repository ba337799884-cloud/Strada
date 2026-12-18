# STRADA — World Explorer
A standalone 3D environment viewer built around the surveyed 24 km STRADA world. This project is **map and scenery only**: it contains no cars, driving physics, traffic, races, or driving HUD.

The viewer reuses the route elevation and island-road survey from this repository and builds a continuous full-island terrain mesh, the full road network, coastline and water, forest instances, grass, mountain rock, snow-tinted alpine terrain, and clustered settlements. A free orbit camera lets you inspect the whole landscape or zoom into one of six regions.

## Start in GitHub Codespaces
Run these commands from the repository root (the folder that contains the main \`package.json\`):

\`\`\`bash
npm ci
npx vite --config world-only/vite.config.js
\`\`\`

Open **port 8001** from the Codespaces Ports tab. Keep the terminal running while you view the world.

## Controls
- Left mouse drag: orbit around the world.
- Right mouse drag: pan.
- Mouse wheel: zoom.
- Region buttons: fly to a region.
- Show Entire World: return to the full island view.
- Fullscreen: expand the viewer.

## Source and attribution
This viewer uses the route survey and road/region definitions from STRADA in this repository. The upstream STRADA project is released under the MIT License. See the repository-root \`LICENSE\` file for the full copyright and permission notice. The world-only viewer is a separate project folder and does not replace the original driving game.

## Technical notes
- Three.js WebGL renderer.
- Terrain is generated from the shared route elevation/coastline functions.
- Terrain is sampled at 28 m intervals over the surveyed island.
- Roads follow the central route and secondary island-road definitions.
- Vegetation, rocks, grass, and buildings use instanced meshes to keep draw calls low.
- Camera far plane and terrain bounds are sized for full-world viewing.