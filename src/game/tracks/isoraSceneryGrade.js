// Orthographic cel-paint renderer. Tone and ink come from the source at the
// same coordinates. No resize, offset, synthesis, or change to the tile grid.
const clamp=(v)=>Math.max(0,Math.min(1,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const luma=(r,g,b)=>(r*54+g*183+b*19)/256;
const ease=(t)=>{t=clamp(t);return t*t*(3-2*t);};
const rampColors=[
  // Basalt/shadow, ochre terraces, muted green, terracotta, painted blue.
  [[39,46,54],[70,76,80],[108,111,113],[151,150,144],[203,196,180],[247,235,209]],
  [[65,54,46],[110,90,64],[151,125,83],[190,155,100],[224,188,128],[247,219,161]],
  [[32,56,43],[65,91,57],[96,126,69],[137,157,83],[177,185,108],[221,223,150]],
  [[67,42,46],[110,56,48],[156,74,55],[198,105,67],[222,144,90],[246,187,133]],
  [[36,49,66],[47,73,91],[66,108,124],[94,141,151],[143,180,180],[205,218,211]],
];
// Fixed, global material and shadow colors, never per-tile auto-exposure.
const palette=new Uint8ClampedArray(32768*3);
for(let index=0;index<32768;index++){
  const r=((index>>10)&31)*8+4,g=((index>>5)&31)*8+4,b=(index&31)*8+4;
  const lum=luma(r,g,b);
  const mid=clamp((lum-23)/205)*5;
  const n=Math.min(4,mid|0);
  const frac=mid-n;
  const shade=.18*frac+.82*ease((frac-.32)/.37);
  const sun=ease((lum-36)/34)*(1-.88*ease((lum-168)/48));
  const neutral=(1-ease((Math.max(r,g,b)-Math.min(r,g,b))/19))*ease((lum-155)/38);
  const stone=ease((g-b+7)/15)*ease((r-b+8)/16)*sun;
  const alive=ease((g-r+8)/16)*ease((g-b+1)/14)*sun;
  const terra=ease(((r-g)-7)/25)*ease(((r-b)-9)/26);
  const blue=ease((g-r-5)/19)*ease((b-r-2)/23);
  for(let c=0;c<3;c++){
    const at=i=>lerp(rampColors[i][n][c],rampColors[i][n+1][c],shade);
    const color=lerp(lerp(lerp(lerp(at(0),at(1),stone),at(2),alive),at(3),terra),at(4),blue);
    palette[index*3+c]=lerp(color,lerp(rampColors[0][n][0],rampColors[0][n+1][0],shade),neutral);
  }
}

// A fixed-radius blur for both paint scales. Only color is sampled: all
// strokes and edge shading stay locked to the original pixel grid.
function box(source,width,height,radius){
  const count=width*height, pitch=width+1;
  const ints=new Uint32Array(pitch*(height+1)*3);
  for(let y=0;y<height;y++){
    let r=0,g=0,b=0;
    for(let x=0;x<width;x++){
      const p=(y*width+x)*4, top=(y*pitch+x+1)*3, dest=top+pitch*3;
      r+=source[p];g+=source[p+1];b+=source[p+2];
      ints[dest]=ints[top]+r;ints[dest+1]=ints[top+1]+g;ints[dest+2]=ints[top+2]+b;
    }
  }
  const blurred=new Uint8Array(count*3);
  for(let y=0;y<height;y++){
    const top=Math.max(0,y-radius),bottom=Math.min(height,y+radius+1);
    for(let x=0;x<width;x++){
      const left=Math.max(0,x-radius),right=Math.min(width,x+radius+1);
      const n=(bottom-top)*(right-left);
      const a=(bottom*pitch+right)*3,b=(top*pitch+right)*3;
      const c=(bottom*pitch+left)*3,d=(top*pitch+left)*3;
      const p=(y*width+x)*3;
      for(let k=0;k<3;k++)blurred[p+k]=(ints[a+k]-ints[b+k]-ints[c+k]+ints[d+k]+n/2)/n;
    }
  }
  return blurred;
}

export function gradeIsoraSceneryPixels(pixels,width=0,height=0){
  const count=pixels.length>>>2;
  const spatial=Number.isInteger(width)&&Number.isInteger(height)&&width>2&&height>2&&width*height===count;
  const fine=spatial?box(pixels,width,height,1):null;
  const broad=spatial?box(pixels,width,height,9):null;
  for(let i=0,p=0,q=0;i<count;i++,p+=4,q+=3){
    let r=pixels[p],g=pixels[p+1],b=pixels[p+2],line=0,light=0;
    if(spatial){
      const fr=fine[q],fg=fine[q+1],fb=fine[q+2];
      const br=broad[q],bg=broad[q+1],bb=broad[q+2];
      // Broad paint fills suppress rough aerial texture, but strong source
      // boundaries (walls, roofs, shadows) retain the original silhouettes.
      const edge=Math.max(Math.abs(r-br),Math.abs(g-bg),Math.abs(b-bb));
      const gradient=fr*.212+fg*.715+fb*.073-(br*.212+bg*.715+bb*.073);
      const hold=ease((edge-13)/29);
      const x=i%width,y=(i-x)/width;
      const rim=Math.min(x,y,width-1-x,height-1-y);
      // Symmetric at the join: the outer pixel uses the same fixed grading
      // on either side rather than mismatched truncated neighborhoods.
      const wash=ease(rim/3);
      const keep=1-wash*(1-.98*hold);
      const value=lerp(luma(br,bg,bb),lerp(luma(fr,fg,fb),luma(r,g,b),.80+.20*(1-wash)),keep);
      const original=luma(r,g,b);
      // Do not leak brick / grass / wall hues across material boundaries.
      // Only their existing brightness enters the broad fill.
      const sat=1-.30*wash*(1-hold);
      r=Math.max(0,Math.min(255,value+(r-original)*sat));
      g=Math.max(0,Math.min(255,value+(g-original)*sat));
      b=Math.max(0,Math.min(255,value+(b-original)*sat));
      // Colored ink only on existing contrast, not on all photographic
      // grain. Lit edges give the flat fills a hand-painted depth cue.
      line=ease((-gradient-7)/29)*.65*wash;
      light=ease((gradient-13)/30)*.25*wash;
    }
    const key=(((r>>3)<<10)|((g>>3)<<5)|(b>>3))*3;
    pixels[p]=lerp(lerp(palette[key],30,line),255,light);
    pixels[p+1]=lerp(lerp(palette[key+1],35,line),244,light);
    pixels[p+2]=lerp(lerp(palette[key+2],43,line),215,light);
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
