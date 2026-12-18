import * as THREE from 'three';

import {SurfaceImages} from '../../src/surface-images.js';
import {
  LightRig, fetchMaps, makeSky, surfaceFiles
} from '../../src/light.js';
import {boscoData} from '../../src/bosco.js';
import {ondaData} from '../../src/onda.js';
import {signage} from '../../src/signage.js';
import {surfaceMaterials} from '../../src/surface.js';
import {createIslandMap} from '../../src/island-map.js';
import {Landscape} from '../../src/landscape.js';
import {corridor} from '../../src/road.js';
import {profiles} from '../../src/fidelity.js';
import {habitatData, Nature} from '../../src/nature.js';
import {SoilView} from '../../src/soil-view.js';
import {loadCrinale} from '../../src/crinale.js';
import {falesiaData} from '../../src/falesia.js';
import {pietraData} from '../../src/pietra.js';
import {argineData} from '../../src/argine.js';
import {loadVillages} from '../../src/villages.js';
import {loadBridges} from '../../src/bridges.js';
import {loadTunnels} from '../../src/tunnels.js';
import {loadBasin} from '../../src/basin.js';
import {loadForte} from '../../src/forte.js';
import {loadPorto} from '../../src/porto.js';
import {loadStella} from '../../src/stella.js';
import {loadFunivia} from '../../src/funivia.js';
import {loadCascata} from '../../src/cascata.js';
import {loadObservatory} from '../../src/osservatorio.js';
import {loadIvy} from '../../src/ivy.js';
import {loadSprigs} from '../../src/sprigs.js';
import {loadSottobosco} from '../../src/sottobosco.js';
import {Riva} from '../../src/riva.js';
import {readRiva} from '../../src/riva-records.js';
import {
  LENGTH, CHUNK, roadPoint, sidePoint, terrainHeight, heading, blend, forests
} from '../../src/route.js';

const PROFILE = profiles[4];

function disposeOwned(group) {
  for (const child of [...group.children]) {
    child.traverse(object => {
      if (object.userData?.own && object.geometry) object.geometry.dispose();
    });
    group.remove(child);
  }
}

function detailGroundColor(height, x, z, target) {
  if (height < -4.8) target.setRGB(0.34, 0.38, 0.31);
  else if (height < 3) target.setRGB(0.48, 0.43, 0.31);
  else if (height > 265) target.setRGB(0.76, 0.78, 0.76);
  else if (height > 180) target.setRGB(0.40, 0.41, 0.36);
  else if (height > 95) target.setRGB(0.31, 0.38, 0.27);
  else target.setRGB(0.31, 0.40, 0.24);
  const variation = 0.94 + 0.045 * Math.sin(x * 0.031 + z * 0.017);
  target.multiplyScalar(variation);
  if (height > 245) target.lerp(new THREE.Color(0.91, 0.92, 0.89), 0.72);
  return target;
}

