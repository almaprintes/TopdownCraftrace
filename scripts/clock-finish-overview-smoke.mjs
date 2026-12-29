import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {clockFinishOverviewData,mountClockFinishOverview} from '../src/game/localDuel/clockFinishOverview.js';
const report={trackName:'SPEED RING',carName:'HÉLIX Spark',bestMs:28693,durationSec:90,maxKmh:84,
  laps:[{n:1,lapMs:30706},{n:2,lapMs:28693},{n:3,lapMs:29119}]};
assert.deepEqual(clockFinishOverviewData(report),{
  count:3,recent:[{number:1,time:'0:30.706',best:false},{number:2,time:'0:28.693',best:true},{number:3,time:'0:29.119',best:false}],remaining:0,duration:'1:30',speed:84});
assert.equal(clockFinishOverviewData({}).count,0);
const many={...report,laps:Array.from({length:18},(_,i)=>({n:i+1,lapMs:30000+i}))};
const data=clockFinishOverviewData(many);
assert.equal(data.remaining,15);
assert.deepEqual(data.recent.map(x=>x.number),[16,17,18]);
assert.equal(clockFinishOverviewData({bestMs:28693,laps:[{n:1,lapMs:28693,valid:false}]}).recent[0].best,false);
function node(tag='div'){
  const n={tag,children:[],dataset:{},className:'',attributes:{},textContent:'',parent:null,
    append(...items){items.forEach(x=>{if(x.parent)x.parent.children=x.parent.children.filter(y=>y!==x);x.parent=n;n.children.push(x)})},
    insertBefore(x,before){const i=n.children.indexOf(before);n.children.splice(i<0?n.children.length:i,0,x);x.parent=n},
    setAttribute(k,v){n.attributes[k]=v},querySelector(c){for(const x of n.children){if(x.className===c.slice(1))return x;const nested=x.querySelector(c);if(nested)return nested}return null}};
  return n;
}
const root=node(),modal=node(),tabs=node(),scroll=node(),offer=node();
root.ownerDocument={createElement:node};tabs.className='tdr-report-tabs';scroll.className='scroll';offer.className='tdr-session-pb-celebration';offer.publish=()=>42;
root.append(modal);modal.append(tabs,scroll);scroll.append(offer);
const overview=mountClockFinishOverview(root,modal,report);
assert.equal(modal.children[0],overview);
assert.equal(overview.dataset.record,'1');
assert.equal(overview.children[2],offer,'Move actual offer, not duplicated markup');
assert.equal(offer.publish(),42,'Original handlers stay on the same element');
assert.equal(scroll.children.length,0);
assert.equal(overview.children[0].children.length,4);
const noOfferRoot=node(),noOfferModal=node();noOfferRoot.ownerDocument={createElement:node};noOfferRoot.append(noOfferModal);
assert.equal(mountClockFinishOverview(noOfferRoot,noOfferModal,{},true).dataset.record,undefined);
const ui=readFileSync('src/game/localDuel/arcadeFinish.js','utf8');
assert.match(ui,/if\(!clockFinish\)[\s\S]*?return;[\s\S]*?mountClockFinishOverview\(root,modal,report,en\)/);
assert.match(ui,/display\(false\)/);assert.match(ui,/onRetry\(\)/);
const css=readFileSync('src/game/localDuel/arcadeFinish.css','utf8');
assert.match(css,/\.is-arcade-expanded \.tdr-clock-overview\{display:none!important\}/);
assert.match(css,/\[data-pb-actions\]\[hidden\]\{display:none!important\}/);
assert.match(css,/\[data-pb-time\]\{display:none\}/);
console.log('PASS clock finish: short summary, exact lap times, optional original record offer, long/empty sessions, advanced report and retry preserved.');
