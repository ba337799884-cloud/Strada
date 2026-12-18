import test from "node:test";
import assert from "node:assert/strict";
import {
  LENGTH, sections, roadPoint, sidePoint, terrainHeight, coastWidth
} from "../src/strada-route.js";
import { mapRoadBands, mapCrossings } from "../src/island-roads.js";

test("the map keeps the full 24 km STRADA route survey", () => {
  assert.equal(LENGTH, 24000);
  assert.equal(sections.length, 6);
  assert.deepEqual(sections.map(section => section.start), [0, 4000, 8000, 12000, 16000, 20000]);
});

test("the island survey contains its full road network", () => {
  assert.equal(mapRoadBands.length, 10);
  assert.equal(mapCrossings.length, 26);
  assert.ok(mapCrossings[0] < mapCrossings.at(-1));
});

test("route and terrain samples remain finite across the island", () => {
  for (let d = 0; d <= LENGTH; d += 1200) {
    const road = roadPoint(d, 0);
    assert.ok(Number.isFinite(road.x));
    assert.ok(Number.isFinite(road.y));
    assert.ok(Number.isFinite(road.z));
    for (const l of [-5000, -1000, 0, 1000, 5000]) {
      const p = sidePoint(d, l);
      const y = terrainHeight(d, l);
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z));
      assert.ok(Number.isFinite(y), `non-finite terrain at d=${d}, l=${l}`);
    }
  }
});

test("both coastlines fade down to the surrounding sea", () => {
  for (const d of [3500, 8500, 12500, 16500, 21500]) {
    for (const side of [-1, 1]) {
      const edge = coastWidth(d, side);
      const sea = terrainHeight(d, side * (edge + 300));
      assert.ok(Math.abs(sea + 7.65) < 0.08, `coast did not fade at d=${d}, side=${side}`);
    }
  }
});