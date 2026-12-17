import {
  LENGTH,roadPoint,sidePoint,coastWidth,terrainHeight,islandRoadHeight,worldFrame
} from './route.js'
import {mapRoadBands,mapCrossings} from './island-roads.js'
import {settlements,japanRegions} from './world-design.js'

const WIDTH=1600,HEIGHT=900,PAD=66
const SEA='#071720',LAND='#172d2b',LAND_EDGE='#8aa28d'
const MAIN_ROAD='#f5d38c',SIDE_ROAD='#d7d4bc',WATER_ROAD='#d8e0d0'

function coastline(){
  const west=[],east=[]
  for(let d=0;d<=LENGTH;d+=72){
    west.push(sidePoint(d,-coastWidth(d,-1)))
    east.push(sidePoint(d,coastWidth(d,1)))
  }
  if(west.length)west.push(sidePoint(LENGTH,-coastWidth(LENGTH,-1)))
  if(east.length)east.push(sidePoint(LENGTH,coastWidth(LENGTH,1)))
  return {west,east}
}
const SHORE=coastline()
const BOUNDS=(()=>{
  let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity
  for(const p of [...SHORE.west,...SHORE.east]){
    minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x)
    minZ=Math.min(minZ,p.z);maxZ=Math.max(maxZ,p.z)
  }
  return {minX,maxX,minZ,maxZ}
})()

function projection(){
  const scale=Math.min((WIDTH-PAD*2)/(BOUNDS.maxX-BOUNDS.minX),(HEIGHT-PAD*2)/(BOUNDS.maxZ-BOUNDS.minZ))
  const dx=(WIDTH-(BOUNDS.maxX-BOUNDS.minX)*scale)*.5
  const dy=(HEIGHT-(BOUNDS.maxZ-BOUNDS.minZ)*scale)*.5
  return p=>[(p.x-BOUNDS.minX)*scale+dx,(BOUNDS.maxZ-p.z)*scale+dy]
}
const project=projection()

function trace(ctx,points,begin=true){
  let pen=false
  for(const p of points){
    if(!p){pen=false;continue}
    const [x,y]=project(p)
    if(!pen&&begin)ctx.moveTo(x,y)
    else ctx.lineTo(x,y)
    pen=true
  }
}

function strokeWorldLine(ctx,pointAt,step,valid,width,colour){
  ctx.beginPath()
  let pen=false
  for(let d=0;d<=LENGTH;d+=step){
    const l=pointAt(d)
    if(valid&&!valid(d,l)){pen=false;continue}
    const p=sidePoint(d,l),[x,y]=project(p)
    if(!pen)ctx.moveTo(x,y)
    else ctx.lineTo(x,y)
    pen=true
  }
  ctx.lineWidth=width;ctx.strokeStyle=colour;ctx.stroke()
}

function drawIsland(ctx){
  ctx.beginPath()
  trace(ctx,SHORE.west)
  for(let i=SHORE.east.length-1;i>=0;i--){
    const [x,y]=project(SHORE.east[i]);ctx.lineTo(x,y)
  }
  ctx.closePath()
  ctx.fillStyle=LAND;ctx.fill()
  ctx.lineWidth=3.1;ctx.strokeStyle=LAND_EDGE;ctx.stroke()
}

function drawGrid(ctx){
  ctx.save()
  ctx.strokeStyle='#9bb5ba0d';ctx.lineWidth=1
  for(let x=40;x<WIDTH;x+=80){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,HEIGHT);ctx.stroke()}
  for(let y=40;y<HEIGHT;y+=80){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(WIDTH,y);ctx.stroke()}
  ctx.restore()
}

