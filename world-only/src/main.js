import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import {
  LENGTH, sidePoint, roadPoint, terrainHeight, coastWidth,
  ranges, forests, bridges, smooth, noise, islandRoadHeight
} from '../../src/route.js';
import { mapRoadBands, mapCrossings } from '../../src/island-roads.js';
import { settlements, japanRegions } from '../../src/world-design.js';

const root = new THREE.Group();
root.name = 'STRADA full 3D world';
root.rotation.y = Math.PI / 2;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x91a9b2);
scene.fog = new THREE.FogExp2(0x9aadb2, 0.000018);
scene.add(root);

const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 2, 60000);
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
  logarithmicDepthBuffer: false
});
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.8));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.16;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.domElement.tabIndex = 0;
renderer.domElement.setAttribute('aria-label', 'Interactive 3D STRADA world map');
document.querySelector('#world').appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.enablePan = true;
controls.screenSpacePanning = true;
controls.minDistance = 420;
controls.maxDistance = 47000;
controls.maxPolarAngle = Math.PI * 0.495;
controls.target.set(0, 180, -LENGTH * 0.5);
controls.update();

const hemi = new THREE.HemisphereLight(0xdce7ee, 0x455347, 1.28);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xffe0b4, 3.1);
sun.position.set(-9500, 14500, 7200);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -15000;
sun.shadow.camera.right = 15000;
sun.shadow.camera.top = 17000;
sun.shadow.camera.bottom = -17000;
sun.shadow.camera.near = 100;
sun.shadow.camera.far = 42000;
sun.shadow.bias = -0.00016;
sun.shadow.normalBias = 0.025;
scene.add(sun, sun.target);

const sky = new Sky();
sky.scale.setScalar(50000);
sky.material.uniforms.turbidity.value = 7.4;
sky.material.uniforms.rayleigh.value = 1.85;
sky.material.uniforms.mieCoefficient.value = 0.0045;
sky.material.uniforms.mieDirectionalG.value = 0.82;
sky.material.uniforms.sunPosition.value.copy(new THREE.Vector3(-0.42, 0.62, 0.31).normalize());
scene.add(sky);

const loading = document.querySelector('#loading');
const progress = document.querySelector('#progress');
const loadingLabel = document.querySelector('#loading-label');
const errorPanel = document.querySelector('#error');

const WATER_LEVEL = -7.68;
const D0 = -1150;
const D1 = LENGTH + 1150;
const L0 = -7150;
const L1 = 7150;
const TERRAIN_STEP = 28;
const terrainColorScratch = new THREE.Color();

const colorForest = new THREE.Color(0.17, 0.255, 0.16);
const colorTown = new THREE.Color(0.48, 0.43, 0.32);
const colorRock = new THREE.Color(0.37, 0.365, 0.33);
const colorSnow = new THREE.Color(0.79, 0.82, 0.82);
const colorShore = new THREE.Color(0.47, 0.43, 0.32);

const townRanges = [
  [980, 1520], [3220, 3710], [5480, 5990], [7750, 8270], [10020, 10570],
  [12320, 12850], [14640, 15180], [16900, 17400], [19270, 19820], [21600, 22150]
];

