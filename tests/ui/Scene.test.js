import { fireEvent, screen, within, waitFor } from '@testing-library/dom';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { mount, setReducedMotion } from './setup.js';
import { Box3, Matrix4, Raycaster, Vector3 } from '../../src/scene/vendor/three.module.js';
import { sampleTrail } from '../../src/lib/core.js';

// JSDOM has no GPU. Keep the actual scene, gait, and geometry code; replace only
// the WebGL boundary and browser layout/frame APIs with observable resources.
const gpu=vi.hoisted(()=>({active:new Set(),fail:false,lastScene:null}));
vi.mock('../../src/scene/vendor/three.module.js',async importOriginal=>{
  const three=await importOriginal();
  return {...three,WebGLRenderer:class {
    constructor(){if(gpu.fail)throw new Error('WebGL unavailable');this.shadowMap={};gpu.active.add(this);}
    setPixelRatio(){}
    setSize(){}
    render(scene,camera){camera.updateMatrixWorld();gpu.lastScene=scene;gpu.camera=camera;}
    dispose(){gpu.active.delete(this);}
  }};
});
let frames,observers,nextFrame;
beforeEach(()=>{
  window.history.replaceState({},'','/');gpu.fail=false;gpu.lastScene=null;
  frames=new Map();observers=new Set();nextFrame=0;
  vi.stubGlobal('requestAnimationFrame',callback=>{frames.set(++nextFrame,callback);return nextFrame;});
  vi.stubGlobal('cancelAnimationFrame',id=>frames.delete(id));
  vi.stubGlobal('ResizeObserver',class {
    observe(){observers.add(this);}
    disconnect(){observers.delete(this);}
  });
  vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockImplementation(()=>({x:0,y:0,left:0,top:0,right:1000,bottom:600,width:1000,height:600}));
});
afterEach(()=>{vi.unstubAllGlobals();});
async function ready(){await waitFor(()=>expect(document.querySelector('#loading-status').hidden).toBe(true));expect(gpu.active.size).toBe(1);}
function frame(now=performance.now()+16){const pending=[...frames.values()];frames.clear();for(const callback of pending)callback(now);}
function pageEvent(type,persisted){const event=new Event(type);Object.defineProperty(event,'persisted',{value:persisted});fireEvent(window,event);}

test('The Astro homepage owns one scene and navigation does not replace its resources',async()=>{
  const view=mount();await ready();const resource=[...gpu.active][0];
  fireEvent.click(screen.getByRole('button',{name:'Explore The work',exact:true}));frame();
  expect(screen.getByRole('slider').value).toBe('480');
  expect(gpu.active.has(resource)).toBe(true);expect(gpu.active.size).toBe(1);
  expect(gpu.lastScene.getObjectByName('Uphill hiker')).toBeTruthy();
  view.unmount();expect(gpu.active.size).toBe(0);expect(frames.size).toBe(0);expect(observers.size).toBe(0);
});
test('navigation and theme changes made during loading reach the real scene',async()=>{
  const view=mount();
  fireEvent.click(screen.getByRole('button',{name:'Explore The work',exact:true}));
  fireEvent.click(screen.getByRole('button',{name:'Switch to night'}));
  await ready();frame();
  const hiker=gpu.lastScene.getObjectByName('Uphill hiker'),position=sampleTrail(.48);
  expect(hiker.position.x).toBeCloseTo(position.x,5);expect(hiker.position.z).toBeCloseTo(position.z,5);
  frame(performance.now()+2100);
  expect(gpu.lastScene.fog.color.getHexString()).toBe('163337');
  view.unmount();expect(gpu.active.size).toBe(0);
});
test('unmount during the async scene import leaves no GPU or frame resources',async()=>{
  const view=mount();view.unmount();
  await import('../../src/scene/world.js');
  expect(gpu.active.size).toBe(0);expect(frames.size).toBe(0);expect(observers.size).toBe(0);
});
test('context loss releases the scene and keeps chapter navigation usable',async()=>{
  const view=mount();await ready();
  fireEvent(document.querySelector('canvas'),new Event('webglcontextlost',{cancelable:true}));
  expect(gpu.active.size).toBe(0);expect(frames.size).toBe(0);expect(observers.size).toBe(0);
  expect(screen.getByAltText('A green mountain landscape with a winding trail and a hiker').hidden).toBe(false);
  fireEvent.click(screen.getByRole('button',{name:'Explore The work',exact:true}));
  expect(screen.getByRole('heading',{name:'Built with a little intention.'}).textContent).toBe('Built with a little intention.');view.unmount();
});
test('a failed WebGL initialization falls back to usable portfolio content',async()=>{
  gpu.fail=true;const warning=vi.spyOn(console,'warn').mockImplementation(()=>{}),view=mount();
  await waitFor(()=>expect(document.querySelector('#announcement').textContent).toContain('unavailable'));
  expect(screen.getByAltText('A green mountain landscape with a winding trail and a hiker').hidden).toBe(false);
  expect(gpu.active.size).toBe(0);expect(frames.size).toBe(0);
  fireEvent.click(screen.getByRole('button',{name:'Contact',exact:true}));
  expect(screen.getByRole('dialog').open).toBe(true);expect(within(screen.getByRole('dialog')).getByRole('heading').textContent).toBe('The next chapter starts here.');
  view.unmount();warning.mockRestore();
});
test('back-forward cache preserves the scene, while leaving the page frees it',async()=>{
  const view=mount();await ready();const resource=[...gpu.active][0];
  pageEvent('pagehide',true);pageEvent('pageshow',true);
  expect(gpu.active.has(resource)).toBe(true);expect(gpu.active.size).toBe(1);
  pageEvent('pagehide',false);expect(gpu.active.size).toBe(0);expect(frames.size).toBe(0);expect(observers.size).toBe(0);
  view.unmount();
});

