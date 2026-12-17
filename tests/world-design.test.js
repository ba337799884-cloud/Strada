import test from 'node:test'
import assert from 'node:assert/strict'
import {LENGTH,STAGE,sections,stageAt} from '../src/route.js'
import {FREE_DRIVE_START} from '../src/drive.js'
import {japanRegions,japanFinishName,japanTreeSpecies} from '../src/world-design.js'

test('Japan-inspired map keeps one continuous six-region Strada world',()=>{
  assert.equal(LENGTH,24000)
  assert.equal(STAGE,4000)
  assert.deepEqual(sections,japanRegions)
  assert.deepEqual(sections.map(region=>region.name),[
    'Shiosato Bay','Aokimori Touge','San Luca Harbor',
    'Kanto Fields','Hakugin Alps','Izu Coast'
  ])
  assert.deepEqual(sections.map(region=>region.start),[0,4000,8000,12000,16000,20000])
  assert.equal(japanFinishName,'Cape Shiro')
})

test('Free drive still starts at the San Luca Harbor location',()=>{
  assert.equal(FREE_DRIVE_START.d,8217)
  assert.equal(stageAt(FREE_DRIVE_START.d),2)
  assert.equal(FREE_DRIVE_START.l,1.38)
})

test('Each region selects only Strada tree meshes with a stable regional mix',()=>{
  const expected=[
    [4,3,0],[3,4,2],[4,1,0],[4,3,0],[3,2,4],[4,1,0]
  ]
  for(let region=0;region<expected.length;region++){
    assert.deepEqual(
      [.1,.7,.98].map(roll=>japanTreeSpecies(region,roll)),
      expected[region]
    )
  }
})
