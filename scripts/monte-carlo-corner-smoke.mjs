import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {buildTrackRibbon} from '../src/game/tracks/TrackBuilder.js';
import {legacyStripeSegments} from '../src/game/tracks/legacyCircuitPresentation.js';
const v=await createServer({appType:'custom',server:{middlewareMode:true,ws:false},optimizeDeps:{noDiscovery:true,include:[]}});
try{
 const {createTrack}=await v.ssrLoadModule('/src/game/tracks/trackRegistry.js');
 const t=createTrack('f1-monte-carlo'),g=buildTrackRibbon(t);
 assert.ok(Math.abs(t.trackWidth-152*1.12)<1e-6);
 assert.ok(Math.hypot(t.centerline.at(-1).x-t.centerline[0].x,t.centerline.at(-1).y-t.centerline[0].y)>20);
 const visible=legacyStripeSegments(g).flatMap(({a,b,curb,innerA,innerB})=>curb?[a,b,innerA,innerB]:[a,b]);
 const corner=visible.filter(q=>q.x<1100&&q.y>2800);
 assert.ok(corner.length>150);
 const intrusion=(points,ribbon)=>Math.min(...points.map(q=>Math.min(...ribbon.center.map(p=>Math.hypot(p.x-q.x,p.y-q.y)))));
 assert.ok(intrusion(corner,g)>63,'no transverse kerb reaches the driving line at the southwest corner');
 const originalVertex={x:650,y:3150,width:t.trackWidth};
 const oldAnchors=[originalVertex,...t.centerline.slice(1,24),originalVertex];
 const old=buildTrackRibbon({...t,centerline:oldAnchors});
 const oldCorner=legacyStripeSegments(old).flatMap(({a,b,innerA,innerB,curb})=>curb?[a,b,innerA,innerB]:[a,b]).filter(q=>q.x<1100&&q.y>2800);
 assert.ok(intrusion(oldCorner,old)<35,'the regression fixture reproduces the old crossing kerbs');
 assert.ok(t.finishLine&&t.checkpoints.length===2);
 console.log('PASS Monte Carlo: old seam defect reproduced; rounded apex has no piano across the driving line.');
}finally{await v.close();}
