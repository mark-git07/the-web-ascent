import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/scene/vendor/three.module.js';
import { heightAt, sampleTrail } from '../src/lib/core.js';

import * as wildlife from '../src/scene/wildlife.js';
test('walking deer lift their hooves without sinking into the hillside or entering the trail',()=>{
  assert.equal(typeof wildlife.createWildlife,'function','wildlife is available');
  const animals=wildlife.createWildlife(new THREE.Group());
  const deer=animals.group.children.filter(o=>o.userData.species==='deer');
  assert.ok(deer.length>=2);
  const head=deer[0].getObjectByName('neck');animals.update(0);const first=head.rotation.z;
  for(const time of [1,5,17,50]){
    animals.update(time);animals.group.updateMatrixWorld(true);
    for(const animal of deer){
      const hooves=[];animal.traverse(o=>{if(o.name==='hoof')hooves.push(o);});
      assert.equal(hooves.length,4);
      for(const hoof of hooves){
        const foot=hoof.getWorldPosition(new THREE.Vector3());
        assert.ok(foot.y-heightAt(foot.x,foot.z)-.035>-.015,'hoof clears the ground');
        for(let t=0;t<=1;t+=.01){const trail=sampleTrail(t);assert.ok(Math.hypot(foot.x-trail.x,foot.z-trail.z)>.45,'deer clears the walking trail');}
      }
    }
  }
  assert.ok(Math.abs(head.rotation.z-first)>.005,'head moves gently');animals.dispose();
});
test('a slow four-beat walk plants supporting hooves and bends the legs without stretching',()=>{
  assert.equal(typeof wildlife.sampleDeerPose,'function');
  for(let index=0;index<3;index++){
    let last,lifts=[0,0,0,0],start=wildlife.sampleDeerPose(0,index).position;
    for(let time=0;time<70;time+=.03){
      const pose=wildlife.sampleDeerPose(time,index),size=wildlife.deerClearings[index].scale;
      assert.ok(pose.feet.filter(f=>f.clearance<1e-9).length>=2,'two hooves support every step');
      pose.legs.forEach((leg,i)=>{
        const foot=pose.feet[i];if(foot.clearance>.015)lifts[i]++;
        if(i%2===1){
          assert.ok(leg.elbow&&leg.ankle,'front leg has a tucked elbow and a separate ankle');
          const chain=[leg.hip,leg.elbow,leg.knee,leg.ankle,foot.position],lengths=[Math.hypot(.065,.14),.285,.285,Math.hypot(.015,.065)];
          for(let j=0;j<4;j++)assert.ok(Math.abs(chain[j].distanceTo(chain[j+1])-lengths[j]*size)<1e-7,'front leg segments keep their lengths');
        }else{
          assert.ok(leg.hock&&leg.ankle,'back leg has a separate hock and ankle');
          const chain=[leg.hip,leg.knee,leg.hock,leg.ankle,foot.position],lengths=[Math.hypot(.125,.18),.31,.31,Math.hypot(.015,.065)];
          for(let j=0;j<4;j++)assert.ok(Math.abs(chain[j].distanceTo(chain[j+1])-lengths[j]*size)<1e-7,'back leg segments keep their lengths');
        }
        assert.ok(Math.abs(foot.position.y-heightAt(foot.position.x,foot.position.z)-.035-foot.clearance)<1e-8);
        if(last){
          if(foot.clearance===0&&last.feet[i].clearance===0)assert.ok(foot.position.distanceTo(last.feet[i].position)<1e-8,'supporting hoof does not slide');
          assert.ok(foot.position.distanceTo(last.feet[i].position)<.05,'no jumps at step boundaries');
        }
      });
      if(last){const speed=pose.position.distanceTo(last.position)/.03;assert.ok(speed>.04&&speed<.2,'deer ambles slowly');}
      last=pose;
    }
    assert.ok(last.position.distanceTo(start)>.3,'deer travels around its clearing');assert.ok(lifts.every(n=>n>100),'all four legs take turns');
  }
});
test('back legs tuck the thigh forward and bend the hock backward like the reference',()=>{
  for(let index=0;index<3;index++)for(let time=0;time<80;time+=.07){
    const pose=wildlife.sampleDeerPose(time,index),size=wildlife.deerClearings[index].scale;
    const forward=new THREE.Vector3(Math.cos(pose.heading),0,-Math.sin(pose.heading));
    const torsoForward=forward.clone().multiplyScalar(Math.cos(pose.pitch));torsoForward.y=Math.sin(pose.pitch);
    for(const i of [0,2]){
      const leg=pose.legs[i];assert.ok(leg.hock&&leg.ankle,'back leg has an articulated hock');
      assert.ok(leg.knee.clone().sub(leg.hip).dot(torsoForward)>.10*size,'thigh angles forward under the body');
      const middle=leg.knee.clone().lerp(leg.ankle,.5);
      assert.ok(leg.hock.clone().sub(middle).dot(forward)<-.025*size,'hock bends behind the knee-to-hoof line');
      assert.ok(leg.hock.y>leg.ankle.y+.08*size,'slim lower leg reaches down from the hock');
    }
  }
  const thighForward=time=>{const p=wildlife.sampleDeerPose(time),forward=new THREE.Vector3(Math.cos(p.heading)*Math.cos(p.pitch),Math.sin(p.pitch),-Math.sin(p.heading)*Math.cos(p.pitch));return p.legs[0].knee.clone().sub(p.legs[0].hip).dot(forward);};
  assert.ok(Math.abs(thighForward(0)-thighForward(1.7))>.012,'the upper thigh participates in the step');
});
test('shorter front legs fold at the middle without changing their segment lengths',()=>{
  for(let index=0;index<3;index++)for(let time=0;time<70;time+=.09){
    const pose=wildlife.sampleDeerPose(time,index),size=wildlife.deerClearings[index].scale;
    const forward=new THREE.Vector3(Math.cos(pose.heading),0,-Math.sin(pose.heading));
    for(const i of [1,3]){
      const leg=pose.legs[i];assert.ok(leg.elbow&&leg.ankle,'front leg uses its own joint chain');
      const upper=leg.elbow.distanceTo(leg.knee),lower=leg.knee.distanceTo(leg.ankle);
      assert.ok(Math.abs(upper-lower)<.005*size,'the folding joint divides two even sections');
      assert.ok(upper+lower<.60*size,'the visible front leg is shorter than the previous .67 length');
      const axis=leg.ankle.clone().sub(leg.elbow),along=leg.knee.clone().sub(leg.elbow).dot(axis)/axis.lengthSq();
      assert.ok(Math.abs(along-.5)<.02,'the fold stays centered between the top and ankle');
      assert.ok(leg.elbow.clone().sub(leg.hip).dot(forward)<.01*size,'upper arm tucks back into the chest');
    }
  }
});
test('the walking stance uses a shallower front knee and rear hock fold',()=>{
  const pose=wildlife.sampleDeerPose(4.8);
  const fold=(a,b,c)=>Math.acos(Math.max(-1,Math.min(1,b.clone().sub(a).normalize().dot(c.clone().sub(b).normalize()))))*180/Math.PI;
  for(const leg of pose.legs){
    if(leg.elbow)assert.ok(fold(leg.elbow,leg.knee,leg.ankle)<50,'front leg should stay more extended');
    else assert.ok(fold(leg.knee,leg.hock,leg.ankle)<60,'rear leg should stay more extended');
  }
});
test('rear extension does not increase the front fold on opposing slopes',()=>{
  for(const [index,time,previousAngle] of [[1,65.88,115.50],[2,280.56,117.04]]){
    const leg=wildlife.sampleDeerPose(time,index).legs[3];
    const fold=Math.acos(Math.max(-1,Math.min(1,leg.knee.clone().sub(leg.elbow).normalize().dot(leg.ankle.clone().sub(leg.knee).normalize()))))*180/Math.PI;
    assert.ok(fold<=previousAngle,'making the rear leg straighter must not fold the front leg more');
  }
});
test('birds fly smoothly above the terrain and freezing time freezes every animal',()=>{
  assert.equal(typeof wildlife.createWildlife,'function','wildlife is available');
  const parent=new THREE.Group(),animals=wildlife.createWildlife(parent);
  const birds=animals.group.children.filter(o=>o.userData.species==='bird');assert.ok(birds.length>=2);
  let previous;
  for(let time=0;time<75;time+=.1){
    animals.update(time);
    for(const bird of birds){assert.ok(bird.position.y>heightAt(bird.position.x,bird.position.z)+1);}
    const current=birds.map(o=>o.position.clone());
    if(previous)current.forEach((p,i)=>assert.ok(p.distanceTo(previous[i])<.12,'no jump when a flight path loops'));
    previous=current;
  }
  const snapshot=()=>{animals.group.updateMatrixWorld(true);const transforms=[];animals.group.traverse(o=>transforms.push([...o.matrixWorld.elements]));return transforms;};
  animals.update(12.5);const frozen=snapshot();animals.update(12.5);assert.deepEqual(snapshot(),frozen);
  const geometry=birds[0].children.find(o=>o.isMesh).geometry;let disposed=false;geometry.addEventListener('dispose',()=>disposed=true);
  animals.dispose();assert.ok(disposed);assert.equal(parent.children.length,0);
});
test('hoof lift eases through takeoff and landing without a sharp acceleration',()=>{
  const dt=.002;
  for(let time=.01;time<4;time+=.007){
    const a=wildlife.sampleDeerPose(time-dt),b=wildlife.sampleDeerPose(time),c=wildlife.sampleDeerPose(time+dt);
    for(let i=0;i<4;i++)assert.ok(Math.abs(a.feet[i].clearance-2*b.feet[i].clearance+c.feet[i].clearance)/dt**2<1.3,'hoof should lift gently rather than pop upward');
  }
});
test('weight transfer on slopes does not jerk the hips or knees',()=>{
  const dt=.002;
  for(let time=.01;time<70;time+=.025){
    const a=wildlife.sampleDeerPose(time-dt,2),b=wildlife.sampleDeerPose(time,2),c=wildlife.sampleDeerPose(time+dt,2);
    for(let i=0;i<4;i++)for(const [joint,maxAcceleration] of [['hip',3],['knee',15],...(b.legs[i].hock?[['hock',15]]:[])]){
      const acceleration=a.legs[i][joint].clone().add(c.legs[i][joint]).addScaledVector(b.legs[i][joint],-2).length()/dt**2;
      assert.ok(acceleration<maxAcceleration,`${joint} should blend through support changes`);
    }
  }
});
test('the hoof toes follow the slope instead of sinking into it',()=>{
  const animals=wildlife.createWildlife(new THREE.Group()),point=new THREE.Vector3();
  const hooves=[];animals.group.traverse(o=>{if(o.name==='hoof'&&o.isGroup)hooves.push(o);});
  for(let time=0;time<60;time+=.41){
    animals.update(time);animals.group.updateMatrixWorld(true);
    for(const hoof of hooves)hoof.traverse(o=>{
      if(!o.isMesh)return;
      const vertices=o.geometry.attributes.position;
      for(let i=0;i<vertices.count;i++){
        point.fromBufferAttribute(vertices,i).applyMatrix4(o.matrixWorld);
        assert.ok(point.y>=heightAt(point.x,point.z)-.003,'hoof toe stays above the hillside');
      }
    });
  }
  animals.dispose();
});
