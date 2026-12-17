// Japan-inspired regional layout for Strada's existing continuous 24 km world.
// The names and progression are original; all rendered assets remain Strada's.
export const japanRegions=Object.freeze([
  Object.freeze({name:'Shiosato Bay',label:'Waterfront roads',start:0}),
  Object.freeze({name:'Aokimori Touge',label:'Cedar forest',start:4000}),
  Object.freeze({name:'San Luca Harbor',label:'Harbor city',start:8000}),
  Object.freeze({name:'Kanto Fields',label:'Rural valley',start:12000}),
  Object.freeze({name:'Hakugin Alps',label:'Snowy mountain pass',start:16000}),
  Object.freeze({name:'Izu Coast',label:'Pacific coastline',start:20000})
])
export const japanFinishName='Cape Shiro'

// IDs refer to Strada's existing tree meshes: 0 oak, 1 maple, 2 birch,
// 3 fir and 4 cypress. The mix is region-aware without importing outside art.
const speciesMix=[
  [[4,.44],[1,.69],[3,.91],[0,1]],
  [[3,.56],[4,.85],[1,.96],[2,1]],
  [[4,.43],[1,.74],[3,.92],[0,1]],
  [[4,.34],[1,.57],[3,.84],[0,1]],
  [[3,.68],[2,.88],[4,.97],[1,1]],
  [[4,.48],[1,.77],[3,.93],[0,1]]
]
export function japanTreeSpecies(region,roll){
  const zone=Math.max(0,Math.min(japanRegions.length-1,Math.floor(region)||0))
  const value=Math.max(0,Math.min(.999999,Number.isFinite(roll)?roll:0))
  for(const [species,edge] of speciesMix[zone])if(value<edge)return species
  return speciesMix[zone][speciesMix[zone].length-1][0]
}