export class OriginalStradaEnvironment {
  constructor({scene, renderer, camera, onProgress = () => {}}) {
    this.scene = scene;
    this.renderer = renderer;
    this.camera = camera;
    this.onProgress = onProgress;
    this.root = new THREE.Group();
    this.root.name = 'Original STRADA environment detail';
    this.root.visible = false;

    this.roadRoot = new THREE.Group();
    this.roadRoot.name = 'Original STRADA road, verge and bridge details';
    this.terrainRoot = new THREE.Group();
    this.terrainRoot.name = 'High-resolution STRADA regional terrain';
    this.root.add(this.terrainRoot, this.roadRoot);

    this.terrainMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.97,
      metalness: 0,
      side: THREE.DoubleSide
    });
    this.loading = null;
    this.ready = false;
    this.activeDistance = null;
    this.activeLateral = null;
    this.profile = PROFILE;
  }

  async ensureLoaded() {
    if (this.ready) return this;
    if (this.loading) return this.loading;
    this.loading = this.load().catch(error => {
      this.loading = null;
      throw error;
    });
    return this.loading;
  }

  async load() {
    const step = (value, label) => this.onProgress(value, label);
    step(0.02, 'Loading STRADA surface maps and lighting…');

    this.images = new SurfaceImages(
      false,
      4,
      this.renderer.capabilities.maxTextureSize,
      () => {}
    );

    const [maps, forestFloor, wind, habitat, relief, stoneBeds, bankBeds, coast] =
      await Promise.all([
        fetchMaps([...surfaceFiles, 'botany.webp'], () => {}, this.images),
        boscoData(),
        ondaData(),
        habitatData(),
        falesiaData(),
        pietraData(),
        argineData(),
        readRiva()
      ]);

    maps.bosco = {value: forestFloor};
    maps.onda = {value: wind};
    maps.signs = {value: signage()};
    this.rig = new LightRig(maps);
    this.rig.style = 'journey';
    this.rig.weather = 0;
    this.u = this.rig.u;
    this.materials = surfaceMaterials(this.u);
    this.soil = new SoilView(this.u);
    this.landscape = new Landscape();
    this.landscape.configure(this.profile);

    step(0.34, 'Loading authored villages, bridges and mountain structures…');
    const [
      villages, bridges, tunnels, basin, forte, porto, stella,
      funivia, waterfall, observatory, crinale, ivy, sprigs, understory
    ] = await Promise.all([
      loadVillages(this.u, this.renderer, this.images),
      loadBridges(this.u, this.images),
      loadTunnels(this.u, this.images),
      loadBasin(this.u),
      loadForte(this.u, this.images),
      loadPorto(this.u),
      loadStella(this.u, this.images),
      loadFunivia(this.u),
      loadCascata(this.u),
      loadObservatory(this.u),
      loadCrinale(this.u),
      loadIvy(this.u),
      loadSprigs(this.u, habitat),
      loadSottobosco(this.u)
    ]);

    this.villages = villages;
    this.bridges = bridges;
    this.tunnels = tunnels;
    this.basin = basin;
    this.forte = forte;
    this.porto = porto;
    this.stella = stella;
    this.funivia = funivia;
    this.waterfall = waterfall;
    this.observatory = observatory;
    this.crinale = crinale;
    this.ivy = ivy;
    this.sprigs = sprigs;
    this.understory = understory;

    this.basin.crossings = this.bridges.root;
    this.basin.root.add(this.forte.root, this.porto.root);

    this.islandMap = createIslandMap(this.materials.road, this.u);
    this.sky = makeSky(this.u);

    step(0.61, 'Preparing original forest, rock and meadow geometry…');
    this.nature = new Nature(
      habitat,
      this.u,
      this.landscape,
      relief,
      stoneBeds,
      bankBeds
    );
    this.nature.view = this.profile;
    this.nature.density = this.profile.density;
    this.u.sight.value = this.profile.sight;

    this.riva = new Riva(habitat, this.u, coast);

    this.root.add(
      this.sky,
      this.islandMap,
      this.basin.root,
      this.villages.root,
      this.bridges.root,
      this.tunnels.root,
      this.funivia.root,
      this.stella.root,
      this.observatory.root,
      this.crinale.root,
      this.nature.root,
      this.ivy.root,
      this.sprigs.root,
      this.understory.root,
      this.waterfall.root,
      this.riva.root
    );

    // The authored materials use the same layer layout as STRADA's renderer.
    for (let layer = 1; layer <= 9; layer++) this.camera.layers.enable(layer);

    this.scene.add(this.root);
    this.ready = true;
    step(1, 'Original STRADA environment ready');
    return this;
  }

  buildRegionalTerrain(distance, lateral) {
    const d0 = Math.max(-1200, distance - 2900);
    const d1 = Math.min(LENGTH + 1200, distance + 2900);
    const l0 = Math.max(-6900, lateral - 2200);
    const l1 = Math.min(6900, lateral + 2200);
    const step = 18;
    const rows = Math.ceil((d1 - d0) / step) + 1;
    const columns = Math.ceil((l1 - l0) / step) + 1;
    const vertexCount = rows * columns;

    const positions = new Float32Array(vertexCount * 3);
    const colors = new Float32Array(vertexCount * 3);
    const indices = new Uint32Array((rows - 1) * (columns - 1) * 6);
    const tint = new THREE.Color();
    const point = new THREE.Vector3();

    let vertex = 0;
    for (let row = 0; row < rows; row++) {
      const d = d0 + (d1 - d0) * row / (rows - 1);
      for (let col = 0; col < columns; col++) {
        const l = l0 + (l1 - l0) * col / (columns - 1);
        sidePoint(d, l, 0, point);
        const h = terrainHeight(d, l);
        const k = vertex * 3;
        positions[k] = point.x;
        positions[k + 1] = h + 0.035;
        positions[k + 2] = point.z;
        detailGroundColor(h, point.x, point.z, tint);
        colors[k] = tint.r;
        colors[k + 1] = tint.g;
        colors[k + 2] = tint.b;
        vertex++;
      }
    }

    let index = 0;
    for (let row = 0; row < rows - 1; row++) {
      for (let col = 0; col < columns - 1; col++) {
        const a = row * columns + col;
        const b = a + 1;
        const c = a + columns;
        const d = c + 1;
        indices[index++] = a; indices[index++] = b; indices[index++] = c;
        indices[index++] = b; indices[index++] = d; indices[index++] = c;
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();

    disposeOwned(this.terrainRoot);
    const mesh = new THREE.Mesh(geometry, this.terrainMaterial);
    mesh.name = 'STRADA high-resolution surveyed ground';
    mesh.userData.own = true;
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    this.terrainRoot.add(mesh);
  }

  async focus(distance, lateral = 0) {
    await this.ensureLoaded();
    const d = Math.max(0, Math.min(LENGTH, distance));
    const l = Number.isFinite(lateral) ? lateral : 0;
    const time = performance.now() * 0.001;
    const position = sidePoint(d, l);

    this.root.visible = true;
    this.camera.updateMatrixWorld(true);
    this.buildRegionalTerrain(d, l);

    this.rig.update(d, time);
    this.u.eyePos.value.copy(this.camera.position);
    this.u.playerPos.value.copy(position);
    this.u.playerDir.value.set(
      Math.sin(heading(d)),
      0,
      -Math.cos(heading(d))
    );
    this.u.forest.value = blend(d, forests, 76);
    this.u.sight.value = this.profile.sight;

    const center = Math.floor(d / CHUNK);
    this.landscape.warm(center, l);
    disposeOwned(this.roadRoot);

    const first = Math.max(0, center - Math.ceil(this.profile.back / CHUNK) - 1);
    const last = Math.min(
      Math.ceil(LENGTH / CHUNK) - 1,
      center + Math.ceil(this.profile.ahead / CHUNK) + 1
    );
    for (let index = first; index <= last; index++) {
      const data = this.landscape.get('road', index);
      const road = corridor(index * CHUNK, this.materials, data);
      this.roadRoot.add(road);
    }

    this.villages.update(d, l);
    this.bridges.update(d, this.profile, true);
    this.tunnels.update(d, this.profile, true);
    this.forte.update(d, time);
    this.porto.update(d, time);
    this.stella.update(d, time);
    this.funivia.update(d, time);
    this.waterfall.update(d, this.profile.density);
    this.observatory.update(d, time);
    this.crinale.update(d, this.profile, true);

    this.nature.root.visible = true;
    this.nature.populate(d, true, true, false, this.camera, l, 0);
    this.nature.selectPass(0);
    this.soil.update(this.landscape, d, l);
    this.ivy.update(this.nature, true, true);
    this.sprigs.update(this.nature, true, true);
    this.understory.update(this.nature, true, true, this.camera);
    this.riva.update(this.nature, true, true, this.camera);

    this.basin.update(this.renderer, this.camera, true, true, this.profile);
    this.activeDistance = d;
    this.activeLateral = l;

    return {
      distance: d,
      region: Math.floor(d / 4000) + 1,
      roadChunks: last - first + 1,
      authoredVillageModule: !!this.villages,
      authoredVillageStructures: !!this.villages.root.children.length,
      authoredVillages: !!this.villages.root.children.length,
      authoredBridges: !!this.bridges.root.children.length,
      authoredTunnels: !!this.tunnels.root.children.length,
      originalVegetation: this.nature.sets.length
    };
  }

  updateFrame(time, camera = this.camera) {
    if (!this.ready || this.activeDistance == null || !this.root.visible) return;
    this.rig.update(this.activeDistance, time);
    this.u.eyePos.value.copy(camera.position);
  }

  showOverview() {
    if (!this.ready) return;
    this.root.visible = false;
    this.activeDistance = null;
    this.activeLateral = null;
  }
}
