import test from 'node:test';
import assert from 'node:assert/strict';
import { createHiker, createTrailWalker, sampleHikerPose, trailLength } from '../src/scene/hiker.js';
import * as THREE from '../src/scene/vendor/three.module.js';
import { heightAt } from '../src/lib/core.js';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
test('input starts the walk without instantly snapping the limbs',()=>{
  const walker=createTrailWalker();walker.seek(.2);const before=walker.pose();
  walker.seek(.205,{walk:true});assert.deepEqual(walker.pose(),before);
  const first=walker.advance(1/60),second=walker.advance(1/60);
  assert.ok(distance(first.position,second.position)>distance(before.position,first.position)*1.2,'movement should accelerate from rest');
  assert.ok(Math.max(...first.feet.map((f,i)=>distance(f.position,before.feet[i].position)))<.035);
});
test('a foot lifts and lands gently rather than changing vertical speed abruptly',()=>{
  const lift=sampleHikerPose(.68*(4+.6201)).feet[0].clearance;
  const landing=sampleHikerPose(.68*(4+.9999)).feet[0].clearance;
  assert.ok(lift>0&&lift<.000002);assert.ok(landing>0&&landing<.000002);
});
test('stopping and reversing input preserve continuous feet and heading',()=>{
  const walker=createTrailWalker();walker.seek(.2);walker.seek(.202,{walk:true});
  let prior=walker.pose(),maxJump=0;
  for(let i=0;i<120;i++){
    const next=walker.advance(1/60);next.feet.forEach((f,j)=>maxJump=Math.max(maxJump,distance(f.position,prior.feet[j].position)));prior=next;
  }
  assert.ok(maxJump<.035,'feet should settle without a sudden reposition');
  const before=walker.pose();walker.seek(.198,{walk:true});const next=walker.advance(1/60);
  const turn=Math.abs(Math.atan2(Math.sin(next.heading-before.heading),Math.cos(next.heading-before.heading)));
  assert.ok(turn<.12,'reversing should turn smoothly');
});
test('reversing midway through a step does not switch foot contacts abruptly',()=>{
  const walker=createTrailWalker();walker.seek(.2);walker.seek(.205,{walk:true});
  for(let i=0;i<6;i++)walker.advance(1/60);
  walker.seek(.199,{walk:true});let prior=walker.pose();
  for(let i=0;i<30;i++){
    const next=walker.advance(1/60),travel=distance(next.position,prior.position);
    for(let j=0;j<2;j++)assert.ok(distance(next.feet[j].position,prior.feet[j].position)-travel<.06,'foot contact snapped during an active turn');
    prior=next;
  }
});
test('a planted boot stays fixed while the body advances uphill',()=>{
  const a=sampleHikerPose(2.04+.15),b=sampleHikerPose(2.04+.20);
  assert.ok(distance(a.feet[0].position,b.feet[0].position)<1e-8);
  assert.ok(distance(a.position,b.position)>.035);
  assert.ok(b.position.y>a.position.y);
});
test('feet alternate lift and every knee keeps its two leg lengths',()=>{
  let lifts=[0,0];
  for(let d=.05;d<trailLength;d+=.047){
    const pose=sampleHikerPose(d);
    pose.legs.forEach((leg,i)=>{
      assert.ok(Math.abs(distance(leg.hip,leg.knee)-.35)<1e-6);
      assert.ok(Math.abs(distance(leg.knee,leg.ankle)-.35)<1e-6);
      assert.ok(pose.feet[i].clearance>=0);
      if(pose.feet[i].clearance>.05)lifts[i]++;
    });
    assert.ok(pose.feet.some(f=>f.clearance===0),'one boot always supports the body');
  }
  assert.ok(lifts.every(n=>n>50));
});
test('arms swing opposite the legs and keep an elbow bend',()=>{
  const poses=[sampleHikerPose(3.1),sampleHikerPose(3.1+.34)];
  for(const p of poses){
    assert.ok(p.arms[0].swing*p.arms[1].swing<=0);
    for(const arm of p.arms)assert.ok(arm.bend>.35&&arm.bend<1.4);
  }
  assert.ok(Math.abs(poses[0].arms[0].swing-poses[1].arms[0].swing)>.3);
});
test('the hiker waits for drag or scroll input and stops at the requested position',()=>{
  const walker=createTrailWalker(),initial=walker.pose();
  for(let i=0;i<600;i++)walker.advance(1/60);
  assert.deepEqual(walker.pose(),initial);
  walker.seek(.23,{walk:true});const moving=walker.advance(1/60);
  assert.ok(moving.progress>0&&moving.progress<.23);
  for(let i=0;i<90;i++)walker.advance(1/60);
  assert.ok(Math.abs(walker.pose().progress-.23)<1e-8);
  const stopped=walker.pose();
  assert.ok(stopped.feet.every(f=>f.clearance===0));
  for(let i=0;i<600;i++)walker.advance(1/60);
  assert.deepEqual(walker.pose(),stopped);
});
test('chapter selection and paused navigation place a resting hiker without walking',()=>{
  const walker=createTrailWalker();walker.seek(.48);
  assert.ok(Math.abs(walker.pose().progress-.48)<1e-8);
  assert.ok(walker.pose().feet.every(f=>f.clearance===0));
  walker.seek(.73,{walk:true});walker.advance(.01,true);
  assert.ok(Math.abs(walker.pose().progress-.73)<1e-8);
  assert.ok(walker.pose().feet.every(f=>f.clearance===0));
  const stopped=walker.pose();walker.advance(5,true);assert.deepEqual(walker.pose(),stopped);
});
test('a smaller hiker keeps both soles on the trail',()=>{
  const parent=new THREE.Group(),hiker=createHiker(parent),point=new THREE.Vector3();
  const normal=sampleHikerPose(5),small=sampleHikerPose(5,{size:.85});
  assert.ok(small.pelvis<normal.pelvis*.95);
  hiker.update(small);parent.updateMatrixWorld(true);
  hiker.group.traverse(mesh=>{if(mesh.name!=='Boot sole')return;const vertices=mesh.geometry.attributes.position;
    for(let i=0;i<vertices.count;i++){point.fromBufferAttribute(vertices,i).applyMatrix4(mesh.matrixWorld);assert.ok(point.y>=heightAt(point.x,point.z)+.084);}
  });hiker.dispose();
});
test('boot soles clear the sloping trail through heel strike and toe-off',()=>{
  const parent=new THREE.Group(),hiker=createHiker(parent),point=new THREE.Vector3();
  for(let d=2;d<8;d+=.091){
    hiker.update(sampleHikerPose(d));parent.updateMatrixWorld(true);
    hiker.group.traverse(mesh=>{
      if(mesh.name!=='Boot sole')return;
      const vertices=mesh.geometry.attributes.position;
      for(let i=0;i<vertices.count;i++){
        point.fromBufferAttribute(vertices,i).applyMatrix4(mesh.matrixWorld);
        assert.ok(point.y>=heightAt(point.x,point.z)+.09-.006,'sole penetrates the trail');
      }
    });
  }
  hiker.dispose();assert.equal(parent.children.length,0);
});
