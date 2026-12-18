import test from 'node:test'
import assert from 'node:assert/strict'
import {Drive,FREE_DRIVE_START} from '../src/drive.js'
import {roadWidth,barrierContact} from '../src/contact.js'
import {groundPoint,sidePoint,terrainHeight,driveableHeight,LENGTH,worldFrame,FREE_WORLD_LIMIT} from '../src/route.js'
import {setup} from '../src/chassis.js'
import {sampleRide} from '../src/ride.js'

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

test('Free drive starts on a secondary San Luca street and continues past the road finish',()=>{
  const s=new Drive()
  s.openWorld=true
  s.trafficEnabled=false
  s.reset(FREE_DRIVE_START.d,'drive')
  assert.equal(s.mapMode,undefined)
  assert.equal(s.openWorld,true)
  assert.equal(s.d,FREE_DRIVE_START.d)
  assert.equal(s.l,FREE_DRIVE_START.l)
  assert.ok(driveableHeight(s.d,s.l)>=terrainHeight(s.d,s.l)+.15,
    'the spawn should be on a raised secondary town street')
  s.l=24
  for(let i=0;i<240;i++)s.tick({throttle:1})
  assert.ok(s.d>FREE_DRIVE_START.d)
  assert.ok(s.d<LENGTH)
  assert.equal(s.finished,false)
  assert.ok(Number.isFinite(terrainHeight(s.d,s.l)))
})



test('Sustained driving on the outlying town street keeps physics and terrain finite',()=>{
  const s=new Drive()
  s.openWorld=true
  s.trafficEnabled=false
  s.reset(FREE_DRIVE_START.d,'drive')
  assert.equal(s.l,FREE_DRIVE_START.l)
  assert.ok(driveableHeight(s.d,s.l)>-6.42)
  for(let i=0;i<1200;i++){
    s.tick({throttle:.32,turn:i%240<120?.12:-.12})
    assert.ok([s.d,s.l,s.vel,s.sideVel,s.yaw,driveableHeight(s.d,s.l)].every(Number.isFinite))
    assert.ok(s.d>=-FREE_WORLD_LIMIT.distance&&s.d<=LENGTH+FREE_WORLD_LIMIT.distance)
    assert.ok(Math.abs(s.l)<=FREE_WORLD_LIMIT.lateral)
  }
  assert.ok(s.d>FREE_DRIVE_START.d,'the car should keep moving through the off-road world')
})

