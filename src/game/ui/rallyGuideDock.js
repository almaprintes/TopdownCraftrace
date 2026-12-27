// A compact stage-only extension of the instrument HUD. The iPhone canvas
// remains a direct body child: use the header's geometry, not its clipping
// stack. Layout is refreshed only on resize, not in the racing update loop.
const WIDTH=66;
export const STAGE_ARROW_VISUAL_STYLE='width:48px;height:48px;flex-shrink:0;pointer-events:none';
export const stageDockStyle=fixed=>(fixed
  ?'position:fixed;top:clamp(54px,18vh,90px);left:0;right:0;margin:0 auto;z-index:25001;'
  :'position:absolute;top:clamp(54px,18%,90px);left:50%;transform:translateX(-50%);z-index:5;')+
  'width:66px;min-height:64px;box-sizing:border-box;display:none;pointer-events:none;flex-direction:column;align-items:center;justify-content:center;gap:0;padding:0 3px 2px;background:linear-gradient(180deg,rgba(3,10,17,.70),rgba(3,10,17,.48));border:1px solid rgba(146,199,217,.32);border-top:0;border-radius:0 0 8px 8px;box-shadow:0 2px 6px #0005;color:#e4faff';

export function mountStageGuideDistance(doc){
  const el=doc.createElement('span');
  el.setAttribute('data-rally-arrow-distance','');
  el.style.cssText='display:block;width:100%;height:13px;flex-shrink:0;pointer-events:none;color:#edfaff;font:850 12px/13px system-ui,sans-serif;font-variant-numeric:tabular-nums;letter-spacing:.015em;text-align:center;white-space:nowrap;text-shadow:0 1px 3px #02080c';
  el.textContent='—';
  return el;
}
export function updateStageGuideDistance(view,meters,diagnostic=false){
  if(!view?.distance)return;
  const valid=typeof meters==='number'&&Number.isFinite(meters)&&meters>=0;
  const label=valid?Math.round(meters)+' m':'—';
  if(view.distance.textContent!==label)view.distance.textContent=label;
  const display=diagnostic?'none':'block';
  if(view.distance.style.display!==display)view.distance.style.display=display;
  const color=valid?'#edfaff':'#9cb8c5';
  if(view.distanceTone!==color){view.distance.style.color=color;view.distanceTone=color;}
}

export function bindStageGuideDock(root,hud,fixed){
  const header=hud?.querySelector?.('.tdr-race-hud-top');
  if(!header?.getBoundingClientRect)return ()=>{};
  const win=root.ownerDocument?.defaultView??globalThis.window;
  const update=()=>{
    const r=header.getBoundingClientRect();
    if(!(r.width>0&&r.height>0))return; // preserve the last valid anchor while paused
    const base=fixed?{left:0,top:0}:hud.getBoundingClientRect?.();
    if(!base)return;
    const left=Math.round(r.left+r.width*.5-base.left-WIDTH*.5)+'px';
    const top=Math.round(r.bottom-base.top)+'px';
    if(root.style.left!==left)root.style.left=left;
    if(root.style.top!==top)root.style.top=top;
    root.style.right='auto';root.style.margin='0';root.style.transform='none';
  };
  update();
  let observer=null;
  try{
    if(win?.ResizeObserver){
      observer=new win.ResizeObserver(update);
      observer.observe(header);observer.observe(hud);
    }
  }catch{observer?.disconnect?.();observer=null;}
  win?.addEventListener?.('resize',update);
  win?.addEventListener?.('orientationchange',update);
  win?.visualViewport?.addEventListener?.('resize',update);
  win?.visualViewport?.addEventListener?.('scroll',update);
  return ()=>{
    observer?.disconnect?.();
    win?.removeEventListener?.('resize',update);
    win?.removeEventListener?.('orientationchange',update);
    win?.visualViewport?.removeEventListener?.('resize',update);
    win?.visualViewport?.removeEventListener?.('scroll',update);
  };
}

