// Shared geometry-free survey for the secondary island road network.
// Kept separate from route.js so terrain, rendering and region design can
// consume the same road stations without introducing a module cycle.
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
