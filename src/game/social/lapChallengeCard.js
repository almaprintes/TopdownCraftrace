// The share PNG is rendered locally; text, track and artwork come from this game.
const W=1080,H=1080,gold='#ffba73',ink='#101a2b';
export function paintLapChallengeCard(ctx,{track,time,car,points=[],closed=false,image,english=false,victory=false}){
  const copy=(es,en)=>english?en:es;
  function label(value,x,y,size,color='#f5f8ff',weight=750,max=W-x-75){
    ctx.fillStyle=color;let n=size;
    const font=()=>{ctx.font=weight+' '+n+'px system-ui, sans-serif';};
    font();while(n>20&&ctx.measureText(value).width>max){n--;font();}
    ctx.fillText(value,x,y,max);
  }
  const bg=ctx.createLinearGradient(0,0,W,H);bg.addColorStop(0,'#1c3551');bg.addColorStop(1,'#0a111f');
  ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
  ctx.strokeStyle='#b9daf415';ctx.lineWidth=1;
  for(let i=0;i<W;i+=36){ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i,H);ctx.stroke();ctx.beginPath();ctx.moveTo(0,i);ctx.lineTo(W,i);ctx.stroke();}
  ctx.fillStyle=gold;ctx.fillRect(0,0,W,16);
  ctx.fillRect(70,62,54,10);ctx.fillRect(70,80,34,8);
  label('TOP DOWN RACE',145,93,33);
  label(victory?copy('REVANCHA','REMATCH'):copy('RETO AMISTOSO','FRIENDLY CHALLENGE'),70,181,30,gold,850);
  label(track,70,259,59);
  label(copy('TIEMPO A BATIR','TIME TO BEAT'),70,341,26,'#a4c6e7');
  label(time,64,483,143,'#ffffff',900);
  ctx.fillStyle='#192e46';ctx.fillRect(68,548,944,327);
  ctx.fillStyle='#365472';ctx.fillRect(68,548,944,2);
  const pts=points.filter(p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y));
  if(pts.length>1){
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    for(const {x,y} of pts){x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1);}
    const w=x1-x0,h=y1-y0,boxW=image?510:834,boxH=220;
    const s=Math.min(boxW/Math.max(1,w),boxH/Math.max(1,h));
    const dx=124+(boxW-w*s)/2,dy=597+(boxH-h*s)/2;
    const xy=p=>[dx+(p.x-x0)*s,dy+(p.y-y0)*s];
    ctx.beginPath();ctx.moveTo(...xy(pts[0]));
    for(let i=1;i<pts.length;i++)ctx.lineTo(...xy(pts[i]));
    if(closed)ctx.closePath();
    ctx.lineJoin='round';ctx.lineCap='round';ctx.strokeStyle=ink;ctx.lineWidth=23;ctx.stroke();
    ctx.strokeStyle=gold;ctx.lineWidth=9;ctx.stroke();
  }
  if(image){
    const s=Math.min(315/image.naturalWidth,232/image.naturalHeight);
    const w=image.naturalWidth*s,h=image.naturalHeight*s;
    ctx.drawImage(image,801-w/2,710-h/2,w,h);
  }
  if(car)label(car,72,920,29,'#c7dbef');
  ctx.fillStyle=gold;ctx.fillRect(70,963,940,3);
  label(victory?copy('¿Te atreves a la revancha?','Up for a rematch?'):copy('¿Puedes batir mi tiempo?','Can you beat my time?'),70,1016,35,gold,850);
}

export async function makeLapChallengeCard(data,loadImage){
  const image=data.car?await loadImage():null;
  const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
  const ctx=canvas.getContext('2d');if(!ctx)return null;
  paintLapChallengeCard(ctx,{...data,image});
  return new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
}

