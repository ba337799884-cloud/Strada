import test from 'node:test'
import assert from 'node:assert/strict'
import {progressiveSteer} from '../src/input.js'

test('keyboard steering builds gradually instead of snapping to full lock',()=>{
  const first=progressiveSteer(0,1,1/60)
  assert.ok(first>0&&first<.1)
  let value=0
  for(let i=0;i<18;i++)value=progressiveSteer(value,1,1/60)
  assert.equal(value,1)
})

test('keyboard steering eases back toward centre when released',()=>{
  const released=progressiveSteer(1,0,1/60)
  assert.ok(released<1&&released>.8)
})

test('keyboard steering reverses progressively instead of snapping across the centre',()=>{
  const reversed=progressiveSteer(1,-1,1/60)
  assert.ok(reversed>0&&reversed<1)
})

test('keyboard steering caps a delayed frame so tab switching cannot jump the wheel',()=>{
  const delayed=progressiveSteer(0,1,5)
  assert.ok(delayed>0&&delayed<.4)
})
