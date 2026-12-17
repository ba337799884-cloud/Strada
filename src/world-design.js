import {coastWidth} from './route.js'
import {mapRoadBands,mapCrossings} from './island-roads.js'
export {mapRoadBands,mapCrossings} from './island-roads.js'

// Original open-world districts: broad coastal routes, forest roads, a harbour,
// agricultural outskirts and an alpine section. The names describe STRADA's
// own island; no Forza map geometry or game assets are used.
export const japanRegions=Object.freeze([
  Object.freeze({name:'Shiosato Bay',base:'Lago di Sera',start:0,look:'coastal bay'}),
  Object.freeze({name:'Aokimori Touge',base:'Bosco Verde',start:4000,look:'cedar forest'}),
  Object.freeze({name:'San Luca Harbor',base:'San Luca',start:8000,look:'harbor district'}),
  Object.freeze({name:'Kanto Fields',base:'Val di Rocca',start:12000,look:'terraced countryside'}),
  Object.freeze({name:'Hakugin Alps',base:'Passo delle Aquile',start:16000,look:'snowy mountain pass'}),
  Object.freeze({name:'Izu Coast',base:'Costa d’Oro',start:20000,look:'Pacific coastline'})
])

// Each named district below is an existing, fully modelled village block.
// Keep its surveyed station, offset and architectural style unchanged.
export const settlements=Object.freeze([
  Object.freeze({name:'Lakeview',start:980,end:1520,offset:600,style:0}),
  Object.freeze({name:'Cedar Ridge',start:3220,end:3710,offset:1800,style:1}),
  Object.freeze({name:'San Luca',start:5480,end:5990,offset:3000,style:2}),
  Object.freeze({name:'Kanto Fields',start:7750,end:8270,offset:4200,style:3}),
  Object.freeze({name:'East Bay',start:10020,end:10570,offset:5300,style:4}),
  Object.freeze({name:'Old Town',start:12320,end:12850,offset:-900,style:5}),
  Object.freeze({name:'Rocca Village',start:14640,end:15180,offset:-1900,style:6}),
  Object.freeze({name:'Alpine Village',start:16900,end:17400,offset:-3000,style:7}),
  Object.freeze({name:'Pine Coast',start:19270,end:19820,offset:-4100,style:8}),
  Object.freeze({name:'Sunset Village',start:21600,end:22150,offset:-5200,style:9})
])
export function secondaryRoadClearance(d,l,pad=12){
  for(const road of mapRoadBands)if(Math.abs(l-road.l)<road.width+pad)return true
  const crossing=850+900*Math.round((d-850)/900)
  if(crossing>=850&&crossing<=23350&&Math.abs(d-crossing)<4.3+pad&&Math.abs(l)<6900)return true
  const east=coastWidth(d,1)-560,west=-(coastWidth(d,-1)-560)
  return Math.abs(l-east)<4.1+pad||Math.abs(l-west)<4.1+pad
}