const rngFor = seed => {
  let x = seed | 0;
  return () => {
    x = (x + 0x6d2b79f5) | 0;
    let t = Math.imul(x ^ (x >>> 15), 1 | x);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const rng = rngFor(0x51a4d39);
const yieldFrame = () => new Promise(resolve => setTimeout(resolve, 0));

function setProgress(value, label) {
  progress.style.width = Math.round(value * 100) + '%';
  loadingLabel.textContent = label;
}

function terrainTint(d, l, h) {
  const forest = ranges(d, forests, 0) ? 1 : 0;
  const broad = noise(d * 0.0062, l * 0.0062);
  const fine = noise(d * 0.041, l * 0.039);
  const town = ranges(d, townRanges, 0) ? 1 : 0;
  const color = terrainColorScratch;
  color.setRGB(
    0.255 + broad * 0.025 + fine * 0.012,
    0.345 + broad * 0.038 + fine * 0.015,
    0.205 + broad * 0.021 + fine * 0.009
  );
  color.lerp(colorForest, forest * 0.43);
  color.lerp(colorTown, town * 0.38);
  color.lerp(colorRock, smooth(95, 225, h) * 0.83);
  color.lerp(colorSnow, smooth(258, 352, h) * 0.96);
  color.lerp(colorShore, (1 - smooth(-4.7, 1.8, h)) * 0.54);
  color.multiplyScalar(0.93 + broad * 0.08 + fine * 0.035);
  return color;
}

function makeGroundTexture() {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  const rand = rngFor(0x3b8129);
  for (let i = 0; i < size * size; i++) {
    const n = rand();
    const grain = rand();
    const k = i * 4;
    const neutral = 198 + n * 45;
    data[k] = neutral + 2;
    data[k + 1] = neutral + grain * 7;
    data[k + 2] = neutral - 6 + n * 5;
    data[k + 3] = 255;
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
  texture.needsUpdate = true;
  return texture;
}

async function buildTerrain() {
  const rows = Math.ceil((D1 - D0) / TERRAIN_STEP) + 1;
  const cols = Math.ceil((L1 - L0) / TERRAIN_STEP) + 1;
  const count = rows * cols;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const indices = new Uint32Array((rows - 1) * (cols - 1) * 6);
  let vertex = 0;

  for (let i = 0; i < rows; i++) {
    const d = D0 + (D1 - D0) * i / (rows - 1);
    for (let j = 0; j < cols; j++) {
      const l = L0 + (L1 - L0) * j / (cols - 1);
      const p = sidePoint(d, l);
      const h = terrainHeight(d, l);
      const k = vertex * 3;
      positions[k] = p.x;
      positions[k + 1] = h;
      positions[k + 2] = p.z;
      const c = terrainTint(d, l, h);
      colors[k] = c.r;
      colors[k + 1] = c.g;
      colors[k + 2] = c.b;
      const uv = vertex * 2;
      uvs[uv] = d / 290;
      uvs[uv + 1] = l / 290;
      vertex++;
    }
    if (i % 36 === 0) {
      setProgress(0.03 + 0.29 * i / rows, 'Sculpting terrain · ' + Math.round(100 * i / rows) + '%');
      await yieldFrame();
    }
  }

  let index = 0;
  for (let i = 0; i < rows - 1; i++) {
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices[index++] = a; indices[index++] = b; indices[index++] = c;
      indices[index++] = b; indices[index++] = d; indices[index++] = c;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: makeGroundTexture(),
    vertexColors: true,
    roughness: 0.98,
    metalness: 0.0,
    side: THREE.DoubleSide
  });
  const terrain = new THREE.Mesh(geometry, material);
  terrain.name = 'Full island terrain · 28 m survey grid';
  terrain.receiveShadow = true;
  terrain.frustumCulled = false;
  root.add(terrain);
  setProgress(0.35, 'Terrain complete · shaping coastline');
}

function addWater() {
  const geometry = new THREE.PlaneGeometry(90000, 90000, 1, 1);
  const material = new THREE.MeshPhysicalMaterial({
    color: 0x15505a,
    roughness: 0.2,
    metalness: 0.24,
    clearcoat: 0.82,
    clearcoatRoughness: 0.14
  });
  const water = new THREE.Mesh(geometry, material);
  water.rotation.x = -Math.PI / 2;
  water.position.y = WATER_LEVEL;
  water.receiveShadow = true;
  water.name = 'Open water';
  scene.add(water);
}

function createRoadMaterial() {
  return new THREE.MeshStandardMaterial({
    color: 0x30383a, roughness: 0.92, metalness: 0.02, side: THREE.DoubleSide
  });
}

function addRoadRun(rows, roadGroup, material, name) {
  if (rows.length < 2) return;
  const positions = new Float32Array(rows.length * 6);
  const uvs = new Float32Array(rows.length * 4);
  const indices = new Uint32Array((rows.length - 1) * 6);
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const k = i * 6;
    positions.set([row.a.x, row.a.y, row.a.z, row.b.x, row.b.y, row.b.z], k);
    uvs.set([0, row.distance, 1, row.distance], i * 4);
  }
  for (let i = 0; i < rows.length - 1; i++) {
    const a = i * 2;
    const k = i * 6;
    indices.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], k);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  roadGroup.add(mesh);
}