function drawRoads(ctx){
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round'
  // The original highway remains visible as one continuous route.
  const highway=[]
  for(let d=0;d<=LENGTH;d+=36)highway.push(roadPoint(d))
  ctx.beginPath();trace(ctx,highway)
  ctx.lineWidth=5.2;ctx.strokeStyle='#09151a';ctx.stroke()
  ctx.lineWidth=2.6;ctx.strokeStyle=MAIN_ROAD;ctx.stroke()

  // Longitudinal streets are clipped to the island's natural coastline.
  for(const road of mapRoadBands){
    strokeWorldLine(ctx,()=>road.l,52,(d,l)=>terrainHeight(d,l)>-6.42,1.65,SIDE_ROAD)
  }
  for(const side of [-1,1]){
    strokeWorldLine(ctx,d=>side*(coastWidth(d,side)-560),52,(d,l)=>terrainHeight(d,l)>-6.42,1.85,WATER_ROAD)
  }

  // Draw the bridges only where their road surface actually clears the sea.
  for(const station of mapCrossings){
    const points=[]
    for(let l=-6900;l<=6900;l+=34){
      points.push(islandRoadHeight(station,l)>-6.27?sidePoint(station,l):null)
    }
    ctx.beginPath()
    let pen=false
    for(const p of points){
      if(!p){pen=false;continue}
      const [x,y]=project(p)
      if(!pen)ctx.moveTo(x,y);else ctx.lineTo(x,y)
      pen=true
    }
    ctx.lineWidth=1.65;ctx.strokeStyle=SIDE_ROAD;ctx.stroke()
  }
  ctx.restore()
}

function drawLabels(ctx){
  ctx.save()
  ctx.textAlign='center';ctx.textBaseline='middle'
  for(const region of japanRegions){
    const p=roadPoint(region.start+2000),[x,y]=project(p)
    ctx.font='600 15px "Segoe UI",Arial,sans-serif'
    ctx.fillStyle='#d9e5d9b9'
    ctx.fillText(region.name.toUpperCase(),x,y-20)
  }
  for(let i=0;i<settlements.length;i++){
    const town=settlements[i],d=(town.start+town.end)*.5
    const p=sidePoint(d,town.offset),[x,y]=project(p)
    ctx.beginPath();ctx.arc(x,y,5.2,0,Math.PI*2)
    ctx.fillStyle='#ffc768';ctx.fill()
    ctx.lineWidth=2;ctx.strokeStyle='#101d20';ctx.stroke()
    ctx.font='500 11px "Segoe UI",Arial,sans-serif'
    ctx.fillStyle='#f3e4bd'
    ctx.fillText('TOWN '+String(i+1).padStart(2,'0'),x,y-14)
  }
  ctx.restore()
}

function drawPlayer(ctx,s){
  const p=sidePoint(s.d,s.l),[x,y]=project(p)
  const angle=worldFrame(s.d,s.l).heading+(s.yaw||0)
  ctx.save();ctx.translate(x,y);ctx.rotate(angle)
  ctx.shadowColor='#000';ctx.shadowBlur=14
  ctx.beginPath();ctx.moveTo(0,-18);ctx.lineTo(11,13);ctx.lineTo(0,8);ctx.lineTo(-11,13);ctx.closePath()
  ctx.fillStyle='#ffffff';ctx.fill()
  ctx.shadowBlur=0;ctx.lineWidth=2.4;ctx.strokeStyle='#ffcb65';ctx.stroke()
  ctx.restore()
  ctx.save()
  ctx.font='650 15px "Segoe UI",Arial,sans-serif';ctx.fillStyle='#fff'
  ctx.shadowColor='#000';ctx.shadowBlur=7
  ctx.fillText('YOU ARE HERE',x+18,y-17)
  ctx.restore()
}

export function drawWorldMap(canvas,s){
  if(!canvas||!s)return
  const ctx=canvas.getContext('2d')
  if(!ctx)return
  if(canvas.width!==WIDTH||canvas.height!==HEIGHT){canvas.width=WIDTH;canvas.height=HEIGHT}
  ctx.clearRect(0,0,WIDTH,HEIGHT)
  ctx.fillStyle=SEA;ctx.fillRect(0,0,WIDTH,HEIGHT)
  drawGrid(ctx)
  drawIsland(ctx)
  drawRoads(ctx)
  drawLabels(ctx)
  drawPlayer(ctx,s)
  ctx.save()
  ctx.textAlign='left';ctx.textBaseline='top'
  ctx.font='700 18px "Segoe UI",Arial,sans-serif';ctx.fillStyle='#f4f3e9'
  ctx.fillText('STRADA  /  WORLD MAP',42,30)
  ctx.font='500 12px "Segoe UI",Arial,sans-serif';ctx.fillStyle='#bacac7'
  ctx.fillText('FREE ROAM  ·  '+(s.kmh||0).toFixed(0)+' KM/H  ·  '+(s.d/1000).toFixed(2)+' KM FROM START',42,57)
  ctx.textAlign='right';ctx.fillStyle='#d9e5d9';ctx.fillText('N ↑',WIDTH-42,35)
  ctx.restore()
}
