import test from 'node:test';
import assert from 'node:assert/strict';
import { wheelProgressDelta } from '../src/lib/controls.js';
test('wheel steps are gentle, bounded, and consistent across event units',()=>{
  const notch=wheelProgressDelta({deltaY:120,deltaX:0,deltaMode:0});
  assert(notch>0&&notch<.03);
  assert.equal(wheelProgressDelta({deltaY:7.5,deltaMode:1}),notch);
  assert.equal(wheelProgressDelta({deltaY:-120}),-notch);
  assert(wheelProgressDelta({deltaY:10000})<.05);
  assert.equal(wheelProgressDelta({deltaY:0}),0);
});
