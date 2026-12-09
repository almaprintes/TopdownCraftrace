const SETTINGS_KEY='tdr2:settings';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));

const STEERING_DEFAULTS={
  // 17% from the steering-side edge leaves ~6% more room for the
  // thumb to travel toward the bezel without leaving the touchscreen.
  // Shared by live racing and the controls calibration screen.
  stick:{steer:{x:.17,y:.77,scale:1}},
  wheel:{steer:{x:.20,y:.73,scale:1}},
  // Full half-screen steering surface is intentionally invisible/non-movable.
  invisible:{},
  // Right-handed RC: steering under left thumb; throttle/brake under right.
  // leftHanded mirrors both positions without changing the axis functions.
  rc_twin:{steer:{x:.22,y:.72,scale:1},gas:{x:.73,y:.70,scale:1}},
  buttons:{left:{x:.085,y:.78,scale:1},right:{x:.19,y:.78,scale:1}}
};

function viewportSize(){
  const w=Math.max(320,Number(globalThis.innerWidth)||844);
  const h=Math.max(240,Number(globalThis.innerHeight)||390);
  return {w,h};
}

function factoryPedalLayout(){
  const {w,h}=viewportSize();
  const handW=clamp(w*.08,78,102);
  const pedalW=clamp(w*.092,88,122);
  const pedalH=clamp(h*.24,132,172);
  const edge=Math.max(4,w*.0055);
  const bottom=Math.max(8,h*.015);
  const y=1-(bottom+pedalH*.5)/h;
  const handbrake={x:1-(edge+handW*.5)/w,y,scale:1};
  const gasRight=edge+handW+5;
  const gas={x:1-(gasRight+pedalW*.5)/w,y,scale:1};
  const brakeRight=gasRight+pedalW+6;
  const brake={x:1-(brakeRight+pedalW*.5)/w,y,scale:1};
  return {gas,brake,handbrake};
}

function mirror(layout){
  const out={};
  for(const [k,v] of Object.entries(layout||{}))out[k]={...v,x:1-Number(v.x||0)};
  if(layout?.left&&layout?.right){
    out.left={...layout.left,x:1-Number(layout.right.x||0)};
    out.right={...layout.right,x:1-Number(layout.left.x||0)};
  }
  return out;
}

export function controlLayoutKey(controls={}){
  const mode=['stick','buttons','wheel','rc_twin','invisible'].includes(controls.steeringMode)?controls.steeringMode:'stick';
  return `${mode}:${controls.leftHanded===true?'left':'right'}`;
}

export function defaultControlLayout(controls={}){
  const mode=['stick','buttons','wheel','rc_twin','invisible'].includes(controls.steeringMode)?controls.steeringMode:'stick';
  const base=mode==='rc_twin'
    ? {...factoryPedalLayout(),...structuredClone(STEERING_DEFAULTS.rc_twin)}
    : {...structuredClone(STEERING_DEFAULTS[mode]||STEERING_DEFAULTS.stick),...factoryPedalLayout()};
  return controls.leftHanded===true?mirror(base):base;
}

// DEV 1.3.19: If an earlier RC calibration saved the ORIGINAL factory
// left/right coordinates, show the corrected handed layout automatically.
// Deliberately preserve any genuinely moved/customized axis positions.
export function migrateLegacyRcDefaultLayout(saved,controls={}){
  if(!saved||controls.steeringMode!=='rc_twin')return saved;
  const left=controls.leftHanded===true;
  const oldSteer=left ? 0.27 : 0.73,oldGas=left ? 0.82 : 0.18;
  const matches=(p,x,y)=>p&&
    Math.abs(Number(p.x)-x)<.0001&&Math.abs(Number(p.y)-y)<.0001;
  if(!matches(saved.steer,oldSteer,.72)||!matches(saved.gas,oldGas,.70))return saved;
  const newSteer=left ? 0.78 : 0.22,newGas=left ? 0.27 : 0.73;
  return {
    ...saved,
    steer:{...saved.steer,x:newSteer},
    gas:{...saved.gas,x:newGas}
  };
}

export function readControlLayout(controlsOverride=null){
  let settings={};
  try{settings=JSON.parse(localStorage.getItem(SETTINGS_KEY)||'{}')||{};}catch{}
  const controls={...(settings.controls||{}),...(controlsOverride||{})};
  const key=controlLayoutKey(controls);
  const saved=migrateLegacyRcDefaultLayout((settings.controls?.layouts||{})[key],controls);
  return {key,controls,layout:{...defaultControlLayout(controls),...(saved||{})}};
}

export function saveControlLayout(layout,controlsOverride=null){
  let settings={};
  try{settings=JSON.parse(localStorage.getItem(SETTINGS_KEY)||'{}')||{};}catch{}
  settings.controls={...(settings.controls||{}),...(controlsOverride||{})};
  const key=controlLayoutKey(settings.controls);
  settings.controls.layouts={...(settings.controls.layouts||{}),[key]:layout};
  localStorage.setItem(SETTINGS_KEY,JSON.stringify(settings));
  return key;
}

export function resetControlLayout(controlsOverride=null){
  let settings={};
  try{settings=JSON.parse(localStorage.getItem(SETTINGS_KEY)||'{}')||{};}catch{}
  settings.controls={...(settings.controls||{}),...(controlsOverride||{})};
  const key=controlLayoutKey(settings.controls);
  if(settings.controls.layouts){delete settings.controls.layouts[key];}
  localStorage.setItem(SETTINGS_KEY,JSON.stringify(settings));
  return defaultControlLayout(settings.controls);
}

