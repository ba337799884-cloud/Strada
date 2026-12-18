import assert from 'node:assert/strict';
import {
  LENGTH, sidePoint, roadPoint, terrainHeight, coastWidth, islandRoadHeight
} from '../../src/route.js';
import { mapRoadBands, mapCrossings } from '../../src/island-roads.js';
import { settlements, japanRegions } from '../../src/world-design.js';

assert.equal(LENGTH, 24000, 'The world survey should be 24 km long.');
assert.equal(mapRoadBands.length, 10, 'The island should include ten longitudinal road bands.');
assert.equal(mapCrossings.length, 26, 'The island should include 26 cross-island road links.');
assert.equal(settlements.length, 10, 'The world design should contain ten settlements.');
assert.equal(japanRegions.length, 6, 'The world should expose six region fly-to targets.');

for (const d of [0, 4000, 8000, 12000, 16000, 20000, 24000]) {
  assert(Number.isFinite(coastWidth(d, -1)));
  assert(Number.isFinite(coastWidth(d, 1)));
  assert(Number.isFinite(roadPoint(d).x));
  for (const lateral of [-6800, -5200, -1800, 0, 1800, 5200, 6800]) {
    const p = sidePoint(d, lateral);
    assert(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));
    assert(Number.isFinite(terrainHeight(d, lateral)), 'Terrain height must stay finite.');
  }
}
for (const station of mapCrossings) {
  assert(Number.isFinite(islandRoadHeight(station, -680)));
  assert(Number.isFinite(islandRoadHeight(station, 0)));
}
console.log('World survey smoke test passed: terrain, coastline, 10 road bands, 26 crossings and 6 regions.');
