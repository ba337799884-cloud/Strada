import * as T from 'three'
import {common} from './light.js'
import {habitatData} from './nature.js'
import {plantMaterials} from './vegetation.js'
import {noise,clamp} from './route.js'

export const CITY_WORLD=Object.freeze({
  minD:7200,maxD:16800,minL:-5200,maxL:5200,
  startD:12000,startL:0,
  roadStep:320,halfWidth:4.25
})

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const {sin,cos,abs,sqrt,exp,PI}=Math

function gaussian(x,z,cx,cz,sx,sz,height){
  const a=(x-cx)/sx,b=(z-cz)/sz
  return height*Math.exp(-.5*(a*a+b*b))
}
export function cityTerrainHeight(d,l){
  const west=gaussian(l,d,-3150,15100,780,1450,132)
  const north=gaussian(l,d,1650,15880,1650,890,164)
  const east=gaussian(l,d,3830,11300,720,1740,76)
  const south=gaussian(l,d,1200,8270,1500,670,48)
  const ridge=west+north+east+south
  const broad=noise(d*.0017,l*.0017)*5.1+noise(d*.0062,l*.0062)*1.4
  const detail=noise(d*.023,l*.023)*.48
  const urban=1.-Math.max(
    Math.exp(-(((d-11950)/1650)**2+((l+180)/1850)**2)),
    Math.exp(-(((d-13300)/1050)**2+((l-2450)/1350)**2))*.88
  )
  const relief=ridge*(.87+.13*urban)+broad+detail
  const shore=clamp((Math.abs(l)-4050)/650,0,1)
  return Math.max(-3.2,4.8+relief*(1.-.68*shore)-shore*8.6)
}

export function cityRoadLayout(){
  const {minD,maxD,minL,maxL,roadStep}=CITY_WORLD
  const roads=[]
  for(let d=minD+160;d<maxD;d+=roadStep)roads.push({axis:'L',at:d,major:false})
  for(let l=minL+200;l<maxL;l+=roadStep)roads.push({axis:'D',at:l,major:false})
  for(const l of [-4250,4250])roads.push({axis:'D',at:l,major:true})
  for(const d of [7900,16100])roads.push({axis:'L',at:d,major:true})
  roads.push({axis:'L',at:11920,major:true},{axis:'D',at:0,major:true})
  return roads
}

