import {createTrack} from '../tracks/trackRegistry.js';
import {getJinamarVenue} from '../jinamar/nativeVenueData.js';
import {JINAMAR_NATIVE_TRACK} from '../jinamar/nativeVenue.mjs';

export const ROOM_PREVIEW_WIDTH=144,ROOM_PREVIEW_HEIGHT=76;
const PAD=11;
const cache=new Map();
const isPoint=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y);

export function friendlyTrackPreview(trackId){
 if(cache.has(trackId))return cache.get(trackId);
 const special=trackId===JINAMAR_NATIVE_TRACK;
 const venue=special?getJinamarVenue():null;
 let track;
 try{if(!special)track=createTrack(trackId);}catch{return null;}
 const lines=(special?Object.values(venue.paths):[track.raceCenterline]).map(line=>line?.filter(isPoint)??[]);
 if(lines.some(line=>line.length<2))return null;
 const points=lines.flat(),xs=points.map(p=>p.x),ys=points.map(p=>p.y);
 const minX=Math.min(...xs),minY=Math.min(...ys),w=Math.max(1,Math.max(...xs)-minX),h=Math.max(1,Math.max(...ys)-minY);
 const scale=Math.min((ROOM_PREVIEW_WIDTH-PAD*2)/w,(ROOM_PREVIEW_HEIGHT-PAD*2)/h);
 const transform=p=>[+(ROOM_PREVIEW_WIDTH/2+(p.x-minX-w/2)*scale).toFixed(2),+(ROOM_PREVIEW_HEIGHT/2+(p.y-minY-h/2)*scale).toFixed(2)];
 const paths=lines.map(line=>{
  const step=Math.max(1,Math.ceil(line.length/180));
  return line.filter((_,index)=>index%step===0||index===line.length-1)
   .map((p,index)=>(index?'L':'M')+transform(p).join(' ')).join(' ')+(!special&&track.closed?' Z':'');
 });
 const gates=special?Object.values(venue.seats).map(seat=>seat.gates[0]):[track.finishLine];
 const markers=gates.filter(g=>isPoint(g?.a)&&isPoint(g?.b)&&isPoint(g?.normal)).map(g=>{
  const [x,y]=transform({x:(g.a.x+g.b.x)/2,y:(g.a.y+g.b.y)/2});
  const heading=Math.atan2(g.normal.y,g.normal.x)*180/Math.PI;
  return {x,y,heading};
 });
 const result={paths,markers};
 cache.set(trackId,result);
 return result;
}

export function paintFriendlyTrackPreview(node,trackId,description){
 if(node.dataset.track===trackId&&node.getAttribute('aria-label')===description)return;
 node.dataset.track=trackId;
 node.setAttribute('aria-label',description);
 const data=friendlyTrackPreview(trackId);
 if(!data){node.replaceChildren();return;}
 const add=(name,attrs={})=>{
  const item=node.ownerDocument.createElementNS('http://www.w3.org/2000/svg',name);
  for(const [key,value] of Object.entries(attrs))item.setAttribute(key,value);
  return item;
 };
 const svg=add('svg',{viewBox:`0 0 ${ROOM_PREVIEW_WIDTH} ${ROOM_PREVIEW_HEIGHT}`,'aria-hidden':'true'});
 for(const d of data.paths)svg.append(add('path',{d,class:'jinamar-preview-shadow'}));
 for(const [index,d] of data.paths.entries())svg.append(add('path',{d,class:'jinamar-preview-road'+(index?' is-secondary':'')}));
 for(const {x,y,heading} of data.markers)svg.append(add('path',{
  d:'M5 0 L-4 -4 L-2 0 L-4 4 Z',class:'jinamar-preview-direction',transform:`translate(${x} ${y}) rotate(${heading})`
 }));
 node.replaceChildren(svg);
}
