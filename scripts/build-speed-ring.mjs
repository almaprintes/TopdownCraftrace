import {mkdirSync,writeFileSync} from 'node:fs';
import sharp from 'sharp';
import {RING as ring,speedRingOutline,paintSpeedRingArt} from '../src/game/tracks/speedRingScenery.js';

const {x0,x1,cy,r,w,finishX,worldW,worldH}=ring;
const nodes=speedRingOutline(r,86).map(p=>[+p.x.toFixed(3),+p.y.toFixed(3)]);
const track={
  name:'SPEED RING',brand:'TDR',category:'Óvalo · Stock car',difficulty:'Media',lengthLabel:'Corta',
  raceType:'circuit',closed:true,trackWidth:w,worldW,worldH,grassMargin:140,sampleStepPx:22,cellSize:480,
  shoulderPx:9,finishAnchor:{x:finishX,y:cy+r,r:0},checkpointFractions:[1/3,2/3],
  meta:{publicName:'SPEED RING',bakedDecor:false},centerline:nodes
};
const file=path=>new URL(path,import.meta.url);
const dir=file('../src/game/tracks/library/speed-ring/');
mkdirSync(dir,{recursive:true});
writeFileSync(new URL('track.json',dir),JSON.stringify(track,null,2)+'\n');
const wall=speedRingOutline(r+w/2+61).map(p=>({x:+p.x.toFixed(3),y:+p.y.toFixed(3)}));
writeFileSync(new URL('environment.json',dir),JSON.stringify({
  version:1,trackId:'speed-ring',coordinateSpace:'race-world',
  linearBarriers:[{id:'speed-ring-wall',type:'concrete',points:[...wall,wall[0]]}]
},null,2)+'\n');
const shapes=[];
const rect=(x,y,w,h,fill)=>shapes.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`);
const line=(pts,w,color,closed)=>shapes.push(`<${closed?'polygon':'polyline'} points="${pts.map(p=>p.x.toFixed(1)+','+p.y.toFixed(1)).join(' ')}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linejoin="round"/>`);
const dot=(x,y,r,c)=>shapes.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`);
paintSpeedRingArt({rect,line,dot});
shapes.push('<text x="3500" y="2120" text-anchor="middle" fill="#d9e5e5" font-family="sans-serif" font-size="132" font-weight="bold" font-style="italic" letter-spacing="12">SPEED RING</text>');
const silhouette=speedRingOutline();
line(silhouette,w,'#292f34',true);
line(speedRingOutline(r+w/2-6),10,'#eaecec',true);
line(speedRingOutline(r-w/2+6),10,'#eaecec',true);
const block=23;
for(let i=0;i<15;i++)for(let j=0;j<2;j++)
  rect(finishX-block+j*block,cy+r-172+i*block,block,block,(i+j)%2?'#20252a':'#f3f5ec');
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="580" viewBox="0 50 ${worldW} 4060">${shapes.join('')}</svg>`;
const output=file('../public/assets/tracks/selector/');
mkdirSync(output,{recursive:true});
await sharp(Buffer.from(svg)).webp({quality:91}).toFile(new URL('speed-ring.webp',output).pathname);
