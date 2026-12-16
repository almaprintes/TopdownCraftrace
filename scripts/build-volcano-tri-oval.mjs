import {mkdirSync,writeFileSync} from 'node:fs';
import sharp from 'sharp';
import {VOLCANO_TRI_OVAL as spec,VOLCANO_TRI_OVAL_ID as id,volcanoTriOvalLine,paintVolcanoTriOval} from '../src/game/tracks/volcanoTriOvalScenery.js';
const {worldW,worldH,width,finishX,finishY,wallGap}=spec;
const track={
 name:'VOLCANO TRI-OVAL',brand:'TDR',category:'Trióvalo · Stock car',
 difficulty:'Media',lengthLabel:'Media',raceType:'circuit',closed:true,trackWidth:width,worldW,worldH,
 grassMargin:145,sampleStepPx:22,cellSize:480,shoulderPx:9,
 finishAnchor:{x:finishX,y:finishY,r:Math.PI},
 checkpointFractions:[1/3,2/3],
 meta:{publicName:'VOLCANO TRI-OVAL',bakedDecor:false},
 centerline:volcanoTriOvalLine(0,74).map(p=>[+p.x.toFixed(3),+p.y.toFixed(3)])
};
const dir=new URL('../src/game/tracks/library/'+id+'/',import.meta.url);
mkdirSync(dir,{recursive:true});
writeFileSync(new URL('track.json',dir),JSON.stringify(track,null,2)+'\n');
const wall=volcanoTriOvalLine(width/2+wallGap).map(p=>({x:+p.x.toFixed(3),y:+p.y.toFixed(3)}));
writeFileSync(new URL('environment.json',dir),JSON.stringify({
 version:1,trackId:id,coordinateSpace:'race-world',
 linearBarriers:[{id:id+'-wall',type:'concrete',points:[...wall,wall[0]]}]
},null,2)+'\n');
const shapes=[];
const rect=(x,y,w,h,c)=>shapes.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`);
const line=(pts,w,c,closed)=>shapes.push(`<${closed?'polygon':'polyline'} points="${pts.map(p=>p.x.toFixed(1)+','+p.y.toFixed(1)).join(' ')}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round"/>`);
const dot=(x,y,r,c)=>shapes.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`);
paintVolcanoTriOval({rect,line,dot});
line(volcanoTriOvalLine(),width,'#282a30',true);
line(volcanoTriOvalLine(width/2-11),10,'#eee8df',true);
line(volcanoTriOvalLine(-width/2+11),10,'#eee8df',true);
for(let i=0;i<16;i++)for(let j=0;j<2;j++)
 rect(finishX-25+j*25,finishY-width/2+i*25,25,25,(i+j)%2?'#23232a':'#f3eddf');
shapes.push('<text x="4150" y="2380" text-anchor="middle" fill="#f1ba97" font-family="sans-serif" font-size="168" font-weight="bold" font-style="italic" letter-spacing="12">VOLCANO TRI-OVAL</text>');
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="607" viewBox="0 0 ${worldW} ${worldH}">${shapes.join('')}</svg>`;
const output=new URL('../public/assets/tracks/selector/',import.meta.url);
mkdirSync(output,{recursive:true});
await sharp(Buffer.from(svg)).webp({quality:91}).toFile(new URL(id+'.webp',output).pathname);
