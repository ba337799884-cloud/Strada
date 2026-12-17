import * as T from 'three'
import {LENGTH,sidePoint,terrainHeight,coastWidth,islandRoadHeight} from './route.js'
import {mapRoadBands,mapCrossings} from './world-design.js'
import {common} from './light.js'

const WATER_LEVEL=-6.42
const ROAD_LIFT=.17
const ROAD_HALF_WIDTH=4.12

function roadHeight(d,l){
  return islandRoadHeight(d,l)
}

function makeRoadGeometry(){
  const positions=[],uv=[],tone=[],indices=[]
  function finishRun(rows,width){
    if(rows.length<2)return
    const first=positions.length/3
    for(const row of rows){
      positions.push(row.a.x,row.a.y,row.a.z,row.b.x,row.b.y,row.b.z)
      uv.push(-width,row.along,width,row.along)
      tone.push(0,0,0,0,0,0)
    }
    for(let i=0;i<rows.length-1;i++){
      const a=first+i*2,b=a+1,c=a+2,d=a+3
      indices.push(a,b,d,a,d,c)
    }
  }
  function longRoad(lAt,width=ROAD_HALF_WIDTH){
    let rows=[]
    const flush=()=>{finishRun(rows,width);rows=[]}
    for(let d=-1350;d<=LENGTH+1350;d+=18){
      const l=lAt(d)
      if(terrainHeight(d,l)<WATER_LEVEL+.15){flush();continue}
      const a=sidePoint(d,l-width),b=sidePoint(d,l+width)
      a.y=roadHeight(d,l-width);b.y=roadHeight(d,l+width)
      rows.push({a,b,along:d})
    }
    flush()
  }
  function crossRoad(station,width=3.82){
    let rows=[]
    const flush=()=>{finishRun(rows,width);rows=[]}
    for(let l=-6900;l<=6900;l+=9){
      // Only keep sections whose raised road surface clears the sea plane.
      // This gives the causeway a clean shoreline join instead of drawing
      // asphalt underneath the water shader.
      if(roadHeight(station,l)<WATER_LEVEL+.15){flush();continue}
      const a=sidePoint(station-width,l),b=sidePoint(station+width,l)
      a.y=roadHeight(station-width,l);b.y=roadHeight(station+width,l)
      rows.push({a,b,along:l})
    }
    flush()
  }
  for(const road of mapRoadBands)longRoad(()=>road.l,road.width)
  for(const side of [-1,1])longRoad(d=>side*(coastWidth(d,side)-560),3.86)
  for(const station of mapCrossings)crossRoad(station)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setAttribute('tone',new T.Float32BufferAttribute(tone,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  return geometry
}

function waterGrid(d0,d1,stepD,columns,lAt){
  const rows=Math.ceil((d1-d0)/stepD)+1,stride=columns+1
  const positions=new Float32Array(rows*stride*3)
  const normals=new Float32Array(rows*stride*3)
  const uv=new Float32Array(rows*stride*2)
  const indices=[]
  for(let i=0;i<rows;i++){
    const d=d0+(d1-d0)*i/(rows-1)
    for(let j=0;j<=columns;j++){
      const l=lAt(d,j/columns),p=sidePoint(d,l),k=(i*stride+j)*3
      positions[k]=p.x;positions[k+1]=WATER_LEVEL;positions[k+2]=p.z
      normals[k]=0;normals[k+1]=1;normals[k+2]=0
      uv[(i*stride+j)*2]=p.x*.002;uv[(i*stride+j)*2+1]=p.z*.002
    }
  }
  for(let i=0;i<rows-1;i++){
    const d=d0+(d1-d0)*(i+.5)/(rows-1)
    for(let j=0;j<columns;j++){
      const l=lAt(d,(j+.5)/columns)
      if(terrainHeight(d,l)>WATER_LEVEL+.35)continue
      const a=i*stride+j,b=a+1,c=a+stride+1,e=a+stride
      indices.push(a,b,e,b,c,e)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(positions,3))
  geometry.setAttribute('normal',new T.BufferAttribute(normals,3))
  geometry.setAttribute('uv',new T.BufferAttribute(uv,2))
  geometry.setIndex(indices)
  geometry.computeBoundingSphere()
  return geometry
}

const waterVertex=[
  'varying vec3 P;',
  'void main(){',
  '  P=(modelMatrix*vec4(position,1.)).xyz;',
  '  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);',
  '}'
].join('\n')
const waterFragment=common+[
  'varying vec3 P;',
  'void main(){',
  '  vec3 N=vec3(0.,1.,0.);',
  '  vec3 V=safeNorm(cameraPosition-P);',
  '  float wave=.5+.5*sin(P.x*.008+clock*.46)*sin(P.z*.011-clock*.31);',
  '  float fresnel=pow(1.-sat(dot(N,V)),5.);',
  '  vec3 deep=vec3(.009,.052,.078);',
  '  vec3 shallow=vec3(.025,.135,.17);',
  '  vec3 c=mix(deep,shallow,.2+.31*wave);',
  '  c=mix(c,mist*(.68+.12*wave),fresnel*.36);',
  '  float spec=pow(sat(dot(reflect(-V,N),sun)),72.);',
  '  c+=keyLight*spec*(.16+.12*wave);',
  '  c+=vec3(.004,.014,.022)*wave;',
  '  gl_FragColor=vec4(aerial(c,P),1.);',
  '}'
].join('\n')

function makeWaterMaterial(uniforms){
  return new T.ShaderMaterial({
    name:'Strada • island sea',uniforms,vertexShader:waterVertex,
    fragmentShader:waterFragment,side:T.DoubleSide,depthWrite:true
  })
}

export function createIslandMap(asphalt,uniforms){
  const root=new T.Group()
  root.name='Strada • open-world island map'
  const roads=new T.Mesh(makeRoadGeometry(),asphalt)
  roads.name='Island roads • ring, districts and bridges'
  roads.layers.set(1)
  roads.frustumCulled=false
  roads.renderOrder=-3
  root.add(roads)
  const water=new T.Group()
  water.name='Island coastline and lagoon'
  const material=makeWaterMaterial(uniforms)
  const add=(geometry,name)=>{
    if(!geometry.index||!geometry.index.count)return
    const mesh=new T.Mesh(geometry,material)
    mesh.name=name
    mesh.frustumCulled=false
    mesh.renderOrder=2
    water.add(mesh)
  }
  add(waterGrid(-1450,LENGTH+1450,58,20,(_d,u)=>-710+678*u),'West lagoon')
  for(const side of [-1,1]){
    add(waterGrid(-1450,LENGTH+1450,58,34,(d,u)=>side*(coastWidth(d,side)+145+u*2180)),
      side<0?'West ocean':'East ocean')
  }
  root.add(water)
  root.updateMatrixWorld(true)
  return root
}
