import * as THREE from './vendor/three.module.js';
import { sampleTrail, clampProgress, heightAt } from '../lib/core.js';

// Arc length keeps the pace and stride consistent through the tightening spiral.
const samples=Array.from({length:1601},(_,i)=>({...sampleTrail(i/1600),progress:i/1600,distance:0}));
const length=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
for(let i=1;i<samples.length;i++)samples[i].distance=samples[i-1].distance+length(samples[i],samples[i-1]);
export const trailLength=samples.at(-1).distance;
function atDistance(distance){
  const d=Math.max(0,Math.min(trailLength,distance));let lo=0,hi=samples.length-1;
  while(hi-lo>1){const mid=(hi+lo)>>1;if(samples[mid].distance<d)lo=mid;else hi=mid;}
  const a=samples[lo],b=samples[hi],t=(d-a.distance)/(b.distance-a.distance);
  const progress=a.progress+(b.progress-a.progress)*t;
  return {...sampleTrail(progress),progress};
}
function distanceAt(progress){const f=clampProgress(progress)*1600,i=Math.min(1599,Math.floor(f));return samples[i].distance+(samples[i+1].distance-samples[i].distance)*(f-i);}
function headingAt(d){const a=atDistance(d-.02),b=atDistance(d+.02);return Math.atan2(b.x-a.x,b.z-a.z);}
const stride=.68,stance=.62;
const smooth=t=>{const x=Math.max(0,Math.min(1,t));return x*x*x*(x*(x*6-15)+10);};
const angleDelta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const bootSections=[[-.086,.035,.040,.095],[-.055,.061,.025,.147],[.035,.063,.025,.142],[.115,.065,.025,.104],[.174,.040,.033,.080],[.188,.012,.044,.064]];
const v=(x,y,z)=>({x,y,z});
const add=(a,b)=>v(a.x+b.x,a.y+b.y,a.z+b.z);
const scale=(a,s)=>v(a.x*s,a.y*s,a.z*s);
const sub=(a,b)=>add(a,scale(b,-1));
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const unit=a=>scale(a,1/Math.hypot(a.x,a.y,a.z));
function kneeBetween(hip,ankle,forward,size){
  const delta=sub(ankle,hip),span=Math.hypot(delta.x,delta.y,delta.z),axis=unit(delta);
  const bend=unit(sub(forward,scale(axis,dot(forward,axis))));
  return add(scale(add(hip,ankle),.5),scale(bend,Math.sqrt(Math.max(0,(.35*size)**2-span**2/4))));
}
export function sampleHikerPose(distance,{size=1,resting=false,direction=1,motion=1,facing}={}){
  const d=Math.max(0,Math.min(trailLength,distance)),position=atDistance(d),heading=facing??headingAt(d)+(direction<0?Math.PI:0);
  const sin=Math.sin(heading),cos=Math.cos(heading),phase=d/(stride*size)*direction;
  resting=resting||(direction>0?d===trailLength:d===0);
  const amount=resting?0:Math.max(0,Math.min(1,motion));
  const toWorld=p=>v(position.x+p.x*cos+p.z*sin,position.y+p.y,position.z-p.x*sin+p.z*cos);
  const toLocal=p=>{const dx=p.x-position.x,dz=p.z-position.z;return v(dx*cos-dz*sin,p.y-position.y,dx*sin+dz*cos);};
  const feet=[0,.5].map((offset,i)=>{
    const cycle=phase+offset,whole=Math.floor(cycle),t=cycle-whole;
    const contact=((whole-offset)*stride+.21)*size*direction;
    const swing=t<stance?0:(t-stance)/(1-stance),ease=smooth(swing);
    const step=contact+(t<stance?0:stride*size*ease*direction),footDistance=d+(step-d)*amount,p=atDistance(footDistance);
    const yaw=heading+angleDelta(headingAt(footDistance)+(direction<0?Math.PI:0),heading)*amount;
    const side=(i===0?-.105:.105)*size,clearance=t<stance?0:.16*size*16*swing*swing*(1-swing)*(1-swing)*amount;
    const x=p.x+side*Math.cos(yaw),z=p.z-side*Math.sin(yaw);
    const grade=Math.atan2(heightAt(x+.08*Math.sin(yaw),z+.08*Math.cos(yaw))-heightAt(x-.08*Math.sin(yaw),z-.08*Math.cos(yaw)),.16);
    const roll=t<stance?(-.16*(1-smooth(t/.14))+.27*smooth((t-.46)/.16)):.27-.43*smooth(swing);
    const pitch=roll*amount-grade;
    let ankleY=-Infinity;
    for(const [fz,width,low] of bootSections)for(const fx of [-width,width]){
      const fy=(low*.28-.099)*size,ry=fy*Math.cos(pitch)-fz*size*Math.sin(pitch),rz=fy*Math.sin(pitch)+fz*size*Math.cos(pitch);
      const wx=x+fx*size*Math.cos(yaw)+rz*Math.sin(yaw),wz=z-fx*size*Math.sin(yaw)+rz*Math.cos(yaw);
      ankleY=Math.max(ankleY,heightAt(wx,wz)+.105-ry);
    }
    return {position:v(x,ankleY+clearance,z),clearance,pitch,yaw,phase:t};
  });
  let pelvis=(.775+.008*Math.cos(phase*Math.PI*4)*amount)*size;
  feet.forEach((f,i)=>{const p=toLocal(f.position),horizontal=Math.hypot(p.x-(i===0?-.085:.085)*size,p.z);pelvis=Math.min(pelvis,p.y+Math.sqrt(Math.max(.01,(.691*size)**2-horizontal**2)));});
  const forward=v(sin,0,cos);
  const legs=feet.map((foot,i)=>{const hip=toWorld(v((i===0?-.085:.085)*size,pelvis,0));return {hip,knee:kneeBetween(hip,foot.position,forward,size),ankle:foot.position};});
  const arms=[0,Math.PI].map(offset=>{const wave=Math.cos(phase*Math.PI*2+offset)*amount;return {swing:-.32*wave,bend:.73+.13*wave};});
  return {position,progress:position.progress,heading,pelvis,legs,feet,arms,size,motion:amount,lean:.04+.10*amount};
}
export function createTrailWalker({size=.85}={}){
  let distance=0,target=0,velocity=0,direction=1,motion=0,facing=headingAt(0);
  let pose=sampleHikerPose(0,{size,resting:true});
  function updatePose(){pose=sampleHikerPose(distance,{size,direction,motion,facing,resting:motion===0});return pose;}
  function stand(){distance=target;velocity=0;motion=0;facing=headingAt(distance)+(direction<0?Math.PI:0);return updatePose();}
  return {
    seek(progress,{walk=false}={}){
      target=distanceAt(progress);
      if(!walk){direction=1;stand();}
      // Input only sets a destination. The next frame eases into the first step.
    },
    advance(dt,paused=false){
      if(paused)return stand();
      if(!Number.isFinite(dt)||dt<=0)return pose;
      if(distance===target&&motion===0&&Math.abs(angleDelta(headingAt(distance)+(direction<0?Math.PI:0),facing))<.0005)return pose;
      const before=distance,offset=distance-target,omega=18,decay=Math.exp(-omega*dt),spring=(velocity+omega*offset)*dt;
      distance=Math.max(0,Math.min(trailLength,target+(offset+spring)*decay));
      velocity=(velocity-omega*spring)*decay;
      if((target-before)*(target-distance)<0||(Math.abs(distance-target)<.0001&&Math.abs(velocity)<.003)){distance=target;velocity=0;}
      const travelDirection=Math.abs(distance-before)>.000001?Math.sign(distance-before):direction;
      // Unweight the current step before assigning the opposite foot contacts.
      if(travelDirection!==direction&&motion<.06)direction=travelDirection;
      const heading=headingAt(distance)+(direction<0?Math.PI:0),turn=angleDelta(heading,facing);
      const desired=distance===target||travelDirection!==direction?0:Math.min(1,Math.abs(velocity)/(.55*size))*Math.max(0,Math.cos(turn));
      motion+=(desired-motion)*(1-Math.exp(-dt*14));
      if(desired===0&&motion<.002)motion=0;
      facing=Math.abs(turn)<.0005?heading:facing+Math.sign(turn)*Math.min(Math.abs(turn)*(1-Math.exp(-dt*10)),dt*5);
      return updatePose();
    },
    pose(){return pose;},
  };
}

