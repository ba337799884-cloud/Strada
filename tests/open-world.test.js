import test from 'node:test'
import assert from 'node:assert/strict'
import {Drive,FREE_DRIVE_START} from '../src/drive.js'
import {roadWidth,barrierContact} from '../src/contact.js'
import {groundPoint,terrainHeight,LENGTH,worldFrame,FREE_WORLD_LIMIT} from '../src/route.js'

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

test('Free drive never uses Tour steering to pull the car back toward the route',()=>{
  const s=new Drive()
  s.openWorld=true
  s.assist='tour'
  s.reset(FREE_DRIVE_START.d,'drive')
  s.assist='tour'
  s.vel=24
  s.yaw=.12
  s.tick({throttle:0,turn:0})
  assert.equal(s.steerDemand,0)
  assert.equal(s.autopilot,false)
  assert.equal(s.toggleCruise(),false)
  assert.equal(s.autopilot,false)
  s.tick({throttle:0,turn:.5})
  assert.notEqual(s.steerDemand,0)
})

test('Open-world terrain is continuous, wide and non-folding on both sides of the highway',()=>{
  for(const distance of [100,8217,14000,23900]){
    for(const lateral of [-1500,-900,-420,-180,-32,0,32,180,420,900,1500]){
      const height=terrainHeight(distance,lateral)
      const point=groundPoint(distance,lateral)
      const frame=worldFrame(distance,lateral)
      assert.ok(Number.isFinite(height))
      assert.ok([point.x,point.y,point.z,frame.det,frame.scale,frame.lateralScale].every(Number.isFinite))
      assert.ok(frame.det>.12)
      assert.ok(frame.scale>.2)
      assert.ok(frame.lateralScale>.2)
      assert.ok(Math.abs(point.y-height)<1e-9)
    }
  }
  assert.equal(FREE_WORLD_LIMIT.distance,1400)
  assert.equal(FREE_WORLD_LIMIT.lateral,1540)
  assert.ok(terrainHeight(8217,-1200)>0,'the outer coastline should rise above the sea')
})

test('Free-roam steering responds in both directions away from the highway',()=>{
  const s=new Drive()
  s.openWorld=true
  s.trafficEnabled=false
  s.reset(FREE_DRIVE_START.d,'drive')
  s.l=820
  s.vel=22
  for(let i=0;i<72;i++)s.tick({throttle:.25,turn:1})
  assert.ok(s.steer>0)
  assert.ok(Number.isFinite(groundPoint(s.d,s.l).y))
  for(let i=0;i<90;i++)s.tick({throttle:.25,turn:-1})
  assert.ok(s.steer<0)
  assert.ok(Math.abs(s.l)<=FREE_WORLD_LIMIT.lateral)
  assert.ok(s.d>=-FREE_WORLD_LIMIT.distance&&s.d<=LENGTH+FREE_WORLD_LIMIT.distance)
})