test('the tent at Base camp stays clear of tree trunks and branches', async () => {
  mount();
  await ready();
  frame();
  const scene = gpu.lastScene;
  scene.updateMatrixWorld(true);
  const tent = scene.getObjectByName('Base camp tent');
  const bounds = tent.geometry.boundingBox;
  const trees = scene.getObjectsByProperty('isInstancedMesh', true).filter(mesh =>
    ['CylinderGeometry', 'ConeGeometry'].includes(mesh.geometry.type));
  expect(trees.length).toBeGreaterThan(0);
  const matrix = new Matrix4();
  const center = new Vector3();
  for (const mesh of trees) {
    const { radius, radiusBottom } = mesh.geometry.parameters;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      center.setFromMatrixPosition(matrix).applyMatrix4(mesh.matrixWorld);
      tent.worldToLocal(center);
      const dx = Math.max(0, bounds.min.x - center.x, center.x - bounds.max.x);
      const dz = Math.max(0, bounds.min.z - center.z, center.z - bounds.max.z);
      expect(Math.hypot(dx, dz), `Tree ${i} overlaps the tent`).toBeGreaterThan((radius ?? radiusBottom) * matrix.getMaxScaleOnAxis());
    }
  }
});

function sceneClock() {
  let now = Math.ceil(performance.now());
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  frame(now);
  return ms => {
    // The scene caps each simulation step at 50 ms.
    const end = now + ms;
    while (now < end) {
      now = Math.min(now + 50, end);
      frame(now);
    }
  };
}

test('the campfire stays grounded and its flames and light respect motion controls', async () => {
  mount();
  await ready();
  const advance = sceneClock();
  const scene = gpu.lastScene;
  scene.updateMatrixWorld(true);
  const pit = scene.getObjectByName('Base camp fire');
  expect(pit).toBeDefined();
  const center = pit.getWorldPosition(new Vector3());
  const down = new Raycaster(center.clone().add(new Vector3(0, 1, 0)), new Vector3(0, -1, 0));
  expect(down.intersectObject(scene.getObjectByName('Mountain surface'))[0].point.y).toBeCloseTo(center.y, 4);

  const flames = pit.getObjectByName('Flames');
  const light = pit.getObjectByProperty('isPointLight', true);
  const snapshot = () => [flames.material.uniforms.time.value, light.intensity];
  expect(flames.visible).toBe(false);
  expect(light.intensity).toBe(0);
  fireEvent.click(screen.getByRole('button', { name: 'Switch to night' }));
  advance(2000);
  expect(flames.visible).toBe(true);
  expect(light.intensity).toBeGreaterThan(0);
  const initial = snapshot();
  advance(50);
  const burning = snapshot();
  expect(burning[0]).toBeGreaterThan(initial[0]);
  expect(burning[1]).not.toBe(initial[1]);
  fireEvent.click(screen.getByRole('button', { name: 'Pause ambient motion' }));
  advance(50);
  expect(snapshot()).toEqual(burning);
  fireEvent.click(screen.getByRole('button', { name: 'Resume ambient motion' }));
  setReducedMotion(true);
  fireEvent.click(screen.getByRole('button', { name: 'Switch to day' }));
  advance(50);
  expect(flames.visible).toBe(false);
  expect(light.intensity).toBe(0);
  fireEvent.click(screen.getByRole('button', { name: 'Switch to night' }));
  advance(50);
  expect(snapshot()).toEqual(burning);
});