class GeometryBuilder{
  constructor(extra=false){
    this.p=[];this.n=[];this.uv=[];this.tone=[];this.index=[]
    this.kind=[];this.enamel=[];this.extra=extra
  }
  quad(points,uv,normal,tone=[.5,.5,.5],kind=0){
    const k=this.p.length/3
    for(let i=0;i<4;i++){
      this.p.push(...points[i])
      this.n.push(...normal)
      this.uv.push(...uv[i])
      this.tone.push(...tone)
      if(this.extra){this.enamel.push(0,0,0,0);this.kind.push(kind)}
    }
    this.index.push(k,k+1,k+2,k,k+2,k+3)
  }
  geometry(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(this.n,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    g.setAttribute('tone',new T.Float32BufferAttribute(this.tone,3))
    if(this.extra){
      g.setAttribute('enamel',new T.Float32BufferAttribute(this.enamel,4))
      g.setAttribute('surfaceType',new T.Float32BufferAttribute(this.kind,1))
    }
    g.setIndex(this.index)
    g.computeBoundingSphere()
    return g
  }
}

function worldPos(d,l,y=0){return [l,y,-d]}
function roadY(d,l){return cityTerrainHeight(d,l)+.085}

function terrainMaterial(u){
  const vertex=/*glsl*/`
    varying vec3 P,N;
    varying vec2 tex;
    void main(){
      vec4 w=modelMatrix*vec4(position,1.);
      P=w.xyz;N=normalize(mat3(modelMatrix)*normal);tex=uv;
      gl_Position=projectionMatrix*viewMatrix*w;
    }`
  const fragment=common+/*glsl*/`
    uniform sampler2D schist,slate,groves,bark;
    varying vec3 P,N;
    varying vec2 tex;
    void main(){
      vec3 n=safeNorm(N);
      vec3 view=safeNorm(cameraPosition-P);
      vec4 broad=texture2D(fields,P.xz*.0021);
      vec4 fine=texture2D(fields,P.xz*.0173+vec2(.21,.37));
      vec4 rock=texture2D(schist,vec2(P.x*.019+P.z*.011,P.y*.021));
      vec4 seam=texture2D(slate,vec2(P.x*.009-P.z*.016,P.y*.035));
      vec4 canopy=texture2D(groves,P.xz*.0016);
      float slope=1.-smoothstep(.61,.94,n.y);
      float height=smoothstep(26.,116.,P.y);
      float scrub=smoothstep(.31,.74,broad.g*.48+fine.r*.34+canopy.g*.18);
      float stone=smoothstep(.31,.74,slope*.73+rock.b*.31+seam.a*.19);
      vec3 grass=mix(vec3(.103,.148,.081),vec3(.238,.286,.133),broad.rgb);
      grass*=.79+.42*canopy.g+.18*fine.b;
      vec3 dirt=mix(vec3(.214,.181,.129),vec3(.342,.298,.222),fine.rgb);
      vec3 stoneCol=mix(vec3(.207,.216,.221),vec3(.49,.431,.354),rock.rgb);
      stoneCol*=.8+.34*seam.b;
      vec3 base=mix(grass,dirt,scrub*.46);
      base=mix(base,stoneCol,stone*(.51+.36*height));
      base=mix(base,vec3(.155,.195,.115),smoothstep(.52,.84,canopy.g)*.28);
      float wet=damp*(.08+.32*broad.a);
      base*=1.-wet*.21;
      float sh=surfaceLight(P,n);
      vec3 col=base*(ambientLight(n,P)+keyLight*(max(0.,dot(n,sun))+.11)*sh);
      vec3 r=reflect(-view,n);
      float spec=pow(sat(dot(r,safeNorm(sun+view))),34.);
      col+=keyLight*spec*sh*(.018+.063*wet+.018*stone);
      gl_FragColor=vec4(aerial(col,P),1.);
    }`
  return new T.ShaderMaterial({uniforms:u,vertexShader:vertex,fragmentShader,side:T.DoubleSide})
}

function towerMaterial(u){
  const vertex=/*glsl*/`
    attribute vec3 tone;
    attribute float surfaceType;
    varying vec3 P,N,tint;
    varying vec2 grid;
    varying float kind;
    void main(){
      vec4 w=modelMatrix*vec4(position,1.);
      P=w.xyz;N=normalize(mat3(modelMatrix)*normal);
      tint=tone;grid=uv;kind=surfaceType;
      gl_Position=projectionMatrix*viewMatrix*w;
    }`
  const fragment=common+/*glsl*/`
    uniform samplerCube probe;
    uniform sampler2D schist,slate;
    varying vec3 P,N,tint;
    varying vec2 grid;
    varying float kind;
    void main(){
      vec3 n=safeNorm(N),v=safeNorm(cameraPosition-P);
      vec4 grime=texture2D(fields,P.xz*.031+P.y*.007);
      vec4 metal=texture2D(schist,vec2(P.x*.024+P.z*.012,P.y*.018));
      float cellX=fract(grid.x),cellY=fract(grid.y);
      vec2 edge=min(vec2(cellX,1.-cellX),vec2(cellY,1.-cellY));
      float frame=1.-smoothstep(.055,.105,min(edge.x,edge.y));
      float glass=(1.-frame)*(1.-step(.5,kind));
      vec3 R=reflect(-v,n);
      vec3 reflection=textureCube(probe,R).rgb;
      vec3 wall=tint*(.74+.28*grime.r+.12*metal.g);
      wall*=.91+.09*sin(P.y*1.9+grime.b*5.);
      vec3 pane=mix(vec3(.018,.041,.065),reflection,.62);
      pane*=.75+.32*metal.b;
      float seed=hash21(floor(grid)+floor(P.xz*.013));
      float floorLight=step(.79,seed)*smoothstep(.16,.48,dusk);
      vec3 lamp=vec3(1.,.58,.278)*floorLight*(.38+.62*rainCloud);
      pane+=lamp;
      vec3 base=kind>.5?wall*(.85+.19*grime.g):mix(wall,pane,glass);
      float direct=max(0.,dot(n,sun));
      float sh=surfaceLight(P,n);
      vec3 col=base*(ambientLight(n,P)+keyLight*(.09+direct)*sh);
      float spec=pow(sat(dot(R,safeNorm(sun+v))),72.);
      col+=keyLight*spec*sh*(.24+.36*glass);
      col+=lamp*.72;
      if(passId>1.5)col=base*(bounce+keyLight*(.12+direct));
      gl_FragColor=vec4(aerial(col,P),1.);
    }`
  return new T.ShaderMaterial({uniforms:u,vertexShader:vertex,fragmentShader,side:T.DoubleSide})
}

function waterMaterial(u){
  const vertex=/*glsl*/`
    varying vec3 P,N;
    varying vec2 uv0;
    void main(){
      vec4 w=modelMatrix*vec4(position,1.);
      P=w.xyz;N=normalize(mat3(modelMatrix)*normal);uv0=uv;
      gl_Position=projectionMatrix*viewMatrix*w;
    }`
  const fragment=common+/*glsl*/`
    uniform samplerCube probe;
    varying vec3 P,N;
    varying vec2 uv0;
    void main(){
      vec3 v=safeNorm(cameraPosition-P);
      vec2 wave=texture2D(fields,P.xz*.006+clock*.001).rg-.5;
      vec3 n=safeNorm(N+vec3(wave.x*.13,0.,wave.y*.13));
      vec3 R=reflect(-v,n);
      vec3 sky=textureCube(probe,R).rgb;
      float fres=.025+.975*pow(1.-sat(dot(n,v)),5.);
      float ripple=.5+.5*sin(P.x*.17+P.z*.13+clock*1.8);
      vec3 deep=mix(vec3(.012,.074,.101),vec3(.036,.148,.172),ripple*.42);
      vec3 col=mix(deep,sky,fres*.79);
      col+=keyLight*pow(sat(dot(n,safeNorm(sun+v))),180.)*.54;
      col*=.86+.14*texture2D(fields,P.xz*.038).r;
      gl_FragColor=vec4(aerial(col,P),1.);
    }`
  return new T.ShaderMaterial({uniforms:u,vertexShader:vertex,fragmentShader,side:T.DoubleSide})
}

function buildingBatch(villages,lots){
  const groups=new Map()
  if(!villages?.kit||!villages?.material)return []
  for(const lot of lots){
    const model=villages.kit.get(lot.name)||villages.kit.get(lot.name+'.far')
    if(!model)continue
    let g=groups.get(lot.name)
    if(!g){g={p:[],n:[],uv:[],info:[],shade:[],index:[]};groups.set(lot.name,g)}
    const offset=g.p.length/3,co=Math.cos(lot.angle),si=Math.sin(lot.angle)
    for(let i=0;i<model.count;i++){
      const k=i*3,x=model.points[k]*lot.sx,z=model.points[k+1]*lot.sz,y=model.points[k+2]*lot.sy
      g.p.push(lot.x+co*x+si*z,lot.y+y,-lot.d+si*x-co*z)
      const nx=model.normal[k]/127,ny=model.normal[k+1]/127,nz=model.normal[k+2]/127
      g.n.push(co*nx+si*ny,nz,si*nx-co*ny)
      g.uv.push(model.uv[i*2],model.uv[i*2+1])
      g.info.push(model.data[i*4],model.data[i*4+1],model.data[i*4+2],model.data[i*4+3])
      const sh=model.shelter
      g.shade.push(sh?.[i*2]??0,sh?.[i*2+1]??0)
    }
    for(const id of model.indices)g.index.push(offset+id)
  }
  const result=[]
  for(const [name,g] of groups){
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(g.p,3))
    geometry.setAttribute('normal',new T.Int8BufferAttribute(g.n.map(x=>Math.round(clamp(x,-1,1)*127)),3,true))
    geometry.setAttribute('uv',new T.Int16BufferAttribute(g.uv,2))
    geometry.setAttribute('info',new T.Uint8BufferAttribute(g.info,4))
    geometry.setAttribute('uvShelter',new T.Uint16BufferAttribute(g.shade,2))
    geometry.setIndex(g.index.length>65535?new T.Uint32BufferAttribute(g.index,1):new T.Uint16BufferAttribute(g.index,1))
    geometry.computeBoundingSphere()
    const mesh=new T.Mesh(geometry,villages.material)
    mesh.name='City homes / '+name
    mesh.layers.set(0)
    result.push(mesh)
  }
  return result
}

