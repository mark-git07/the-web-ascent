import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const out=path.dirname(fileURLToPath(import.meta.url));
const pi=Math.PI;
const add=(a,b)=>a.map((x,i)=>x+b[i]);
function project([x,y,z],ox,oy){return [ox+150+240*(-.768*x+.640*z),oy+500-240*(.277*x+.901*y+.332*z)];}
let art=['<svg xmlns="http://www.w3.org/2000/svg" width="1448" height="1086" viewBox="0 0 1448 1086"><rect width="1448" height="1086" fill="white"/>'];
for(let frame=0;frame<8;frame++){
 const phase=frame/8,ox=frame%4*362,oy=Math.floor(frame/4)*543;
 const P=p=>project(p,ox,oy);
 const line=(a,b,color,width=10)=>{const [x1,y1]=P(a),[x2,y2]=P(b);art.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`);};
 const dot=(p,r,color)=>{const [x,y]=P(p);art.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`);};
 let legs=[],arms=[];
 for(let sideIndex=0;sideIndex<2;sideIndex++){
  const side=sideIndex===0?-1:1,p=(phase+sideIndex*.5)%1;
  let z,lift=0;
  if(p<.6){z=.34*(.5-p/.6);}else{const u=(p-.6)/.4;z=.34*(-.5+u*u*(3-2*u));lift=.14*Math.sin(pi*u);}
  const hip=[side*.125,.982,.01],ankle=[side*.125,.125+.06*z+lift,z];
  const dy=ankle[1]-hip[1],dz=ankle[2]-hip[2],d=Math.hypot(dy,dz),along=(.46**2-.45**2+d*d)/(2*d),bend=Math.sqrt(.46**2-along**2);
  const knee=[side*.125,hip[1]+dy/d*along+dz/d*bend,hip[2]+dz/d*along-dy/d*bend];
  legs.push({hip,knee,ankle,toe:add(ankle,[0,-.12,.21])});
  const swing=-.36*Math.cos(2*pi*p),flex=.98+.24*Math.sin(2*pi*p-.35);
  const shoulder=[side*.305,1.54,.10],elbow=add(shoulder,[side*.035,-.30*Math.cos(swing),.30*Math.sin(swing)]),wrist=add(elbow,[side*.012,-.28*Math.cos(swing+flex),.28*Math.sin(swing+flex)]);
  arms.push({shoulder,elbow,wrist});
 }
 for(const i of [1,0]){const l=legs[i];line(l.hip,l.knee,'#283648',15);line(l.knee,l.ankle,'#283648',13);line(l.ankle,l.toe,'#8f6038',13);dot(l.knee,6,'#17212f');}
 line(legs[0].hip,legs[1].hip,'#555',9);line([0,.982,.01],[0,1.61,.10],'#777',11);line(arms[0].shoulder,arms[1].shoulder,'#777',9);
 for(const i of [1,0]){const a=arms[i];line(a.shoulder,a.elbow,'#2766ad',13);line(a.elbow,a.wrist,'#2766ad',11);dot(a.elbow,6,'#17477c');dot(a.wrist,7,'#e6af83');}
 line([0,1.61,.10],[0,1.94,.16],'#777',10);dot([0,1.94,.16],25,'#ef6d48');
}
art.push('</svg>');
fs.writeFileSync(path.join(out,'pose-guide-v4.svg'),art.join(''));
const r=spawnSync('/opt/homebrew/bin/magick',[path.join(out,'pose-guide-v4.svg'),path.join(out,'pose-guide-v4.png')],{encoding:'utf8'});
if(r.status!==0)throw new Error(r.stderr);
console.log('Created eight-pose anatomical guide');
