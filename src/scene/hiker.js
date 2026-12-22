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

// A stack of rings gives the clothing a tailored silhouette and folded cuffs.
function profileGeometry(profile,sides=16){
  return new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),sides);
}

// Form soft canvas corners while keeping the wide panels of the pack flat.
function paddedBox(width,height,depth,radius){
  const geometry=new THREE.BoxGeometry(2,2,2,5,5,5);
  const {position,normal}=geometry.attributes;
  const corner=new THREE.Vector3();
  const inset=n=>Math.sign(n)*Math.max(0,Math.abs(n)-.2);
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    corner.set(inset(x),inset(y),inset(z)).normalize();
    normal.setXYZ(i,corner.x,corner.y,corner.z);
    position.setXYZ(i,
      Math.sign(x)*(width/2-radius)+corner.x*radius,
      Math.sign(y)*(height/2-radius)+corner.y*radius,
      Math.sign(z)*(depth/2-radius)+corner.z*radius);
  }
  return geometry;
}

// Pieces sewn to the jacket move together. Bake their colors and transforms
// once so the extra details cost a single draw call on the trail.
function combineOutfit(torso,geometries){
  const positions=[],normals=[],colors=[],indices=[];
  torso.updateMatrixWorld(true);
  torso.traverse(part=>{
    if(!part.isMesh)return;
    const geometry=part.geometry.applyMatrix4(part.matrixWorld);
    geometries.delete(geometry);
    const {position,normal}=geometry.attributes;
    const start=positions.length/3;
    positions.push(...position.array);
    normals.push(...normal.array);
    for(let i=0;i<position.count;i++)part.material.color.toArray(colors,colors.length);
    const count=geometry.index?.count??position.count;
    for(let i=0;i<count;i++)indices.push(start+(geometry.index?geometry.index.getX(i):i));
  });
  torso.clear();
  const result=new THREE.BufferGeometry();
  result.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  result.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  result.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  result.setIndex(indices);
  return result;
}

