import test from 'node:test'
import assert from 'node:assert/strict'
import {LENGTH,STAGE,sections,stageAt} from '../src/route.js'
import {FREE_DRIVE_START} from '../src/drive.js'
import {japanRegions} from '../src/world-design.js'

test('Japan-inspired visual regions map onto all six surveyed Strada stages',()=>{
  assert.equal(LENGTH,24000)
  assert.equal(STAGE,4000)
  assert.deepEqual(japanRegions.map(region=>region.start),[0,4000,8000,12000,16000,20000])
  assert.deepEqual(japanRegions.map(region=>region.base),sections.map(section=>section.name))
  assert.deepEqual(japanRegions.map(region=>region.name),[
    'Shiosato Bay','Aokimori Touge','San Luca Harbor',
    'Kanto Fields','Hakugin Alps','Izu Coast'
  ])
})

test('Free drive keeps its existing San Luca start location',()=>{
  assert.equal(FREE_DRIVE_START.d,8217)
  assert.equal(stageAt(FREE_DRIVE_START.d),2)
  assert.equal(FREE_DRIVE_START.l,4200)
})

test('The original timed stages and route finish remain unchanged',()=>{
  assert.deepEqual(sections.map(region=>region.start),[0,4000,8000,12000,16000,20000])
  assert.deepEqual(sections.map(region=>region.name),[
    'Lago di Sera','Bosco Verde','San Luca','Val di Rocca','Passo delle Aquile','Costa d’Oro'
  ])
})


test('The open-world island has a connected secondary road grid and outlying towns',async()=>{
  const {mapRoadBands,mapCrossings,settlements,secondaryRoadClearance}=await import('../src/world-design.js')
  assert.ok(mapRoadBands.length>=10)
  assert.ok(mapCrossings.length>=20)
  assert.ok(settlements.length>=8)
  assert.equal(secondaryRoadClearance(1200,600,8),true)
  assert.equal(secondaryRoadClearance(850,4500,8),true)
  assert.equal(secondaryRoadClearance(1200,0,8),false)
})
