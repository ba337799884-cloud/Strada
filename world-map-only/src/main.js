import * as THREE from "three";
import {
  LENGTH, sections, roadPoint, sidePoint, terrainHeight, coastWidth,
  altitude, heading, towns, bridges, tunnels, ranges, noise, clamp,
  islandRoadHeight
} from "./strada-route.js";
import { mapRoadBands, mapCrossings } from "./island-roads.js";
import { OriginalStradaEnvironment } from "./original-environment.js";

const canvas = document.querySelector("#world");
const loading = document.querySelector("#loading");
const loadingText = document.querySelector("#loading-text");
const toast = document.querySelector("#toast");
const regionStatus = document.querySelector("#region-status");
const flyButton = document.querySelector("#fly");

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: "high-performance"
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();
scene.background = makeSkyTexture();
scene.fog = new THREE.FogExp2(0xa9bdc4, 0.000018);

const proceduralRoads = new THREE.Group();
proceduralRoads.name = "Overview road network";
const proceduralNature = new THREE.Group();
proceduralNature.name = "Overview forests and meadows";
const proceduralDetails = new THREE.Group();
proceduralDetails.name = "Overview settlement and landmark silhouettes";
const proceduralWater = new THREE.Group();
proceduralWater.name = "Overview ocean";
scene.add(proceduralRoads, proceduralNature, proceduralDetails, proceduralWater);

let originalEnvironment = null;

const camera = new THREE.PerspectiveCamera(
  50,
  window.innerWidth / window.innerHeight,
  0.5,
  90000
);

const mapCenter = roadPoint(LENGTH * 0.5, 0);
const target = new THREE.Vector3(mapCenter.x, 70, mapCenter.z);
const spherical = new THREE.Spherical(28500, 0.96, 0.30);
let yaw = 0;
let pitch = -0.25;
let flightMode = false;
let repositionAfterUnlock = false;
let dragging = false;
let lastPointerX = 0;
let lastPointerY = 0;
let lastFrame = performance.now();
const pressed = new Set();
const clock = new THREE.Clock();

scene.add(new THREE.HemisphereLight(0xe2f2ff, 0x45513f, 1.65));
scene.add(new THREE.AmbientLight(0xc0d0d0, 0.22));

const sun = new THREE.DirectionalLight(0xffe4c3, 2.25);
sun.position.set(mapCenter.x + 14000, 18000, mapCenter.z + 9000);
scene.add(sun);

const fill = new THREE.DirectionalLight(0xc1d9ec, 0.48);
fill.position.set(mapCenter.x - 12000, 6500, mapCenter.z - 16000);
scene.add(fill);

const groundMaterial = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 1,
  metalness: 0
});
const roadMaterial = new THREE.MeshStandardMaterial({
  color: 0x343b3c,
  roughness: 0.96,
  metalness: 0.02
});
const secondaryRoadMaterial = new THREE.MeshStandardMaterial({
  color: 0x414747,
  roughness: 1
});
const grassMaterial = new THREE.MeshStandardMaterial({
  color: 0x7d9a50,
  roughness: 1,
  side: THREE.DoubleSide
});

function makeSkyTexture() {
  const c = document.createElement("canvas");
  c.width = 4;
  c.height = 512;
  const ctx = c.getContext("2d");
  const gradient = ctx.createLinearGradient(0, 0, 0, 512);
  gradient.addColorStop(0, "#41647f");
  gradient.addColorStop(0.43, "#93b2c4");
  gradient.addColorStop(0.78, "#d8d6c9");
  gradient.addColorStop(1, "#edcfaa");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, c.width, c.height);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function terrainColor(d, l, height) {
  const n = noise(d * 0.013, l * 0.017);
  const broad = noise(d * 0.0018, l * 0.0014);
  const color = new THREE.Color();
  if (height < -5.6) color.set("#657f81");
  else if (height < 2) color.set("#b7ad88");
  else if (height > 305) color.set("#d5d2c7");
  else if (height > 235) color.set("#777970");
  else if (height > 145) color.set("#66734d");
  else if (broad > 0.18) color.set("#486a45");
  else if (broad < -0.34) color.set("#81915e");
  else color.set("#6f8550");
  const variation = 0.91 + (n + 1) * 0.045;
  color.multiplyScalar(variation);
  return color;
}

