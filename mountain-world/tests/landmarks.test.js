import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/scene/vendor/three.module.js';
import { pickVisibleLandmark } from '../src/scene/world.js';
test('a mountain blocks clicks on a landmark behind it',()=>{
  const mountain=new THREE.Mesh(new THREE.PlaneGeometry(10,10),new THREE.MeshBasicMaterial());mountain.position.z=2;mountain.updateMatrixWorld();
  const landmark=new THREE.Mesh(new THREE.SphereGeometry(.5,8,6),new THREE.MeshBasicMaterial());landmark.userData.station=2;landmark.updateMatrixWorld();
  const raycaster=new THREE.Raycaster(new THREE.Vector3(0,0,5),new THREE.Vector3(0,0,-1));
  assert.equal(pickVisibleLandmark(raycaster,[landmark],mountain),null);
  mountain.position.x=20;mountain.updateMatrixWorld();assert.equal(pickVisibleLandmark(raycaster,[landmark],mountain),2);
});