test('Free roam recovers to the road instead of leaving the car underwater',()=>{
  const events=[]
  const s=new Drive(name=>events.push(name))
  s.openWorld=true
  s.trafficEnabled=false
  s.reset(FREE_DRIVE_START.d,'drive')
  s.l=-400
  s.vel=20
  assert.ok(driveableHeight(s.d,s.l)<-6.42,'the test point is in the water')
  s.tick({throttle:0})
  assert.equal(s.l,0)
  assert.equal(s.vel,0)
  assert.ok(events.includes('recover'))
  assert.ok(driveableHeight(s.d,s.l)>-6.42,'the recovered car is back on the road')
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
    for(const lateral of [-6800,-5400,-3200,-1500,-900,-420,-180,-32,0,32,180,420,900,1500,3200,5400,6800]){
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
  assert.equal(FREE_WORLD_LIMIT.lateral,7000)
  assert.ok(terrainHeight(8217,-1200)>0,'the outer coastline should rise above the sea')
})


test('Free-roam steering uses the actual sideways direction of the rendered terrain',()=>{
  for(const distance of [8217,12000,16800,22500]){
    for(const lateral of [-5200,-1800,500,3200]){
      const frame=worldFrame(distance,lateral)
      const left=sidePoint(distance,lateral-.5)
      const right=sidePoint(distance,lateral+.5)
      const dx=right.x-left.x,dz=right.z-left.z
      const length=Math.hypot(dx,dz)
      assert.ok(length>1e-6)
      assert.ok(Math.abs(frame.normalX-dx/length)<1e-6)
      assert.ok(Math.abs(frame.normalZ-dz/length)<1e-6)
      // Inverting one metre of sideways travel must not create forward motion.
      const vx=frame.normalX, vz=frame.normalZ
      const dRate=(vx*frame.plz-frame.plx*vz)/frame.det
      const lRate=(frame.pdx*vz-vx*frame.pdz)/frame.det
      assert.ok(Math.abs(dRate)<1e-6)
      assert.ok(lRate>0)
    }
  }
})

test('Free-roam steering physically turns the car left and right',()=>{
  function driveWithTurn(turn){
    const s=new Drive()
    s.openWorld=true
    s.trafficEnabled=false
    s.reset(FREE_DRIVE_START.d,'drive')
    s.vel=24
    for(let i=0;i<180;i++)s.tick({throttle:0,turn})
    return s
  }
  const right=driveWithTurn(1)
  const left=driveWithTurn(-1)
  assert.ok(right.steer>0&&left.steer<0)
  assert.ok(right.yaw>0, `right steering should create positive yaw, got ${right.yaw}`)
  assert.ok(left.yaw<0, `left steering should create negative yaw, got ${left.yaw}`)
  assert.ok(right.l>FREE_DRIVE_START.l+.25, `right turn should move right, got ${right.l}`)
  assert.ok(left.l<FREE_DRIVE_START.l-.25, `left turn should move left, got ${left.l}`)
  assert.ok(right.d>FREE_DRIVE_START.d&&left.d>FREE_DRIVE_START.d)
  assert.ok(Number.isFinite(groundPoint(right.d,right.l).y))
  assert.ok(Number.isFinite(groundPoint(left.d,left.l).y))
  for(const s of [right,left]){
    assert.ok(Math.abs(s.l)<=FREE_WORLD_LIMIT.lateral)
    assert.ok(s.d>=-FREE_WORLD_LIMIT.distance&&s.d<=LENGTH+FREE_WORLD_LIMIT.distance)
  }
})


test('The free-drive island has continuous land and sea boundaries on both sides',()=>{
  for(const distance of [1000,8217,14000,23000]){
    assert.ok(terrainHeight(distance,2500)>0,'the east side should remain land')
    assert.ok(terrainHeight(distance,-2500)>0,'the western outer island should remain land')
    assert.ok(terrainHeight(distance,7000)<0,'the east coast should meet the sea')
    assert.ok(terrainHeight(distance,-7000)<0,'the west coast should meet the sea')
  }
})




test('A car straddling the road edge samples grass height on the outside tyres',()=>{
  const s=new Drive()
  s.openWorld=true
  s.trafficEnabled=false
  s.reset(FREE_DRIVE_START.d,'drive')
  s.l=4.5
  assert.ok(Math.abs(s.l)<5.25,'the chassis centre is still in the road-edge transition')
  sampleRide(s,setup[s.carId],1/120,20,1,0,.5,9.81)
  const outside=s.ride.wheels.filter(w=>Math.abs(w.l)>4.43)
  const inside=s.ride.wheels.filter(w=>Math.abs(w.l)<=4.43)
  assert.ok(outside.length>0&&inside.length>0,'the car should have tyres on both surfaces')
  for(const w of outside){
    const expected=driveableHeight(w.d,w.l)-driveableHeight(s.d,s.l)
    assert.ok(Math.abs(w.relief-expected)<.04,
      `outside tyre at l=${w.l.toFixed(2)} should follow grass height`)
  }
})

test('Every off-road tyre follows the sampled grass or secondary-road height',()=>{
  const s=new Drive()
  s.openWorld=true
  s.trafficEnabled=false
  s.reset(FREE_DRIVE_START.d,'drive')
  s.l=600
  const center=driveableHeight(s.d,s.l)
  sampleRide(s,setup[s.carId],1/120,20,1,0,.5,9.81)
  const offsets=[]
  for(const w of s.ride.wheels){
    const expected=driveableHeight(w.d,w.l)-center
    assert.ok(Math.abs(w.relief-expected)<.04,
      `wheel at d=${w.d.toFixed(2)}, l=${w.l.toFixed(2)} should follow ground by ${expected}, got ${w.relief}`)
    offsets.push(w.relief)
  }
  assert.ok(Math.max(...offsets)-Math.min(...offsets)>.01,
    'left/right and front/rear tyres should follow uneven terrain independently')
})

test('Cars can steer across the surveyed off-road terrain without losing the ground frame',()=>{
  for(const lateral of [80,600,1800,4200]){
    const s=new Drive()
    s.openWorld=true
    s.trafficEnabled=false
    s.reset(FREE_DRIVE_START.d,'drive')
    s.l=lateral
    s.vel=24
    const before=groundPoint(s.d,s.l)
    for(let i=0;i<180;i++)s.tick({throttle:0,turn:1})
    const after=groundPoint(s.d,s.l)
    const frame=worldFrame(s.d,s.l)
    assert.ok(s.l>lateral+.1,`right steering should move across terrain from ${lateral}, got ${s.l}`)
    assert.ok([after.x,after.y,after.z,frame.normalX,frame.normalZ].every(Number.isFinite))
    assert.ok(Number.isFinite(before.y)&&Number.isFinite(terrainHeight(s.d,s.l)))
  }
})

test('Secondary island roads have physical contact heights matching their raised asphalt',()=>{
  const bands=[600,1800,3000,4200,5300]
  for(const distance of [1000,8217,14000,23000]){
    for(const lateral of bands){
      const ground=terrainHeight(distance,lateral)
      if(ground> -6.27){
        assert.ok(driveableHeight(distance,lateral)>=ground+.15,
          `road at d=${distance}, l=${lateral} should raise the tyre contact surface`)
      }
    }
  }
  // A mapped road line submerged in the original western inlet cannot become
  // a phantom solid surface when the renderer correctly hides its mesh.
  const sea=terrainHeight(8217,-900)
  if(sea<=-6.27)assert.equal(driveableHeight(8217,-900),sea)
})

test('Secondary west-road crossings bridge the sea inlet with a driveable deck',()=>{
  for(const distance of [850,8050,17050,23350]){
    for(const lateral of [-650,-500,-300,-190]){
      assert.ok(terrainHeight(distance,lateral)<-6.42,'the surveyed inlet remains sea below the bridge')
      assert.ok(driveableHeight(distance,lateral)>-6.42,'the crossing deck stays above the water')
    }
    assert.ok(driveableHeight(distance+12,-500)<-6.42,'water remains outside the narrow crossing')
  }
})
