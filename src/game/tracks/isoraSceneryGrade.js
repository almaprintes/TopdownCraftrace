// Display grading only. Do not shift the orthoimage, replace structures, or
// paint synthetic scenery. Each visible tile is processed once, on decode.
const clamp01=v=>Math.max(0,Math.min(1,v));
const luma=(r,g,b)=>(r*54+g*183+b*19)>>8;
const mix=(from,to,amount)=>from+(to-from)*amount;

// Art direction for the aerial stage: dry ochre terraces, muted olive/sage
// foliage, terracotta roofs, and a neutral ramp for masonry and tarmac.
// Tone steps make broad color shapes read as paint, not as tweaked exposure.
const ramps=[
  [[40,40,40],[65,65,65],[91,91,91],[118,118,118],[147,147,147],[177,177,177],[207,207,207],[231,231,231],[250,250,250]],
  [[38,48,32],[49,73,36],[62,102,45],[81,126,56],[107,149,71],[135,167,90],[164,185,112],[202,197,143],[224,219,174]],
  [[54,39,33],[80,57,41],[110,77,50],[138,98,61],[167,121,75],[191,145,91],[213,171,113],[229,196,141],[246,221,174]],
  [[60,38,34],[89,50,40],[119,62,47],[150,80,54],[174,101,64],[194,125,83],[216,151,108],[231,177,135],[245,205,172]],
];
const lut=new Uint8ClampedArray(32*32*32*3);
for(let key=0;key<32*32*32;key++){
  const r=((key>>10)&31)*8+4,g=((key>>5)&31)*8+4,b=(key&31)*8+4;
  const y=luma(r,g,b);
  const t=clamp01((y-28)/213)*8;
  const step=Math.min(7,t|0);
  // A soft edge on each color band avoids striped gradients.
  const blend=.24*(t-step)+.76*clamp01((t-step-.37)/.26);
  const bright=clamp01((226-y)/63);
  const green=clamp01((g-b-3)/15)*clamp01((g-r+5)/13)*bright;
  // Gray-green scrub and volcanic plots contain much less chroma than
  // sunlit trees. Translate those existing near-neutral browns/olives
  // into the same dry-land palette, without recoloring neutral masonry.
  const scrub=clamp01((g-b+5)/13)*clamp01((g-r+14)/14)*clamp01((151-y)/71)
    *clamp01((Math.max(r,g,b)-Math.min(r,g,b))/9);
  const vegetation=Math.max(green,.91*scrub);
  const warm=clamp01((r-b-5)/25)*clamp01((r-g+3)/12);
  const red=clamp01((r-g-13)/30)*clamp01((r-b-13)/25);
  for(let c=0;c<3;c++){
    const at=i=>mix(ramps[i][step][c],ramps[i][step+1][c],blend);
    const material=mix(mix(at(0),mix(at(2),at(3),red),warm),at(1),vegetation);
    const original=c===0?r:c===1?g:b;
    lut[key*3+c]=mix(material,original,.12);
  }
}

function sampleCoarse(coarse,q,east,south,fx,fy){
  return mix(mix(coarse[q],coarse[q+east],fx),
    mix(coarse[q+south],coarse[q+south+east],fx),fy);
}

