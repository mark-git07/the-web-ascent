import test from 'node:test';
import assert from 'node:assert/strict';
import { clampProgress, nearestStop, stepProgress, sampleTrail, safeExternalUrl, readTheme } from '../src/lib/core.js';

const stops=[0,.23,.48,.73,1];
test('progress clamps and rejects non-finite navigation values',()=>{
 assert.equal(clampProgress(-.5),0);assert.equal(clampProgress(1.5),1);
 assert.equal(clampProgress(NaN),0);assert.equal(clampProgress(Infinity),0);assert.equal(clampProgress(.4),.4);
});
test('chapter selection and keyboard steps respect both ends',()=>{
 assert.equal(nearestStop(.45,stops),2);assert.equal(nearestStop(1,stops),4);
 assert.equal(stepProgress(0,-1,stops),0);assert.equal(stepProgress(1,1,stops),1);
 assert.equal(stepProgress(.23,1,stops),.48);assert.equal(stepProgress(.48,-1,stops),.23);
});
test('the complete mountain trail has finite coordinates and approaches the summit',()=>{
 for(let i=0;i<=100;i++){const p=sampleTrail(i/100);for(const v of [p.x,p.y,p.z])assert(Number.isFinite(v));}
 assert(sampleTrail(1).y>sampleTrail(0).y+3);
 assert.deepEqual(sampleTrail(-1),sampleTrail(0));assert.deepEqual(sampleTrail(2),sampleTrail(1));
});
test('external links allow only web protocols',()=>{
 assert.equal(safeExternalUrl('javascript:alert(1)'),null);assert.equal(safeExternalUrl('data:text/html,x'),null);
 assert.equal(safeExternalUrl(''),null);assert.equal(safeExternalUrl('https://example.com'),'https://example.com/');
});
test('theme storage can be blocked or unavailable',()=>{
 assert.equal(readTheme(null),'day');assert.equal(readTheme({getItem(){throw Error('blocked');}}),'day');
 assert.equal(readTheme({getItem(){return 'night';}}),'night');assert.equal(readTheme({getItem(){return 'anything';}}),'day');
});
