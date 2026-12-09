// Browse the already-available selector list, never unlock or add stages here.
const GROUPS=Object.freeze([
  {id:'isora',prefix:'rally-isora-',name:'Rally Guía de Isora',coverId:'rally-isora-aripe-chio'},
  {id:'granadilla',prefix:'rally-granadilla-',name:'Rally Villa de Granadilla',coverId:'rally-granadilla-atogo'},
  {id:'laguna',prefix:'rally-laguna-',name:'Rally Ciudad de La Laguna'},
  {id:'adeje',prefix:'rally-adeje-',name:'Rally Villa de Adeje'},
  {id:'norte',prefix:'rally-norte-',name:'Rally Orvecame Norte'},
  {id:'isla',prefix:'rally-isla-',name:'Rally Isla Tenerife'},
  {id:'arafo',exact:'rally-arafo-los-loros',name:'Arafo–Los Loros',standalone:true},
]);
const historicalOrder=Object.freeze({
  'rally-isora-cueva-polvo':1,'rally-isora-aripe-chio':2,'rally-isora-alcala-playa-san-juan':3,
  'rally-granadilla-fronton-martela':2,'rally-granadilla-la-cisnera':3
});
const key=track=>String(track?.key||track?.id||'');
// Retire the duplicate only from new player selection in DEV. Old records,
// replays and shared challenge URLs still resolve against their original track.
export function currentPlayerTrackKey(id,prod){
  return !prod&&id==='rally-arafo-los-loros'?'rally-isla-arafo-los-loros':id;
}

export function rallySelectorGroupId(track){
  const k=key(track);
  return GROUPS.find(g=>g.exact===k||(g.prefix&&k.startsWith(g.prefix)))?.id??null;
}
export function partitionSelectorTracks(tracks){
  const groupMap=new Map(GROUPS.map(group=>[group.id,{...group,indices:[]}]));
  const circuitIndices=[];
  tracks.forEach((track,index)=>{
    const group=groupMap.get(rallySelectorGroupId(track));
    if(group) group.indices.push(index);
    else circuitIndices.push(index);
  });
  const groups=[...groupMap.values()].filter(g=>g.indices.length);
  const tc=i=>{
    const t=tracks[i],event=t?.meta?.eventStage??t?.meta?.meta?.eventStage??'';
    const match=String(event).match(/\bTC\s*(\d+)/i);
    return match?Number(match[1]):(historicalOrder[key(t)]??Infinity);
  };
  for(const g of groups)g.indices.sort((a,b)=>(tc(a)-tc(b))||a-b);
  return {groups,circuitIndices};
}
export function selectRallyGroupIndex(group,previous,locked){
  if(!group?.indices?.length)return null;
  if(group.indices.includes(previous)&&!locked(previous))return previous;
  return group.indices.find(i=>!locked(i))??group.indices[0];
}
