import test from 'node:test';
import assert from 'node:assert/strict';
import { bindTrailPointer,bindPageLifecycle } from '../src/lib/controls.js';

class Canvas extends EventTarget {
  clientWidth=1000; captured=new Set();classList={add(){},remove(){}};
  setPointerCapture(id){this.captured.add(id);}hasPointerCapture(id){return this.captured.has(id);}releasePointerCapture(id){this.captured.delete(id);}
}
function send(target,type,values={}){const e=new Event(type);for(const [key,value] of Object.entries(values))Object.defineProperty(e,key,{value});target.dispatchEvent(e);}
test('a deliberate 100-pixel drag advances only a small portion of the trail',()=>{
  const canvas=new Canvas(),deltas=[];bindTrailPointer(canvas,{onDelta:d=>deltas.push(d),onTap(){}});
  send(canvas,'pointerdown',{pointerId:1,button:0,isPrimary:true,clientX:200,clientY:100});
  send(canvas,'pointermove',{pointerId:1,clientX:100,clientY:100});
  assert.equal(deltas.length,1);assert(deltas[0]>0&&deltas[0]<.05);
});
test('a second finger cannot move, cancel, or end the primary drag',()=>{
  const canvas=new Canvas(),deltas=[],taps=[];bindTrailPointer(canvas,{onDelta:d=>deltas.push(d),onTap:(x,y)=>taps.push([x,y])});
  send(canvas,'pointerdown',{pointerId:1,button:0,isPrimary:true,clientX:100,clientY:100});
  send(canvas,'pointermove',{pointerId:2,clientX:700,clientY:100});
  send(canvas,'pointerup',{pointerId:2,clientX:700,clientY:100});
  send(canvas,'pointercancel',{pointerId:2});
  assert.deepEqual(deltas,[]);assert.deepEqual(taps,[]);
  send(canvas,'pointermove',{pointerId:1,clientX:80,clientY:100});assert.equal(deltas.length,1);assert(deltas[0]>0);
  send(canvas,'pointerup',{pointerId:1,clientX:80,clientY:100});
  send(canvas,'pointermove',{pointerId:1,clientX:20,clientY:100});assert.equal(deltas.length,1);
});
test('only a click on the active pointer opens a landmark',()=>{
  const canvas=new Canvas(),taps=[];bindTrailPointer(canvas,{onDelta(){},onTap:(x,y)=>taps.push([x,y])});
  send(canvas,'pointerdown',{pointerId:1,button:0,isPrimary:true,clientX:10,clientY:20});
  send(canvas,'pointerup',{pointerId:2,clientX:500,clientY:500});assert.deepEqual(taps,[]);
  send(canvas,'pointerup',{pointerId:1,clientX:10,clientY:20});assert.deepEqual(taps,[[10,20]]);
});
test('back-forward cache preserves the world and refreshes its viewport on return',()=>{
  const target=new EventTarget();let disposed=0,resized=0;bindPageLifecycle(target,{dispose(){disposed++;},resize(){resized++;}});
  send(target,'pagehide',{persisted:true});assert.equal(disposed,0);
  send(target,'pageshow',{persisted:true});assert.equal(resized,1);
  send(target,'pagehide',{persisted:false});assert.equal(disposed,1);
});
test('page restoration resynchronizes controls on cached and ordinary returns',()=>{
  const target=new EventTarget();let restored=0;
  bindPageLifecycle(target,{dispose(){},resize(){},restore(){restored++;}});
  send(target,'pageshow',{persisted:false});send(target,'pageshow',{persisted:true});assert.equal(restored,2);
});
