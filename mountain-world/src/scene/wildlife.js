import * as THREE from './vendor/three.module.js';
import { heightAt } from '../lib/core.js';

// Quiet clearings around the island, away from the trail and buildings.
export const deerClearings=[{x:-5.8,z:3.8,heading:-.6,scale:.9,buck:true},{x:7.5,z:.8,heading:2.3,scale:.82},{x:1.7,z:-7.8,heading:.5,scale:.87}];
const stance=.66;
const legLayout=[[-.29,-.115,0],[.27,-.115,.25],[-.29,.115,.5],[.27,.115,.75]];
const smooth=t=>t*t*t*(t*(t*6-15)+10);
// A rounded minimum blends support changes while staying inside every leg's reach.
const softMin=(a,b,radius=.09)=>{const h=Math.max(0,1-Math.abs(a-b)/radius);return Math.min(a,b)-radius*h*h*h/6;};
function deerRoute(time,index){
  const site=deerClearings[index],radius=.68+index*.04,speed=.075+index*.004;
  const heading=site.heading+time*speed/radius;
  const x=site.x+Math.sin(heading)*radius,z=site.z+Math.cos(heading)*radius;
  return {position:new THREE.Vector3(x,heightAt(x,z)+.035,z),heading};
}
function fromDeerLocal(route,x,y,z,size){
  const c=Math.cos(route.heading),s=Math.sin(route.heading);
  return new THREE.Vector3(route.position.x+(x*c+z*s)*size,route.position.y+y*size,route.position.z+(-x*s+z*c)*size);
}
// Sample by elapsed motion time: fixed contacts prevent skating, even on turns.
export function sampleDeerPose(time,index=0){
  const site=deerClearings[index],size=site.scale,period=3.4+index*.23,route=deerRoute(time,index);
  const lead=(.075+index*.004)*period*stance/(2*size);
  const feet=legLayout.map(([x,z,offset])=>{
    const cycle=time/period+offset,whole=Math.floor(cycle),phase=cycle-whole;
    const contact=(whole-offset)*period;
    const target=t=>{const r=deerRoute(t,index),p=fromDeerLocal(r,x+lead,0,z,size);p.y=heightAt(p.x,p.z)+.035;return p;};
    const start=target(contact),swing=phase<stance?0:(phase-stance)/(1-stance);
    const position=start.lerp(target(contact+period),smooth(swing));
    // Zero velocity and acceleration at both contacts, with a low, relaxed arc.
    const clearance=.055*size*64*swing**3*(1-swing)**3;
    position.y=heightAt(position.x,position.z)+.035+clearance;
    const heading=deerRoute(contact+period*smooth(swing),index).heading;
    const dx=(heightAt(position.x+.025,position.z)-heightAt(position.x-.025,position.z))/.05;
    const dz=(heightAt(position.x,position.z+.025)-heightAt(position.x,position.z-.025))/.05;
    return {position,clearance,heading,normal:new THREE.Vector3(-dx,1,-dz).normalize()};
  });
  const ahead=fromDeerLocal(route,.3,0,0,1),behind=fromDeerLocal(route,-.3,0,0,1);
  const pitch=Math.atan2(heightAt(ahead.x,ahead.z)-heightAt(behind.x,behind.z),.6);
  const phase=time/period*Math.PI*2,sway=.009*Math.sin(phase);
  const forward=new THREE.Vector3(Math.cos(route.heading),0,-Math.sin(route.heading));
  const onTorso=(x,y,z,height=0)=>fromDeerLocal(route,x*Math.cos(pitch)-y*Math.sin(pitch),height+x*Math.sin(pitch)+y*Math.cos(pitch),z+sway,size);
  const ankles=feet.map(foot=>foot.position.clone().addScaledVector(forward,-.015*size).add(new THREE.Vector3(0,.065*size,0)));
  const hindKnees=legLayout.map(([x,z,offset],i)=>{
    if(i%2===1)return null;
    const angle=.055*Math.cos((time/period+offset)*Math.PI*2),c=Math.cos(angle),s=Math.sin(angle);
    return {x:x+.125*c+.18*s,y:.10+.125*s-.18*c,z};
  });
  const bob=.004*Math.cos(phase*2);
  function settle(preferred,radius,rearLift=0){
    let height=preferred;
    feet.forEach((foot,i)=>{
      const [x,z]=legLayout[i],front=i%2===1,k=hindKnees[i],anchor=front?onTorso(x-.065,-.085,z):onTorso(k.x,k.y+rearLift,k.z);
      const target=ankles[i],maxReach=(front?.562:.612)*size;
      const reach=Math.hypot(anchor.x-target.x,anchor.z-target.z);
      height=softMin(height,(target.y-anchor.y+Math.sqrt(Math.max(.01,maxReach**2-reach**2)))/size,radius);
    });
    return height;
  }
  // Use a more extended stance without spending the front legs' reach on the rear.
  const relaxedHeight=settle(.70+bob,.14),extendedHeight=settle(.84+bob,.10);
  const rearLift=.03*Math.tanh(Math.max(0,extendedHeight-relaxedHeight)/.06);
  const bodyHeight=settle(.84+bob,.10,rearLift);
  function kneeBetween(start,end,a,b,direction){
    const axis=end.clone().sub(start),span=axis.length();axis.normalize();
    const bend=forward.clone().addScaledVector(axis,-forward.dot(axis)).normalize().multiplyScalar(direction);
    const along=(a*a-b*b+span*span)/(2*span);
    return start.clone().addScaledVector(axis,along).addScaledVector(bend,Math.sqrt(Math.max(0,a*a-along*along)));
  }
  const legs=feet.map((foot,i)=>{
    const [x,z]=legLayout[i];
    if(i%2===1){
      // Two shorter, even sections keep the visible fold in the middle.
      const hip=onTorso(x,.055,z,bodyHeight),elbow=onTorso(x-.065,-.085,z,bodyHeight),ankle=ankles[i];
      return {hip,elbow,knee:kneeBetween(elbow,ankle,.285*size,.285*size,1),ankle};
    }
    // The thigh comes forward under the rump before the hock points backward.
    const k=hindKnees[i],hip=onTorso(x,.10+rearLift,z,bodyHeight),knee=onTorso(k.x,k.y+rearLift,k.z,bodyHeight),ankle=ankles[i];
    return {hip,knee,hock:kneeBetween(knee,ankle,.31*size,.31*size,-1),ankle};
  });
  return {...route,feet,legs,pitch,bodyHeight,sway,phase};
}