function buildRoads() {
  const group = new THREE.Group();
  group.name = 'Complete surveyed road network';
  const material = createRoadMaterial();

  let rows = [];
  for (let d = 0; d <= LENGTH; d += 12) {
    const a = roadPoint(d, -4.12, 0.12);
    const b = roadPoint(d, 4.12, 0.12);
    rows.push({ a, b, distance: d });
  }
  addRoadRun(rows, group, material, 'Main 24 km mountain road');

  for (const road of mapRoadBands) {
    rows = [];
    for (let d = -1200; d <= LENGTH + 1200; d += 24) {
      if (terrainHeight(d, road.l) < WATER_LEVEL + 0.2) {
        addRoadRun(rows, group, material, 'Island road ' + road.l);
        rows = [];
        continue;
      }
      const y = islandRoadHeight(d, road.l) + 0.16;
      const a = sidePoint(d, road.l - road.width); a.y = y;
      const b = sidePoint(d, road.l + road.width); b.y = y;
      rows.push({ a, b, distance: d });
    }
    addRoadRun(rows, group, material, 'Island district road ' + road.l);
  }

  for (const station of mapCrossings) {
    rows = [];
    for (let l = -6900; l <= 6900; l += 18) {
      const y = islandRoadHeight(station, l) + 0.19;
      if (y < WATER_LEVEL + 0.24) {
        addRoadRun(rows, group, material, 'Crossing ' + station);
        rows = [];
        continue;
      }
      const a = sidePoint(station - 3.78, l); a.y = y;
      const b = sidePoint(station + 3.78, l); b.y = y;
      rows.push({ a, b, distance: l });
    }
    addRoadRun(rows, group, material, 'Cross-island causeway ' + station);
  }

  root.add(group);

  const marks = [];
  for (let d = 10; d < LENGTH - 20; d += 72) {
    const a = roadPoint(d, 0, 0.19);
    const b = roadPoint(d + 29, 0, 0.19);
    marks.push(a.x, a.y, a.z, b.x, b.y, b.z);
  }
  const markGeo = new THREE.BufferGeometry();
  markGeo.setAttribute('position', new THREE.Float32BufferAttribute(marks, 3));
  const marking = new THREE.LineSegments(markGeo, new THREE.LineBasicMaterial({ color: 0xe2c58c }));
  marking.name = 'Main route centre markings';
  root.add(marking);
  setProgress(0.42, 'Laying the mountain road and island network');
}

function makePineGeometry() {
  const trunk = new THREE.CylinderGeometry(0.46, 0.78, 7.5, 7);
  trunk.translate(0, 3.75, 0);
  const low = new THREE.ConeGeometry(5.4, 8.7, 8, 1);
  low.translate(0, 8.2, 0);
  const mid = new THREE.ConeGeometry(4.1, 7.6, 8, 1);
  mid.translate(0, 12.1, 0);
  const top = new THREE.ConeGeometry(2.7, 6.6, 8, 1);
  top.translate(0, 15.3, 0);
  return mergeGeometries([trunk, low, mid, top], true);
}

