// Positional JSON tuple: compact and independent per packet. Identical numbers;
// no delta chain, quantization, new channels or change to packet cadence.
const V=1;
export function packPrediSyncPosition(p,clock=false){
 const a=p?.payload;
 if(!a||![a.x,a.y,a.angle,a.speed].every(Number.isFinite)||
    !Number.isSafeInteger(a.tick)||!Number.isSafeInteger(a.lap)||a.psWire!==1)return null;
 const flags=(a.draftV===1?1:0)|(a.draftAck===1?2:0);
 const tuple=[V,p.roomId,p.from,p.seat,p.seq,p.generation,a.x,a.y,a.angle,a.speed,a.tick,a.lap,flags];
 if(clock&&validPrediSyncTimestamp(a.psSentAt))tuple.push(a.psSentAt);
 return {p:tuple};
}
export function unpackPrediSyncPosition(raw){
 const p=raw?.p;
 if(!Array.isArray(p)||(p.length!==13&&p.length!==14)||p[0]!==V||
    typeof p[1]!=='string'||p[1].length!==36||typeof p[2]!=='string'||p[2].length!==36||
    !p.slice(3).every(Number.isFinite)||!Number.isSafeInteger(p[12])||p[12]<0||p[12]>3||
    (p.length===14&&!validPrediSyncTimestamp(p[13])))return null;
 const [,roomId,from,seat,seq,generation,x,y,angle,speed,tick,lap,flags,psSentAt]=p;
 return {v:1,type:'position',roomId,from,seat,seq,generation,payload:{x,y,angle,speed,tick,lap,psWire:1,
  ...(psSentAt!==undefined?{psSentAt}:{}),
  ...(flags&1?{draftV:1,draftAck:flags&2?1:0}:{})}};
}

export function validPrediSyncTimestamp(value){
 return Number.isSafeInteger(value)&&value>=1e12&&value<1e13;
}
