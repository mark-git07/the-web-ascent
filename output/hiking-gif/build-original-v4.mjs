import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const out=path.dirname(fileURLToPath(import.meta.url));
const generated='/Users/marklyndoncarriaga/.codex/generated_images/01a244bd-714c-7ee2-b8ef-8924f0440335';
const atlas=path.join(out,'original-hiker-atlas-v4.png');
const still=path.join(out,'original-hiker-pants-v4.png');
if(!fs.existsSync(atlas))fs.copyFileSync(path.join(generated,'exec-46c20d66-48e2-4900-b8a9-db683fde166d.png'),atlas);
if(!fs.existsSync(still))fs.copyFileSync(path.join(generated,'exec-6856bfbd-15df-4581-ad12-3b47649e4097.png'),still);
for(const d of ['sprites-v4','frames-v4'])fs.mkdirSync(path.join(out,d),{recursive:true});
function magick(args,input){
 const r=spawnSync('/opt/homebrew/bin/magick',args,{input,maxBuffer:64*1024*1024});
 if(r.status!==0)throw new Error(r.stderr.toString());
 return r.stdout;
}
const w=362,h=543,anchors=[],contacts=[];
for(let i=0;i<8;i++){
 const raw=magick([atlas,'-crop',`${w}x${h}+${i%4*w}+${Math.floor(i/4)*h}`,'+repage','-depth','8','rgba:-']);
 // Keep the connected character and its antialiased edge; discard atlas speckles.
 const labels=new Int32Array(w*h),queue=new Int32Array(w*h);let label=0,biggest=0,biggestSize=0;
 for(let p=0;p<w*h;p++){
  if(labels[p]||raw[p*4+3]<96)continue;
  label++;let head=0,tail=1;queue[0]=p;labels[p]=label;
  while(head<tail){const a=queue[head++],x=a%w,y=Math.floor(a/w);
   for(let yy=Math.max(0,y-1);yy<=Math.min(h-1,y+1);yy++)for(let xx=Math.max(0,x-1);xx<=Math.min(w-1,x+1);xx++){
    const b=yy*w+xx;if(!labels[b]&&raw[b*4+3]>=96){labels[b]=label;queue[tail++]=b;}
   }
  }
  if(tail>biggestSize){biggest=label;biggestSize=tail;}
 }
 if(biggestSize<10000)throw new Error(`Incomplete sprite ${i}`);
 const edge=new Uint8Array(w*h);
 for(let p=0;p<w*h;p++)if(labels[p]===biggest){const x=p%w,y=Math.floor(p/w);for(let yy=Math.max(0,y-2);yy<=Math.min(h-1,y+2);yy++)for(let xx=Math.max(0,x-2);xx<=Math.min(w-1,x+2);xx++)edge[yy*w+xx]=1;}
 for(let p=0;p<w*h;p++)if(!edge[p])raw[p*4+3]=0;
 const file=path.join(out,'sprites-v4',`${i}.png`);
 magick(['-size',`${w}x${h}`,'-depth','8','rgba:-',file],raw);
 let sx=0,sy=0,n=0;
 for(let y=0;y<105;y++)for(let x=0;x<w;x++){const p=(y*w+x)*4;if(raw[p+3]>200&&raw[p]>180&&raw[p+1]>45&&raw[p+1]<155&&raw[p+2]<110){sx+=x;sy+=y;n++;}}
 if(n<100)throw new Error(`Missing cap in frame ${i}`);
 anchors.push({x:sx/n,y:sy/n});
 // Anchor the contact shadow to the lowest boot, rather than between the feet.
 const brown=p=>raw[p+3]>170&&raw[p]>55&&raw[p]>raw[p+1]*1.12&&raw[p+1]>raw[p+2]*1.12;
 let bootY=0;
 for(let y=330;y<h;y++)for(let x=0;x<w;x++)if(brown((y*w+x)*4))bootY=Math.max(bootY,y);
 let bx=0,bn=0;
 for(let y=Math.max(330,bootY-12);y<=bootY;y++)for(let x=0;x<w;x++)if(brown((y*w+x)*4)){bx+=x;bn++;}
 if(!bn)throw new Error(`Missing boot in frame ${i}`);
 contacts.push({x:bx/bn,y:bootY+6});
}
const bg=path.join(out,'background-960.png');
magick([path.join(out,'mountain-background.png'),'-resize','960x720!',bg]);
const files=[],count=64,ratio=960/1448;
const smooth=x=>x*x*(3-2*x);
for(let f=0;f<count;f++){
 const p=f/(count-1),i=f%8,opacity=smooth(Math.min(1,f/4,(count-1-f)/4));
 const x=(620+475*p)*ratio,y=(950-310*p)*ratio,scale=(560-210*p)*ratio/470;
 const left=Math.round(x+(40-anchors[i].x)*scale),top=Math.round(y-(500-anchors[0].y+anchors[i].y)*scale);
 const file=path.join(out,'frames-v4',`frame-${String(f).padStart(3,'0')}.png`);
 const footX=left+contacts[i].x*scale,footY=top+contacts[i].y*scale;
 magick([bg,'-fill',`rgba(33,45,35,${.20*opacity})`,'-draw',`translate ${footX},${footY} rotate -13 ellipse 0,0 ${30*scale},${4*scale} 0,360`,
  '(',path.join(out,'sprites-v4',`${i}.png`),'-resize',`${Math.round(w*scale)}x${Math.round(h*scale)}!`,'-channel','A','-evaluate','multiply',String(opacity),'+channel',')',
  '-geometry',`+${left}+${top}`,'-compose','Over','-composite','-alpha','off',file]);
 files.push(file);if(f%16===0)console.log(`Assembled ${f+1}/${count}`);
}
const palette=path.join(out,'palette-v4.png');
magick([bg,...[8,24,40,56].map(i=>files[i]),'-append','-resize','25%','+dither','-colors','256','-unique-colors',palette]);
const gif=path.join(out,'hiker-walking-uphill-v4.gif'),args=[];
for(let f=0;f<count;f++)args.push('-delay',f%2===0?'12':'13',files[f]);
magick([...args,'-loop','0','+dither','-remap',palette,'-layers','Optimize',gif]);
magick(['montage',...[8,9,10,11,12,13,14,15].map(i=>files[i]),'-thumbnail','360x270','-tile','4x2','-geometry','+4+4',path.join(out,'walk-cycle-v4.jpg')]);
console.log(JSON.stringify({gif,still,frames:count,duration:8,bytes:fs.statSync(gif).size,anchors},null,2));