export function createHiker(parent){
  const group=new THREE.Group();group.name='Uphill hiker';parent.add(group);
  const geometries=new Set(),materials=new Set();
  const mat=color=>{const m=new THREE.MeshStandardMaterial({color,roughness:.88});materials.add(m);return m;};
  const jacket=mat('#397afa'),jacketLight=mat('#528dff'),cuff=mat('#2656b4');
  const pants=mat('#414f6c'),skin=mat('#ffbf8a'),hair=mat('#623726'),cap=mat('#ff6124');
  const pack=mat('#a2b82c'),packDark=mat('#8f9d29'),flap=mat('#bfd345'),leather=mat('#ff9943');
  const boot=mat('#cb8848'),sole=mat('#40404a'),black=mat('#253042');
  function mesh(g,m,p=group){geometries.add(g);const o=new THREE.Mesh(g,m);o.castShadow=true;o.receiveShadow=true;p.add(o);return o;}
  function oval(rx,ry,rz,m,p,x=0,y=0,z=0){const o=mesh(new THREE.SphereGeometry(1,12,8),m,p);o.scale.set(rx,ry,rz);o.position.set(x,y,z);return o;}
  function link(top,bottom,m){
    return mesh(profileGeometry([[bottom,-.5],[bottom*1.1,-.42],[bottom*1.02,-.35],
      [bottom*1.14,-.26],[(top+bottom)*.55,.1],[top,.43],[top*.96,.5]],12),m);
  }
  function segment(o,a,b){const start=new THREE.Vector3(a.x,a.y,a.z),end=new THREE.Vector3(b.x,b.y,b.z);o.position.copy(start).add(end).multiplyScalar(.5);o.scale.y=start.distanceTo(end);o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),start.sub(end).normalize());}
  // Both boot layers share the contact profile used by the gait solver.
  function bootGeometry(tread){
    const vertices=[],indices=[];
    const curve=n=>Math.sign(n)*Math.pow(Math.abs(n),tread ? .38 : .63);
    for(const [z,width,low,high] of bootSections){
      const base=low*.28;
      const bottom=tread?base:base+.024,top=tread?base+.035:high+.015;
      for(let k=0;k<12;k++){
        const a=k*Math.PI/6;
        vertices.push(width*curve(Math.cos(a))*(tread?1.06:1),
          bottom+(top-bottom)*(.5+.5*curve(Math.sin(a))),z);
      }
    }
    const last=bootSections.length-1;
    for(let j=0;j<last;j++)for(let k=0;k<12;k++){
      const a=j*12+k,b=j*12+(k+1)%12;
      indices.push(a,b,a+12,b,b+12,a+12);
    }
    for(let k=1;k<11;k++){
      const end=last*12;
      indices.push(0,k+1,k,end,end+k,end+k+1);
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }
  const torso=new THREE.Group();
  function pad(w,h,d,r,m,parent,x,y,z){
    const o=mesh(paddedBox(w,h,d,r),m,parent);
    o.position.set(x,y,z);
    return o;
  }
  function trim(points,r,m,parent){
    const path=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
    return mesh(new THREE.TubeGeometry(path,points.length*3,r,6,false),m,parent);
  }
  oval(.18,.103,.121,pants,torso,0,-.012,0);
  const shell=mesh(profileGeometry([[.151,-.042],[.192,-.033],[.19,.025],[.187,.047],
    [.162,.09],[.176,.19],[.19,.31],[.205,.39],[.187,.43],[.12,.466],[.084,.47]]),jacket,torso);
  shell.scale.z=.74;
  for(const side of [-1,1])oval(.077,.082,.077,jacket,torso,side*.203,.40,.01);
  oval(.07,.064,.068,skin,torso,0,.475,.024);
  oval(.121,.051,.106,cuff,torso,0,.454,0);
  trim([[0,-.026,.142],[0,.10,.123],[0,.38,.152],[0,.47,.097]],.006,cuff,torso);
  pad(.018,.036,.013,.004,black,torso,0,.399,.15);

  const head=new THREE.Group();
  head.position.set(0,.58,.035);
  torso.add(head);
  const face=mesh(profileGeometry([[.01,-.119],[.055,-.112],[.082,-.087],[.1,-.045],
    [.108,.0],[.108,.056],[.084,.103],[.005,.125]],20),skin,head);
  face.position.z=.017;
  oval(.117,.108,.106,hair,head,0,.018,-.028);
  oval(.02,.022,.024,skin,head,0,-.021,.122);
  for(const side of [-1,1]){
    oval(.026,.042,.031,skin,head,side*.106,-.023,.003);
    oval(.023,.048,.038,hair,head,side*.091,.03,.043);
    oval(.011,.014,.008,black,head,side*.041,.004,.117);
    trim([[side*.025,.032,.122],[side*.043,.035,.118],[side*.063,.03,.108]],.005,hair,head);
  }
  trim([[-.026,-.054,.109],[0,-.061,.111],[.026,-.054,.109]],.003,hair,head);

  // High orange crown, curved visor and the adjustment opening at the back.
  const crown=mesh(profileGeometry([[.122,.028],[.13,.035],[.131,.063],[.125,.096],
    [.107,.122],[.077,.145],[.04,.157],[0,.161]],24),cap,head);
  crown.scale.z=1.08;
  oval(.015,.009,.015,cap,head,0,.162,0);
  oval(.045,.029,.012,hair,head,0,.057,-.135);
  pad(.095,.016,.012,.005,cap,head,0,.037,-.142);
  const visor=oval(.123,.011,.101,cap,head,0,.063,.13);
  visor.rotation.x=-.20;

  // Olive canvas rucksack, with two leather closures and an outer pocket.
  const bag=new THREE.Group();
  bag.position.set(0,.274,-.216);
  torso.add(bag);
  pad(.366,.46,.208,.047,pack,bag,0,0,0);
  pad(.38,.123,.235,.04,flap,bag,0,.18,-.006);
  pad(.237,.19,.076,.023,pack,bag,0,-.079,-.122);
  pad(.244,.054,.084,.016,flap,bag,0,-.004,-.132);
  pad(.034,.022,.014,.004,leather,bag,0,-.032,-.176);
  for(const side of [-1,1]){
    const x=side*.079;
    pad(.033,.131,.015,.004,leather,bag,x,.095,-.123);
    pad(.048,.033,.025,.006,boot,bag,x,.101,-.133);
    pad(.035,.014,.01,.004,leather,bag,x,.101,-.147);
    trim([[side*.147,.43,-.163],[side*.155,.466,-.018],[side*.15,.408,.109],
      [side*.116,.25,.108],[side*.14,.083,.075],[side*.174,.064,-.04],[side*.143,.08,-.14]],.022,packDark,torso);
    pad(.114,.158,.137,.022,packDark,bag,side*.205,-.093,-.012);
    pad(.118,.03,.142,.012,flap,bag,side*.205,-.02,-.012);
  }
  const bottle=mesh(profileGeometry([[.042,-.072],[.046,-.068],[.046,.053],
    [.024,.076],[.024,.093],[0,.094]],12),mat('#6ad8ff'),bag);
  bottle.position.set(-.203,.008,-.015);
  const lid=mesh(new THREE.CylinderGeometry(.029,.029,.027,12),mat('#328dda'),bag);
  lid.position.set(-.203,.107,-.015);

  // A light gray sleeping mat and two charcoal retaining straps.
  const matEdge=mat('#9496a4'),matFoam=mat('#dbdce3'),binding=mat('#414353');
  function rollPart(x,r,width,m){
    const part=mesh(new THREE.CylinderGeometry(r,r,width,20),m,bag);
    part.rotation.z=Math.PI/2;
    part.position.set(x,-.262,-.047);
  }
  rollPart(0,.069,.398,matFoam);
  for(const side of [-1,1]){
    rollPart(side*.091,.072,.032,binding);
    rollPart(side*.2,.046,.003,matEdge);
    rollPart(side*.202,.034,.003,matFoam);
  }
  const fabric=mat('#ffffff');
  fabric.vertexColors=true;
  mesh(combineOutfit(torso,geometries),fabric,torso).name='Hiking outfit';
  group.add(torso);
  const thighs=[link(.092,.074,pants),link(.092,.074,pants)],shins=[link(.074,.058,pants),link(.074,.058,pants)],knees=[oval(.076,.077,.076,pants),oval(.076,.077,.076,pants)];
  const boots=[],hands=[],uppers=[],lowers=[],elbows=[];
  for(let i=0;i<2;i++){
    const foot=new THREE.Group();group.add(foot);boots.push(foot);
    const upper=mesh(bootGeometry(false),boot,foot);upper.position.y=-.099;
    const ankle=mesh(new THREE.CylinderGeometry(.063,.066,.062,12),boot,foot);
    ankle.position.set(0,.027,-.006);
    // Cuffs follow each shin while the boots pitch independently on the slope.
    const trouserCuff=mesh(new THREE.CylinderGeometry(.067,.066,.125,12),pants,shins[i]);
    trouserCuff.position.y=-.345;
    const tread=mesh(bootGeometry(true),sole,foot);tread.name='Boot sole';tread.position.y=-.099;
    for(let j=0;j<3;j++){
      const y=.062-j*.011,z=.06+j*.022;
      trim([[-.043,y-.019,z],[0,y,z],[.043,y-.019,z]],.0045,hair,foot);
    }
    elbows.push(oval(.058,.058,.058,jacketLight));uppers.push(link(.075,.062,jacket));lowers.push(link(.062,.044,jacket));
    const hand=new THREE.Group();
    hand.name=i===0?'Right hand':'Left hand';
    group.add(hand);
    hands.push(hand);
    oval(.045,.062,.043,skin,hand);
    oval(.022,.039,.019,skin,hand,i===0 ? .025 : -.025,-.003,.028);
    const sleeve=mesh(new THREE.CylinderGeometry(.05,.05,.105,12),cuff,lowers[i]);
    sleeve.position.y=-.46;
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
      const freeSwing=1.3*arm.swing-.12;
      const swing=THREE.MathUtils.lerp(freeSwing,.25+.25*arm.swing,gripAmount);
      const forearm=THREE.MathUtils.lerp(freeSwing+.78*arm.bend,1.58+.15*arm.swing,gripAmount);
      const side=i===0?-1:1,s=v(side*.212,.405,.012),elbow=v(side*.248,s.y-.235*Math.cos(swing),s.z+.235*Math.sin(swing));
      const wrist=v(side*.24,elbow.y-.215*Math.cos(forearm),elbow.z+.215*Math.sin(forearm));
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
