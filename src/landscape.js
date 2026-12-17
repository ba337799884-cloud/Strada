import * as WorkerModule from './scatter-worker.js?worker&inline'
import {scatter} from './scatter.js'
import {roadData} from './road.js'
import {soilTile,casters} from './soil.js'
import {CHUNK} from './route.js'

// A single worker for both the roadway and its vegetation. One packet in
// flight keeps the queue bounded when drivers jump between distant sectors.
export class Landscape {
  road=new Map()
  grove=new Map()
  soil=new Map()
  constructor(){
    try{
      const SceneryWorker=WorkerModule.default
      this.worker=typeof Worker==='function'?new SceneryWorker():null
      if(!this.worker)return
      this.worker.onmessage=({data:{kind,index,lateral=0,data}})=>{
        this.busy=false
        const key=kind==='soil'?index+':'+Math.round(lateral/48):index
        if(this.contains(kind,index)&&!this[kind].has(key))this[kind].set(key,data)
        this.advance()
      }
      this.worker.onerror=()=>{this.worker?.terminate();this.worker=null}
    }catch{this.worker=null}
  }
  ahead=13
  forest=9
  rear=7
  configure(view){
    const road=Math.min(19,view.road+3)
    const forest=Math.min(19,2+Math.ceil((view.forest+14)/CHUNK))
    const rear=view.rear+1
    if(road!==this.ahead||forest!==this.forest||rear!==this.rear){
      this.ahead=road;this.forest=forest;this.rear=rear
      this.at=undefined
      this.next=[]
    }
  }
  contains(kind,index){
    const step=index-this.at
    if(kind==='soil')return Math.abs(step)<=1
    return step>=-this.rear&&step<=(kind==='grove'?this.forest:this.ahead)
  }
  warm(at,lateral=0){
    const bucket=Math.round(lateral/48)
    if(at===this.at&&bucket===this.lateralBucket)return
    this.at=at
    this.lateralBucket=bucket
    this.next=[]
    const add=(kind,index)=>this.next.push({kind,index:at+index,lateral:bucket*48})
    for(const kind of ['road','grove'])for(const i of this[kind].keys()){
      if(!this.contains(kind,i))this[kind].delete(i)
    }
    for(const key of this.soil.keys()){
      const [station,band]=key.split(':').map(Number)
      if(Math.abs(station-at)>1||Math.abs(band-bucket)>1)this.soil.delete(key)
    }
    // Keep a three-tile contact field around the current roaming position.
    for(let i=0;i<=this.ahead;i++){
      add('road',i)
      if(i<=this.forest)add('grove',i)
      if(i<this.rear){add('road',-i-1);add('grove',-i-1)}
      if(i===2){add('soil',0);add('soil',1);add('soil',-1)}
    }
    this.advance()
  }
  advance(){
    if(!this.worker||this.busy)return
    while(this.next.length){
      const job=this.next.shift()
      const key=job.kind==='soil'?job.index+':'+Math.round((job.lateral||0)/48):job.index
      if(this[job.kind].has(key))continue
      this.busy=true
      this.worker.postMessage(job)
      break
    }
  }
  get(kind,index,lateral=0){
    const map=this[kind]
    const key=kind==='soil'?index+':'+Math.round(lateral/48):index
    if(!map.has(key)){
      if(kind==='soil')map.set(key,soilTile(index,k=>casters(this.get('grove',k)),Math.round(lateral/48)*48))
      else map.set(key,kind==='road'?roadData(index*CHUNK):scatter(index))
    }
    return map.get(key)
  }
}