test('campfire fades in and out over two seconds and reverses from its current strength', async () => {
  mount();
  await ready();
  const advance = sceneClock();
  const pit = gpu.lastScene.getObjectByName('Base camp fire');
  const flames = pit.getObjectByName('Flames');
  const light = pit.getObjectByProperty('isPointLight', true);
  const strength = () => flames.material.uniforms.strength.value;
  const toggle = theme => fireEvent.click(screen.getByRole('button', { name: 'Switch to ' + theme }));
  toggle('night');
  advance(1000);
  expect(strength()).toBeCloseTo(.5);
  expect(light.intensity).toBeGreaterThan(.8);
  expect(light.intensity).toBeLessThan(1.2);
  advance(1000);
  expect(strength()).toBe(1);
  toggle('day');
  advance(1000);
  expect(strength()).toBeCloseTo(.5);
  expect(flames.visible).toBe(true);
  toggle('night');
  advance(50);
  expect(strength()).toBeGreaterThan(.5);
  expect(strength()).toBeLessThan(.55);
  toggle('day');
  advance(1050);
  expect(strength()).toBe(0);
  expect(flames.visible).toBe(false);
  expect(light.intensity).toBe(0);
});

test('the sky, mountain and lights share the fire fade through a reversal', async () => {
  mount();
  await ready();
  const advance = sceneClock();
  const scene = gpu.lastScene;
  const sky = () => Number(document.documentElement.style.getPropertyValue('--night'));
  const sun = scene.getObjectByProperty('isDirectionalLight', true);
  const fire = scene.getObjectByName('Flames').material.uniforms.strength;
  const toggle = theme => fireEvent.click(screen.getByRole('button', { name: 'Switch to ' + theme }));
  toggle('night');
  advance(1000);
  expect(sky()).toBeCloseTo(.5);
  expect(fire.value).toBeCloseTo(sky());
  expect(sun.intensity).toBeCloseTo((2.15 + .72) / 2);
  expect(scene.fog.color.getHexString()).not.toBe('163337');
  expect(scene.fog.color.getHexString()).not.toBe('e6f0e8');
  expect(scene.getObjectByProperty('isSpotLight', true).intensity).toBeCloseTo(3.5);
  toggle('day');
  advance(50);
  expect(sky()).toBeLessThan(.5);
  expect(sky()).toBeGreaterThan(.45);
  expect(fire.value).toBeCloseTo(sky());
  advance(950);
  expect(sky()).toBe(0);
  expect(scene.fog.color.getHexString()).toBe('e6f0e8');
  expect(sun.intensity).toBeCloseTo(2.15);
  toggle('night');
  advance(400);
  setReducedMotion(true);
  expect(sky()).toBe(1);
  expect(scene.fog.color.getHexString()).toBe('163337');
  expect(fire.value).toBe(1);
});

test('the fallback sky fades without WebGL and stops when the page unmounts', () => {
  window.history.replaceState({}, '', '/?view=lite');
  const view = mount();
  const advance = sceneClock();
  fireEvent.click(screen.getByRole('button', { name: 'Switch to night' }));
  advance(1000);
  expect(Number(document.documentElement.style.getPropertyValue('--night'))).toBeCloseTo(.5);
  view.unmount();
  expect(frames.size).toBe(0);
  expect(document.documentElement.style.getPropertyValue('--night')).toBe('');
});

test('the night flashlight follows the hand and lights the way ahead', async () => {
  localStorage.setItem('ascent-theme', 'night');
  mount();
  await ready();
  const advance = sceneClock();
  const hiker = gpu.lastScene.getObjectByName('Uphill hiker');
  const hand = hiker.getObjectByName('Right hand');
  const flashlight = hiker.getObjectByName('Flashlight');
  expect(flashlight).toBeDefined();
  const light = flashlight.getObjectByProperty('isSpotLight', true);
  expect(light.intensity).toBeGreaterThan(0);
  const position = object => object.getWorldPosition(new Vector3());
  const start = position(light);
  for (const chapter of ['Base camp', 'The story', 'Beyond work', 'The next chapter']) {
    fireEvent.click(screen.getByRole('button', { name: 'Explore ' + chapter }));
    frame();
    gpu.lastScene.updateMatrixWorld(true);
    expect(position(flashlight).distanceTo(position(hand))).toBeLessThan(.01);
    const direction = position(light.target).sub(position(light)).normalize();
    expect(direction.dot(hiker.getWorldDirection(new Vector3()))).toBeGreaterThan(.5);
    expect(direction.y).toBeLessThan(0);
  }
  expect(position(light).distanceTo(start)).toBeGreaterThan(1);
  fireEvent.click(screen.getByRole('button', { name: 'Switch to day' }));
  advance(1000);
  expect(light.intensity).toBeCloseTo(3.5);
  advance(1000);
  expect(light.intensity).toBe(0);
  expect(hiker.getObjectByName('Flashlight')).toBeUndefined();
});

