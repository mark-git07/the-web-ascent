import { heightAt } from '../lib/core.js';

// Concentric rings retain the low-poly surface without cutting off square cells.
export function createIslandData({segments=96,rings=28}={}){
  const cx=-.3,cz=-.6,rx=11.8,rz=9.1;
  const positions=[cx,heightAt(cx,cz),cz],indices=[];
  for(let ring=1;ring<=rings;ring++){
    const radius=ring/rings,stagger=ring%2?.5:0;
    for(let j=0;j<segments;j++){
      const angle=(j+stagger)/segments*Math.PI*2;
      const contour=1+.012*Math.sin(angle*3)+.006*Math.cos(angle*5);
      const x=cx+Math.cos(angle)*rx*radius*contour,z=cz+Math.sin(angle)*rz*radius*contour;
      const y=heightAt(x,z)+.045*Math.sin(x*11.7+z*5.1)*(1-radius);
      positions.push(x,y,z);
    }
  }
  for(let j=0;j<segments;j++)indices.push(0,1+(j+1)%segments,1+j);
  for(let ring=1;ring<rings;ring++)for(let j=0;j<segments;j++){
    const a=1+(ring-1)*segments+j,c=1+(ring-1)*segments+(j+1)%segments;
    const b=1+ring*segments+j,d=1+ring*segments+(j+1)%segments;
    indices.push(a,c,b,b,c,d);
  }
  const surface={positions:new Float32Array(positions),indices:new Uint32Array(indices)};
  const boundary=Array.from({length:segments},(_,j)=>1+(rings-1)*segments+j);
  const rimPositions=[],rimIndices=[];
  for(let layer=0;layer<3;layer++)for(const i of boundary){
    const x=surface.positions[i*3],y=surface.positions[i*3+1],z=surface.positions[i*3+2];
    if(layer===0)rimPositions.push(x,y,z);
    else {const scale=layer===1?.98:.91;rimPositions.push(cx+(x-cx)*scale,layer===1?-.68:-1.12,cz+(z-cz)*scale);}
  }
  for(let layer=0;layer<2;layer++)for(let j=0;j<segments;j++){
    const a=layer*segments+j,c=layer*segments+(j+1)%segments,b=a+segments,d=c+segments;
    rimIndices.push(a,c,b,b,c,d);
  }
  const bottomCenter=rimPositions.length/3;rimPositions.push(cx,-1.12,cz);
  for(let j=0;j<segments;j++)rimIndices.push(bottomCenter,2*segments+j,2*segments+(j+1)%segments);
  return {surface,boundary,rim:{positions:new Float32Array(rimPositions),indices:new Uint32Array(rimIndices)}};
}
