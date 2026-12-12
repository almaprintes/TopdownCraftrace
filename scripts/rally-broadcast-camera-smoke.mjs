import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createRallyBroadcastCamera} from '../src/game/rally/rallyBroadcastCamera.js';

const human=Object.freeze({x:100,y:160});
const cam={
 _follow:human,lerp:{x:.12,y:.17},roundPixels:true,followOffset:{x:4,y:5},
 deadzone:{width:12,height:15},scrollX:50,scrollY:90,zoom:.73,
 setDeadzone(width,height){this.deadzone=width?{width,height}:null;},
 startFollow(target,round,x,y,ox,oy){this._follow=target;this.roundPixels=round;this.lerp={x,y};this.followOffset={x:ox,y:oy};},
 stopFollow(){this._follow=null;},
 centerOn(x,y){this.center=[x,y];},
 setScroll(x,y){this.scrollX=x;this.scrollY=y;},
};
const scene={car:human,carBody:human,cameras:{main:cam},events:new EventEmitter()};
const helper=createRallyBroadcastCamera(scene);
assert(!helper.follow(NaN,100,0));
assert(helper.follow(60000,45000,0));
assert.equal(cam._follow,scene._rallyBroadcastFocus);
assert.deepEqual(cam.center,[60042,45000]);
assert.notEqual(cam._follow,human);
assert.equal(cam.zoom,.73);
assert.deepEqual(scene.carBody,{x:100,y:160});
helper.follow(20000,90000,Math.PI*.5);
assert.deepEqual(cam.center,[20000,90042]);
helper.restore();
assert.equal(scene._rallyBroadcastFocus,null);
assert.equal(cam._follow,human);
assert.equal(cam.roundPixels,true);
assert.deepEqual(cam.lerp,{x:.12,y:.17});
assert.deepEqual(cam.followOffset,{x:4,y:5});
assert.deepEqual(cam.deadzone,{width:12,height:15});
helper.restore();
assert.equal(cam._follow,human);
helper.follow(50000,50001);
scene.events.emit('shutdown');
assert.equal(cam._follow,human);
assert.equal(scene._rallyBroadcastFocus,null);
console.log('PASS rally broadcast camera jumps across track without moving human, restores chase camera and cleans up on shutdown.');
