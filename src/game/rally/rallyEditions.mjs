// Authored editions for the existing points-to-point catalogue. One run per
// distinct stage, in the first occurrence order of the applicable roadbook.
// Repeated timed passes in the original event, links, STOP and legacy Arafo
// are deliberately excluded. Updating authored timing geometry means a new
// revision and a separate event classification (see the manifest smoke test).
const editions=[
  ['isora',"Rally Guía de Isora",'2026-v1-48183ecccf011882',[
    [1,"rally-isora-cueva-polvo","Cueva del Polvo–Guía de Isora",6630,"ca492d19bb3ba0fc"],
    [2,"rally-isora-aripe-chio","Aripe–Chío",6050,"9a5074bc028fbad6"],
    [3,"rally-isora-alcala-playa-san-juan","Alcalá–Guía de Isora–Playa San Juan",13600,"c902860ea181db43"],
  ]],
  ['granadilla',"Rally Villa de Granadilla",'2026-v1-b76a3ec30f0db51e',[
    [1,"rally-granadilla-atogo","Atogo",6510,"2ffe037e28bb10ab"],
    [2,"rally-granadilla-fronton-martela","Frontón–Martela",18960,"a6a09a631c1dba62"],
    [3,"rally-granadilla-la-cisnera","Corín Metal–La Cisnera",10190,"0f796efe7059c982"],
  ]],
  ['laguna',"Rally Ciudad de La Laguna",'2026-v1-91c037d5fffc0b3d',[
    [1,"rally-laguna-boqueron-valle-guerra","El Boquerón–Valle de Guerra",7670,"a97e068dd4eba94f"],
    [2,"rally-laguna-tejina-socorro","Tejina–El Socorro",4700,"70372eefff16d40e"],
    [3,"rally-laguna-villa-tegueste","Villa de Tegueste",10200,"f9f8f312fffdbcba"],
    [4,"rally-laguna-valle-guerra","Valle de Guerra",14930,"007f223d032c8f14"],
    [5,"rally-laguna-tacoronte-rosario","Tacoronte–El Rosario",8400,"5795e824b3f0c530"],
    [9,"rally-laguna-candelaria","Candelaria",8370,"fee148ffbb550b0e"],
  ]],
  ['adeje',"Rally Villa de Adeje",'2026-v1-5764ac4b95185797',[
    [1,"rally-adeje-costa-adeje","Costa Adeje",8360,"346e05e8103be293"],
    [2,"rally-adeje-arona-san-miguel-vilaflor","Arona–San Miguel–Vilaflor",19650,"a76543649153eada"],
    [6,"rally-adeje-karting-club-tenerife-recalvi-short","Karting Club Tenerife Recalvi",1790,"31b41ab483b8887f"],
    [7,"rally-adeje-atogo","Atogo",6500,"aa449c059d3a6943"],
    [8,"rally-adeje-granadilla-vilaflor","Granadilla–Vilaflor",7850,"86b4e2e3c58c71a5"],
    [9,"rally-adeje-guia-de-isora-repsol","Guía de Isora Repsol (GGC)",8650,"14b100941bd034a4"],
  ]],
  ['norte',"Rally Orvecame Norte",'2026-v1-3a62ef011feb1925',[
    [1,"rally-norte-los-realejos-aguamansa","Los Realejos con el Deporte–Aguamansa",19950,"efc28a9ad5d912ae"],
    [2,"rally-norte-la-corona-montefrio-llanito-perera","La Corona–Montefrío–Llanito Perera",19220,"57b560881e1b116d"],
    [3,"rally-norte-el-amparo-la-montaneta-el-tanque","El Amparo–La Montañeta–El Tanque",11480,"eb3cda4d49741b00"],
    [4,"rally-norte-san-juan-de-la-rambla","Villa de San Juan de la Rambla",8620,"22d89f3e22cfe650"],
  ]],
  ['isla',"Rally Isla Tenerife",'2026-v1-e6dac71a2a7a9f91',[
    [1,"rally-isla-tabaiba-igueste","Tabaiba–Igueste Candelaria",7360,"257ad277d0709b9e"],
    [2,"rally-isla-poris-arico-viejo","Porís–Arico Viejo",13770,"e2c8f6497d008d70"],
    [3,"rally-isla-icor-fasnia","Icor–Fasnia",11200,"0b2ebf9726fff4d7"],
    [6,"rally-isla-arafo-los-loros","Arafo–Los Loros",13060,"03b1fe053c08fda8"],
    [7,"rally-isla-la-esperanza-casas-altas","La Esperanza–Casas Altas",8340,"4f94a1808c055daf"],
  ]],
];

export const RALLY_EDITIONS=Object.freeze(editions.map(([id,name,revision,rows])=>{
  const stages=Object.freeze(rows.map(([tc,trackId,name,distanceM,routeRevision])=>
    Object.freeze({tc,trackId,name,distanceM,routeRevision})));
  return Object.freeze({id,name,revision,stages,distanceM:stages.reduce((m,s)=>m+s.distanceM,0)});
}));
export const getRallyEdition=id=>RALLY_EDITIONS.find(r=>r.id===id)??null;
export const getEditionForStage=trackId=>RALLY_EDITIONS.find(r=>r.stages.some(s=>s.trackId===trackId))??null;
