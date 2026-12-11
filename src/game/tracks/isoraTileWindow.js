// Lookup the same priority order as the full catalogue scan, but only
// inspect tiles that could intersect the view or its prefetch circle.
export function makeIsoraTileWindow(rows,size,offset,prefetch=2000){
  const grid=new Map();
  const catalog=rows.map((row,order)=>{
    const [ix,iy]=row,key=ix+':'+iy,x=ix*size+offset,y=iy*size+offset;
    const entry={row,order,x,y,right:x+size,bottom:y+size};
    const bucket=grid.get(key);
    if(bucket)bucket.push(entry);else grid.set(key,[entry]);
    return entry;
  });
  const prefetch2=prefetch*prefetch;
  return function select({x,y,halfW,halfH},limit,inspect){
    const left=x-halfW,right=x+halfW,top=y-halfH,bottom=y+halfH;
    const ix0=Math.floor((Math.min(left,x-prefetch)-offset)/size)-1;
    const ix1=Math.floor((Math.max(right,x+prefetch)-offset)/size);
    const iy0=Math.floor((Math.min(top,y-prefetch)-offset)/size)-1;
    const iy1=Math.floor((Math.max(bottom,y+prefetch)-offset)/size);
    const wanted=[];
    const visit=e=>{
      inspect?.();
      const visible=e.right>=left&&e.x<=right&&e.bottom>=top&&e.y<=bottom;
      const dist=(Math.max(e.x,Math.min(x,e.right))-x)**2+(Math.max(e.y,Math.min(y,e.bottom))-y)**2;
      if(visible||dist<prefetch2)wanted.push({row:e.row,order:e.order,visible,dist});
    };
    if((ix1-ix0+1)*(iy1-iy0+1)>=catalog.length){
      for(const entry of catalog)visit(entry);
    }else{
      for(let iy=iy0;iy<=iy1;iy++)for(let ix=ix0;ix<=ix1;ix++){
        const entries=grid.get(ix+':'+iy);
        if(entries)for(const e of entries)visit(e);
      }
    }
    return wanted.sort((a,b)=>Number(b.visible)-Number(a.visible)||a.dist-b.dist||a.order-b.order).slice(0,limit);
  };
}
