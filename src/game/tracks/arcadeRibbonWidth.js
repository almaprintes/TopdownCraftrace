/** Audited open-stage arcade shoulders. Authored centre and width remain canonical. */
export const ARCADE_RIBBON_VERSION=1;
export const ARCADE_RIBBON_GAIN=.25;

// Exact reproducibility guard across build/sample-setting changes; not a security hash.
export function arcadeRibbonKey(center){
  let h=2166136261;
  const bytes=new DataView(new ArrayBuffer(8));
  for(const p of center)for(const v of [p.x,p.y,p.width]){
    bytes.setFloat64(0,v);
    for(let i=0;i<8;i++) h=Math.imul(h^bytes.getUint8(i),16777619);
  }
  return (h>>>0).toString(16).padStart(8,'0')+':'+center.length;
}

// Width profiles use stable coordinates instead of full binary doubles as a
// fallback on WebKit, where Math.hypot can round a sample a few ULPs differently.
// Include the sample count and use two staggered quantizers to handle ties.
export function arcadePortableKeys(center){
  return [0.19,0.61].map(shift=>{
    let h=2166136261;
    const add=p=>{
      for(const v of [p.x,p.y,p.width]) h=Math.imul(h^Math.floor(v*4+shift),16777619);
    };
    for(let i=0;i<center.length;i++)add(center[i]);
    return (h>>>0).toString(16).padStart(8,'0')+':'+center.length;
  });
}

export function arcadeSideFractions(profile,center){
  if(profile?.version!==ARCADE_RIBBON_VERSION)return null;
  if(profile.ribbonKey!==arcadeRibbonKey(center)){
    if(!Array.isArray(profile.portableKeys)||profile.portableKeys.length!==2||
       !arcadePortableKeys(center).some((key,i)=>key===profile.portableKeys[i]))return null;
  }
  const parse=runs=>{
    if(!Array.isArray(runs))return null;
    const out=new Float64Array(center.length).fill(1);
    let next=0;
    for(const run of runs){
      if(!Array.isArray(run)||run.length!==3)return null;
      const [from,to,amount]=run;
      if(!Number.isInteger(from)||!Number.isInteger(to)||from<next||to<from||to>=center.length||!Number.isInteger(amount)||amount<0||amount>=100)return null;
      out.fill(amount/100,from,to+1);
      next=to+1;
    }
    return out;
  };
  const left=parse(profile.left),right=parse(profile.right);
  return left&&right?{left,right}:null;
}