function appendRoadStrip(b,axis,at,start,end,halfWidth,offset=0){
  const steps=Math.max(1,Math.ceil((end-start)/28))
  for(let i=0;i<steps;i++){
    const t0=start+(end-start)*i/steps,t1=start+(end-start)*(i+1)/steps
    const center=at+offset
    let points,uv
    if(axis==='D'){
      const d0=t0,d1=t1,l=center
      points=[
        worldPos(d0,l-halfWidth,roadY(d0,l-halfWidth)),
        worldPos(d0,l+halfWidth,roadY(d0,l+halfWidth)),
        worldPos(d1,l+halfWidth,roadY(d1,l+halfWidth)),
        worldPos(d1,l-halfWidth,roadY(d1,l-halfWidth))
      ]
      uv=[[-halfWidth,d0],[halfWidth,d0],[halfWidth,d1],[-halfWidth,d1]]
    }else{
      const l0=t0,l1=t1,d=center
      points=[
        worldPos(d+halfWidth,l0,roadY(d+halfWidth,l0)),
        worldPos(d-halfWidth,l0,roadY(d-halfWidth,l0)),
        worldPos(d-halfWidth,l1,roadY(d-halfWidth,l1)),
        worldPos(d+halfWidth,l1,roadY(d+halfWidth,l1))
      ]
      uv=[[halfWidth,l0],[-halfWidth,l0],[-halfWidth,l1],[halfWidth,l1]]
    }
    b.quad(points,uv,[0,1,0],[0,0,0])
  }
}

