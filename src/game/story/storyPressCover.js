import {selectorPhotoUrl} from '../tracks/trackSelectorPhotos.js';

function picture(track){
 const src=selectorPhotoUrl(track,false,import.meta.env.BASE_URL);
 if(!src)return Promise.resolve(null);
 return new Promise(resolve=>{
  const img=new Image();
  const finish=value=>{clearTimeout(timer);img.onload=img.onerror=null;resolve(value);};
  const timer=setTimeout(()=>finish(null),1700);
  img.onload=()=>finish(img.naturalWidth?img:null);
  img.onerror=()=>finish(null);
  img.src=src;
 });
}

function wrap(ctx,text,width){
 const lines=[];let line='';
 for(const word of String(text||'').trim().split(/\s+/u)){
  if(ctx.measureText(line?line+' '+word:word).width<=width){line=line?line+' '+word:word;continue;}
  if(line){lines.push(line);line='';}
  for(const char of word){
   if(line&&ctx.measureText(line+char).width>width){lines.push(line);line='';}
   line+=char;
  }
 }
 if(line)lines.push(line);
 return lines;
}

/** Compose a clean editorial front page, never a screenshot of the UI or an account. */
export async function makeStoryPressCover({headline,lead,edition,track,venue,podium=[],english=false}){
 const photo=track?await picture(track):null;
 const c=document.createElement('canvas'),ctx=c.getContext('2d',{alpha:false});
 if(!ctx)throw new Error('Canvas unavailable');
 const width=1080,left=65,right=1015,content=right-left;
 const paper='#f5ecd9',ink='#19232c',red='#9b282d',amber='#ffca82';
 const sans='system-ui, -apple-system, sans-serif',serif='Georgia, "Times New Roman", serif';
 const storyFont='bold 80px '+serif,leadFont='36px '+serif;
 ctx.font=storyFont;const titles=wrap(ctx,headline,content);
 ctx.font=leadFont;const leads=wrap(ctx,lead,content);
 ctx.font='700 22px '+sans;
 const caption=photo?wrap(ctx,(english?'IN-GAME VIEW / ':'VISTA DEL JUEGO / ')+venue,content-52):[];
 const headlineY=218,leadY=headlineY+titles.length*85+23;
 const featureY=leadY+leads.length*49+28;
 const footerY=Math.max(1270,featureY+400+caption.length*29+(podium.length?132:0)+57);
 c.width=width;c.height=footerY+80;
 const rect=(color,x,y,w,h)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h);};
 const text=(value,x,y,font,color=ink,align='left')=>{
  ctx.font=font;ctx.fillStyle=color;ctx.textBaseline='top';ctx.textAlign=align;ctx.fillText(value,x,y);
 };
 rect(paper,0,0,width,c.height);rect(red,0,0,width,12);
 const label='750 24px '+sans;
 text(english?'MOTORSPORT DAILY':'DIARIO DE MOTOR',left,39,label,red);
 text(edition,right,39,label,red,'right');
 text('Parrilla & Meta',left,75,'bold 98px '+serif);
 rect(ink,left,184,content,4);rect(ink,left,192,content,1);
 titles.forEach((v,i)=>text(v,left,headlineY+i*85,storyFont));
 leads.forEach((v,i)=>text(v,left,leadY+i*49,leadFont,'#34414a'));
 const featureH=footerY-featureY-(podium.length?172:37);
 rect('#151f28',left,featureY,content,featureH);
 if(photo){
  const scale=Math.max(content/photo.naturalWidth,featureH/photo.naturalHeight);
  const sw=content/scale,sh=featureH/scale;
  ctx.drawImage(photo,(photo.naturalWidth-sw)/2,(photo.naturalHeight-sh)/2,sw,sh,left,featureY,content,featureH);
  const capH=23+caption.length*29;
  rect('#19232c',left,featureY+featureH-capH,content,capH);
  caption.forEach((v,i)=>text(v,left+26,featureY+featureH-capH+11+i*29,'700 22px '+sans,'#fcf2dc'));
 }else{
  ctx.save();ctx.beginPath();ctx.rect(left,featureY,content,featureH);ctx.clip();
  ctx.transform(1,0,-.55,1,left+content*.52+featureH*.55,featureY);
  for(let row=0;row*58<featureH;row++)
   for(let col=0;col<13;col++)if((row+col)%2===0)rect('#273743',col*58,row*58,58,58);
  ctx.restore();
  rect(amber,left+38,featureY+featureH-102,74,5);
  text('TOP DOWN RACE',left+38,featureY+featureH-84,'900 48px '+sans,'#fcf2dc');
 }
 if(podium.length){
  const y=featureY+featureH+32;
  const colWidth=content/podium.length;
  for(const [i,p] of podium.entries()){
   const x=left+i*colWidth;
   rect(i===0?red:'#9a9285',x,y,i===podium.length-1?colWidth:colWidth-15,2);
   text('P'+p.rank,x,y+12,label,red);
   let size=30;
   ctx.font='800 '+size+'px '+sans;
   while(ctx.measureText(p.name).width>colWidth-26&&size>17)ctx.font='800 '+(--size)+'px '+sans;
   // Long unbroken handles get condensed only as needed rather than cut off.
   ctx.fillStyle=ink;ctx.textBaseline='top';ctx.textAlign='left';
   ctx.fillText(p.name,x,y+46,colWidth-24);
   text(p.time,x,y+86,'750 25px '+sans,'#34414a');
  }
 }
 rect(ink,left,footerY,content,2);
 text('TOP DOWN RACE · CRAFTRACE',left,footerY+22,label);
 text(english?'CAMPAIGN':'CAMPAÑA',right,footerY+22,label,red,'right');
 return new Promise((resolve,reject)=>c.toBlob(blob=>blob?resolve(blob):reject(new Error('PNG unavailable')),'image/png'));
}
