import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FloatingWorldMotion, WorldKeyframe } from './floating-world-motion';

const keyframes: WorldKeyframe[] = [
  { progress: 0, position: { x: -2, y: 0, z: -2 }, rotation: { x: 0, y: 0, z: 0 }, scale: 0.5 },
  { progress: 0.5, position: { x: 0, y: 1, z: 1 }, rotation: { x: 0, y: 1, z: 0 }, scale: 1 },
  { progress: 1, position: { x: 2, y: 0, z: -1 }, rotation: { x: 0, y: 2, z: 0 }, scale: 0.7 },
];

describe('FloatingWorldMotion', () => {
  it('smoothly interpolates position, depth, rotation and scale from scroll progress', () => {
    const system = new FloatingWorldMotion();
    const object = new THREE.Group();
    system.register({ id: 'pear', object, keyframes, floatAmplitude: 0, rotationSpeed: 0 });

    system.setScrollProgress(0.5);
    system.update(3, true);
    expect(object.position.toArray()).toEqual([0, 1, 1]);
    expect(object.rotation.y).toBeCloseTo(1);
    expect(object.scale.x).toBeCloseTo(1);

    system.setScrollProgress(0);
    system.update(3, true);
    expect(object.position.toArray()).toEqual([-2, 0, -2]);
    expect(object.scale.x).toBeCloseTo(0.5);
    system.dispose();
  });

  it('keeps independent float phases and rotation speeds for separate objects', () => {
    const system = new FloatingWorldMotion();
    const first = new THREE.Group();
    const second = new THREE.Group();
    system.register({
      id: 'first',
      object: first,
      keyframes,
      floatAmplitude: 0.2,
      floatSpeed: 1,
      floatPhase: 0,
      rotationSpeed: 0.2,
    });
    system.register({
      id: 'second',
      object: second,
      keyframes,
      floatAmplitude: 0.2,
      floatSpeed: 1,
      floatPhase: Math.PI / 2,
      rotationSpeed: -0.1,
    });
    system.update(0.5);

    expect(first.position.y).not.toBeCloseTo(second.position.y);
    expect(first.rotation.y).not.toBeCloseTo(second.rotation.y);
    system.dispose();
  });

  it('disables idle movement for reduced motion while retaining scroll-driven transitions', () => {
    const system = new FloatingWorldMotion();
    const object = new THREE.Group();
    system.register({ id: 'croissant', object, keyframes, floatAmplitude: 0.3, rotationSpeed: 1 });
    system.setScrollProgress(1);
    system.update(9, true);

    expect(object.position.toArray()).toEqual([2, 0, -1]);
    expect(object.rotation.y).toBeCloseTo(2);
    expect(object.scale.x).toBeCloseTo(0.7);
    system.dispose();
  });

  it('applies subtle pointer influence only to nearby objects and clears it for reduced motion', () => {
    const system = new FloatingWorldMotion();
    const nearby = new THREE.Group();
    const distant = new THREE.Group();
    const nearFrames: WorldKeyframe[] = [{ progress: 0, position: { x: 0.15, y: 0, z: 0 } }];
    const farFrames: WorldKeyframe[] = [{ progress: 0, position: { x: 1.6, y: 0, z: 0 } }];
    system.register({
      id: 'near',
      object: nearby,
      keyframes: nearFrames,
      floatAmplitude: 0,
      pointerResponse: 0.15,
      rotationSpeed: 0,
    });
    system.register({
      id: 'far',
      object: distant,
      keyframes: farFrames,
      floatAmplitude: 0,
      pointerResponse: 0.15,
      rotationSpeed: 0,
    });
    system.setViewportHalfExtents(2, 4);
    system.setPointerInfluence(0, 0);
    system.update(0);

    expect(nearby.position.x).toBeGreaterThan(0.15);
    expect(distant.position.x).toBeCloseTo(1.6);
    system.update(0, true);
    expect(nearby.position.x).toBeCloseTo(0.15);
    system.dispose();
  });
});