function makeBroadleafGeometry() {
  const trunk = new THREE.CylinderGeometry(0.42, 0.7, 7.4, 7);
  trunk.translate(0, 3.7, 0);
  const crownA = new THREE.IcosahedronGeometry(4.9, 1);
  crownA.translate(0, 9.4, 0);
  const crownB = new THREE.IcosahedronGeometry(3.9, 1);
  crownB.translate(3.1, 11, 0.7);
  const crownC = new THREE.IcosahedronGeometry(3.8, 1);
  crownC.translate(-2.7, 10.4, -1.8);
  return mergeGeometries([trunk, crownA, crownB, crownC], true);
}

function nearSettlement(d, l) {
  for (const town of settlements) {
    const center = (town.start + town.end) * 0.5;
    if (Math.abs(d - center) < 270 && Math.abs(l - town.offset) < 230) return true;
  }
  return false;
}

function nearRoad(d, l) {
  if (Math.abs(l) < 28) return true;
  for (const road of mapRoadBands) if (Math.abs(l - road.l) < 22) return true;
  const station = 850 + 900 * Math.round((d - 850) / 900);
  if (station >= 850 && station <= 23350 && Math.abs(d - station) < 22) return true;
  const east = coastWidth(d, 1) - 560;
  const west = -(coastWidth(d, -1) - 560);
  return Math.abs(l - east) < 20 || Math.abs(l - west) < 20;
}

