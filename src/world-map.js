import * as T from 'three'
import {common} from './light.js'
import {habitatData} from './nature.js'
import {plantMaterials} from './vegetation.js'
import {noise,clamp} from './route.js'

export const CITY_WORLD=Object.freeze({
  minD:7200,maxD:16800,minL:-5200,maxL:5200,
  startD:12160,startL:-520,roadStep:320,halfWidth:4.25
})

const {sin,cos,exp,PI}=Math
const worldPos=(d,l,y=0)=>[l,y,-d]
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)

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
  const urban=Math.max(
    Math.exp(-(((d-11950)/1650)**2+((l+180)/1850)**2)),
    Math.exp(-(((d-13300)/1050)**2+((l-2450)/1350)**2))*.88
  )
  const relief=ridge*(.87+.13*(1.-urban))+broad+detail
  const shore=clamp((Math.abs(l)-4050)/650,0,1)
  const terrain=Math.max(-3.2,4.8+relief*(1.-.68*shore)-shore*8.6)
  const dock=d>=8660&&d<=9652&&l>=-4920&&l<=-4210
  return dock?Math.max(terrain,-2.12):terrain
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
      this.p.push(...points[i]);this.n.push(...normal)
      this.uv.push(...uv[i]);this.tone.push(...tone)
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