export function sanitizeLayoutPoint(point={}){
  return {
    x:clamp(Number(point.x)||.5,.04,.96),
    y:clamp(Number(point.y)||.75,.12,.94),
    scale:clamp(Number(point.scale)||1,.65,1.55)
  };
}

export const stickControlBaseWidth=(w=viewportSize().w)=>clamp(w*.21,190,236);

function placeDom(el,point,sizeScale=true,baseWidth=null){
  if(!el||!point)return;
  const p=sanitizeLayoutPoint(point);
  el.style.setProperty('left',`${p.x*100}vw`,'important');
  el.style.setProperty('top',`${p.y*100}vh`,'important');
  el.style.setProperty('right','auto','important');
  el.style.setProperty('bottom','auto','important');
  el.style.setProperty('transform','translate(-50%,-50%)','important');
  el.dataset.tdrLayoutScale=String(p.scale);
  if(sizeScale){
    const base=baseWidth??(Number(el.dataset.tdrLayoutBaseWidth)||el.getBoundingClientRect().width||100);
    el.dataset.tdrLayoutBaseWidth=String(base);
    el.style.setProperty('width',`${base*p.scale}px`,'important');
  }
}

// The handbrake is an empty DOM element with a background image. Never
// derive its factory size from a transient DOMRect (e.g. Safari orientation
// settling or a previously applied layout). Keep the actual touch target
// and painted lever within the same explicitly sized box.
export function handbrakeControlGeometry(point,viewport=viewportSize()){
  const p=sanitizeLayoutPoint(point);
  const {w,h}=viewport;
  const ratio=859/1024;
  const base=clamp(w*.08,78,102);
  const width=Math.min(base*p.scale, h*.46*ratio);
  const height=width/ratio;
  const x=clamp(p.x*w,width/2+4,w-width/2-4);
  const y=clamp(p.y*h,height/2+4,h-height/2-4);
  return {width,height,x,y,scale:p.scale};
}

function placeHandbrake(el,point){
  if(!el||!point)return;
  const g=handbrakeControlGeometry(point);
  const properties={
    position:'fixed',left:g.x+'px',top:g.y+'px',right:'auto',bottom:'auto',
    transform:'translate(-50%,-50%)','box-sizing':'border-box',
    width:g.width+'px',height:g.height+'px',
    'min-width':'0','min-height':'0','max-width':g.width+'px','max-height':g.height+'px',
    'background-size':'var(--tdr-lever-art-size,100%) var(--tdr-lever-art-size,100%)'
  };
  for(const [key,value] of Object.entries(properties))el.style.setProperty(key,value,'important');
  el.dataset.tdrLayoutScale=String(g.scale);
  delete el.dataset.tdrLayoutBaseWidth;
}


function hardenIosRaceControls(root){
  if(!root)return;
  const nodes=[
    root,
    ...root.querySelectorAll('*'),
    document.getElementById('tdr-handbrake'),
    document.getElementById('tdr-steering-wheel')
  ].filter(Boolean);
  for(const el of nodes){
    el.style.setProperty('user-select','none','important');
    el.style.setProperty('-webkit-user-select','none','important');
    el.style.setProperty('-webkit-touch-callout','none','important');
    el.style.setProperty('-webkit-tap-highlight-color','transparent','important');
    el.style.setProperty('-webkit-user-drag','none','important');
    el.style.setProperty('touch-action','none','important');
    try{el.draggable=false;}catch{}
  }

  for(const pedal of root.querySelectorAll('.tdr-pedal')){
    pedal.style.setProperty('pointer-events','auto','important');
    for(const child of pedal.querySelectorAll('*')){
      child.style.setProperty('pointer-events','none','important');
      child.style.setProperty('-webkit-user-drag','none','important');
      try{child.draggable=false;}catch{}
    }
  }

  if(root.dataset.tdrIosTouchGuard==='1')return;
  root.dataset.tdrIosTouchGuard='1';
  const block=e=>{e.preventDefault();};
  const guarded=['dblclick','contextmenu','selectstart','dragstart','gesturestart','gesturechange','gestureend'];
  guarded.forEach(type=>root.addEventListener(type,block,{capture:true,passive:false}));

  // Do not cancel touchstart/touchmove here. On iOS that can suppress the
  // Pointer Events used by the pedals, making throttle/brake intermittent.
  // CSS touch-action/callout/user-select plus non-interactive pedal children
  // are enough to stop native selection without stealing the racing input.
}

export function applyDomControlLayout(){
  const {controls,layout}=readControlLayout();
  const root=document.getElementById('tdr-race-controls');
  placeHandbrake(document.getElementById('tdr-handbrake'),layout.handbrake);
  if(!root)return;
  hardenIosRaceControls(root);
  // Sync vs async track loaders can first measure the pad while hidden.
  // Use the responsive factory size instead of locking a 100 px fallback.
  placeDom(root.querySelector('[data-stick]'),layout.steer,true,stickControlBaseWidth());
  placeDom(root.querySelector('[data-pedal="gas"]'),layout.gas);
  placeDom(root.querySelector('[data-pedal="brake"]'),layout.brake);
  if(controls.steeringMode==='wheel')placeDom(document.getElementById('tdr-steering-wheel'),layout.steer);
}
