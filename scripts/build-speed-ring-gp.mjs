import {mkdirSync,writeFileSync} from 'node:fs';
import sharp from 'sharp';
import {GP,SPEED_RING_GP_ID as id,speedRingGpOutline,gpOuterWall,gpClosure,paintSpeedRingGpArt,gpKerbs} from '../src/game/tracks/speedRingGpScenery.js';

const num=x=>+x.toFixed(3);
const coords=ps=>ps.map(({x,y})=>({x:num(x),y:num(y)}));
const nodes=coords(speedRingGpOutline()).map(({x,y})=>[x,y]);
const lib=new URL('../src/game/tracks/library/'+id+'/',import.meta.url);
mkdirSync(lib,{recursive:true});
writeFileSync(new URL('track.json',lib),JSON.stringify({
  name:'SPEED RING GP',brand:'TDR',category:'Óvalo mixto · Stock car',difficulty:'Media',
  lengthLabel:'Media',raceType:'circuit',closed:true,trackWidth:GP.w,worldW:GP.worldW,worldH:GP.worldH,
  grassMargin:140,sampleStepPx:22,cellSize:480,shoulderPx:9,
  finishAnchor:{x:GP.finishX,y:GP.cy+GP.r,r:0},checkpointFractions:[1/3,2/3],
  meta:{publicName:'SPEED RING GP',bakedDecor:false},centerline:nodes
},null,2)+'\n');
const outer=coords(gpOuterWall());
writeFileSync(new URL('environment.json',lib),JSON.stringify({
  version:1,trackId:id,coordinateSpace:'race-world',
  linearBarriers:[
    {id:id+'-wall',type:'concrete',points:[...outer,outer[0]]},
    {id:id+'-closed-bypass',type:'concrete',points:coords(gpClosure())}
  ]
},null,2)+'\n');

const out=[];
const rect=(x,y,w,h,fill)=>out.push('<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+fill+'"/>');
const line=(pts,w,color,closed)=>out.push('<'+(closed?'polygon':'polyline')+' points="'+pts.map(({x,y})=>num(x)+','+num(y)).join(' ')+'" fill="none" stroke="'+color+'" stroke-width="'+w+'" stroke-linejoin="round"/>');
const dot=(x,y,r,fill)=>out.push('<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'"/>');
paintSpeedRingGpArt({rect,line,dot});
const trace=speedRingGpOutline(32);
line(trace,GP.w+32,'#e1dac6',true);line(trace,GP.w,'#313b43',true);
for(const k of gpKerbs())line(k.points,20,k.color,false);
for(let i=0;i<14;i++)for(let j=0;j<2;j++)
  rect(GP.finishX-24+j*24,GP.cy+GP.r-168+i*24,24,24,(i+j)%2?'#292d31':'#f1f0e2');
out.push('<text x="3300" y="1450" text-anchor="middle" fill="#f3d9b8" font-family="sans-serif" font-size="88" font-weight="800" font-style="italic" letter-spacing="9">SPEED RING GP</text>');
out.push('<text x="3300" y="1535" text-anchor="middle" fill="#a5cecb" font-family="sans-serif" font-size="46" font-weight="800" letter-spacing="11">INFIELD ROAD COURSE</text>');
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="580" viewBox="0 50 '+GP.worldW+' 4060">'+out.join('')+'</svg>';
const dir=new URL('../public/assets/tracks/selector/',import.meta.url);mkdirSync(dir,{recursive:true});
await sharp(Buffer.from(svg)).webp({quality:91}).toFile(new URL(id+'.webp',dir).pathname);
