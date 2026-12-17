import {scatter} from './scatter.js'
import {roadData} from './road.js'
import {CHUNK} from './route.js'
import {casters,soilTile} from './soil.js'

const supports=new Map()
function keep(index,items){
  if(!supports.has(index))supports.set(index,casters(items))
  return supports.get(index)
}

if(typeof self!=='undefined')self.onmessage=({data:{kind,index,lateral=0}})=>{
  if(kind==='soil'){
    const data=soilTile(index,k=>supports.get(k)??keep(k,scatter(k)),lateral)
    self.postMessage({kind,index,lateral,data},[data.pixels.buffer])
  }else if(kind==='grove'){
    const data=scatter(index)
    for(const k of supports.keys())if(Math.abs(k-index)>12)supports.delete(k)
    keep(index,data)
    self.postMessage({kind,index,data},[data.buffer])
  }else{
    const data=roadData(index*CHUNK)
    const buffers=[]
    for(const {packet} of data)for(const value of Object.values(packet)){
      if(ArrayBuffer.isView(value))buffers.push(value.buffer)
    }
    self.postMessage({kind,index,data},buffers)
  }
}