export function createWildlife(parent){
  const group=new THREE.Group();group.name='Wildlife';parent.add(group);
  const geometries=new Set(),materials=new Set(),deer=[],birds=[];
  const mat=color=>{const m=new THREE.MeshStandardMaterial({color,roughness:1,flatShading:true});materials.add(m);return m;};
  const coat=mat('#a9784e'),chest=mat('#cfb489'),legCoat=mat('#ac9b7f'),hoofMat=mat('#40372d'),antlerMat=mat('#d8c2a0'),eyeMat=mat('#222b25');
  const feather=mat('#53665e'),breast=mat('#dfd9ba'),beakMat=mat('#bb925d');
  function mesh(geometry,material,parent){geometries.add(geometry);const m=new THREE.Mesh(geometry,material);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
  function oval(parent,material,position,scale){const m=mesh(new THREE.IcosahedronGeometry(1,1),material,parent);m.position.set(...position);m.scale.set(...scale);return m;}
  function bone(parent,a,b,r1,r2,material,sides=5){const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b),m=mesh(new THREE.CylinderGeometry(r2,r1,start.distanceTo(end),sides),material,parent);m.position.copy(start).add(end).multiplyScalar(.5);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),end.sub(start).normalize());return m;}
  function clovenHoof(parent){
    const hoof=new THREE.Group();hoof.name='hoof';parent.add(hoof);
    const shape=new THREE.Shape();shape.moveTo(-.032,-.025);shape.lineTo(-.028,.022);shape.lineTo(.013,.027);shape.lineTo(.045,.002);shape.lineTo(.052,-.025);shape.closePath();
    const geometry=new THREE.ExtrudeGeometry(shape,{depth:.022,bevelEnabled:true,bevelSegments:1,steps:1,bevelSize:.003,bevelThickness:.003});
    for(const side of [-1,1]){const toe=mesh(geometry,hoofMat,hoof);toe.position.z=side*.016-.011;}
    return hoof;
  }
  for(const [index,site] of deerClearings.entries()){
    const animal=new THREE.Group();animal.userData.species='deer';group.add(animal);
    animal.position.set(site.x,heightAt(site.x,site.z)+.035,site.z);animal.rotation.y=site.heading;animal.scale.setScalar(site.scale);animal.updateMatrixWorld(true);
    const torso=new THREE.Group();animal.add(torso);
    const body=oval(torso,coat,[0,.07,0],[.43,.22,.18]);oval(torso,coat,[.25,.06,0],[.15,.18,.145]);oval(torso,chest,[.20,-.075,0],[.13,.075,.13]);
    const legs=legLayout.map((_,i)=>{
      if(i%2===1){
        const upper=bone(animal,[0,0,0],[0,1,0],.064,.046,coat,8),forearm=bone(animal,[0,0,0],[0,1,0],.045,.027,coat,8),lower=bone(animal,[0,0,0],[0,1,0],.024,.016,legCoat,8),pastern=bone(animal,[0,0,0],[0,1,0],.016,.019,legCoat,8);
        const joint=oval(animal,coat,[0,0,0],[.028,.032,.026]),ankleJoint=oval(animal,legCoat,[0,0,0],[.020,.023,.019]);
        return {upper,forearm,lower,pastern,joint,ankleJoint,hoof:clovenHoof(animal)};
      }
      const upper=bone(animal,[0,0,0],[0,1,0],.102,.062,coat,8),shin=bone(animal,[0,0,0],[0,1,0],.053,.027,coat,8),lower=bone(animal,[0,0,0],[0,1,0],.025,.016,legCoat,8),pastern=bone(animal,[0,0,0],[0,1,0],.016,.019,legCoat,8);
      const joint=oval(animal,coat,[0,0,0],[.055,.058,.050]),hockJoint=oval(animal,coat,[0,0,0],[.029,.033,.026]),ankleJoint=oval(animal,legCoat,[0,0,0],[.020,.023,.019]);
      return {upper,shin,lower,pastern,joint,hockJoint,ankleJoint,hoof:clovenHoof(animal)};
    });
    const neck=new THREE.Group();neck.name='neck';neck.position.set(.32,.17,0);torso.add(neck);
    bone(neck,[0,0,0],[.16,.37,0],.115,.073,coat);
    oval(neck,coat,[.20,.43,0],[.14,.105,.083]);
    oval(neck,chest,[.32,.405,0],[.14,.065,.067]);oval(neck,hoofMat,[.43,.4,0],[.035,.042,.05]);
    for(const side of [-1,1]){
      oval(neck,eyeMat,[.25,.46,side*.075],[.015,.017,.009]);
      const ear=new THREE.Group();ear.position.set(.13,.49,side*.055);neck.add(ear);ear.rotation.x=side*.45;
      oval(ear,coat,[0,.092,side*.035],[.037,.12,.045]);oval(ear,chest,[.018,.10,side*.04],[.018,.075,.024]);
      if(site.buck){
        bone(neck,[.13,.5,side*.05],[.08,.72,side*.14],.019,.011,antlerMat);
        bone(neck,[.08,.72,side*.14],[.13,.85,side*.20],.011,.004,antlerMat);
        bone(neck,[.09,.67,side*.12],[.23,.77,side*.13],.012,.004,antlerMat);
      }
    }
    const tail=oval(torso,chest,[-.43,.13,0],[.11,.055,.045]);tail.rotation.z=.55;
    deer.push({animal,torso,legs,neck,body,tail,index});
  }
  // Small songbirds, with tapered wings and tails rather than floating dots.
  for(let i=0;i<3;i++){
    const bird=new THREE.Group();bird.userData.species='bird';group.add(bird);
    oval(bird,feather,[0,0,0],[.075,.075,.19]);oval(bird,breast,[0,-.032,.05],[.06,.049,.11]);
    oval(bird,feather,[0,.045,.17],[.07,.066,.075]);
    bone(bird,[0,.04,.22],[0,.032,.30],.035,0,beakMat);
    const tail=mesh(new THREE.ConeGeometry(.085,.19,3),feather,bird);tail.rotation.x=-Math.PI/2;tail.position.z=-.23;tail.scale.z=.2;
    const wings=[];
    for(const side of [-1,1]){
      const hinge=new THREE.Group();hinge.position.set(side*.055,.012,-.015);bird.add(hinge);
      const positions=[0,0,.10,side*.28,.022,.04,side*.62,0,-.21,side*.20,-.012,-.12];
      const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setIndex(side===1?[0,2,1,0,3,2]:[0,1,2,0,2,3]);geo.computeVertexNormals();
      const wing=mesh(geo,feather,hinge);wing.material.side=THREE.DoubleSide;wings.push(hinge);
    }
    birds.push({bird,wings,index:i});
  }
  function update(time){
    for(const {animal,torso,legs,neck,body,tail,index} of deer){
      const pose=sampleDeerPose(time,index),size=deerClearings[index].scale,c=Math.cos(pose.heading),s=Math.sin(pose.heading);
      animal.position.copy(pose.position);animal.rotation.y=pose.heading;
      torso.position.y=pose.bodyHeight;torso.position.z=pose.sway;torso.rotation.z=pose.pitch;
      const local=p=>{const dx=p.x-pose.position.x,dz=p.z-pose.position.z;return new THREE.Vector3((dx*c-dz*s)/size,(p.y-pose.position.y)/size,(dx*s+dz*c)/size);};
      const segment=(mesh,a,b)=>{mesh.position.copy(a).add(b).multiplyScalar(.5);mesh.scale.y=a.distanceTo(b);mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),b.clone().sub(a).normalize());};
      legs.forEach((leg,i)=>{
        const joints=pose.legs[i],hip=local(joints.hip),knee=local(joints.knee),foot=local(pose.feet[i].position);
        if(joints.elbow){const elbow=local(joints.elbow),ankle=local(joints.ankle);segment(leg.upper,hip,elbow);segment(leg.forearm,elbow,knee);segment(leg.lower,knee,ankle);segment(leg.pastern,ankle,foot);leg.ankleJoint.position.copy(ankle);}
        else{const hock=local(joints.hock),ankle=local(joints.ankle);segment(leg.upper,hip,knee);segment(leg.shin,knee,hock);segment(leg.lower,hock,ankle);segment(leg.pastern,ankle,foot);leg.hockJoint.position.copy(hock);leg.ankleJoint.position.copy(ankle);}
        leg.joint.position.copy(knee);leg.hoof.position.copy(foot);
        {
          const normal=pose.feet[i].normal,heading=pose.feet[i].heading;
          const forward=new THREE.Vector3(Math.cos(heading),0,-Math.sin(heading));forward.addScaledVector(normal,-forward.dot(normal)).normalize();
          const side=forward.clone().cross(normal).normalize(),orientation=new THREE.Matrix4().makeBasis(forward,normal,side);
          leg.hoof.quaternion.setFromAxisAngle(new THREE.Vector3(0,1,0),-pose.heading).multiply(new THREE.Quaternion().setFromRotationMatrix(orientation));
        }
      });
      const t=time*.42+index*2.1;
      neck.rotation.z=-.24-pose.pitch*.55+.03*Math.sin(pose.phase);neck.rotation.y=.07*Math.sin(t*.7);
      body.scale.y=.22*(1+.018*Math.sin(time*1.5+index));tail.rotation.y=.15*Math.sin(time*1.8+index);
    }
    for(const {bird,wings,index} of birds){
      const a=time*.16+index*1.7,r=3.5+index*.55;
      bird.position.set(-.5+Math.cos(a)*r,7.3+index*.28+.18*Math.sin(a*2),-1.2+Math.sin(a)*r*.67);
      bird.rotation.set(0,Math.atan2(-Math.sin(a),Math.cos(a)*.67),-.14*Math.sin(a));
      const flap=.55*Math.sin(time*5.2+index*1.8);
      wings[0].rotation.z=-flap;wings[1].rotation.z=flap;
    }
  }
  update(0);
  return {group,update,dispose(){group.removeFromParent();for(const g of geometries)g.dispose();for(const m of materials)m.dispose();}};
}