// Softly tapered limbs and a sculpted boot silhouette, rather than box-shaped joints.
export function createHiker(parent){
  const group=new THREE.Group();group.name='Uphill hiker';parent.add(group);
  const geometries=new Set(),materials=new Set();
  const mat=color=>{const m=new THREE.MeshStandardMaterial({color,roughness:.88});materials.add(m);return m;};
  const jacket=mat('#32658a'),jacketLight=mat('#447b9d'),pants=mat('#283d50'),skin=mat('#dbac83'),hair=mat('#4b3427'),cap=mat('#c9633e'),pack=mat('#687c3d'),packDark=mat('#465a2c'),strap=mat('#b2a16b'),boot=mat('#876345'),sole=mat('#343c35'),black=mat('#26362e');
  function mesh(g,m,p=group){geometries.add(g);const o=new THREE.Mesh(g,m);o.castShadow=true;o.receiveShadow=true;p.add(o);return o;}
  function oval(rx,ry,rz,m,p,x=0,y=0,z=0){const o=mesh(new THREE.SphereGeometry(1,16,12),m,p);o.scale.set(rx,ry,rz);o.position.set(x,y,z);return o;}
  function link(top,bottom,m){return mesh(new THREE.CylinderGeometry(top,bottom,1,12),m);}
  function segment(o,a,b){const start=new THREE.Vector3(a.x,a.y,a.z),end=new THREE.Vector3(b.x,b.y,b.z);o.position.copy(start).add(end).multiplyScalar(.5);o.scale.y=start.distanceTo(end);o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),start.sub(end).normalize());}
  function bootGeometry(yScale=1){
    const sections=bootSections,vertices=[],indices=[];
    for(const [z,width,low,high] of sections)for(let k=0;k<12;k++){const a=k/12*Math.PI*2;vertices.push(Math.cos(a)*width,(low+(high-low)*(.5+.5*Math.sin(a)))*yScale,z);}
    for(let j=0;j<sections.length-1;j++)for(let k=0;k<12;k++){const a=j*12+k,b=j*12+(k+1)%12,c=a+12,e=b+12;indices.push(a,b,c,b,e,c);}
    for(const [j,reverse] of [[0,true],[sections.length-1,false]]){const center=vertices.length/3;const s=sections[j];vertices.push(0,(s[2]+s[3])*.5*yScale,s[0]);for(let k=0;k<12;k++){const a=j*12+k,b=j*12+(k+1)%12;indices.push(center,reverse?b:a,reverse?a:b);}}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setIndex(indices);g.computeVertexNormals();return g;
  }
  const torso=new THREE.Group();group.add(torso);
  oval(.19,.115,.115,pants,torso,0,0,0);
  // Jacket is fitted at the waist, with a rounded shoulder line.
  const profile=[[.148,.025],[.16,.06],[.17,.18],[.19,.32],[.20,.39],[.186,.43],[.13,.47],[.064,.48]];
  const jacketBody=mesh(new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),24),jacket,torso);jacketBody.scale.z=.70;
  for(const side of [-1,1])oval(.078,.082,.078,jacket,torso,side*.208,.405,.012);
  const zip=mesh(new THREE.CylinderGeometry(.007,.007,.34,6),strap,torso);zip.position.set(0,.23,.139);
  oval(.065,.045,.06,skin,torso,0,.48,.025);
  const head=new THREE.Group();head.position.set(0,.605,.025);torso.add(head);
  oval(.104,.135,.10,skin,head,0,0,0);
  oval(.105,.105,.098,hair,head,0,.032,-.018);
  oval(.087,.105,.073,skin,head,0,-.013,.045);
  oval(.027,.030,.036,skin,head,0,-.015,.114);
  for(const side of [-1,1]){oval(.018,.03,.022,skin,head,side*.099,-.006,.008);oval(.009,.012,.006,black,head,side*.043,.022,.108);}
  const hat=mesh(new THREE.SphereGeometry(.113,20,12,0,Math.PI*2,0,Math.PI/2),cap,head);hat.scale.set(1,.57,1);hat.position.set(0,.071,0);
  const brim=oval(.108,.012,.09,cap,head,0,.073,.09);brim.rotation.x=.06;
  // Backpack has integrated pockets, a bedroll, and visible shoulder straps.
  oval(.198,.26,.13,pack,torso,0,.27,-.18);
  oval(.164,.16,.045,packDark,torso,0,.22,-.294);
  oval(.15,.057,.042,pack,torso,0,.40,-.278);
  const roll=mesh(new THREE.CylinderGeometry(.068,.068,.36,14),strap,torso);roll.rotation.z=Math.PI/2;roll.position.set(0,.025,-.195);
  for(const side of [-1,1]){
    const curve=new THREE.CatmullRomCurve3([new THREE.Vector3(side*.14,.43,-.18),new THREE.Vector3(side*.17,.46,.02),new THREE.Vector3(side*.14,.34,.152),new THREE.Vector3(side*.11,.07,.12)]);
    mesh(new THREE.TubeGeometry(curve,20,.014,7,false),packDark,torso);
    const band=mesh(new THREE.CylinderGeometry(.007,.007,.135,6),strap,torso);band.position.set(side*.08,.025,-.258);band.rotation.z=Math.PI/2;
  }
  const thighs=[link(.086,.070,pants),link(.086,.070,pants)],shins=[link(.069,.047,pants),link(.069,.047,pants)],knees=[oval(.071,.072,.070,pants),oval(.071,.072,.070,pants)];
  const boots=[],hands=[],uppers=[],lowers=[],elbows=[];
  for(let i=0;i<2;i++){
    const foot=new THREE.Group();group.add(foot);boots.push(foot);
    const upper=mesh(bootGeometry(),boot,foot);upper.position.y=-.095;
    const tread=mesh(bootGeometry(.28),sole,foot);tread.name='Boot sole';tread.position.y=-.099;
    for(let j=0;j<3;j++){const lace=mesh(new THREE.CylinderGeometry(.005,.005,.070,5),strap,foot);lace.rotation.z=Math.PI/2;lace.position.set(0,.025-j*.011,.027+j*.022);}
    elbows.push(oval(.058,.058,.058,jacketLight));uppers.push(link(.072,.058,jacket));lowers.push(link(.058,.041,jacketLight));
    const hand=new THREE.Group();
    hand.name=i===0?'Right hand':'Left hand';
    group.add(hand);
    hands.push(hand);
    oval(.042,.061,.035,skin,hand);
  }
  // The grip shares the wrist transform, without inheriting the palm's oval scale.
  const flashlight=new THREE.Group();
  flashlight.name='Flashlight';
  const brass=mat('#eda843'),grip=mat('#26362e');
  brass.emissive.set('#8a521c');
  const lens=new THREE.MeshBasicMaterial({color:'#fff9cf',toneMapped:false});
  materials.add(lens);
  function barrel(front,back,length,z,material){
    const part=mesh(new THREE.CylinderGeometry(front,back,length,12),material,flashlight);
    part.rotation.x=Math.PI/2;
    part.position.z=z;
  }
  barrel(.036,.036,.21,.008,grip);
  barrel(.072,.04,.08,.125,brass);
  barrel(.074,.074,.035,.18,grip);
  oval(.064,.064,.034,lens,flashlight,0,0,.2);
  const light=new THREE.SpotLight('#ffe6a8',7,3.3,.32,.66,2);
  light.position.set(0,0,.215);
  light.target.position.z=2;
  flashlight.add(light,light.target);

  // A faint taper makes the beam visible in the air before it hits the trail.
  const beamGeometry=new THREE.CylinderGeometry(.42,.058,1.65,16,1,true);
  const colors=[];
  const vertices=beamGeometry.attributes.position;
  for(let i=0;i<vertices.count;i++)colors.push(1,.87,.53,vertices.getY(i)>0?0:.28);
  beamGeometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,4));
  const haze=new THREE.MeshBasicMaterial({
    vertexColors:true,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,
  });
  materials.add(haze);
  const beam=mesh(beamGeometry,haze,flashlight);
  beam.rotation.x=Math.PI/2;
  beam.position.z=.21+1.65/2;
  beam.castShadow=beam.receiveShadow=false;

  const torchMaterials=[grip,brass,lens,haze];
  for(const material of torchMaterials)material.transparent=true;
  let nightLevel=0;
  function setNightLevel(level){
    nightLevel=level;
    if(level>0 && !flashlight.parent)hands[0].add(flashlight);
    if(level===0)flashlight.removeFromParent();
    light.intensity=7*level;
    for(const material of torchMaterials)material.opacity=level;
  }
  function update(pose){
    const size=pose.size??1;group.scale.setScalar(size);group.position.set(pose.position.x,pose.position.y,pose.position.z);group.rotation.y=pose.heading;
    torso.position.y=pose.pelvis/size;torso.rotation.set(pose.lean,.025*Math.sin(pose.feet[0].phase*Math.PI*2)*(pose.motion??1),.018*Math.sin(pose.feet[0].phase*Math.PI*2)*(pose.motion??1));
    torso.updateMatrix();
    pose.legs.forEach((leg,i)=>{const local=p=>{const dx=p.x-pose.position.x,dz=p.z-pose.position.z,c=Math.cos(pose.heading),s=Math.sin(pose.heading);return v((dx*c-dz*s)/size,(p.y-pose.position.y)/size,(dx*s+dz*c)/size);};const hip=local(leg.hip),knee=local(leg.knee),ankle=local(leg.ankle);segment(thighs[i],hip,knee);segment(shins[i],knee,ankle);knees[i].position.set(knee.x,knee.y,knee.z);boots[i].position.set(ankle.x,ankle.y,ankle.z);boots[i].rotation.set(pose.feet[i].pitch,pose.feet[i].yaw-pose.heading,0,'YXZ');});
    pose.arms.forEach((arm,i)=>{
      const gripAmount=i===0 ? nightLevel : 0;
      const swing=THREE.MathUtils.lerp(arm.swing,.25+.25*arm.swing,gripAmount);
      const forearm=THREE.MathUtils.lerp(arm.swing+arm.bend,1.58+.15*arm.swing,gripAmount);
      const side=i===0?-1:1,s=v(side*.212,.405,.012),elbow=v(side*.235,s.y-.235*Math.cos(swing),s.z+.235*Math.sin(swing));
      const wrist=v(side*.225,elbow.y-.215*Math.cos(forearm),elbow.z+.215*Math.sin(forearm));
      const transform=p=>{const a=new THREE.Vector3(p.x,p.y,p.z).applyMatrix4(torso.matrix);return v(a.x,a.y,a.z);};
      const joint=transform(elbow);elbows[i].position.set(joint.x,joint.y,joint.z);segment(uppers[i],transform(s),joint);segment(lowers[i],transform(elbow),transform(wrist));const hand=transform(wrist);hands[i].position.set(hand.x,hand.y-.025,hand.z);
      if(gripAmount>0){
        // Aim down the path, lifting the beam a little on steep ascents.
        const ahead=1.55;
        const ground=heightAt(pose.position.x+ahead*Math.sin(pose.heading),pose.position.z+ahead*Math.cos(pose.heading));
        const drop=pose.position.y+hands[i].position.y*size-ground;
        const pitch=THREE.MathUtils.clamp(Math.atan2(drop,ahead-hand.z*size),.23,.88);
        flashlight.rotation.set(pitch,.13,0,'YXZ');
      }
    });
  }
  update(sampleHikerPose(0));
  return {group,update,setNightLevel,dispose(){parent.remove(group);for(const g of geometries)g.dispose();for(const m of materials)m.dispose();}};
}