function appendSidewalk(b,axis,at,start,end,offset,side){
  const w=2.25
  const inner=offset+side*9.1,outer=offset+side*(9.1+w)
  const y=(d,l)=>cityTerrainHeight(d,l)+.16
  let points,uv
  if(axis==='D'){
    const d0=start,d1=end
    points=[worldPos(d0,inner,y(d0,inner)),worldPos(d0,outer,y(d0,outer)),
      worldPos(d1,outer,y(d1,outer)),worldPos(d1,inner,y(d1,inner))]
    uv=[[0,d0],[w,d0],[w,d1],[0,d1]]
  }else{
    const l0=start,l1=end,d=at+side*9.1
    points=[worldPos(d,l0,y(d,l0)),worldPos(d-side*w,l0,y(d-side*w,l0)),
      worldPos(d-side*w,l1,y(d-side*w,l1)),worldPos(d,l1,y(d,l1))]
    uv=[[0,l0],[w,l0],[w,l1],[0,l1]]
  }
  b.quad(points,uv,[0,1,0],[.52,.50,.46])
}

function makeRoads(materials){
  const roads=cityRoadLayout(),road=new GeometryBuilder(),sidewalk=new GeometryBuilder(true)
  const {minD,maxD,minL,maxL}=CITY_WORLD
  for(const r of roads){
    if(r.axis==='D'){
      const start=minD-80,end=maxD+80,half=r.major?5.5:CITY_WORLD.halfWidth
      appendRoadStrip(road,'D',r.at,start,end,half,-half-.3)
      appendRoadStrip(road,'D',r.at,start,end,half,half+.3)
      appendSidewalk(sidewalk,'D',r.at,start,end,0,-1)
      appendSidewalk(sidewalk,'D',r.at,start,end,0,1)
    }else{
      const start=minL-80,end=maxL+80,half=r.major?5.5:CITY_WORLD.halfWidth
      appendRoadStrip(road,'L',r.at,start,end,half,-half-.3)
      appendRoadStrip(road,'L',r.at,start,end,half,half+.3)
      appendSidewalk(sidewalk,'L',r.at,start,end,0,-1)
      appendSidewalk(sidewalk,'L',r.at,start,end,0,1)
    }
  }
  const roadMesh=new T.Mesh(road.geometry(),materials.road)
  roadMesh.name='City asphalt / full street grid'
  roadMesh.frustumCulled=false
  roadMesh.layers.set(0)
  const walkMesh=new T.Mesh(sidewalk.geometry(),materials.hard)
  walkMesh.name='City sidewalks and curbs'
  walkMesh.frustumCulled=false
  walkMesh.layers.set(0)
  return [roadMesh,walkMesh]
}

