import {coastWidth} from './route.js'
// Japan-inspired visual regions layered over the original surveyed Strada route.
// These descriptors keep route geometry, landmark clearances and roadside placement intact.
export const japanRegions=Object.freeze([
  Object.freeze({name:'Shiosato Bay',base:'Lago di Sera',start:0,look:'coastal bay'}),
  Object.freeze({name:'Aokimori Touge',base:'Bosco Verde',start:4000,look:'cedar forest'}),
  Object.freeze({name:'San Luca Harbor',base:'San Luca',start:8000,look:'harbor district'}),
  Object.freeze({name:'Kanto Fields',base:'Val di Rocca',start:12000,look:'terraced countryside'}),
  Object.freeze({name:'Hakugin Alps',base:'Passo delle Aquile',start:16000,look:'snowy mountain pass'}),
  Object.freeze({name:'Izu Coast',base:'Costa d’Oro',start:20000,look:'Pacific coastline'})
])


// Secondary route network and ten districts spread across both island sides.
export const mapRoadBands=Object.freeze([
  Object.freeze({l:-5200,width:4.12}),Object.freeze({l:-4100,width:4.08}),
  Object.freeze({l:-3000,width:4.02}),Object.freeze({l:-1900,width:3.96}),
  Object.freeze({l:-900,width:3.88}),Object.freeze({l:600,width:3.92}),
  Object.freeze({l:1800,width:4.02}),Object.freeze({l:3000,width:3.98}),
  Object.freeze({l:4200,width:4.08}),Object.freeze({l:5300,width:4.02})
])
export const mapCrossings=Object.freeze([
  850,1750,2650,3550,4450,5350,6250,7150,8050,8950,9850,10750,11650,
  12550,13450,14350,15250,16150,17050,17950,18850,19750,20650,21550,22450,23350
])
export const settlements=Object.freeze([
  Object.freeze({start:980,end:1520,offset:600,style:0}),
  Object.freeze({start:3220,end:3710,offset:1800,style:1}),
  Object.freeze({start:5480,end:5990,offset:3000,style:2}),
  Object.freeze({start:7750,end:8270,offset:4200,style:3}),
  Object.freeze({start:10020,end:10570,offset:5300,style:4}),
  Object.freeze({start:12320,end:12850,offset:-900,style:5}),
  Object.freeze({start:14640,end:15180,offset:-1900,style:6}),
  Object.freeze({start:16900,end:17400,offset:-3000,style:7}),
  Object.freeze({start:19270,end:19820,offset:-4100,style:8}),
  Object.freeze({start:21600,end:22150,offset:-5200,style:9})
])
export function secondaryRoadClearance(d,l,pad=12){
  for(const road of mapRoadBands)if(Math.abs(l-road.l)<road.width+pad)return true
  const crossing=850+900*Math.round((d-850)/900)
  if(crossing>=850&&crossing<=23350&&Math.abs(d-crossing)<4.3+pad&&Math.abs(l)<6900)return true
  const east=coastWidth(d,1)-560,west=-(coastWidth(d,-1)-560)
  return Math.abs(l-east)<4.1+pad||Math.abs(l-west)<4.1+pad
}
