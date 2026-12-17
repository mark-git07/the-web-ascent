import test from 'node:test';
import assert from 'node:assert/strict';
import { createIslandData } from '../src/scene/terrain.js';

const point=(data,i)=>Array.from(data.positions.slice(i*3,i*3+3));
function edges(data){
  const counts=new Map();
  for(let i=0;i<data.indices.length;i+=3)for(const [a,b] of [[0,1],[1,2],[2,0]]){
    const ia=data.indices[i+a],ib=data.indices[i+b],key=ia<ib?`${ia},${ib}`:`${ib},${ia}`;
    counts.set(key,(counts.get(key)||0)+1);
  }
  return counts;
}
test('terrain has one continuous perimeter and no holes inside the mountain',()=>{
  const {surface,boundary}=createIslandData();
  const open=[...edges(surface)].filter(([,n])=>n===1);
  assert.equal(open.length,boundary.length);
  const boundarySet=new Set(boundary);
  for(const [key] of open)for(const id of key.split(',').map(Number))assert(boundarySet.has(id));
  for(const count of edges(surface).values())assert(count===1||count===2);
  for(const value of surface.positions)assert(Number.isFinite(value));
});
test('the outer contour is smooth, with no grid-cell steps',()=>{
  const {surface,boundary}=createIslandData();
  const radii=boundary.map(i=>{const [x,,z]=point(surface,i);return Math.hypot((x+.3)/11.8,(z+.6)/9.1);});
  for(let i=0;i<boundary.length;i++){
    assert(Math.abs(radii[i]-radii[(i+1)%radii.length])<.006);
    const a=point(surface,boundary[i]),b=point(surface,boundary[(i+1)%boundary.length]);
    assert(Math.hypot(a[0]-b[0],a[2]-b[2])<.85);
  }
});
test('the fitted rim matches the terrain exactly and closes the underside',()=>{
  const {surface,rim,boundary}=createIslandData();
  for(let i=0;i<boundary.length;i++)assert.deepEqual(point(surface,boundary[i]),point(rim,i));
  const allEdges=new Map();
  for(const data of [surface,rim])for(let i=0;i<data.indices.length;i+=3)for(const [a,b] of [[0,1],[1,2],[2,0]]){
    const pa=point(data,data.indices[i+a]).join(','),pb=point(data,data.indices[i+b]).join(',');
    const key=pa<pb?`${pa}|${pb}`:`${pb}|${pa}`;allEdges.set(key,(allEdges.get(key)||0)+1);
  }
  for(const count of allEdges.values())assert.equal(count,2);
});
test('surface triangles face upward and have no degenerate faces',()=>{
  const {surface}=createIslandData();
  for(let i=0;i<surface.indices.length;i+=3){
    const a=point(surface,surface.indices[i]),b=point(surface,surface.indices[i+1]),c=point(surface,surface.indices[i+2]);
    const up=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]);
    assert(up>1e-6);
  }
});
