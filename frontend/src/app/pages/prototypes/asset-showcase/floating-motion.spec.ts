import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FloatingMotionOptions, FloatingMotionSystem } from './floating-motion';

function createRig(system: FloatingMotionSystem, options: Omit<FloatingMotionOptions, 'object'>) {
  const model = new THREE.Group();
  const root = system.register({ ...options, object: model });
  const manual = root.children[0] as THREE.Group;
  const idle = manual.children[0] as THREE.Group;
  return { root, manual, idle, model };
}

describe('FloatingMotionSystem', () => {
  it('keeps configured position and scale with distinct floating phases', () => {
    const system = new FloatingMotionSystem();
    const first = createRig(system, {
      id: 'one', position: { x: -1, y: 2, z: 0 }, scale: 1.5,
      floatAmplitude: 0.2, floatSpeed: 1, floatPhase: 0, rotationSpeed: 0.2,
    });
    const second = createRig(system, {
      id: 'two', position: { x: 1, y: 2, z: 0 },
      floatAmplitude: 0.2, floatSpeed: 1, floatPhase: Math.PI / 2, rotationSpeed: -0.1,
    });
    system.update(0);
    system.update(0.05);

    expect(first.root.position.x).toBe(-1);
    expect(first.root.scale.x).toBe(1.5);
    expect(first.root.position.y).toBeCloseTo(2 + Math.sin(0.05) * 0.2);
    expect(second.root.position.y).toBeCloseTo(2 + Math.sin(0.05 + Math.PI / 2) * 0.2);
    expect(first.idle.rotation.y).not.toBe(second.idle.rotation.y);
    system.dispose();
  });

  it('keeps the current orientation and stops idle movement for reduced motion', () => {
    const system = new FloatingMotionSystem();
    const rig = createRig(system, {
      id: 'one', position: { x: 0, y: 1, z: 0 }, floatAmplitude: 0.25,
      rotationSpeed: 1, idleTiltAmplitude: { x: 0.05, y: 0, z: 0.04 },
    });
    system.update(0);
    system.update(0.05);
    system.rotateBy('one', 0.3, 0.7);
    system.update(0.1);
    const idlePose = rig.idle.quaternion.clone();
    system.update(0.15, true);

    expect(rig.root.position.y).toBe(1);
    expect(rig.manual.rotation.x).toBeCloseTo(0.3);
    expect(rig.manual.rotation.y).toBeCloseTo(0.7);
    expect(rig.idle.quaternion.angleTo(idlePose)).toBeCloseTo(0);
    system.dispose();
  });

  it('composes manual orientation with reversible scroll rotation', () => {
    const system = new FloatingMotionSystem();
    const rig = createRig(system, {
      id: 'one', position: { x: -1, y: 0, z: 0 }, scrollOffset: { x: 0.5, y: -0.2, z: 0 },
      scrollRotation: { x: 0, y: 0.4, z: 0 },
    });
    system.rotateBy('one', 0.2, 0.4);
    system.update(0, true);
    expect(rig.manual.rotation.x).toBeCloseTo(0.2);
    expect(rig.manual.rotation.y).toBeCloseTo(0.4);
    expect(rig.root.position.x).toBe(-1);

    system.setScrollProgress(0.5);
    system.update(0.05, true);
    expect(rig.manual.rotation.y).toBeCloseTo(0.6);
    expect(rig.root.position.x).toBeCloseTo(-0.75);
    expect(rig.root.position.y).toBeCloseTo(-0.1);

    system.setScrollProgress(0);
    system.update(0.1, true);
    expect(rig.manual.rotation.y).toBeCloseTo(0.4);
    system.dispose();
  });

  it('continues spinning during manual input and resumes from the selected orientation', () => {
    const system = new FloatingMotionSystem();
    const speed = (2 * Math.PI) / 5;
    const rig = createRig(system, { id: 'pepper', position: { x: 0, y: 0, z: 0 }, rotationSpeed: speed });
    system.update(0);
    system.update(0.05);
    const idleBeforeDrag = rig.idle.rotation.y;
    system.rotateBy('pepper', 0.12, 0.6);
    system.update(0.1);

    expect(rig.manual.rotation.x).toBeCloseTo(0.12);
    expect(rig.manual.rotation.y).toBeCloseTo(0.6);
    expect(rig.idle.rotation.y - idleBeforeDrag).toBeCloseTo(speed * 0.05);
    system.update(0.15);
    expect(rig.manual.rotation.y).toBeCloseTo(0.6);
    expect(rig.idle.rotation.y - idleBeforeDrag).toBeCloseTo(speed * 0.1);
    system.dispose();
  });

  it('completes a full turn at the configured speed independent of frame rate', () => {
    const speed = (2 * Math.PI) / 5;
    const system = new FloatingMotionSystem();
    const rig = createRig(system, { id: 'pepper', position: { x: 0, y: 0, z: 0 }, rotationSpeed: speed });
    const initialOrientation = rig.idle.quaternion.clone();
    system.update(0);
    for (let frame = 1; frame <= 150; frame += 1) system.update(frame / 60);
    expect(initialOrientation.angleTo(rig.idle.quaternion)).toBeCloseTo(Math.PI, 3);
    for (let frame = 151; frame <= 300; frame += 1) system.update(frame / 60);
    expect(initialOrientation.angleTo(rig.idle.quaternion)).toBeCloseTo(0, 3);
    system.dispose();

    const spinForOneSecond = (framesPerSecond: number, angularSpeed: number): number => {
      const fpsSystem = new FloatingMotionSystem();
      const fpsRig = createRig(fpsSystem, { id: 'model', position: { x: 0, y: 0, z: 0 }, rotationSpeed: angularSpeed });
      fpsSystem.update(0);
      for (let frame = 1; frame <= framesPerSecond; frame += 1) fpsSystem.update(frame / framesPerSecond);
      const angle = fpsRig.idle.rotation.y;
      fpsSystem.dispose();
      return angle;
    };
    const baguetteSpeed = (2 * Math.PI) / 7;
    expect(spinForOneSecond(30, speed)).toBeCloseTo(spinForOneSecond(60, speed), 5);
    expect(spinForOneSecond(60, speed)).toBeCloseTo((2 * Math.PI) / 5, 5);
    expect(spinForOneSecond(60, baguetteSpeed)).toBeCloseTo((2 * Math.PI) / 7, 5);
  });

  it('does not jump after an offscreen or hidden-page pause', () => {
    const system = new FloatingMotionSystem();
    const rig = createRig(system, { id: 'model', position: { x: 0, y: 0, z: 0 }, rotationSpeed: 1 });
    system.update(0);
    system.update(0.1);
    const beforePause = rig.idle.quaternion.clone();
    system.resetClock();
    system.update(100);
    expect(rig.idle.quaternion.angleTo(beforePause)).toBeCloseTo(0);
    system.update(100.1);
    expect(rig.idle.rotation.y).toBeCloseTo(0.2);
    system.dispose();
  });
});
