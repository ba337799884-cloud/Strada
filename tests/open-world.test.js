import test from 'node:test'
import assert from 'node:assert/strict'
import {Drive,FREE_DRIVE_START} from '../src/drive.js'
import {roadWidth,barrierContact} from '../src/contact.js'
import {groundPoint,terrainHeight,LENGTH} from '../src/route.js'

function atBarrier(openWorld,mode='drive'){
  const s=new Drive()
  s.assist='sport'
  s.openWorld=openWorld
  s.reset(98,mode)
  s.l=roadWidth(s.d,1)-s.car.edge+.055
  s.vel=25
  s.sideVel=1.6
  return s
}

test('Free roam lets the player cross the roadside barrier in ordinary driving',()=>{
  const s=atBarrier(true)
  const before=s.l
  barrierContact(s)
  assert.equal(s.contact,null)
  assert.equal(s.l,before)
})

test('Road barriers remain active when free roam is disabled',()=>{
  const s=atBarrier(false)
  barrierContact(s)
  assert.ok(s.contact)
})

test('Time trials keep the original barrier contact rules even if the preference is enabled',()=>{
  const s=atBarrier(true,'trial')
  barrierContact(s)
  assert.ok(s.contact)
})

test('Free drive starts in San Luca on the original route and continues past the road finish',()=>{
  const s=new Drive()
  s.openWorld=true
  s.trafficEnabled=false
  s.reset(FREE_DRIVE_START.d,'drive')
  assert.equal(s.mapMode,undefined)
  assert.equal(s.openWorld,true)
  assert.equal(s.d,FREE_DRIVE_START.d)
  assert.equal(s.l,FREE_DRIVE_START.l)
  s.l=24
  for(let i=0;i<240;i++)s.tick({throttle:1})
  assert.ok(s.d>FREE_DRIVE_START.d)
  assert.ok(s.d<LENGTH)
  assert.equal(s.finished,false)
  assert.ok(Number.isFinite(terrainHeight(s.d,s.l)))
})

test('Off-road terrain samples remain finite across the expanded inland landscape',()=>{
  for(const lateral of [6,24,64,128,220,360,440]){
    const height=terrainHeight(8200,lateral)
    const point=groundPoint(8200,lateral)
    assert.ok(Number.isFinite(height))
    assert.ok(Number.isFinite(point.x)&&Number.isFinite(point.y)&&Number.isFinite(point.z))
    assert.ok(Math.abs(point.y-height)<1e-9)
  }
})