export function gradeIsoraSceneryPixels(pixels,width=0,height=0){
  const count=pixels.length>>>2;
  const spatial=Number.isInteger(width)&&Number.isInteger(height)&&width>2&&height>2&&width*height===count;
  // Paint broad scene colors at a eight-pixel spacing. A guided blend
  // below restores genuine structural boundaries at original resolution.
  const source=spatial?new Uint8Array(pixels):pixels;
  const coarseW=spatial?Math.ceil(width/8):0;
  const coarseH=spatial?Math.ceil(height/8):0;
  const coarse=spatial?new Uint8Array(coarseW*coarseH*3):null;
  if(spatial){
    for(let cy=0;cy<height;cy+=8){
      for(let cx=0;cx<width;cx+=8){
        let sr=0,sg=0,sb=0,n=0;
        for(let y=cy;y<Math.min(cy+8,height);y+=2){
          for(let x=cx;x<Math.min(cx+8,width);x+=2){
            const p=(y*width+x)*4;
            sr+=source[p];sg+=source[p+1];sb+=source[p+2];n++;
          }
        }
        const q=((cy>>3)*coarseW+(cx>>3))*3;
        coarse[q]=sr/n;coarse[q+1]=sg/n;coarse[q+2]=sb/n;
      }
    }
  }
  let p=0;
  for(let i=0;i<count;i++,p+=4){
    const sr=source[p],sg=source[p+1],sb=source[p+2];
    let r=sr,g=sg,b=sb,ink=0,brush=0,dry=0;
    if(spatial){
      const x=i%width,y=(i-x)/width;
      const border=Math.min(x,y,width-1-x,height-1-y);
      if(border>0){
        // Interpolate around the centers of the paint samples. Nearest
        // neighbor here would draw an obvious square grid at racing zoom.
        const sx=Math.max(0,Math.min(x-3.5,(coarseW-1)*8));
        const sy=Math.max(0,Math.min(y-3.5,(coarseH-1)*8));
        const cx=sx>>3,cy=sy>>3;
        const fx=(sx-cx*8)/8,fy=(sy-cy*8)/8;
        const q=(cy*coarseW+cx)*3;
        const east=cx+1<coarseW?3:0,south=cy+1<coarseH?coarseW*3:0;
        const row=width*4;
        const center=luma(sr,sg,sb);
        const dir1=luma(source[p-4],source[p-3],source[p-2]);
        const dir2=luma(source[p+4],source[p+5],source[p+6]);
        const dir3=luma(source[p-row],source[p-row+1],source[p-row+2]);
        const dir4=luma(source[p+row],source[p+row+1],source[p+row+2]);
        const rise=Math.max(dir1,dir2,dir3,dir4)-center;
        const tonalEdge=Math.abs(dir1-dir2)+Math.abs(dir3-dir4);
        const cr=sampleCoarse(coarse,q,east,south,fx,fy);
        const cg=sampleCoarse(coarse,q+1,east,south,fx,fy);
        const cb=sampleCoarse(coarse,q+2,east,south,fx,fy);
        const diff=Math.abs(sr-cr)+Math.abs(sg-cg)+Math.abs(sb-cb);
        const rim=Math.min(1,border*.5);
        // The tile rim uses its own source sample. High contrast
        // details from houses/walls remain pinned to their source pixels.
        const matte=rim*clamp01((138-diff)/103)*clamp01((88-tonalEdge)/66)*.87;
        r=mix(sr,cr,matte);g=mix(sg,cg,matte);b=mix(sb,cb,matte);
        ink=clamp01((rise-22)/48)*23*rim;
        // Matte shaded olive for dim terrain, never for a strongly
        // chromatic roof or a highlight. Existing sunlight and plot
        // boundaries define the paint shapes; no artificial objects.
        brush=rim*.89*clamp01((157-center)/65)*clamp01((g-b+11)/16)
          *clamp01((g-r+26)/22)*clamp01((105-tonalEdge)/90);
        dry=clamp01((r-g+3)/10)*.72;
      }
    }
    const key=(((r>>3)<<10)|((g>>3)<<5)|(b>>3))*3;
    const shade=(lut[key]+lut[key+1]+lut[key+2])/3;
    pixels[p]=mix(lut[key],shade*.86+26+dry*46,brush)-ink*.84;
    pixels[p+1]=mix(lut[key+1],shade*1.04+33+dry*13,brush)-ink;
    pixels[p+2]=mix(lut[key+2],shade*.70+16+dry*8,brush)-ink*.68;
  }
  return pixels;
}

export function stylizeIsoraSceneryTile(image,paintDetails=true){
  try{
    const canvas=document.createElement('canvas');
    canvas.width=image.naturalWidth;
    canvas.height=image.naturalHeight;
    const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
    if(!ctx||!canvas.width||!canvas.height)return null;
    ctx.drawImage(image,0,0);
    const frame=ctx.getImageData(0,0,canvas.width,canvas.height);
    if(paintDetails)gradeIsoraSceneryPixels(frame.data,canvas.width,canvas.height);
    else gradeIsoraSceneryPixels(frame.data);
    ctx.putImageData(frame,0,0);
    return canvas;
  }catch{return null;}
}