test('the cabin doorway fits the hiker and the walls leave the trail clear', async () => {
  mount();
  await ready();
  fireEvent.click(screen.getByRole('button', { name: 'Explore The story' }));
  frame();
  const scene = gpu.lastScene;
  scene.updateMatrixWorld(true);
  const walls = scene.getObjectByName('Cabin walls');
  const door = scene.getObjectByName('Cabin door');
  const size = object => new Box3().setFromObject(object, true).getSize(new Vector3());
  const hiker = size(scene.getObjectByName('Uphill hiker'));
  expect(size(door).y).toBeGreaterThan(hiker.y);
  const { width, depth } = walls.geometry.parameters;
  for (let i = 0; i <= 1000; i++) {
    const { x, z } = sampleTrail(i / 1000);
    const local = walls.worldToLocal(new Vector3(x, 0, z));
    const dx = Math.max(0, Math.abs(local.x) - width / 2);
    const dz = Math.max(0, Math.abs(local.z) - depth / 2);
    expect(Math.hypot(dx, dz)).toBeGreaterThan(.22);
  }
});

test('the Beyond work camera has a clear view of the deck and angled telescope', async () => {
  setReducedMotion(true);
  mount();
  await ready();
  fireEvent.click(screen.getByRole('button', { name: 'Explore Beyond work' }));
  frame();
  const scene = gpu.lastScene;
  scene.updateMatrixWorld(true);
  const hit = scene.getObjectsByProperty('isMesh', true).find(mesh => mesh.userData.station === 3);
  const trees = scene.getObjectsByProperty('isInstancedMesh', true).filter(mesh =>
    ['CylinderGeometry', 'ConeGeometry'].includes(mesh.geometry.type));
  const camera = gpu.camera.position;
  function expectClear(point) {
    const direction = point.clone().sub(camera);
    const ray = new Raycaster(camera, direction.clone().normalize(), 0, direction.length());
    expect(ray.intersectObjects(trees, false).length).toBe(0);
  }
  expectClear(hit.position);
  const lens = scene.getObjectByName('Telescope objective').getWorldPosition(new Vector3());
  const eye = scene.getObjectByName('Telescope eyepiece').getWorldPosition(new Vector3());
  expect(lens.y - eye.y).toBeGreaterThan(.45);
  const hiker = new Box3().setFromObject(scene.getObjectByName('Uphill hiker'), true);
  const hikerHeight = hiker.max.y - hiker.min.y;
  const deck = scene.getObjectByName('Observatory deck');
  const { width, depth } = deck.geometry.parameters;
  for (let i = 0; i <= 1000; i++) {
    const { x, y, z } = sampleTrail(i / 1000);
    const local = deck.worldToLocal(new Vector3(x, y, z));
    const dx = Math.max(0, Math.abs(local.x) - width / 2);
    const dz = Math.max(0, Math.abs(local.z) - depth / 2);
    expect(Math.hypot(dx, dz), `Deck crosses trail at ${i / 10}%`).toBeGreaterThan(.44);
  }
  const floor = deck.localToWorld(new Vector3(0, .088, 0));
  expect(lens.distanceTo(eye)).toBeGreaterThan(1);
  expect(lens.distanceTo(eye)).toBeLessThan(hikerHeight * .85);
  expect(eye.y - floor.y).toBeGreaterThan(hikerHeight * .75);
  expect(eye.y - floor.y).toBeLessThan(hikerHeight * .95);
  for (let i = 0; i <= 8; i++) expectClear(eye.clone().lerp(lens, i / 8));
  for (const x of [-.7, 0, .7]) expectClear(deck.localToWorld(new Vector3(x, .06, .45)));
});

