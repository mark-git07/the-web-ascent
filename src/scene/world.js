import * as THREE from './vendor/three.module.js';
import { heightAt, sampleTrail, clampProgress } from '../lib/core.js';
import { createHiker, createTrailWalker } from './hiker.js';
import { createFlameMaterial } from './campfire.js';
import { createIslandData } from './terrain.js';
import { createWildlife, deerClearings } from './wildlife.js';

const UP=new THREE.Vector3(0,1,0);
export function pickVisibleLandmark(raycaster,objects,terrain){
  const landmark=raycaster.intersectObjects(objects,false)[0];
  if(!landmark)return null;
  const ground=raycaster.intersectObject(terrain,false)[0];
  return ground&&ground.distance<landmark.distance-.01?null:landmark.object.userData.station;
}
export function createWorld(canvas,{chapters,onMarkers,reducedMotion=false}={}) {
  const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.6));
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=.96;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFShadowMap;
  const scene=new THREE.Scene();
  scene.fog=new THREE.FogExp2(0xe6f0e8,.012);
  const camera=new THREE.PerspectiveCamera(39,1,.1,180);
  const world=new THREE.Group();scene.add(world);
  const materials=[],geometries=[],windows=[];
  const material=(color,extra={})=>{const m=new THREE.MeshStandardMaterial({color,roughness:.95,flatShading:true,...extra});materials.push(m);return m;};
  const wood=material('#88664a'),woodLight=material('#c5a17c'),rock=material('#788477'),dark=material('#304c3a');
  function mesh(geometry,mat,parent=world){geometries.push(geometry);const m=new THREE.Mesh(geometry,mat);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
  function box(w,h,d,mat,parent,x=0,y=0,z=0){const m=mesh(new THREE.BoxGeometry(w,h,d),mat,parent);m.position.set(x,y,z);return m;}
  function cylinder(radius,height,mat,parent,x=0,y=0,z=0,sides=8){const m=mesh(new THREE.CylinderGeometry(radius,radius,height,sides),mat,parent);m.position.set(x,y,z);return m;}
  function beam(a,b,r,mat,parent=world){const va=new THREE.Vector3(...a),vb=new THREE.Vector3(...b),m=cylinder(r,va.distanceTo(vb),mat,parent);m.position.copy(va).add(vb).multiplyScalar(.5);m.quaternion.setFromUnitVectors(UP,vb.sub(va).normalize());return m;}
  const hemisphere=new THREE.HemisphereLight('#f4f9ef','#526e50',1.55);scene.add(hemisphere);
  const sun=new THREE.DirectionalLight('#fff3d8',2.15);sun.position.set(-10,18,9);sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-16,right:16,top:16,bottom:-16,near:.1,far:60});sun.shadow.bias=-.0003;sun.shadow.normalBias=.035;scene.add(sun);
  const fill=new THREE.DirectionalLight('#cce2ee',.40);fill.position.set(10,8,-7);scene.add(fill);

  // The fitted rim shares every boundary point with the terrain, leaving no gaps.
  const island=createIslandData();
  function islandGeometry(data,isRim=false){
    const vertices=[],colors=[];
    for(let i=0;i<data.indices.length;i+=3){
      const points=Array.from(data.indices.slice(i,i+3),index=>new THREE.Vector3().fromArray(data.positions,index*3));
      const center=points[0].clone().add(points[1]).add(points[2]).multiplyScalar(1/3);
      const shade=Math.abs((Math.sin(center.x*127.1+center.z*311.7)*43758.5453)%1);
      const color=isRim
        ?new THREE.Color('#526d57').lerp(new THREE.Color('#77836e'),Math.max(0,Math.min(1,-center.y/1.2)))
        :new THREE.Color('#51875b').lerp(new THREE.Color('#8da776'),Math.min(1,center.y/7));
      color.multiplyScalar(.94+shade*.10);
      if(!isRim&&center.y>4.3)color.lerp(new THREE.Color('#85947b'),Math.min(.4,(center.y-4.3)/3));
      for(const p of points){vertices.push(p.x,p.y,p.z);colors.push(color.r,color.g,color.b);}
    }
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.computeVertexNormals();return geometry;
  }
  const terrain=mesh(islandGeometry(island.surface),material('#ffffff',{vertexColors:true}));terrain.castShadow=false;
  terrain.name='Mountain surface';
  mesh(islandGeometry(island.rim,true),material('#ffffff',{vertexColors:true}));
  const groundShadow=mesh(new THREE.CircleGeometry(12.5,64),new THREE.MeshBasicMaterial({color:'#6b8061',transparent:true,opacity:.08,depthWrite:false}));groundShadow.rotation.x=-Math.PI/2;groundShadow.scale.y=.78;groundShadow.position.y=-1.5;

  function ribbon(points,width,mat,offset=.03){
    const positions=[];
    for(let i=0;i<points.length-1;i++){
      const a=points[i],b=points[i+1],dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz)||1,nx=-dz/l*width/2,nz=dx/l*width/2;
      const va=[a.x+nx,heightAt(a.x+nx,a.z+nz)+offset,a.z+nz],vb=[a.x-nx,heightAt(a.x-nx,a.z-nz)+offset,a.z-nz],vc=[b.x+nx,heightAt(b.x+nx,b.z+nz)+offset,b.z+nz],vd=[b.x-nx,heightAt(b.x-nx,b.z-nz)+offset,b.z-nz];
      positions.push(...va,...vc,...vb,...vb,...vc,...vd);
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.computeVertexNormals();return mesh(g,mat);
  }
  const hiker=createHiker(world),walker=createTrailWalker();
  const trailPoints=Array.from({length:420},(_,i)=>sampleTrail(i/419));
  ribbon(trailPoints,.44,material('#96a16d'),.07);
  ribbon(trailPoints,.33,material('#d8bd91',{polygonOffset:true,polygonOffsetFactor:-1}),.095);
  let seed=73;const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
  const routeDistance=(x,z)=>{let best=Infinity;for(let i=0;i<trailPoints.length;i+=5){const p=trailPoints[i];best=Math.min(best,Math.hypot(x-p.x,z-p.z));}return best;};
  const stations=[],hitObjects=[];
  function station(index,{shift=index===4?.25:.72,side=0,markerHeight=2.6,hitRadius=1,hitHeight=.6}={}){
    const p=sampleTrail(chapters[index].progress),a=2.1-chapters[index].progress*Math.PI*1.75;
    const x=p.x+Math.cos(a)*shift+Math.sin(a)*side;
    const z=p.z+Math.sin(a)*shift-Math.cos(a)*side;
    const group=new THREE.Group();group.position.set(x,heightAt(x,z)+.06,z);group.rotation.y=Math.PI/2-a;world.add(group);
    const anchor=new THREE.Vector3(x,group.position.y+markerHeight,z);stations[index]={index,group,anchor};
    const hit=new THREE.Mesh(new THREE.SphereGeometry(hitRadius,8,6),new THREE.MeshBasicMaterial({visible:false}));hit.position.set(x,group.position.y+hitHeight,z);hit.userData.station=index;world.add(hit);hitObjects.push(hit);geometries.push(hit.geometry);materials.push(hit.material);
    return group;
  }
  function triangularPrism(w,h,d,mat,parent){
    const shape=new THREE.Shape();shape.moveTo(-w/2,0);shape.lineTo(0,h);shape.lineTo(w/2,0);shape.closePath();
    const g=new THREE.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false});return mesh(g,mat,parent);
  }
  const camp=station(0);
  const tent=triangularPrism(1.35,.92,1.25,material('#ce9054'),camp);tent.position.set(0,0,-.65);
  tent.name='Base camp tent';
  tent.geometry.computeBoundingBox();

  // Set the lookout downhill of the bend so the hiker passes above the telescope.
  const lookoutShift=2.35,lookoutSide=-1.75;
  const lookout=station(3,{shift:lookoutShift,side:lookoutSide,markerHeight:5.18,hitRadius:1.04,hitHeight:1.05});
  const treeCandidates=[];
  for(let attempt=0;attempt<3000&&treeCandidates.length<128;attempt++){
    const x=random()*22-11,z=random()*16.5-9.1,r=Math.hypot((x+.3)/11.4,(z+.6)/8.7),y=heightAt(x,z);
    if(r>.96||y>3.65||routeDistance(x,z)<.65||(x>2.9&&z>2)||deerClearings.some(d=>Math.hypot(x-d.x,z-d.z)<1.7))continue;
    const treeColors=['#386b48','#45784d','#568151','#376848'];
    treeCandidates.push({x,y,z,s:.68+random()*.72,rotation:random()*Math.PI*2,color:new THREE.Color(treeColors[Math.floor(random()*treeColors.length)])});
  }
  const tiers=[{r:.45,h:.92,y:.69},{r:.36,h:.84,y:1.12},{r:.25,h:.70,y:1.52}];
  // Filter after generation so the seeded forest, rocks and flowers stay in place.
  const canopyRadius=Math.max(...tiers.map(tier=>tier.r));
  // Two open planting sites on the adjacent slope, clear of the trail and deer.
  const plantingSites=[[-3.72,-4.45],[-4.56,-3.09]];
  const bendHeight=sampleTrail(.63).y;
  const treeData=treeCandidates.filter(tree=>{
    const {x,y,z,s}=tree;
    const local=tent.worldToLocal(new THREE.Vector3(x,0,z));
    local.y=0; // Check the entire footprint, regardless of the slope below the tree.
    if(tent.geometry.boundingBox.distanceToPoint(local)<=canopyRadius*s)return false;

    // Protect both the platform and the downhill sightline to it.
    const top=tiers.at(-1);
    const treeTop=y+(top.y+top.h/2)*s;
    const tip=lookout.worldToLocal(new THREE.Vector3(x,treeTop,z));
    // Low pines farther downhill sit below the camera's line to the front edge.
    const sightline=.35+.25*Math.max(0,tip.z-.56);
    const blocksDeck=tip.z>-.55 && Math.abs(tip.x)<1.05+canopyRadius*s && tip.y>sightline;
    // Keep tall pines between the deck and trail out of the hiker's sightline.
    const blocksHiker=tip.z> -lookoutShift && tip.z<=-.55 &&
      tip.x> -1.05 && tip.x< -lookoutSide+canopyRadius*s && treeTop>bendHeight;
    if(blocksDeck||blocksHiker){
      const site=plantingSites.shift();
      if(!site)return false;
      [tree.x,tree.z]=site;
      tree.y=heightAt(tree.x,tree.z);
    }
    return true;
  });
  const dummy=new THREE.Object3D();
  const trunkGeo=new THREE.CylinderGeometry(.055,.09,.6,6),trunkMat=material('#70614a'),trunks=new THREE.InstancedMesh(trunkGeo,trunkMat,treeData.length);world.add(trunks);geometries.push(trunkGeo);
  for(const tier of tiers){
    const g=new THREE.ConeGeometry(tier.r,tier.h,6),m=material('#ffffff'),instanced=new THREE.InstancedMesh(g,m,treeData.length);instanced.castShadow=true;instanced.receiveShadow=true;world.add(instanced);geometries.push(g);
    treeData.forEach((t,i)=>{dummy.position.set(t.x,t.y+tier.y*t.s,t.z);dummy.rotation.set(0,t.rotation,0);dummy.scale.setScalar(t.s);dummy.updateMatrix();instanced.setMatrixAt(i,dummy.matrix);instanced.setColorAt(i,t.color);});
  }
  treeData.forEach((t,i)=>{dummy.position.set(t.x,t.y+.24*t.s,t.z);dummy.rotation.set(0,0,0);dummy.scale.setScalar(t.s);dummy.updateMatrix();trunks.setMatrixAt(i,dummy.matrix);});
  const rocksGeo=new THREE.DodecahedronGeometry(.30,0),rocks=new THREE.InstancedMesh(rocksGeo,rock,64);rocks.castShadow=true;rocks.receiveShadow=true;world.add(rocks);geometries.push(rocksGeo);
  for(let i=0;i<64;i++){let x,z;do{x=random()*21-10.5;z=random()*16-8.8;}while(Math.hypot(x/11,z/8.4)>1||routeDistance(x,z)<.32||deerClearings.some(d=>Math.hypot(x-d.x,z-d.z)<1.35));dummy.position.set(x,heightAt(x,z)+.07,z);dummy.rotation.set(random(),random()*6,random()*.5);dummy.scale.set(.5+random(),.35+random()*.8,.5+random());dummy.updateMatrix();rocks.setMatrixAt(i,dummy.matrix);}
  const flowersGeo=new THREE.IcosahedronGeometry(.047,0),flowers=new THREE.InstancedMesh(flowersGeo,material('#f5efcb'),100);world.add(flowers);geometries.push(flowersGeo);
  for(let i=0;i<100;i++){let x,z;do{x=random()*21-10.5;z=random()*16-8.5;}while(Math.hypot(x/11,z/8.3)>1||heightAt(x,z)>3.5);dummy.position.set(x,heightAt(x,z)+.09,z);dummy.rotation.set(0,0,0);dummy.scale.setScalar(.5+random());dummy.updateMatrix();flowers.setMatrixAt(i,dummy.matrix);}

  const tentOpening=triangularPrism(.79,.67,.012,material('#3e5342'),camp);tentOpening.position.set(0,.01,.611);
  for(const x of [-.72,.72])for(const z of [-.66,.65])beam([x,0,z],[x*.6,.45,z*.8],.012,woodLight,camp);
  // Anchor props to the rendered triangles on the slope.
  function placeOnGround(parent,name,x,z){
    const group=new THREE.Group();
    group.name=name;
    const above=parent.localToWorld(new THREE.Vector3(x,1,z));
    const [ground]=new THREE.Raycaster(above,new THREE.Vector3(0,-1,0)).intersectObject(terrain,false);
    const groundY=ground?.point.y??heightAt(above.x,above.z);
    group.position.set(x,groundY-parent.position.y,z);
    parent.add(group);
    return group;
  }

  const pit=placeOnGround(camp,'Base camp fire',1.2,0);
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4;
    const stone=mesh(new THREE.DodecahedronGeometry(.08,0),rock,pit);
    stone.position.set(Math.cos(a)*.22,.045,Math.sin(a)*.22);
    stone.rotation.y=a;
  }
  const charredWood=material('#47291c');
  for(const side of [-1,1])beam([-.16,.038,side*.08],[.16,.038,side*.08],.044,charredWood,pit);
  beam([-.065,.11,-.16],[.065,.11,.16],.037,charredWood,pit);
  const flames=mesh(new THREE.PlaneGeometry(1,1),createFlameMaterial(),pit);
  flames.visible=false;
  flames.name='Flames';
  flames.position.y=.095;
  flames.castShadow=flames.receiveShadow=false;
  const fireLight=new THREE.PointLight('#ffab55',0,3,2);
  fireLight.position.y=.32;
  pit.add(fireLight);
  const fireFadeSeconds=2;
  let fireProgress=0;
  function updateFire(time,progress){
    // Keep linear progress so a quick theme change reverses the existing fade.
    fireProgress=THREE.MathUtils.clamp(progress,0,1);
    const strength=THREE.MathUtils.smoothstep(fireProgress,0,1);
    flames.visible=strength>0;
    flames.material.uniforms.strength.value=strength;
    flames.material.uniforms.time.value=time;
    const flicker=1+.08*Math.sin(8*time)+.05*Math.sin(13.04*time)+.03*Math.sin(23*time);
    fireLight.intensity=2*flicker*strength;
  }
  beam([-.9,.08,.8],[-.35,.08,.8],.09,wood,camp);
  const lampMat=material('#fff0a5',{emissive:'#ffb75a',emissiveIntensity:.22});
  // Set the cabin beside the hiker at the story stop, with a footing on the downhill side.
  const cabin=station(1,{shift:1.45,side:1.35,markerHeight:3.1,hitRadius:1.24,hitHeight:1});
  cabin.name='Trail cabin';
  box(1.68,1.46,1.16,woodLight,cabin,0,.73,0).name='Cabin walls';
  box(1.66,.34,1.14,rock,cabin,0,-.16,0);
  const cabinRoof=triangularPrism(1.96,.58,1.40,dark,cabin);cabinRoof.position.set(0,1.45,-.70);
  for(let y=.13;y<1.45;y+=.17)box(1.69,.014,.014,wood,cabin,0,y,.584);
  box(.56,1.36,.05,wood,cabin,-.40,.69,.62).name='Cabin door';
  box(.70,.14,.26,woodLight,cabin,-.40,-.06,.70);
  for(const x of [.21,.60]){const window=box(.29,.43,.045,lampMat,cabin,x,.92,.62);windows.push(window);}
  box(.16,.60,.19,rock,cabin,.49,1.77,-.25);
  const bench=station(2);
  box(1.25,.085,.65,woodLight,bench,0,.64,0);
  for(const x of [-.5,.5])for(const z of [-.23,.23])box(.065,.63,.065,wood,bench,x,.315,z);
  const laptopMat=material('#d2dbce'),screenMat=material('#273f3c',{emissive:'#599a91',emissiveIntensity:.25});
  box(.45,.025,.30,laptopMat,bench,-.1,.70,0);const screen=box(.45,.29,.028,screenMat,bench,-.1,.84,-.13);screen.rotation.x=-.14;
  for(let i=0;i<4;i++)box(.13+i*.035,.013,.008,material(i===1?'#ddb178':'#a2c6b1'),bench,-.15,.91-i*.037,-.108);
  cylinder(.047,.11,material('#eee6cc'),bench,.36,.735,.12);box(.20,.018,.25,material('#697f60'),bench,.33,.70,-.1);
  const deck=box(1.86,.12,1.12,wood,lookout,0,.34,0);
  deck.name='Observatory deck';
  for(let i=0;i<10;i++)box(.177,.028,1.12,woodLight,lookout,(i-4.5)*.184,.414,0);
  for(const x of [-.85,.85]){
    for(const z of [-.48,.48])box(.09,1.04,.09,wood,lookout,x,-.19,z);
  }

  // A low brass pivot and three splayed legs keep the barrel silhouette clear.
  const graphite=material('#223137',{metalness:.25,roughness:.45});
  const brass=material('#e7a54b',{metalness:.32,roughness:.4});
  const enamel=material('#fff4d7',{roughness:.4});
  // Shorter optics on a standing-height tripod keep the eyepiece within reach.
  for(const [x,z] of [[-.40,.29],[.40,.29],[0,-.34]]){
    beam([x,.45,z],[x*.12,1.39,z*.12],.037,woodLight,lookout);
    beam([x,.43,z],[x*.89,.56,z*.89],.043,graphite,lookout);
  }
  cylinder(.112,.09,graphite,lookout,0,1.38,0);
  cylinder(.056,.19,brass,lookout,0,1.51,0);
  beam([0,1.61,-.12],[0,1.61,.12],.076,graphite,lookout);
  beam([0,1.61,.12],[0,1.61,.15],.05,brass,lookout);

  // Keep the optics coaxial as the refractor tilts up and slightly toward the viewer.
  const tube=new THREE.Group();
  tube.position.set(0,1.68,0);
  tube.scale.setScalar(.62);
  tube.quaternion.setFromUnitVectors(UP,new THREE.Vector3(-.8,.47,.34).normalize());
  lookout.add(tube);
  const barrel=(r,length,offset,mat)=>cylinder(r,length,mat,tube,0,offset,0,16);
  barrel(.164,1.02,.09,enamel);
  barrel(.18,.105,0,graphite);
  barrel(.175,.055,-.39,brass);
  barrel(.106,.23,-.525,graphite);
  barrel(.075,.13,-.70,brass);
  barrel(.098,.12,-.81,graphite).name='Telescope eyepiece';
  barrel(.213,.25,.695,graphite);
  barrel(.222,.056,.59,brass);
  barrel(.224,.044,.826,brass);
  barrel(.195,.02,.854,graphite);
  const glass=material('#5bc3db',{emissive:'#246b91',emissiveIntensity:.5,roughness:.15,metalness:.18});
  barrel(.166,.012,.868,glass).name='Telescope objective';
  const summit=station(4);
  const flagStand=placeOnGround(summit,'Summit flag',.66,-.36);
  const pole=cylinder(.023,1.5,wood,flagStand,0,.71,0);
  const flagGeometry=new THREE.PlaneGeometry(.58,.33,9,3),flag=mesh(flagGeometry,material('#d98b52',{side:THREE.DoubleSide}),flagStand);flag.position.set(.29,1.22,0);
  const flagBase=Float32Array.from(flagGeometry.attributes.position.array);
  // The outer edge of the cloth extends past the summit's original hit area.
  pole.userData.station=flag.userData.station=4;
  hitObjects.push(pole,flag);
  const cairn=placeOnGround(summit,'Summit cairn',.30,.12);
  let base=-.05; // Embed the bottom rock and let adjacent facets overlap slightly.
  for(let i=0;i<5;i++){
    const radius=.12-i*.013,halfHeight=.85*radius;
    const stone=mesh(new THREE.DodecahedronGeometry(radius,0),rock,cairn);
    stone.position.y=base+halfHeight;
    base+=2*halfHeight;
  }
  // Quiet atmospheric motion; it is optional and fully respects reduced motion.
  const wildlife=createWildlife(world);
  const clouds=[];
  let targetProgress=0,progress=0,night=false,paused=reducedMotion,motionTime=0,frame=0,last=performance.now(),disposed=false,dirty=true;
  const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2(),cameraTarget=new THREE.Vector3();
  function setNight(value){
    night=!!value;
    scene.fog.color.set(night?'#163337':'#e6f0e8');
    hemisphere.intensity=night?.7:1.55;
    hemisphere.color.set(night?'#a8c4df':'#f4f9ef');
    hemisphere.groundColor.set(night?'#304f46':'#526e50');
    sun.intensity=night?.72:2.15;
    sun.color.set(night?'#aac9ee':'#fff3d8');
    fill.intensity=night?.3:.40;
    renderer.toneMappingExposure=night?1.08:.96;
    lampMat.emissiveIntensity=night?1.8:.22;
    if(paused)updateFire(motionTime,night?1:0);
    hiker.setNight(night);
    dirty=true;
  }
  function resize(){const r=canvas.parentElement.getBoundingClientRect();renderer.setSize(Math.max(1,r.width),Math.max(1,r.height),false);camera.aspect=r.width/r.height;camera.updateProjectionMatrix();dirty=true;}
  function updateCamera(){const a=2.1-progress*Math.PI*1.75,r=(24-progress*2)*Math.max(1,1.6/camera.aspect);cameraTarget.set(-.5,1.5+progress*1.8,-1);camera.position.set(cameraTarget.x+Math.cos(a)*r,cameraTarget.y+12-progress*1.2,cameraTarget.z+Math.sin(a)*r);camera.lookAt(cameraTarget);}
  function render(now){
    if(disposed)return;frame=requestAnimationFrame(render);const dt=Math.min(.05,(now-last)/1000);last=now;if(document.hidden)return;
    const old=progress;progress=reducedMotion?targetProgress:THREE.MathUtils.lerp(progress,targetProgress,1-Math.exp(-dt*3));if(Math.abs(progress-targetProgress)<.0001)progress=targetProgress;
    if(paused&&!dirty&&old===progress)return;
    hiker.update(walker.advance(dt,paused));
    if(!paused){motionTime+=dt;wildlife.update(motionTime);clouds.forEach((g,i)=>g.position.x+=(.015+i*.003)*dt);const pos=flagGeometry.attributes.position;for(let i=0;i<pos.count;i++){const x=flagBase[i*3];pos.array[i*3+2]=.045*Math.sin(motionTime*2.1+x*9)*(x+.29)/.58;}pos.needsUpdate=true;flagGeometry.computeVertexNormals();}
    if(!paused && (night || fireProgress>0)){
      const step=dt/fireFadeSeconds;
      updateFire(motionTime,fireProgress+(night?step:-step));
    }
    const cameraChanged=dirty||old!==progress;
    updateCamera();
    renderer.render(scene,camera);dirty=false;
    if(cameraChanged){
      const rect=canvas.getBoundingClientRect();
      onMarkers?.(stations.map(s=>{const p=s.anchor.clone().project(camera),toward=s.group.position.clone().sub(camera.position),distance=toward.length();raycaster.set(camera.position,toward.normalize());const hit=raycaster.intersectObject(terrain,false)[0];return {index:s.index,x:(p.x*.5+.5)*rect.width,y:(-.5*p.y+.5)*rect.height,visible:p.z<1&&p.x>-1&&p.x<1&&p.y>-1&&p.y<1&&(!hit||hit.distance>distance-.8)};}),2.1-progress*Math.PI*1.75);
    }
  }
  resize();updateCamera();frame=requestAnimationFrame(render);
  return {
    setProgress(value,{walk=false}={}){targetProgress=clampProgress(value);walker.seek(targetProgress,{walk});hiker.update(walker.pose());dirty=true;},
    setNight,
    setPaused(value){paused=!!value;dirty=true;},
    setReducedMotion(value){
      reducedMotion=!!value;paused=!!value;
      if(reducedMotion)updateFire(motionTime,night?1:0);
      dirty=true;
    },
    resize,
    pick(x,y){const r=canvas.getBoundingClientRect();pointer.set((x-r.left)/r.width*2-1,-(y-r.top)/r.height*2+1);raycaster.setFromCamera(pointer,camera);return pickVisibleLandmark(raycaster,hitObjects,terrain);},
    dispose(){disposed=true;cancelAnimationFrame(frame);hiker.dispose();wildlife.dispose();scene.traverse(o=>{if(o.isMesh&&o.material){for(const m of Array.isArray(o.material)?o.material:[o.material])m.dispose();}});for(const g of new Set(geometries))g.dispose();for(const m of new Set(materials))m.dispose();renderer.dispose();},
  };
}