function makeTerrain(material){
  const {minD,maxD,minL,maxL}=CITY_WORLD
  const nx=190,nz=190
  const positions=[],uv=[],indices=[]
  for(let z=0;z<=nz;z++){
    const d=minD+(maxD-minD)*z/nz
    for(let x=0;x<=nx;x++){
      const l=minL+(maxL-minL)*x/nx
      positions.push(l,cityTerrainHeight(d,l),-d)
      uv.push(l*.012,d*.012)
    }
  }
  for(let z=0;z<nz;z++)for(let x=0;x<nx;x++){
    const a=z*(nx+1)+x,b=a+1,c=b+nx+1,e=a+nx+1
    indices.push(a,e,b,b,e,c)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const mesh=new T.Mesh(geometry,material)
  mesh.name='Vesper Bay / 10 km sculpted terrain'
  mesh.frustumCulled=false
  mesh.layers.set(0)
  return mesh
}

function addTower(b,{d,l,w,depth,height,angle=0,tint=[.42,.48,.53],floors=0}){
  const y0=cityTerrainHeight(d,l),floorsN=floors||Math.max(8,Math.round(height/4.15))
  const cx=l,cz=-d,co=cos(angle),si=sin(angle)
  const corners=[
    [-w/2,0,-depth/2],[w/2,0,-depth/2],[w/2,height,-depth/2],[-w/2,height,-depth/2],
    [w/2,0,depth/2],[-w/2,0,depth/2],[-w/2,height,depth/2],[w/2,height,depth/2]
  ]
  const transform=([x,y,z])=>[cx+co*x+si*z,y0+y,cz+si*x-co*z]
  const face=(ids,normal,kind,cols,rows)=>{
    const points=ids.map(i=>transform(corners[i]))
    const n=[co*normal[0]+si*normal[2],normal[1],si*normal[0]-co*normal[2]]
    b.quad(points,[[0,0],[cols,0],[cols,rows],[0,rows]],n,tint,kind)
  }
  const colsX=Math.max(3,Math.round(w/5.2)),rows=floorsN
  const colsZ=Math.max(3,Math.round(depth/5.2))
  face([0,1,2,3],[0,0,-1],0,colsX,rows)
  face([4,5,6,7],[0,0,1],0,colsX,rows)
  face([5,0,3,6],[-1,0,0],0,colsZ,rows)
  face([1,4,7,2],[1,0,0],0,colsZ,rows)
  face([3,2,7,6],[0,1,0],1,colsX,colsZ)
}

function makeDowntown(){
  const b=new GeometryBuilder(true)
  const {minD,maxD,minL,maxL}=CITY_WORLD
  const styles=[[.36,.43,.5],[.26,.34,.43],[.49,.52,.54],[.34,.39,.43],[.53,.45,.35]]
  let seed=381
  const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}
  for(let d=10500;d<=12800;d+=390){
    for(let l=-1420;l<=1420;l+=390){
      if(rand()<.16)continue
      const w=34+rand()*29,depth=35+rand()*31,height=44+rand()*126
      const tint=styles[Math.floor(rand()*styles.length)]
      addTower(b,{d:d+(rand()-.5)*54,l:l+(rand()-.5)*54,w,depth,height,angle:(Math.floor(rand()*4))*Math.PI/2,tint})
    }
  }
  // Tall skyline anchors, visible from the ring road and the airport.
  for(const t of [
    {d:11760,l:-720,w:64,depth:67,height:204,tint:[.32,.40,.49]},
    {d:12120,l:460,w:72,depth:62,height:178,tint:[.45,.48,.51]},
    {d:11380,l:1040,w:54,depth:68,height:166,tint:[.29,.37,.46]},
    {d:12540,l:-1030,w:61,depth:59,height:148,tint:[.52,.47,.39]}
  ])addTower(b,t)
  const mesh=new T.Mesh(b.geometry(),towerMaterial(CITY_UNIFORMS))
  return mesh
}

let CITY_UNIFORMS=null