function buildTerrainGrid({
  dStart, dEnd, dStep, lStart, lEnd, lStep, omitCentralCorridor = false
}) {
  const rows = Math.round((dEnd - dStart) / dStep) + 1;
  const columns = Math.round((lEnd - lStart) / lStep) + 1;
  const count = rows * columns;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const indices = [];
  const p = new THREE.Vector3();
  let vertex = 0;

  for (let row = 0; row < rows; row++) {
    const d = dStart + row * dStep;
    for (let column = 0; column < columns; column++) {
      const l = lStart + column * lStep;
      sidePoint(d, l, 0, p);
      const h = terrainHeight(d, l);
      const k = vertex * 3;
      positions[k] = p.x;
      positions[k + 1] = h;
      positions[k + 2] = p.z;
      const color = terrainColor(d, l, h);
      colors[k] = color.r;
      colors[k + 1] = color.g;
      colors[k + 2] = color.b;
      vertex++;
    }
  }

  for (let row = 0; row < rows - 1; row++) {
    for (let column = 0; column < columns - 1; column++) {
      const left = lStart + column * lStep;
      const right = left + lStep;
      if (omitCentralCorridor && Math.abs((left + right) * 0.5) < 1240) continue;
      const a = row * columns + column;
      const b = a + 1;
      const c = a + columns;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  const mesh = new THREE.Mesh(geometry, groundMaterial);
  mesh.name = omitCentralCorridor ? "Island terrain · outer LOD" : "Island terrain · detailed";
  mesh.frustumCulled = true;
  mesh.receiveShadow = false;
  scene.add(mesh);
  return mesh;
}

function addWater() {
  const geometry = new THREE.PlaneGeometry(56000, 48000, 1, 1);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshPhysicalMaterial({
    color: 0x316778,
    roughness: 0.28,
    metalness: 0.12,
    clearcoat: 0.55,
    clearcoatRoughness: 0.3
  });
  const water = new THREE.Mesh(geometry, material);
  water.position.set(mapCenter.x, -8.05, mapCenter.z);
  water.name = "Surrounding ocean";
  proceduralWater.add(water);
}

function addStrip(rows, material, name) {
  if (rows.length < 2) return null;
  const positions = [];
  const indices = [];
  for (let i = 0; i < rows.length; i++) {
    const [left, right] = rows[i];
    positions.push(left.x, left.y, left.z, right.x, right.y, right.z);
    if (i > 0) {
      const a = (i - 1) * 2;
      const b = a + 1;
      const c = i * 2;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.frustumCulled = true;
  proceduralRoads.add(mesh);
  return mesh;
}

function addMainRoad() {
  const rows = [];
  for (let d = 0; d <= LENGTH; d += 8) {
    rows.push([
      roadPoint(d, -4.55, 0.19),
      roadPoint(d, 4.55, 0.19)
    ]);
  }
  addStrip(rows, roadMaterial, "Main island route");

  const markings = [];
  for (let d = 20; d < LENGTH - 20; d += 34) {
    const a = roadPoint(d, 0, 0.235);
    const b = roadPoint(Math.min(LENGTH, d + 11), 0, 0.235);
    markings.push(a.x, a.y, a.z, b.x, b.y, b.z);
  }
  const lineGeometry = new THREE.BufferGeometry();
  lineGeometry.setAttribute("position", new THREE.Float32BufferAttribute(markings, 3));
  const centreLine = new THREE.LineSegments(
    lineGeometry,
    new THREE.LineBasicMaterial({ color: 0xe5d5a3, transparent: true, opacity: 0.86 })
  );
  centreLine.name = "Main route centre markings";
  proceduralRoads.add(centreLine);
}

function addIslandRoads() {
  for (const road of mapRoadBands) {
    const rows = [];
    for (let d = 0; d <= LENGTH; d += 22) {
      const y = islandRoadHeight(d, road.l) + 0.22;
      const left = sidePoint(d, road.l - road.width, 0);
      const right = sidePoint(d, road.l + road.width, 0);
      left.y = y;
      right.y = y;
      rows.push([left, right]);
    }
    addStrip(rows, secondaryRoadMaterial, "Island road · " + road.l);
  }

  for (const station of mapCrossings) {
    const width = Math.max(coastWidth(station, -1), coastWidth(station, 1));
    const rows = [];
    for (let l = -width; l <= width; l += 32) {
      const y = islandRoadHeight(station, l) + 0.22;
      const left = sidePoint(station, l - 4, 0);
      const right = sidePoint(station, l + 4, 0);
      left.y = y;
      right.y = y;
      rows.push([left, right]);
    }
    addStrip(rows, secondaryRoadMaterial, "Cross-island road · " + station);
  }
}

function hash(d, l) {
  const value = Math.sin(d * 127.1 + l * 311.7 + 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function mergeGeometries(parts) {
  const positions = [];
  const normals = [];
  const indices = [];
  let offset = 0;
  for (const part of parts) {
    if (!part.attributes.normal) part.computeVertexNormals();
    const position = part.attributes.position.array;
    const normal = part.attributes.normal.array;
    for (let i = 0; i < position.length; i++) positions.push(position[i]);
    for (let i = 0; i < normal.length; i++) normals.push(normal[i]);
    const source = part.index
      ? part.index.array
      : Array.from({ length: position.length / 3 }, (_, i) => i);
    for (let i = 0; i < source.length; i++) indices.push(source[i] + offset);
    offset += position.length / 3;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}

function makeTreeGeometries() {
  const trunk = new THREE.CylinderGeometry(0.34, 0.58, 8, 6).translate(0, 4, 0);
  const firCrown = mergeGeometries([
    new THREE.ConeGeometry(7.2, 15, 7).translate(0, 11.5, 0),
    new THREE.ConeGeometry(5.5, 13, 7).translate(0, 17.3, 0),
    new THREE.ConeGeometry(3.8, 10, 7).translate(0, 22.2, 0)
  ]);
  const leafCrown = mergeGeometries([
    new THREE.IcosahedronGeometry(5.8, 1).translate(-3.2, 12.4, 0),
    new THREE.IcosahedronGeometry(5.5, 1).translate(3.3, 13.3, 0.8),
    new THREE.IcosahedronGeometry(5.1, 1).translate(0, 16.1, -2.5)
  ]);
  return { trunk, firCrown, leafCrown };
}

function addTreeInstances(records, crownGeometry, foliageColor) {
  if (!records.length) return;
  const { trunk } = treeGeometries;
  const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x5d4935, roughness: 1 });
  const foliageMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 1,
    vertexColors: false
  });
  const trunks = new THREE.InstancedMesh(trunk, trunkMaterial, records.length);
  const crowns = new THREE.InstancedMesh(crownGeometry, foliageMaterial, records.length);
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  records.forEach((tree, index) => {
    position.set(tree.x, tree.y, tree.z);
    rotation.setFromAxisAngle(up, tree.yaw);
    scale.set(tree.scale, tree.scale, tree.scale);
    matrix.compose(position, rotation, scale);
    trunks.setMatrixAt(index, matrix);
    crowns.setMatrixAt(index, matrix);
    crowns.setColorAt(index, new THREE.Color(tree.color || foliageColor));
  });

  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  trunks.name = "Forest tree trunks";
  crowns.name = "Forest canopy";
  trunks.frustumCulled = true;
  crowns.frustumCulled = true;
  proceduralNature.add(trunks, crowns);
}

const treeGeometries = makeTreeGeometries();

function addForests() {
  const firs = [];
  const broadleaf = [];
  const roads = mapRoadBands;
  for (let d = 35; d < LENGTH - 30; d += 72) {
    const west = coastWidth(d, -1);
    const east = coastWidth(d, 1);
    for (let l = -west + 90; l <= east - 90; l += 58) {
      if (Math.abs(l) < 22) continue;
      if (roads.some(road => Math.abs(l - road.l) < road.width + 14)) continue;
      if (mapCrossings.some(station => Math.abs(d - station) < 15)) continue;

      const seed = hash(d, l);
      const forestScore = noise(d * 0.00155, l * 0.00145) +
        0.36 * noise(d * 0.0045, l * 0.0041);
      const town = ranges(d, towns, 270) && Math.abs(l) < 650;
      const chance = clamp(0.17 + (forestScore + 0.55) * 0.31 - (town ? 0.33 : 0), 0.04, 0.66);
      if (seed > chance) continue;

      const h = terrainHeight(d, l);
      if (h < -4.8 || h > 425) continue;
      const p = sidePoint(d, l);
      const scale = 0.72 + hash(d + 13, l - 7) * 0.82;
      const record = {
        x: p.x,
        y: h,
        z: p.z,
        scale,
        yaw: hash(d - 29, l + 81) * Math.PI * 2,
        color: undefined
      };
      if (seed < 0.21 || forestScore < -0.18) {
        record.color = ["#526c45", "#607c4d", "#6d8050"][Math.floor(seed * 11) % 3];
        broadleaf.push(record);
      } else {
        record.color = ["#294d3c", "#355b42", "#496747"][Math.floor(seed * 13) % 3];
        firs.push(record);
      }
      if (firs.length + broadleaf.length >= 28500) break;
    }
    if (firs.length + broadleaf.length >= 28500) break;
  }
  addTreeInstances(firs, treeGeometries.firCrown, "#365a42");
  addTreeInstances(broadleaf, treeGeometries.leafCrown, "#657d4e");
}

function makeGrassGeometry() {
  const positions = [];
  const indices = [];
  const blades = 4;
  for (let i = 0; i < blades; i++) {
    const angle = i * Math.PI / blades;
    const dx = Math.cos(angle) * 0.19;
    const dz = Math.sin(angle) * 0.19;
    const x = -dz * 0.22;
    const z = dx * 0.22;
    const start = positions.length / 3;
    positions.push(
      -dx, 0, -dz,
       dx, 0,  dz,
       x, 1.05 + (i % 2) * 0.25, z
    );
    indices.push(start, start + 1, start + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function addMeadows() {
  const records = [];
  for (let d = 12; d < LENGTH; d += 13) {
    for (const side of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        const offset = 5.5 + hash(d + k * 7, side * 19) * 27;
        const l = side * offset;
        const h = terrainHeight(d, l);
        if (h < -1 || h > 190) continue;
        const p = sidePoint(d, l);
        records.push({
          x: p.x, y: h, z: p.z,
          scale: 0.45 + hash(d + 3, l) * 1.25,
          yaw: hash(d, l + 17) * Math.PI * 2,
          color: ["#71894b", "#899b54", "#627d42"][k]
        });
      }
    }
  }

  const geometry = makeGrassGeometry();
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 1,
    side: THREE.DoubleSide
  });
  const mesh = new THREE.InstancedMesh(geometry, material, records.length);
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  records.forEach((grass, index) => {
    position.set(grass.x, grass.y, grass.z);
    rotation.setFromAxisAngle(up, grass.yaw);
    scale.set(grass.scale, grass.scale, grass.scale);
    matrix.compose(position, rotation, scale);
    mesh.setMatrixAt(index, matrix);
    mesh.setColorAt(index, new THREE.Color(grass.color));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.name = "Roadside grass and meadow";
  proceduralNature.add(mesh);
}

function addRocks() {
  const records = [];
  for (let d = 11200; d < 19800; d += 34) {
    for (const side of [-1, 1]) {
      const l = side * (90 + hash(d, side * 33) * 1600);
      const h = terrainHeight(d, l);
      if (h < 80 || h > 420 || hash(d + 5, l) > 0.39) continue;
      const p = sidePoint(d, l);
      records.push({
        x: p.x, y: h, z: p.z,
        sx: 2.5 + hash(d, l + 2) * 13,
        sy: 2 + hash(d + 8, l) * 11,
        sz: 2 + hash(d - 9, l) * 12,
        yaw: hash(d, l - 15) * Math.PI * 2
      });
    }
  }
  if (!records.length) return;
  const mesh = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(1, 0),
    new THREE.MeshStandardMaterial({ color: 0x77776f, roughness: 1 }),
    records.length
  );
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  records.forEach((rock, index) => {
    position.set(rock.x, rock.y + rock.sy * 0.35, rock.z);
    rotation.setFromEuler(new THREE.Euler(0, rock.yaw, 0));
    scale.set(rock.sx, rock.sy, rock.sz);
    matrix.compose(position, rotation, scale);
    mesh.setMatrixAt(index, matrix);
    mesh.setColorAt(index, new THREE.Color(index % 3 === 0 ? 0x8b8b82 : 0x686d68));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.name = "Alpine rock fields";
  proceduralNature.add(mesh);
}

function addSettlements() {
  const bodyMaterials = [
    new THREE.MeshStandardMaterial({ color: 0xb8ad93, roughness: 1 }),
    new THREE.MeshStandardMaterial({ color: 0x9f9a89, roughness: 1 }),
    new THREE.MeshStandardMaterial({ color: 0xc7b89a, roughness: 1 }),
    new THREE.MeshStandardMaterial({ color: 0x8d9a91, roughness: 1 })
  ];
  const roofMaterials = [
    new THREE.MeshStandardMaterial({ color: 0x72564a, roughness: 1 }),
    new THREE.MeshStandardMaterial({ color: 0x4e5a5e, roughness: 1 }),
    new THREE.MeshStandardMaterial({ color: 0x9b7458, roughness: 1 })
  ];
  const bodyGeometry = new THREE.BoxGeometry(1, 1, 1);
  const roofGeometry = new THREE.ConeGeometry(1, 1, 4);
  let placed = 0;

  towns.forEach(([start, end], townIndex) => {
    const count = 8 + (townIndex % 4) * 3;
    for (let i = 0; i < count; i++) {
      const d = start + 35 + hash(start + i * 19, townIndex) * Math.max(20, end - start - 70);
      const side = hash(end + i, townIndex + 7) > 0.5 ? 1 : -1;
      const l = side * (58 + hash(d, townIndex + 31) * 260);
      const h = terrainHeight(d, l);
      if (h < 0 || h > 280) continue;
      const p = sidePoint(d, l);
      const width = 9 + hash(d + 2, l) * 10;
      const depth = 8 + hash(d, l + 4) * 8;
      const height = 6 + hash(d + 5, l - 2) * 7;
      const yawHouse = heading(d) + (hash(d, l + 8) - 0.5) * 0.36;

      const body = new THREE.Mesh(bodyGeometry, bodyMaterials[(townIndex + i) % bodyMaterials.length]);
      body.position.set(p.x, h + height * 0.5, p.z);
      body.scale.set(width, height, depth);
      body.rotation.y = yawHouse;
      body.castShadow = false;
      proceduralDetails.add(body);

      const roof = new THREE.Mesh(roofGeometry, roofMaterials[(townIndex + i) % roofMaterials.length]);
      roof.position.set(p.x, h + height + 2.9, p.z);
      roof.scale.set(width * 0.79, 5.8, depth * 0.79);
      roof.rotation.y = yawHouse + Math.PI / 4;
      proceduralDetails.add(roof);
      placed++;
    }
  });

  return placed;
}

function addBridgePiers() {
  const material = new THREE.MeshStandardMaterial({ color: 0x7c7e78, roughness: 1 });
  for (const [start, end] of bridges) {
    for (let d = start + 24; d < end - 12; d += 48) {
      for (const side of [-1, 1]) {
        const road = roadPoint(d, side * 3.6, 0.12);
        const ground = terrainHeight(d, side * 11);
        const height = road.y - ground;
        if (height < 9 || height > 115) continue;
        const pier = new THREE.Mesh(
          new THREE.CylinderGeometry(0.65, 1.15, height, 7),
          material
        );
        pier.position.set(road.x, ground + height * 0.5, road.z);
        pier.rotation.y = heading(d);
        proceduralDetails.add(pier);
      }
    }
  }
}

function addTunnelPortals() {
  const stone = new THREE.MeshStandardMaterial({ color: 0x777b76, roughness: 1 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b2425, roughness: 1 });
  for (const [start] of tunnels) {
    const p = roadPoint(start, 0, 0.2);
    const portal = new THREE.Mesh(new THREE.BoxGeometry(9.7, 10.5, 1.6), dark);
    portal.position.set(p.x, p.y + 4.8, p.z - Math.cos(heading(start)) * 0.75);
    portal.rotation.y = heading(start);
    proceduralDetails.add(portal);

    const arch = new THREE.Mesh(new THREE.TorusGeometry(4.8, 0.62, 8, 24, Math.PI), stone);
    arch.position.set(p.x, p.y + 5.1, p.z);
    arch.rotation.y = heading(start);
    proceduralDetails.add(arch);
  }
}

function addLighthouse() {
  const d = LENGTH - 300;
  const p = sidePoint(d, 48);
  const base = terrainHeight(d, 48);
  const tower = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 4.4, 31, 12),
    new THREE.MeshStandardMaterial({ color: 0xd7d1bd, roughness: 0.9 })
  );
  tower.position.set(p.x, base + 15.5, p.z);
  proceduralDetails.add(tower);

  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(4.6, 4.5, 8),
    new THREE.MeshStandardMaterial({ color: 0x8c4c3f, roughness: 0.8 })
  );
  roof.position.set(p.x, base + 33, p.z);
  proceduralDetails.add(roof);

  const beacon = new THREE.PointLight(0xffdc9a, 2.2, 420, 2);
  beacon.position.set(p.x, base + 30, p.z);
  proceduralDetails.add(beacon);
}

function updateOrbitCamera() {
  const offset = new THREE.Vector3().setFromSpherical(spherical);
  camera.position.copy(target).add(offset);
  camera.lookAt(target);
}

async function activateOriginalRegion(distance, name, lateral = 0) {
  try {
    if (!originalEnvironment) {
      originalEnvironment = new OriginalStradaEnvironment({
        scene,
        renderer,
        camera,
        onProgress: (_value, label) => {
          if (label) regionStatus.textContent =
            (name || "REGION").toUpperCase() + " · " + label.toUpperCase();
        }
      });
    }
    const detail = await originalEnvironment.focus(distance, lateral);
    proceduralRoads.visible = false;
    proceduralNature.visible = false;
    proceduralDetails.visible = false;
    proceduralWater.visible = false;
    regionStatus.textContent = (name || "REGION").toUpperCase() + " · ORIGINAL STRADA WORLD";
    window.__STRADA_DETAIL_READY = {
      ...detail,
      regionName: name || "Region",
      modelsLoaded: true,
      mapOnly: true
    };
    window.dispatchEvent(new CustomEvent("strada-detail-ready", {
      detail: window.__STRADA_DETAIL_READY
    }));
    notify("Original STRADA scenery loaded");
  } catch (error) {
    console.error("Original STRADA detail failed to load", error);
    originalEnvironment?.showOverview();
    proceduralRoads.visible = true;
    proceduralNature.visible = true;
    proceduralDetails.visible = true;
    proceduralWater.visible = true;
    regionStatus.textContent = (name || "REGION").toUpperCase() + " · PROCEDURAL VIEW";
    notify("Original scenery could not load: " + (error?.message || "check console"));
  }
}

function setLoading(message) {
  loadingText.textContent = message;
}

function notify(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  window.clearTimeout(notify.timer);
  notify.timer = window.setTimeout(() => toast.classList.remove("visible"), 2300);
}

function jumpToRegion(distance, name) {
  if (document.pointerLockElement) {
    repositionAfterUnlock = true;
    document.exitPointerLock();
  }
  const requested = clamp(distance, 0, LENGTH);
  // The town meshes sit inside San Luca's surveyed settlement footprint.
  const d = name === "Harbor" ? 8100 : requested;
  const offsets = {
    "Lakeside": 600,
    "Old Forest": 0,
    "Harbor": 4200,
    "Upper Valley": -900,
    "Alpine Pass": -3000,
    "Pacific Coast": -5200
  };
  const lateral = offsets[name] ?? 0;
  const p = sidePoint(d, lateral);
  target.set(p.x, p.y + 95, p.z);
  spherical.set(d > 13000 && d < 19000 ? 6200 : 4800, 0.82, 0.4);
  updateOrbitCamera();
  regionStatus.textContent = (name || "REGION").toUpperCase() + " · LOADING WORLD DETAIL";
  notify("Opening " + (name || "region"));
  void activateOriginalRegion(d, name, lateral);
}

function setOverview() {
  if (document.pointerLockElement) {
    repositionAfterUnlock = true;
    document.exitPointerLock();
  }
  target.set(mapCenter.x, 85, mapCenter.z);
  spherical.set(28500, 0.96, 0.30);
  updateOrbitCamera();
  originalEnvironment?.showOverview();
  proceduralRoads.visible = true;
  proceduralNature.visible = true;
  proceduralDetails.visible = true;
  proceduralWater.visible = true;
  regionStatus.textContent = "FULL ISLAND OVERVIEW";
}

document.querySelector("#overview").addEventListener("click", setOverview);
flyButton.addEventListener("click", () => {
  if (document.pointerLockElement === canvas) {
    document.exitPointerLock();
  } else if (canvas.requestPointerLock) {
    canvas.requestPointerLock();
  } else {
    notify("Pointer lock is not available in this browser.");
  }
});

document.querySelectorAll("[data-d]").forEach(button => {
  button.addEventListener("click", () => {
    jumpToRegion(Number(button.dataset.d), button.dataset.name);
  });
});

canvas.addEventListener("pointerdown", event => {
  if (flightMode) return;
  dragging = true;
  lastPointerX = event.clientX;
  lastPointerY = event.clientY;
  canvas.setPointerCapture?.(event.pointerId);
});
canvas.addEventListener("pointerup", () => { dragging = false; });
canvas.addEventListener("pointercancel", () => { dragging = false; });
canvas.addEventListener("pointermove", event => {
  if (flightMode) {
    yaw -= event.movementX * 0.0018;
    pitch = clamp(pitch - event.movementY * 0.0018, -1.43, 1.43);
    camera.rotation.set(pitch, yaw, 0, "YXZ");
    return;
  }
  if (!dragging) return;
  const dx = event.clientX - lastPointerX;
  const dy = event.clientY - lastPointerY;
  lastPointerX = event.clientX;
  lastPointerY = event.clientY;
  spherical.theta -= dx * 0.0042;
  spherical.phi = clamp(spherical.phi + dy * 0.0032, 0.12, 1.52);
  updateOrbitCamera();
});
canvas.addEventListener("wheel", event => {
  if (flightMode) return;
  event.preventDefault();
  spherical.radius = clamp(spherical.radius * Math.exp(event.deltaY * 0.0011), 450, 42000);
  updateOrbitCamera();
}, { passive: false });

document.addEventListener("pointerlockchange", () => {
  flightMode = document.pointerLockElement === canvas;
  flyButton.classList.toggle("active", flightMode);
  flyButton.innerHTML = flightMode
    ? 'EXIT FLIGHT <span>ESC</span>'
    : 'FLY CAMERA <span>⌁</span>';
  if (flightMode) {
    const direction = camera.getWorldDirection(new THREE.Vector3());
    yaw = Math.atan2(-direction.x, -direction.z);
    pitch = Math.asin(clamp(direction.y, -1, 1));
    camera.rotation.order = "YXZ";
    camera.rotation.set(pitch, yaw, 0, "YXZ");
    regionStatus.textContent = "FREE CAMERA · WASD";
  } else {
    pressed.clear();
    if (repositionAfterUnlock) {
      repositionAfterUnlock = false;
    } else {
      const viewDirection = camera.getWorldDirection(new THREE.Vector3());
      target.copy(camera.position).addScaledVector(viewDirection, 1600);
      spherical.setFromVector3(camera.position.clone().sub(target));
    }
    regionStatus.textContent = "ORBIT CAMERA · DRAG TO LOOK";
  }
});

document.addEventListener("pointerlockerror", () => {
  notify("Could not lock the camera. Try clicking FLY CAMERA again.");
});

window.addEventListener("keydown", event => {
  const key = event.key.toLowerCase();
  if (["w", "a", "s", "d", "q", "e", "shift", " "].includes(key)) event.preventDefault();
  pressed.add(key);
  if (key === "o") setOverview();
  if (/^[1-6]$/.test(key)) {
    const region = sections[Number(key) - 1];
    if (region) jumpToRegion(region.start + 250, region.label);
  }
});
window.addEventListener("keyup", event => pressed.delete(event.key.toLowerCase()));
window.addEventListener("blur", () => pressed.clear());

function updateFlight(delta) {
  if (!flightMode) return;
  const forward = new THREE.Vector3(
    Math.sin(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    -Math.cos(yaw) * Math.cos(pitch)
  );
  const right = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
  const movement = new THREE.Vector3();
  if (pressed.has("w")) movement.add(forward);
  if (pressed.has("s")) movement.sub(forward);
  if (pressed.has("d")) movement.add(right);
  if (pressed.has("a")) movement.sub(right);
  if (pressed.has("e") || pressed.has(" ")) movement.y += 1;
  if (pressed.has("q") || pressed.has("control")) movement.y -= 1;
  if (movement.lengthSq() > 0) {
    movement.normalize();
    const speed = pressed.has("shift") ? 1150 : 340;
    camera.position.addScaledVector(movement, speed * delta);
  }
  camera.rotation.set(pitch, yaw, 0, "YXZ");
}

function resize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.setSize(width, height);
}
window.addEventListener("resize", resize);

async function buildWorld() {
  setLoading("Generating the coast and 24 km island terrain…");
  await new Promise(requestAnimationFrame);
  addWater();

  buildTerrainGrid({
    dStart: 0, dEnd: LENGTH, dStep: 100,
    lStart: -6500, lEnd: 6500, lStep: 100,
    omitCentralCorridor: true
  });
  buildTerrainGrid({
    dStart: 0, dEnd: LENGTH, dStep: 24,
    lStart: -1200, lEnd: 1200, lStep: 24
  });

  setLoading("Laying the main route and island road network…");
  await new Promise(requestAnimationFrame);
  addMainRoad();
  addIslandRoads();

  setLoading("Growing the forests, meadows and alpine rock fields…");
  await new Promise(requestAnimationFrame);
  addForests();
  addMeadows();
  addRocks();

  setLoading("Placing villages, bridges and coast landmarks…");
  await new Promise(requestAnimationFrame);
  const buildingCount = addSettlements();
  addBridgePiers();
  addTunnelPortals();
  addLighthouse();

  updateOrbitCamera();
  loading.classList.add("finished");
  notify("World ready · " + buildingCount + " buildings placed");
  window.__STRADA_WORLD_READY = {
    buildings: buildingCount,
    roadBands: mapRoadBands.length,
    crossings: mapCrossings.length,
    routeLength: LENGTH
  };
  window.dispatchEvent(new CustomEvent("strada-world-ready", {
    detail: window.__STRADA_WORLD_READY
  }));
}

function animate(now) {
  requestAnimationFrame(animate);
  const delta = Math.min(0.05, Math.max(0.001, (now - lastFrame) / 1000));
  lastFrame = now;
  updateFlight(delta);
  originalEnvironment?.updateFrame(now * 0.001, camera);
  renderer.render(scene, camera);
}

updateOrbitCamera();
requestAnimationFrame(animate);
buildWorld().catch(error => {
  console.error(error);
  setLoading("Could not build the world. Check the browser console.");
  loading.classList.add("error");
});