test.each([
  [1000, 600],
  [495, 450],
  [720, 900],
])('the observatory stays clear of the hiker throughout the approach at %i × %i', async (width, height) => {
  vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockImplementation(() => new DOMRect(0, 0, width, height));
  setReducedMotion(true);
  mount();
  await ready();
  const slider = screen.getByRole('slider');
  const point = new Vector3();
  function projectedBounds(group) {
    const bounds = new Box3();
    group.traverse(object => {
      if (!object.isMesh) return;
      const vertices = object.geometry.attributes.position;
      for (let i = 0; i < vertices.count; i++) {
        point.fromBufferAttribute(vertices, i).applyMatrix4(object.matrixWorld).project(gpu.camera);
        bounds.expandByPoint(point);
      }
    });
    return bounds;
  }
  frame();
  const trees = gpu.lastScene.getObjectsByProperty('isInstancedMesh', true).filter(mesh =>
    ['CylinderGeometry', 'ConeGeometry'].includes(mesh.geometry.type));
  const walker = gpu.lastScene.getObjectByName('Uphill hiker');
  for (let value = 600; value <= 730; value++) {
    fireEvent.input(slider, { target: { value } });
    frame();
    gpu.lastScene.updateMatrixWorld(true);
    const hiker = projectedBounds(walker);
    for (const height of [.1, .65, 1.15]) {
      const direction = walker.position.clone().add(new Vector3(0, height, 0)).sub(gpu.camera.position);
      const ray = new Raycaster(gpu.camera.position, direction.clone().normalize(), 0, direction.length());
      expect(ray.intersectObjects(trees, false), `Tree hides hiker at ${value / 10}%`).toHaveLength(0);
    }
    const lookout = projectedBounds(gpu.lastScene.getObjectByName('Observatory deck').parent);
    expect(Math.max(hiker.min.y - lookout.max.y, hiker.min.x - lookout.max.x,
      lookout.min.x - hiker.max.x), `Hiker obscured at ${value / 10}%`).toBeGreaterThan(0);
  }
});

test('on a narrow screen the neighboring label stays clear of Beyond work', async () => {
  setReducedMotion(true);
  vi.stubGlobal('innerWidth', 375);
  vi.stubGlobal('innerHeight', 812);
  vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockImplementation(function () {
    if (this.matches('.story')) return new DOMRect(24, 112, 327, 270);
    return new DOMRect(-60, 249, 495, 450);
  });
  mount();
  await ready();
  fireEvent.click(screen.getByRole('button', { name: 'Explore Beyond work' }));
  frame();
  expect(screen.getByRole('button', { name: 'Open Beyond work landmark' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Open The work landmark' })).toBeNull();
});

test('the summit cairn rests on the slope with no gaps between stones', async () => {
  mount();
  await ready();
  frame();
  const scene = gpu.lastScene;
  scene.updateMatrixWorld(true);
  const stones = scene.getObjectByName('Summit cairn').children;
  expect(stones).toHaveLength(5);

  const center = stones[0].getWorldPosition(new Vector3());
  const down = new Raycaster(center.clone().add(new Vector3(0, 2, 0)), new Vector3(0, -1, 0));
  const ground = down.intersectObject(scene.getObjectByName('Mountain surface'), false)[0].point.y;
  const bounds = stones.map(stone => new Box3().setFromObject(stone, true));
  expect(bounds[0].min.y).toBeLessThanOrEqual(ground);
  expect(bounds[0].max.y).toBeGreaterThan(ground);
  for (let i = 1; i < stones.length; i++) {
    expect(bounds[i].min.y).toBeLessThanOrEqual(bounds[i - 1].max.y);
    expect(bounds[i].max.y).toBeGreaterThan(bounds[i - 1].max.y);
  }
});

test('the summit flag and pole clear the hiker on screen and meet the terrain', async () => {
  setReducedMotion(true);
  mount();
  await ready();
  fireEvent.click(screen.getByRole('button', { name: 'Explore The next chapter' }));
  frame();
  const scene = gpu.lastScene;
  scene.updateMatrixWorld(true);
  const summit = scene.getObjectByName('Summit cairn').parent;
  const pole = summit.getObjectsByProperty('isMesh', true).find(m => m.geometry.type === 'CylinderGeometry');
  const flag = summit.getObjectsByProperty('isMesh', true).find(m => m.geometry.type === 'PlaneGeometry');
  const screenBounds = object => new Box3().setFromObject(object, true)
    .applyMatrix4(gpu.camera.matrixWorldInverse).applyMatrix4(gpu.camera.projectionMatrix);
  const hiker = screenBounds(scene.getObjectByName('Uphill hiker'));
  for (const part of [pole, flag]) {
    expect(screenBounds(part).min.x).toBeGreaterThan(hiker.max.x);
  }
  const center = pole.getWorldPosition(new Vector3());
  const down = new Raycaster(center, new Vector3(0, -1, 0));
  const ground = down.intersectObject(scene.getObjectByName('Mountain surface'), false)[0].point.y;
  expect(new Box3().setFromObject(pole, true).min.y).toBeLessThanOrEqual(ground);
});
