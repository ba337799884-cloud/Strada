import {clamp,roadPoint,groundPoint,heading,LENGTH,STAGE,CHUNK} from './route.js'
import {CITY_WORLD,cityRoadLayout} from './world-map.js'

const TAU=Math.PI*2
const gold='#ffc353'
const rgb=(r,g,b,a)=>'rgba('+[r,g,b,a].join(',')+')'

// Cache the full route ribbon in world coordinates. Only the leading
// segment, waypoint and traffic dots move relative to it on each update.
function routeRibbon(lo,hi){
  const path=new Path2D()
  for(let t=lo;t<hi;t+=5){
    const p=roadPoint(t)
    path.lineTo(p.x,p.z)
  }
  const end=roadPoint(hi)
  path.lineTo(end.x,end.z)
  return path
}
function arrow(c){
  c.beginPath()
  c.moveTo(0,-12.9);c.lineTo(9.01,10.64);c.lineTo(0,6.42);c.lineTo(-9.01,10.64);c.closePath()
  c.lineWidth=3.64;c.strokeStyle='#10171cbb';c.stroke()
  c.fillStyle='#fffcf6';c.fill()
  c.beginPath();c.moveTo(0,-11.6);c.lineTo(8.3,9.52);c.lineTo(0,5.85);c.closePath()
  c.fillStyle='#b9ccdb';c.fill()
}
export function compass(canvas,chart){
  const c=canvas.getContext('2d')
  const res=canvas.width/200
  c.setTransform(res,0,0,res,0,0)
  c.lineCap=c.lineJoin='round'
  const lens=c.createLinearGradient(46,8,138,196)
  lens.addColorStop(0,rgb(17,25,30,.52));lens.addColorStop(.544,rgb(17,24,28,.46));lens.addColorStop(1,rgb(9,15,19,.68))
  const bezel=c.createLinearGradient(22,0,153,196)
  bezel.addColorStop(0,'#fffdf4cb');bezel.addColorStop(.43,'#fffefa5d');bezel.addColorStop(1,'#e1e9ed48')
  let index,track
  const cityRoads=cityRoadLayout()
  const cityRect=(state,d,l,w,h,color)=>{
    const x=(l-state.l-w*.5)*.0183,y=-(d-state.d+h*.5)*.0183
    c.fillStyle=color;c.fillRect(x,y,w*.0183,h*.0183)
  }
  return (s,k)=>{
    if(s.mapMode&&s.mode==='drive'){
      c.clearRect(0,0,200,200)
      c.save()
      c.beginPath();c.arc(100,100,95.2,0,TAU);c.clip()
      c.fillStyle='#52634c';c.fillRect(0,0,200,200)
      c.translate(100,125)
      const scale=.0183
      const x0=(CITY_WORLD.minL-s.l)*scale,x1=(CITY_WORLD.maxL-s.l)*scale
      const y0=-(CITY_WORLD.maxD-s.d)*scale,y1=-(CITY_WORLD.minD-s.d)*scale
      c.fillStyle='#1b5869'
      const shore=(-4050-s.l)*scale
      c.fillRect(x0,y0,shore-x0,y1-y0)
      c.fillStyle='#66734f'
      c.fillRect(Math.max(x0,shore),y0,x1-Math.max(x0,shore),y1-y0)
      // Parks, residential blocks, the airport runway and the docks.
      cityRect(s,11680,-1850,540,730,'#64865a')
      cityRect(s,15120,1050,620,460,'#65865a')
      cityRect(s,10100,1750,480,330,'#69885b')
      cityRect(s,13280,-2350,530,430,'#555e58')
      cityRect(s,13100,2450,550,430,'#58625b')
      cityRect(s,15350,2500,420,340,'#59645c')
      cityRect(s,14850,-3400,480,360,'#566158')
      cityRect(s,9100,-3600,80,2260,'#3c4448')
      cityRect(s,9150,-4450,1000,130,'#5d7460')
      // Airport runway markings.
      const runwayX=(-3600-s.l)*scale,runwayY=-(9100-s.d)*scale
      c.fillStyle='#aab2b3';c.fillRect(runwayX-1.1,runwayY-20.7,2.2,41.4)
      c.fillStyle='#e9e8d9'
      for(let j=0;j<13;j++)c.fillRect(runwayX-.55,runwayY-18.8+j*3.1,1.1,1.45)
      // Draw the street network as a layered asphalt map.
      c.lineCap='round';c.lineJoin='round'
      for(const road of cityRoads){
        c.beginPath()
        if(road.axis==='D'){
          const x=(road.at-s.l)*scale
          c.moveTo(x,y0);c.lineTo(x,y1)
        }else{
          const y=-(road.at-s.d)*scale
          c.moveTo(x0,y);c.lineTo(x1,y)
        }
        c.lineWidth=road.major?5.3:2.65
        c.strokeStyle=road.major?'#c2c2b5':'#a4a99d'
        c.stroke()
        c.lineWidth=road.major?3.7:1.6
        c.strokeStyle=road.major?'#4b555a':'#4a5355'
        c.stroke()
      }
      // Skyline footprint and the suburban street blocks.
      c.fillStyle='#39464b'
      for(let d=10500;d<=12800;d+=390)for(let l=-1420;l<=1420;l+=390){
        const x=(l-s.l)*scale,y=-(d-s.d)*scale
        c.fillRect(x-2.6,y-2.6,5.2,5.2)
      }
      c.save();c.rotate(s.yaw||0);arrow(c);c.restore()
      c.restore()
      c.beginPath();c.arc(100,100,95.46,0,TAU)
      c.lineWidth=1.01;c.strokeStyle=bezel;c.stroke()
      c.save();c.translate(100,100)
      c.beginPath();c.arc(0,0,8.17,0,TAU)
      c.fillStyle='#131b20da';c.fill()
      c.lineWidth=.85;c.strokeStyle='#e6ecef95';c.stroke()
      c.fillStyle='#ffffff';c.font='600 10.1px "Segoe UI",Arial,sans-serif';c.textAlign='center'
      c.fillText('N',0,3.51)
      c.restore()
      return
    }
    const d=s.d,pos=s.openWorld?groundPoint(d,s.l):roadPoint(d,s.l),a=heading(d)+s.camYaw*.42
    const scale=.374-.093*clamp(Math.abs(s.vel)/66,0,1)
    const rc=Math.cos(a),rs=Math.sin(a)
    const tile=Math.floor(d/CHUNK)
    if(tile!==index){
      index=tile
      track=routeRibbon(tile*CHUNK-478,Math.min(LENGTH,(tile+1)*CHUNK+772))
    }
    const projection=(at,l=0)=>{
      const p=roadPoint(at,l)
      const x=p.x-pos.x,z=p.z-pos.z
      return [(x*rc+z*rs)*scale,(z*rc-x*rs)*scale]
    }
    c.clearRect(0,0,200,200)
    c.save()
    c.beginPath();c.arc(100,100,95.2,0,TAU);c.clip()
    c.fillStyle=lens;c.fillRect(0,0,200,200)
    c.translate(100,125)
    chart.paint(c,d,pos,a,scale)
    c.save()
    c.rotate(-a);c.scale(scale,scale);c.translate(-pos.x,-pos.z)
    c.strokeStyle='#11191ed6';c.lineWidth=7.6/scale;c.stroke(track)
    c.strokeStyle='#e7e8e2b6';c.lineWidth=4.88/scale;c.stroke(track)
    c.restore()
    c.beginPath()
    for(let i=0;i<111;i++){
      const t=d+i*5
      if(t>=LENGTH)break
      const [x,y]=projection(t)
      c.lineTo(x,y)
      if(y< -135)break
    }
    if(LENGTH-d<558)c.lineTo(...projection(LENGTH))
    c.lineWidth=4.73;c.strokeStyle=gold;c.stroke()
    c.lineWidth=1.98;c.strokeStyle='#ffdf86';c.stroke()
    for(const t of s.nearby){
      if(!t.active||Math.abs(t.d-d)>564)continue
      const [x,y]=projection(t.d,t.l)
      c.beginPath();c.arc(x,y,t.remote?4.3:s.competing?3.01:2.33,0,TAU)
      c.fillStyle=t.wrecked?'#ff643e':t.remote?'#71f1ee':s.competing?'#83ede0':t.sign<0?'#eadfc5':'#fafafa'
      c.strokeStyle='#12191bec';c.lineWidth=1.37;c.stroke();c.fill()
    }
    if(s.racing&&s.rival&&!s.rival.ended){
      const [x,y]=projection(s.rival.d,s.rival.l)
      c.beginPath();c.arc(x,y,3.54,0,TAU)
      c.fillStyle='#12272a';c.strokeStyle='#a5fbff';c.lineWidth=1.48;c.fill();c.stroke()
    }
    if(k-d<598){
      const [x,y]=projection(k)
      c.save();c.translate(x,y);c.rotate(Math.PI/4)
      c.fillStyle='#11191e';c.fillRect(-6,-6,12,12)
      c.fillStyle=k===LENGTH?'white':gold;c.fillRect(-4.4,-4.4,8.8,8.8)
      c.fillStyle='#11191e';c.fillRect(-1.9,-1.9,3.8,3.8)
      c.restore()
    }
    c.rotate(s.yaw-s.camYaw*.42)
    arrow(c)
    c.restore()
    c.beginPath();c.arc(100,100,95.46,0,TAU)
    c.lineWidth=1.01;c.strokeStyle=bezel;c.stroke()
    c.save();c.translate(100,100);c.rotate(-a)
    c.beginPath()
    for(let i=1;i<16;i++){
      const t=i*TAU/16,n=i%4?2.36:4.74
      c.moveTo(Math.sin(t)*94.98,-Math.cos(t)*94.98)
      c.lineTo(Math.sin(t)*(94.98-n),-Math.cos(t)*(94.98-n))
    }
    c.strokeStyle='#fffef994';c.lineWidth=1.06;c.stroke()
    c.translate(0,-94.5);c.rotate(a)
    c.beginPath();c.arc(0,0,8.17,0,TAU)
    c.fillStyle='#131b20da';c.fill()
    c.lineWidth=.85;c.strokeStyle='#e6ecef95';c.stroke()
    c.fillStyle='#ffffff';c.font='600 10.1px "Segoe UI",Arial,sans-serif';c.textAlign='center'
    c.fillText('N',0,3.51)
    c.restore()
  }
}