async function buildTrees() {
  const pineGeometry = makePineGeometry();
  const broadGeometry = makeBroadleafGeometry();
  const pineMaterial = [
    new THREE.MeshStandardMaterial({ color: 0x594b36, roughness: 1 }),
    new THREE.MeshStandardMaterial({ color: 0x344d35, roughness: 1 })
  ];
  const broadMaterial = [
    new THREE.MeshStandardMaterial({ color: 0x66533b, roughness: 1 }),
    new THREE.MeshStandardMaterial({ color: 0x56714a, roughness: 1 })
  ];
  const maxPine = 52000, maxBroad = 19000;
  const pines = new THREE.InstancedMesh(pineGeometry, pineMaterial, maxPine);
  const broad = new THREE.InstancedMesh(broadGeometry, broadMaterial, maxBroad);
  pines.name = 'Alpine fir and cedar forests';
  broad.name = 'Broadleaf woodland';
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  let pineCount = 0, broadCount = 0;

  for (let i = 0; i < 158000; i++) {
    const d = D0 + rng() * (D1 - D0);
    const side = rng() < 0.5 ? -1 : 1;
    const l = side * (150 + rng() * (coastWidth(d, side) - 250));
    if (nearRoad(d, l) || nearSettlement(d, l)) continue;
    const h = terrainHeight(d, l);
    if (h < 1.2 || h > 300) continue;
    const forest = !!ranges(d, forests, 0);
    if (rng() > (forest ? 0.79 : 0.085)) continue;

    const p = sidePoint(d, l);
    const scale = 0.62 + rng() * 0.83;
    const height = 0.72 + rng() * 0.76;
    const isBroadleaf = rng() < (forest ? 0.21 : 0.63);
    dummy.position.set(p.x, h - 1.1, p.z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(scale, scale * height, scale);
    dummy.updateMatrix();

    if (isBroadleaf && broadCount < maxBroad) {
      broad.setMatrixAt(broadCount, dummy.matrix);
      tint.setHSL(0.26 + rng() * 0.07, 0.29 + rng() * 0.24, 0.25 + rng() * 0.12);
      broad.setColorAt(broadCount, tint);
      broadCount++;
    } else if (pineCount < maxPine) {
      pines.setMatrixAt(pineCount, dummy.matrix);
      tint.setHSL(0.285 + rng() * 0.055, 0.27 + rng() * 0.22, 0.19 + rng() * 0.1);
      pines.setColorAt(pineCount, tint);
      pineCount++;
    }
    if (i > 0 && i % 18000 === 0) {
      setProgress(0.44 + 0.18 * i / 158000, 'Planting forest belts and tree lines…');
      await yieldFrame();
    }
  }
  pines.count = pineCount;
  broad.count = broadCount;
  pines.instanceMatrix.needsUpdate = true;
  broad.instanceMatrix.needsUpdate = true;
  if (pines.instanceColor) pines.instanceColor.needsUpdate = true;
  if (broad.instanceColor) broad.instanceColor.needsUpdate = true;
  pines.castShadow = false; pines.receiveShadow = true;
  broad.castShadow = false; broad.receiveShadow = true;
  root.add(pines, broad);
  setProgress(0.64, 'Forests planted · ' + (pineCount + broadCount).toLocaleString() + ' trees');
}

function makeGrassGeometry() {
  const positions = [];
  const indices = [];
  const blade = (x, z, width, height, angle) => {
    const dx = Math.cos(angle) * width;
    const dz = Math.sin(angle) * width;
    const k = positions.length / 3;
    positions.push(x - dx, 0, z - dz, x + dx, 0, z + dz, x + dx * 0.18, height, z + dz * 0.18);
    indices.push(k, k + 1, k + 2);
  };
  blade(0, 0, 0.1, 0.72, 0);
  blade(0, 0, 0.1, 0.88, Math.PI * 0.5);
  blade(0, 0, 0.08, 0.63, Math.PI * 0.25);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

async function buildGrass() {
  const mesh = new THREE.InstancedMesh(
    makeGrassGeometry(),
    new THREE.MeshStandardMaterial({ color: 0x8b9d54, roughness: 1, side: THREE.DoubleSide }),
    26000
  );
  mesh.name = 'Meadows and roadside grass';
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  let count = 0;
  for (let i = 0; i < 92000 && count < 26000; i++) {
    const d = D0 + rng() * (D1 - D0);
    const side = rng() < 0.5 ? -1 : 1;
    const l = side * (85 + rng() * (coastWidth(d, side) - 190));
    if (nearRoad(d, l) || nearSettlement(d, l) || ranges(d, forests, 0)) continue;
    const h = terrainHeight(d, l);
    if (h < 1 || h > 170 || rng() > 0.4) continue;
    const p = sidePoint(d, l);
    const s = 0.55 + rng() * 1.65;
    dummy.position.set(p.x, h, p.z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    mesh.setMatrixAt(count, dummy.matrix);
    tint.setHSL(0.2 + rng() * 0.11, 0.26 + rng() * 0.28, 0.32 + rng() * 0.18);
    mesh.setColorAt(count, tint);
    count++;
    if (i > 0 && i % 23000 === 0) {
      setProgress(0.66 + 0.12 * i / 92000, 'Filling meadows with grass…');
      await yieldFrame();
    }
  }
  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = false;
  root.add(mesh);
}

function buildRocks() {
  const geometry = new THREE.DodecahedronGeometry(1, 1);
  const material = new THREE.MeshStandardMaterial({
    color: 0x77766e, roughness: 1, flatShading: true
  });
  const rocks = new THREE.InstancedMesh(geometry, material, 6200);
  rocks.name = 'Alpine rock outcrops';
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  let count = 0;
  for (let i = 0; i < 26000 && count < 6200; i++) {
    const d = 9000 + rng() * 15000;
    const l = (rng() < 0.5 ? -1 : 1) * (70 + rng() * 6100);
    const h = terrainHeight(d, l);
    if (h < 105 || h > 345 || nearRoad(d, l) || nearSettlement(d, l)) continue;
    if (rng() > 0.34) continue;
    const p = sidePoint(d, l);
    const s = 3.5 + rng() * 15;
    dummy.position.set(p.x, h + s * 0.3, p.z);
    dummy.rotation.set(rng() * 0.8, rng() * Math.PI, rng() * 0.8);
    dummy.scale.set(s * (0.8 + rng() * 0.7), s * (0.6 + rng() * 1.3), s);
    dummy.updateMatrix();
    rocks.setMatrixAt(count, dummy.matrix);
    tint.setHSL(0.1 + rng() * 0.09, 0.06 + rng() * 0.09, 0.33 + rng() * 0.19);
    rocks.setColorAt(count, tint);
    count++;
  }
  rocks.count = count;
  rocks.instanceMatrix.needsUpdate = true;
  if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
  root.add(rocks);
}

function buildSettlements() {
  const bodyGeo = new THREE.BoxGeometry(1, 1, 1);
  const roofGeo = new THREE.ConeGeometry(0.75, 0.48, 4);
  roofGeo.rotateY(Math.PI / 4);
  const body = new THREE.InstancedMesh(
    bodyGeo,
    new THREE.MeshStandardMaterial({ color: 0xd4c5a4, roughness: 0.93 }),
    1800
  );
  const roofs = new THREE.InstancedMesh(
    roofGeo,
    new THREE.MeshStandardMaterial({ color: 0x885e43, roughness: 0.92 }),
    1800
  );
  body.name = 'Ten settlement clusters · building walls';
  roofs.name = 'Ten settlement clusters · tiled roofs';
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  let count = 0;
  for (const town of settlements) {
    for (let i = 0; i < 142 && count < 1800; i++) {
      const d = (town.start + town.end) * 0.5 + (rng() - 0.5) * 480;
      const l = town.offset + (rng() - 0.5) * 310;
      if (nearRoad(d, l)) continue;
      const h = terrainHeight(d, l);
      if (h < 0.5) continue;
      const p = sidePoint(d, l);
      const width = 10 + rng() * 13;
      const depth = 9 + rng() * 14;
      const height = 6.5 + rng() * 12;
      const yaw = rng() * Math.PI * 2;
      dummy.position.set(p.x, h + height * 0.5, p.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(width, height, depth);
      dummy.updateMatrix();
      body.setMatrixAt(count, dummy.matrix);
      tint.setHSL(0.075 + rng() * 0.07, 0.19 + rng() * 0.22, 0.58 + rng() * 0.17);
      body.setColorAt(count, tint);

      dummy.position.set(p.x, h + height + 2.7, p.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(width * 0.82, 11.25, depth * 0.82);
      dummy.updateMatrix();
      roofs.setMatrixAt(count, dummy.matrix);
      tint.setHSL(0.055 + rng() * 0.04, 0.31 + rng() * 0.22, 0.28 + rng() * 0.12);
      roofs.setColorAt(count, tint);
      count++;
    }
  }
  body.count = count;
  roofs.count = count;
  body.instanceMatrix.needsUpdate = true;
  roofs.instanceMatrix.needsUpdate = true;
  if (body.instanceColor) body.instanceColor.needsUpdate = true;
  if (roofs.instanceColor) roofs.instanceColor.needsUpdate = true;
  body.castShadow = true;
  roofs.castShadow = true;
  root.add(body, roofs);
}

function buildLighthouse() {
  const d = LENGTH - 165;
  const p = roadPoint(d, -58);
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(7.4, 9.2, 20, 12),
    new THREE.MeshStandardMaterial({ color: 0xd5d4c9, roughness: 0.82 })
  );
  base.position.set(p.x, p.y + 10, p.z);
  base.castShadow = true;
  const lantern = new THREE.Mesh(
    new THREE.CylinderGeometry(5.5, 6.2, 5.5, 12),
    new THREE.MeshStandardMaterial({ color: 0x29383a, metalness: 0.45, roughness: 0.35 })
  );
  lantern.position.set(p.x, p.y + 22.3, p.z);
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(7.2, 5.4, 12),
    new THREE.MeshStandardMaterial({ color: 0x8e5140, roughness: 0.8 })
  );
  roof.position.set(p.x, p.y + 27.4, p.z);
  const glow = new THREE.PointLight(0xffd59a, 28, 1400, 2);
  glow.position.set(p.x, p.y + 23, p.z);
  root.add(base, lantern, roof, glow);
}

function addCoastline() {
  const material = new THREE.LineBasicMaterial({ color: 0xa9c8b4, transparent: true, opacity: 0.36 });
  for (const side of [-1, 1]) {
    const points = [];
    for (let d = 0; d <= LENGTH; d += 72) {
      const p = sidePoint(d, side * coastWidth(d, side));
      p.y = -7.49;
      points.push(p);
    }
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const line = new THREE.Line(geometry, material);
    line.name = side < 0 ? 'West coastline' : 'East coastline';
    root.add(line);
  }
}

function buildBridgePiers() {
  const geometry = new THREE.CylinderGeometry(2.6, 3.2, 1, 8);
  const material = new THREE.MeshStandardMaterial({ color: 0x85877e, roughness: 0.95 });
  const piers = new THREE.InstancedMesh(geometry, material, 240);
  const dummy = new THREE.Object3D();
  let count = 0;
  for (const span of bridges) {
    for (const l of [-7.1, 7.1]) {
      for (let d = span[0] + 26; d < span[1] - 12; d += 72) {
        const p = roadPoint(d, l);
        const ground = terrainHeight(d, l);
        const height = p.y - ground - 0.5;
        if (height < 3.5 || height > 48 || count >= 240) continue;
        dummy.position.set(p.x, ground + height * 0.5, p.z);
        dummy.scale.set(1, height, 1);
        dummy.updateMatrix();
        piers.setMatrixAt(count++, dummy.matrix);
      }
    }
  }
  piers.count = count;
  piers.instanceMatrix.needsUpdate = true;
  root.add(piers);
}

function rotateToWorld(p) {
  root.updateMatrixWorld(true);
  return p.clone().applyMatrix4(root.matrixWorld);
}

function setInitialView() {
  const center = rotateToWorld(roadPoint(LENGTH * 0.5));
  center.y = 165;
  controls.target.copy(center);
  camera.position.copy(center).add(new THREE.Vector3(0, 22000, 4700));
  camera.lookAt(center);
  controls.update();
}

function flyToRegion(index) {
  const region = japanRegions[index];
  if (!region) return;
  const p = rotateToWorld(roadPoint(region.start + 2000));
  p.y = terrainHeight(region.start + 2000, 0) + 180;
  controls.target.copy(p);
  camera.position.copy(p).add(new THREE.Vector3(1550, 3550, 2350));
  camera.lookAt(p);
  controls.update();
  document.querySelectorAll('.region-button').forEach((button, i) => {
    button.classList.toggle('active', i === index);
  });
}

function buildRegionButtons() {
  const host = document.querySelector('#regions');
  for (let i = 0; i < japanRegions.length; i++) {
    const region = japanRegions[i];
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'region-button';
    const name = document.createElement('span');
    name.textContent = region.name;
    const number = document.createElement('small');
    number.textContent = '0' + (i + 1);
    button.append(name, number);
    button.addEventListener('click', () => flyToRegion(i));
    host.appendChild(button);
  }
}

async function buildWorld() {
  try {
    setProgress(0.02, 'Opening the shared STRADA world survey…');
    addWater();
    await buildTerrain();
    buildRoads();
    await buildTrees();
    await buildGrass();
    buildRocks();
    buildSettlements();
    buildBridgePiers();
    buildLighthouse();
    addCoastline();
    buildRegionButtons();
    setInitialView();
    sun.target.position.copy(controls.target);
    sun.target.updateMatrixWorld();
    setProgress(1, 'World ready · select a region or orbit the island');
    await yieldFrame();
    loading.classList.add('done');
    animate();
  } catch (error) {
    console.error(error);
    errorPanel.hidden = false;
    errorPanel.textContent = 'The world could not be built.\n' + (error?.stack || error?.message || error);
    loading.classList.add('done');
  }
}

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}

document.querySelector('#reset-view').addEventListener('click', () => {
  document.querySelectorAll('.region-button').forEach(button => button.classList.remove('active'));
  setInitialView();
});
document.querySelector('#fullscreen').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch (error) {
    console.warn('Fullscreen is unavailable', error);
  }
});
window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.8));
  renderer.setSize(innerWidth, innerHeight);
});

buildWorld();