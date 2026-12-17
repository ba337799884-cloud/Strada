import test from 'node:test'
import assert from 'node:assert/strict'
import {drawWorldMap} from '../src/world-map.js'
import {commands} from '../src/input.js'

test('M opens the world map and N keeps the next-track action',()=>{
  assert.equal(commands.KeyM,'map')
  assert.equal(commands.KeyN,'next')
})

test('The full island map draws roads, towns and the player without a browser DOM',()=>{
  const calls=[]
  const context=new Proxy({},{
    get(_target,key){
      if(key==='measureText')return ()=>({width:1})
      return (...args)=>{calls.push(String(key))}
    },
    set(_target,key,value){calls.push('set:'+String(key));return true}
  })
  const canvas={width:0,height:0,getContext:()=>context}
  const state={d:8217,l:4200,yaw:.2,kmh:42}
  drawWorldMap(canvas,state)
  assert.equal(canvas.width,1600)
  assert.equal(canvas.height,900)
  assert.ok(calls.includes('fillText'),'the map should render its labels and location text')
  assert.ok(calls.includes('stroke'),'the map should render route and road lines')
  assert.ok(calls.includes('fill'),'the map should render the island land shape')
})

test('A missing map canvas is safe during an interrupted UI transition',()=>{
  assert.doesNotThrow(()=>drawWorldMap(null,{d:8217,l:1.38,yaw:0,kmh:0}))
})