export function terrainMaterial(u){
  const vertex=/*glsl*/`
    varying vec3 P,N;
    void main(){
      vec4 w=modelMatrix*vec4(position,1.);
      P=w.xyz;N=normalize(mat3(modelMatrix)*normal);
      gl_Position=projectionMatrix*viewMatrix*w;
    }`
  const fragmentShader=common+/*glsl*/`
    uniform sampler2D schist,slate,groves;
    uniform float damp;
    varying vec3 P,N;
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

export function towerMaterial(u){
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
  const fragmentShader=common+/*glsl*/`
    uniform samplerCube probe;
    uniform sampler2D schist;
    varying vec3 P,N,tint;
    varying vec2 grid;
    varying float kind;
    void main(){
      vec3 n=safeNorm(N),v=safeNorm(cameraPosition-P);
      if(dot(n,v)<0.)n=-n;
      vec4 grime=texture2D(fields,P.xz*.031+P.y*.007);
      vec4 metal=texture2D(schist,vec2(P.x*.024+P.z*.012,P.y*.018));
      vec2 edge=min(vec2(fract(grid.x),fract(grid.y)),1.-fract(grid));
      float frame=1.-smoothstep(.055,.105,min(edge.x,edge.y));
      float glass=(1.-frame)*(1.-step(.5,kind));
      vec3 R=reflect(-v,n);
      vec3 reflection=passId>1.5?bounce:textureCube(probe,R).rgb;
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

export function waterMaterial(u){
  const vertex=/*glsl*/`
    varying vec3 P,N;
    void main(){
      vec4 w=modelMatrix*vec4(position,1.);
      P=w.xyz;N=normalize(mat3(modelMatrix)*normal);
      gl_Position=projectionMatrix*viewMatrix*w;
    }`
  const fragmentShader=common+/*glsl*/`
    uniform samplerCube probe;
    varying vec3 P,N;
    void main(){
      vec3 v=safeNorm(cameraPosition-P);
      vec2 wave=texture2D(fields,P.xz*.006+vec2(clock*.001)).rg-.5;
      vec3 n=safeNorm(N+vec3(wave.x*.13,0.,wave.y*.13));
      vec3 R=reflect(-v,n);
      vec3 sky=passId>1.5?mist:textureCube(probe,R).rgb;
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
    const offset=g.p.length/3,co=cos(lot.angle),si=sin(lot.angle)
    for(let i=0;i<model.count;i++){
      const k=i*3,x=model.points[k]*lot.sx,z=model.points[k+1]*lot.sz,y=model.points[k+2]*lot.sy
      g.p.push(lot.x+co*x+si*z,lot.y+y,-lot.d+si*x-co*z)
      const nx=model.normal[k]/127,ny=model.normal[k+1]/127,nz=model.normal[k+2]/127
      g.n.push(co*nx+si*nz,ny,si*nx-co*nz)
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
    geometry.setAttribute('normal',new T.Int8BufferAttribute(Int8Array.from(g.n.map(x=>Math.round(clamp(x,-1,1)*127))),3,true))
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
      const l=center,d0=t0,d1=t1
      points=[
        worldPos(d0,l-halfWidth,cityTerrainHeight(d0,l-halfWidth)+.085),
        worldPos(d0,l+halfWidth,cityTerrainHeight(d0,l+halfWidth)+.085),
        worldPos(d1,l+halfWidth,cityTerrainHeight(d1,l+halfWidth)+.085),
        worldPos(d1,l-halfWidth,cityTerrainHeight(d1,l-halfWidth)+.085)
      ]
      uv=[[-halfWidth,d0],[halfWidth,d0],[halfWidth,d1],[-halfWidth,d1]]
    }else{
      const l0=t0,l1=t1,d=center
      points=[
        worldPos(d+halfWidth,l0,cityTerrainHeight(d+halfWidth,l0)+.085),
        worldPos(d-halfWidth,l0,cityTerrainHeight(d-halfWidth,l0)+.085),
        worldPos(d-halfWidth,l1,cityTerrainHeight(d-halfWidth,l1)+.085),
        worldPos(d+halfWidth,l1,cityTerrainHeight(d+halfWidth,l1)+.085)
      ]
      uv=[[halfWidth,l0],[-halfWidth,l0],[-halfWidth,l1],[halfWidth,l1]]
    }
    b.quad(points,uv,[0,1,0],[0,0,0])
  }
}

function appendSidewalk(b,axis,at,start,end,side,roadHalf){
  const w=2.25,inner=roadHalf+.36,outer=inner+w
  const y=(d,l)=>cityTerrainHeight(d,l)+.16
  let points,uv
  if(axis==='D'){
    const l0=at+side*inner,l1=at+side*outer,d0=start,d1=end
    points=[worldPos(d0,l0,y(d0,l0)),worldPos(d0,l1,y(d0,l1)),
      worldPos(d1,l1,y(d1,l1)),worldPos(d1,l0,y(d1,l0))]
    uv=[[0,0],[1,0],[1,1],[0,1]]
  }else{
    const d0=at+side*inner,d1=at+side*outer,l0=start,l1=end
    points=[worldPos(d0,l0,y(d0,l0)),worldPos(d1,l0,y(d1,l0)),
      worldPos(d1,l1,y(d1,l1)),worldPos(d0,l1,y(d0,l1))]
    uv=[[0,0],[1,0],[1,1],[0,1]]
  }
  b.quad(points,uv,[0,1,0],[.52,.50,.46])
}

function makeRoads(materials){
  const roads=cityRoadLayout(),road=new GeometryBuilder(),sidewalk=new GeometryBuilder(true)
  const {minD,maxD,minL,maxL}=CITY_WORLD
  for(const r of roads){
    if(r.axis==='D'){
      const start=minD-80,end=maxD+80,half=r.major?8.5:4.6
      appendRoadStrip(road,'D',r.at,start,end,half)
      appendSidewalk(sidewalk,'D',r.at,start,end,-1,half)
      appendSidewalk(sidewalk,'D',r.at,start,end,1,half)
    }else{
      const start=minL-80,end=maxL+80,half=r.major?8.5:4.6
      appendRoadStrip(road,'L',r.at,start,end,half)
      appendSidewalk(sidewalk,'L',r.at,start,end,-1,half)
      appendSidewalk(sidewalk,'L',r.at,start,end,1,half)
    }
  }
  // A wide runway and taxiway connect the industrial terminal to the main grid.
  appendRoadStrip(road,'D',-3600,7900,10300,26)
  appendRoadStrip(road,'L',9200,-4200,-2750,12)
  appendRoadStrip(road,'L',9000,-4050,-2850,18)
  const roadMesh=new T.Mesh(road.geometry(),materials.road)
  roadMesh.name='City asphalt / full street grid'
  roadMesh.frustumCulled=false;roadMesh.layers.set(0)
  const walkMesh=new T.Mesh(sidewalk.geometry(),materials.hard)
  walkMesh.name='City sidewalks and curbs'
  walkMesh.frustumCulled=false;walkMesh.layers.set(0)
  return [roadMesh,walkMesh]
}

function makeTerrain(material){
  const {minD,maxD,minL,maxL}=CITY_WORLD
  const nx=360,nz=360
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
    indices.push(a,b,e,b,c,e)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices);geometry.computeVertexNormals()
  const mesh=new T.Mesh(geometry,material)
  mesh.name='Vesper Bay / sculpted terrain'
  mesh.frustumCulled=false;mesh.layers.set(0)
  return mesh
}

function addTower(b,{d,l,w,depth,height,angle=0,tint=[.42,.48,.53],floors=0}){
  const y0=cityTerrainHeight(d,l),floorsN=floors||Math.max(8,Math.round(height/4.15))
  const cx=l,cz=-d,co=cos(angle),si=sin(angle)
  const c=[[-w/2,0,-depth/2],[w/2,0,-depth/2],[w/2,height,-depth/2],[-w/2,height,-depth/2],
    [w/2,0,depth/2],[-w/2,0,depth/2],[-w/2,height,depth/2],[w/2,height,depth/2]]
  const transform=([x,y,z])=>[cx+co*x+si*z,y0+y,cz+si*x-co*z]
  const face=(ids,normal,kind,cols,rows)=>{
    const points=ids.map(i=>transform(c[i]))
    const n=[co*normal[0]+si*normal[2],normal[1],si*normal[0]-co*normal[2]]
    b.quad(points,[[0,0],[cols,0],[cols,rows],[0,rows]],n,tint,kind)
  }
  face([0,1,2,3],[0,0,-1],0,Math.max(3,Math.round(w/5.2)),floorsN)
  face([4,5,6,7],[0,0,1],0,Math.max(3,Math.round(w/5.2)),floorsN)
  face([5,0,3,6],[-1,0,0],0,Math.max(3,Math.round(depth/5.2)),floorsN)
  face([1,4,7,2],[1,0,0],0,Math.max(3,Math.round(depth/5.2)),floorsN)
  face([3,2,7,6],[0,1,0],1,Math.max(3,Math.round(w/5.2)),Math.max(3,Math.round(depth/5.2)))
}
function makeDowntown(u){
  const b=new GeometryBuilder(true)
  const styles=[[.36,.43,.5],[.26,.34,.43],[.49,.52,.54],[.34,.39,.43],[.53,.45,.35]]
  let seed=381
  const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}
  for(let d=10500;d<=12800;d+=390){
    for(let l=-1420;l<=1420;l+=390){
      if(rand()<.16)continue
      const w=34+rand()*29,depth=35+rand()*31,height=44+rand()*126
      addTower(b,{d:d+(rand()-.5)*54,l:l+(rand()-.5)*54,w,depth,height,
        angle:Math.floor(rand()*4)*Math.PI/2,tint:styles[Math.floor(rand()*styles.length)]})
    }
  }
  for(const t of [
    {d:11760,l:-720,w:64,depth:67,height:204,tint:[.32,.40,.49]},
    {d:12120,l:460,w:72,depth:62,height:178,tint:[.45,.48,.51]},
    {d:11380,l:1040,w:54,depth:68,height:166,tint:[.29,.37,.46]},
    {d:12540,l:-1030,w:61,depth:59,height:148,tint:[.52,.47,.39]}
  ])addTower(b,t)
  const mesh=new T.Mesh(b.geometry(),towerMaterial(u))
  mesh.name='Downtown skyline / glass and concrete'
  mesh.layers.set(0)
  return mesh
}

function makeLowBuildings(u){
  const b=new GeometryBuilder(true)
  const add=(d,l,w,depth,height,tint)=>{
    addTower(b,{d,l,w,depth,height,floors:Math.max(2,Math.round(height/4.5)),tint})
  }
  // Warehouse blocks and the airport terminal use a simpler, wider massing.
  for(let i=0;i<13;i++){
    const d=8500+i*73,l=-3100+(i%3)*125
    add(d,l,92,64,13+((i*7)%9),[.43,.43,.39])
  }
  for(let i=0;i<7;i++){
    const d=8950+i*84,l=3100+(i%2)*115
    add(d,l,88,54,12+((i*5)%7),[.49,.49,.45])
  }
  const mesh=new T.Mesh(b.geometry(),towerMaterial(u))
  mesh.name='Industrial sheds and airport terminal'
  mesh.layers.set(0)
  return mesh
}

function houseLots(){
  const lots=[]
  const names=['Luna','Fiori','Albergo','Stella','Belvedere','Cicli','Sole','Gelato','Pane',
    'Castello','Libri','Alba','Rosa','Pineta','SanLuca','Bottega','DuePini']
  let seed=717
  const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}
  const districts=[
    {d:13400,l:-2350,rows:4,cols:5,stepD:88,stepL:75},
    {d:13100,l:2450,rows:4,cols:5,stepD:88,stepL:78},
    {d:15350,l:2500,rows:3,cols:4,stepD:92,stepL:82},
    {d:14850,l:-2200,rows:3,cols:4,stepD:92,stepL:80}
  ]
  for(const district of districts){
    for(let row=0;row<district.rows;row++)for(let col=0;col<district.cols;col++){
      const d=district.d+(row-(district.rows-1)/2)*district.stepD+(rand()-.5)*14
      const l=district.l+(col-(district.cols-1)/2)*district.stepL+(rand()-.5)*13
      lots.push({name:names[Math.floor(rand()*names.length)],d,l,x:l,y:cityTerrainHeight(d,l),
        angle:Math.floor(rand()*4)*Math.PI/2,sx:.87+rand()*.23,sy:.94+rand()*.14,sz:.87+rand()*.23})
    }
  }
  return lots
}

function cityCollisionBoxes(){
  const boxes=[]
  const add=(d,l,w,depth,angle=0)=>{
    const quarter=Math.abs(Math.round(angle/(PI/2)))%2
    if(quarter)[w,depth]=[depth,w]
    boxes.push({d,l,halfD:depth*.5,halfL:w*.5})
  }
  const styles=[[.36,.43,.5],[.26,.34,.43],[.49,.52,.54],[.34,.39,.43],[.53,.45,.35]]
  let seed=381
  const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}
  for(let d=10500;d<=12800;d+=390){
    for(let l=-1420;l<=1420;l+=390){
      if(rand()<.16)continue
      const w=34+rand()*29,depth=35+rand()*31
      rand() // height
      rand() // facade tint
      const centerD=d+(rand()-.5)*54,centerL=l+(rand()-.5)*54
      const angle=Math.floor(rand()*4)*Math.PI/2
      add(centerD,centerL,w,depth,angle)
    }
  }
  // Four skyline anchors.
  for(const t of [
    {d:11760,l:-720,w:64,depth:67},
    {d:12120,l:460,w:72,depth:62},
    {d:11380,l:1040,w:54,depth:68},
    {d:12540,l:-1030,w:61,depth:59}
  ])add(t.d,t.l,t.w,t.depth)
  // Warehouses and the airport terminal.
  for(let i=0;i<13;i++)add(8500+i*73,-3100+(i%3)*125,92,64)
  for(let i=0;i<7;i++)add(8950+i*84,3100+(i%2)*115,88,54)
  // The exact same deterministic suburban house lots used by the render.
  for(const lot of houseLots())add(lot.d,lot.l,16*lot.sx,18*lot.sz,lot.angle)
  return boxes
}
const citySolids=cityCollisionBoxes()

// Resolve the car against simple oriented-footprint approximations of the
// static building masses. A small car footprint is projected into map axes;
// repeated solver passes also separate it from close building corners.
export function resolveCityCollision(s){
  if(!s?.mapMode||s.mode!=='drive')return false
  const dockZone=s.d>=8660&&s.d<=9652&&s.l>=-4940&&s.l<=-4180
  if(cityTerrainHeight(s.d,s.l)<-.65&&!dockZone){
    const side=Math.sign(s.l)||1
    let lo=0,hi=Math.abs(s.l)
    for(let i=0;i<16;i++){
      const mid=(lo+hi)*.5
      if(cityTerrainHeight(s.d,side*mid)<-.65)hi=mid
      else lo=mid
    }
    s.l=side*Math.max(0,lo-1.5)
    s.sideVel=0
  }
  const halfForward=2.45,halfSide=1.22
  const c=Math.abs(Math.cos(s.yaw||0)),r=Math.abs(Math.sin(s.yaw||0))
  const carHalfL=halfForward*r+halfSide*c
  const carHalfD=halfForward*c+halfSide*r
  let hit=false
  for(let pass=0;pass<2;pass++){
    for(const box of citySolids){
      const dx=s.l-box.l,dd=s.d-box.d
      const overlapL=box.halfL+carHalfL-Math.abs(dx)
      const overlapD=box.halfD+carHalfD-Math.abs(dd)
      if(overlapL<=0||overlapD<=0)continue
      hit=true
      if(overlapL<overlapD){
        const side=Math.sign(dx)||Math.sign(s.sideVel)||1
        s.l=box.l+side*(box.halfL+carHalfL+.012)
        s.sideVel=0
      }else{
        const side=Math.sign(dd)||Math.sign(s.vel)||1
        s.d=box.d+side*(box.halfD+carHalfD+.012)
        s.vel=0
      }
      s.rot*=.42
    }
  }
  return hit
}

function addPrimitives(builder){
  const cylinder=(cx,cy,cz,radius,height,color,sides=8)=>{
    const y0=cy,y1=cy+height
    for(let i=0;i<sides;i++){
      const a=i/sides*2*PI,b=(i+1)/sides*2*PI
      const p0=[cx+cos(a)*radius,y0,cz+sin(a)*radius]
      const p1=[cx+cos(b)*radius,y0,cz+sin(b)*radius]
      const p2=[cx+cos(b)*radius,y1,cz+sin(b)*radius]
      const p3=[cx+cos(a)*radius,y1,cz+sin(a)*radius]
      const n=[cos((a+b)/2),0,sin((a+b)/2)]
      builder.quad([p0,p1,p2,p3],[[0,0],[1,0],[1,1],[0,1]],n,color)
    }
  }
  const box=(cx,cy,cz,w,h,d,color)=>{
    const x=cx-w/2,y=cy,z=cz-d/2
    const a=[x,y,z],b=[x+w,y,z],c=[x+w,y+h,z],e=[x,y+h,z]
    const f=[x,y,z+d],g=[x+w,y,z+d],j=[x+w,y+h,z+d],k=[x,y+h,z+d]
    builder.quad([a,b,c,e],[[0,0],[1,0],[1,1],[0,1]],[0,0,-1],color)
    builder.quad([g,f,k,j],[[0,0],[1,0],[1,1],[0,1]],[0,0,1],color)
    builder.quad([f,a,e,k],[[0,0],[1,0],[1,1],[0,1]],[-1,0,0],color)
    builder.quad([b,g,j,c],[[0,0],[1,0],[1,1],[0,1]],[1,0,0],color)
  }
  // Streetlights concentrate on the main boulevards and downtown grid.
  for(const road of cityRoadLayout()){
    const core=road.axis==='D'?Math.abs(road.at)<2300:Math.abs(road.at-11920)<2200
    if(!road.major&&!core)continue
    const spacing=road.major?240:360
    const sides=road.major?[-1,1]:[road.at%2?1:-1]
    if(road.axis==='D'){
      for(let d=CITY_WORLD.minD+40;d<CITY_WORLD.maxD;d+=spacing)for(const side of sides){
        const l=road.at+side*11.1,y=cityTerrainHeight(d,l)
        cylinder(l,y,-d,.105,6.7,[.105,.116,.125],8)
        box(l,y+6.42,-d,.68,.21,.68,[.18,.19,.18])
      }
    }else{
      for(let l=CITY_WORLD.minL+40;l<CITY_WORLD.maxL;l+=spacing)for(const side of sides){
        const d=road.at+side*11.1,y=cityTerrainHeight(d,l)
        cylinder(l,y,-d,.105,6.7,[.105,.116,.125],8)
        box(l,y+6.42,-d,.68,.21,.68,[.18,.19,.18])
      }
    }
  }
  // Airport perimeter poles, dock bollards and low concrete barriers.
  for(let i=0;i<24;i++){
    const d=8100+i*26,l=-3900
    cylinder(l,cityTerrainHeight(d,l),-d,.18,1.2,[.31,.29,.25],8)
  }
  for(let i=0;i<32;i++){
    const d=8700+i*17,l=-4250
    box(l,cityTerrainHeight(d,l),-d,1.1,.82,1.1,[.31,.28,.23])
  }
}

function makeDock(materials){
  const b=new GeometryBuilder(true)
  const decks=[8700,9150,9600]
  const deckY=(d,l)=>cityTerrainHeight(d,l)+.009
  for(const d of decks){
    const points=[worldPos(d,-4210,deckY(d,-4210)),worldPos(d,-4920,deckY(d,-4920)),
      worldPos(d+52,-4920,deckY(d+52,-4920)),worldPos(d+52,-4210,deckY(d+52,-4210))]
    b.quad(points,[[0,0],[1,0],[1,1],[0,1]],[0,1,0],[.39,.37,.32])
  }
  // Two container cranes, built as merged concrete and steel geometry.
  const box=(l,y,d,w,h,len,tint)=>{
    const x=l-w*.5,z=-d-len*.5
    const p0=[x,y,z],p1=[x+w,y,z],p2=[x+w,y+h,z],p3=[x,y+h,z]
    const q0=[x,y,z+len],q1=[x+w,y,z+len],q2=[x+w,y+h,z+len],q3=[x,y+h,z+len]
    b.quad([p0,p1,p2,p3],[[0,0],[1,0],[1,1],[0,1]],[0,0,-1],tint)
    b.quad([q1,q0,q3,q2],[[0,0],[1,0],[1,1],[0,1]],[0,0,1],tint)
    b.quad([q0,p0,p3,q3],[[0,0],[1,0],[1,1],[0,1]],[-1,0,0],tint)
    b.quad([p1,q1,q2,p2],[[0,0],[1,0],[1,1],[0,1]],[1,0,0],tint)
  }
  for(const d of [8880,9450]){
    const tint=[.31,.34,.35]
    box(-4510,deckY(d,-4510),d,2.8,23,3.2,tint)
    box(-4800,deckY(d,-4800),d,2.8,23,3.2,tint)
    box(-4655,deckY(d,-4655)+22,d,300,2.4,2.6,[.43,.39,.31])
    box(-4500,deckY(d,-4500)+4,d,1.8,18,2.3,[.36,.38,.39])
  }
  const mesh=new T.Mesh(b.geometry(),materials.hard)
  mesh.name='Vesper Bay / container docks and cranes'
  mesh.layers.set(0)
  return mesh
}

function makeParkPaving(materials){
  const b=new GeometryBuilder(true)
  const parks=[
    {d:11680,l:-1850,w:540,h:730},
    {d:15120,l:1050,w:620,h:460},
    {d:10100,l:1750,w:480,h:330}
  ]
  for(const p of parks){
    const corners=[
      worldPos(p.d-p.h/2,p.l-p.w/2,cityTerrainHeight(p.d-p.h/2,p.l-p.w/2)+.08),
      worldPos(p.d-p.h/2,p.l+p.w/2,cityTerrainHeight(p.d-p.h/2,p.l+p.w/2)+.08),
      worldPos(p.d+p.h/2,p.l+p.w/2,cityTerrainHeight(p.d+p.h/2,p.l+p.w/2)+.08),
      worldPos(p.d+p.h/2,p.l-p.w/2,cityTerrainHeight(p.d+p.h/2,p.l-p.w/2)+.08)
    ]
    b.quad(corners,[[0,0],[1,0],[1,1],[0,1]],[0,1,0],[.33,.39,.25])
  }
  const mesh=new T.Mesh(b.geometry(),materials.hard)
  mesh.name='City parks / paving'
  mesh.layers.set(0)
  return mesh
}

function makeWater(u){
  const root=new T.Group()
  root.name='Vesper Bay / twin coastal bays'
  const material=waterMaterial(u)
  for(const x of [-4750,4750]){
    const geometry=new T.PlaneGeometry(1900,8200,1,1)
    geometry.rotateX(-Math.PI/2)
    const mesh=new T.Mesh(geometry,material)
    mesh.position.set(x,-2.5,-12000)
    mesh.layers.set(0)
    root.add(mesh)
  }
  return root
}

export class WorldMap{
  constructor(u,materials,villages,habitat=null){
    this.u=u;this.materials=materials;this.villages=villages;this.habitat=habitat
    this.root=new T.Group()
    this.root.name='Vesper Bay / open-world city'
    this.depthMaterial=new T.MeshDepthMaterial({side:T.DoubleSide})
    this.treeMaterials=null
    this.treeMeshes=[]
    this.ready=false
  }
  async build(){
    const u=this.u
    const terrain=makeTerrain(terrainMaterial(u))
    const [roads,sidewalks]=makeRoads(this.materials)
    const downtown=makeDowntown(u)
    const low=makeLowBuildings(u)
    this.root.add(terrain,roads,sidewalks,downtown,low,makeParkPaving(this.materials),makeWater(u),makeDock(this.materials))
    for(const mesh of buildingBatch(this.villages,houseLots()))this.root.add(mesh)
    const props=new GeometryBuilder(true)
    addPrimitives(props)
    const propMesh=new T.Mesh(props.geometry(),this.materials.hard)
    propMesh.name='Street furniture, lamps and dock fixtures'
    propMesh.layers.set(0)
    this.root.add(propMesh)
    await this.buildTrees()
    this.ready=true
    return this
  }
  async buildTrees(){
    const geometries=this.habitat||await habitatData()
    this.treeMaterials=plantMaterials(this.u)
    const counts=[0,0,0,0,0]
    const entries=counts.map(()=>[])
    const roads=cityRoadLayout()
    let seed=81173
    const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}
    const groves=[
      {d:11680,l:-1850,rd:300,rl:230,n:95},
      {d:15120,l:1050,rd:280,rl:185,n:72},
      {d:10100,l:1750,rd:230,rl:150,n:46},
      {d:16000,l:2500,rd:440,rl:500,n:116},
      {d:14850,l:-3400,rd:560,rl:260,n:82},
      {d:15500,l:-4050,rd:1050,rl:650,n:270},
      {d:16400,l:650,rd:340,rl:2100,n:300},
      {d:9100,l:2450,rd:780,rl:950,n:220},
      {d:13600,l:4550,rd:820,rl:420,n:190}
    ]
    for(const grove of groves)for(let i=0;i<grove.n;i++){
      const d=grove.d+(rand()-.5)*grove.rd*2
      const l=grove.l+(rand()-.5)*grove.rl*2
      const onRoad=roads.some(r=>r.axis==='D'?Math.abs(l-r.at)<14:Math.abs(d-r.at)<14)
      if(onRoad||cityTerrainHeight(d,l)<.2)continue
      const species=Math.floor(rand()*5)
      const scale=species===4?10+rand()*8:13+rand()*12
      const position=V(l,cityTerrainHeight(d,l)-.08,-d)
      const q=new T.Quaternion().setFromEuler(new T.Euler(0,rand()*2*PI,0,'YXZ'))
      const m=new T.Matrix4().compose(position,q,V(scale*.052,scale/18,scale*.052))
      // Strada's foliage shader stores fade phase/LOD flags in the unused
      // fourth components of the instance-matrix columns.
      m.elements[3]=rand()*7.4-3.7
      m.elements[7]=0;m.elements[11]=0;m.elements[15]=d
      entries[species].push(m)
    }
    for(let species=0;species<5;species++){
      const list=entries[species]
      if(!list.length)continue
      const mesh=new T.InstancedMesh(geometries[species],this.treeMaterials.mat,list.length)
      mesh.name='City vegetation / species '+species
      mesh.layers.set(0);mesh.frustumCulled=false
      mesh.instanceMatrix.setUsage(T.StaticDrawUsage)
      for(let i=0;i<list.length;i++){
        mesh.setMatrixAt(i,list[i])
        const tint=new T.Color().setRGB(.79+rand()*.28,.82+rand()*.25,.68+rand()*.27)
        mesh.setColorAt(i,tint)
      }
      mesh.instanceMatrix.needsUpdate=true
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
      this.root.add(mesh);this.treeMeshes.push(mesh)
    }
  }
  update(d,l,carPosition,time=0){
    if(!this.ready)return
    this.u.playerPos.value.copy(carPosition)
    this.u.eyePos.value.copy(carPosition)
    for(const mat of [this.treeMaterials?.mat]){
      if(!mat)continue
      mat.uniforms.woodAnchor.value.set(carPosition.x,carPosition.z)
      mat.uniforms.woodRange.value.set(95,210,470,4700)
      mat.uniforms.woodRear.value=3600
      mat.uniforms.woodScale.value=1
    }
  }
  setPass(pass){
    this.u.passId.value=pass
  }
  dispose(){
    this.depthMaterial.dispose()
    this.root.traverse(o=>{
      if(o.geometry)o.geometry.dispose()
      if(Array.isArray(o.material))o.material.forEach(m=>m.dispose())
      else if(o.material&&o.material!==this.villages?.material)o.material.dispose()
    })
    this.root.removeFromParent()
  }
}
