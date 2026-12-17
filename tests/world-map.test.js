import test from 'node:test'
import assert from 'node:assert/strict'
import {CITY_WORLD,cityRoadLayout,cityTerrainHeight,resolveCityCollision,terrainMaterial,towerMaterial,waterMaterial} from '../src/world-map.js'
import {Drive} from '../src/drive.js'

test('Vesper Bay is a separate bounded world, not a lateral extension of the mountain road',()=>{
  assert.ok(CITY_WORLD.maxD-CITY_WORLD.minD>=9000)
  assert.ok(CITY_WORLD.maxL-CITY_WORLD.minL>=9000)
  assert.ok(CITY_WORLD.startD>CITY_WORLD.minD&&CITY_WORLD.startD<CITY_WORLD.maxD)
  assert.ok(CITY_WORLD.startL>CITY_WORLD.minL&&CITY_WORLD.startL<CITY_WORLD.maxL)
})

test('City terrain returns finite ground heights across downtown, suburbs, hills and shoreline',()=>{
  const samples=[
    [CITY_WORLD.startD,CITY_WORLD.startL],
    [11700,-1500],[13200,2500],[15300,2600],[16000,-3900],
    [9300,3900],[8200,4800],[16400,-4800]
  ]
  for(const [d,l] of samples){
    const height=cityTerrainHeight(d,l)
    assert.ok(Number.isFinite(height),'non-finite terrain at '+d+', '+l)
    assert.ok(height>-10&&height<260,'unexpected terrain height '+height)
  }
})

test('City road layout contains a connected two-axis street grid and major routes',()=>{
  const roads=cityRoadLayout()
  assert.ok(roads.length>50)
  assert.ok(roads.some(r=>r.axis==='D'))
  assert.ok(roads.some(r=>r.axis==='L'))
  assert.ok(roads.filter(r=>r.major).length>=5)
  assert.ok(roads.some(r=>r.axis==='D'&&r.at===0&&r.major))
})

test('Free drive starts inside the city and can progress without triggering Strada finish gates',()=>{
  const s=new Drive()
  s.mapMode=true
  s.trafficEnabled=false
  s.reset(0,'drive')
  assert.equal(s.mapMode,true)
  assert.equal(s.d,CITY_WORLD.startD)
  assert.equal(s.l,CITY_WORLD.startL)
  for(let i=0;i<240;i++)s.tick({throttle:1})
  assert.ok(s.d>CITY_WORLD.startD)
  assert.ok(s.d<CITY_WORLD.maxD)
  assert.equal(s.finished,false)
})


test('City buildings stop the car instead of letting it pass through',()=>{
  const s={mapMode:true,mode:'drive',d:11760,l:-720,yaw:0,vel:22,sideVel:0,rot:0}
  const before={d:s.d,l:s.l}
  assert.equal(resolveCityCollision(s),true)
  assert.ok(s.d!==before.d||s.l!==before.l)
  assert.ok(s.vel===0||s.sideVel===0)
})

test('The open-world car is kept outside the water except at the harbour',()=>{
  const s={mapMode:true,mode:'drive',d:12000,l:5100,yaw:0,vel:20,sideVel:3,rot:0}
  resolveCityCollision(s)
  assert.ok(cityTerrainHeight(s.d,s.l)>=-.66)
  const dock={mapMode:true,mode:'drive',d:9150,l:-4800,yaw:0,vel:0,sideVel:0,rot:0}
  resolveCityCollision(dock)
  assert.equal(dock.l,-4800)
})


test('Every city shader factory creates a material with a real fragment shader',()=>{
  for(const create of [terrainMaterial,towerMaterial,waterMaterial]){
    const material=create({})
    assert.equal(typeof material.vertexShader,'string')
    assert.equal(typeof material.fragmentShader,'string')
    assert.ok(material.fragmentShader.includes('void main(){'))
    material.dispose()
  }
})
