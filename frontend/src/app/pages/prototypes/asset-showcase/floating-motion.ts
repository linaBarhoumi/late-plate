import * as THREE from 'three';

export interface FloatingMotionOptions {
  id: string;
  object: THREE.Object3D;
  position: THREE.Vector3Like;
  scale?: number;
  floatAmplitude?: number;
  floatSpeed?: number;
  floatPhase?: number;
  /** Continuous idle yaw speed in radians per second. */
  rotationSpeed?: number;
  /** Small natural X/Z rocking, independent from the user's chosen orientation. */
  idleTiltAmplitude?: THREE.Vector3Like;
  /** World-space position change at scroll progress 1. Reserved for the later floating-world phase. */
  scrollOffset?: THREE.Vector3Like;
  /** Additional orientation at scroll progress 1, independent of manual rotation. */
  scrollRotation?: THREE.Vector3Like;
}

interface MotionEntry extends Required<Omit<FloatingMotionOptions, 'object'>> {
  object: THREE.Object3D;
  manualObject: THREE.Object3D;
  idleObject: THREE.Object3D;
  tiltObject: THREE.Object3D;
  userRotationX: number;
  userRotationY: number;
  idleElapsed: number;
}

export class FloatingMotionSystem {
  private readonly entries = new Map<string, MotionEntry>();
  private scrollProgress = 0;
  private lastUpdateTime: number | null = null;

  register(options: FloatingMotionOptions): THREE.Object3D {
    if (this.entries.has(options.id)) throw new Error(`A motion entry already exists for "${options.id}".`);
    const model = options.object;
    const parent = model.parent;
    const modelScale = model.scale.clone().multiplyScalar(options.scale ?? 1);
    const initialRotation = model.rotation.clone();
    parent?.remove(model);
    const object = new THREE.Group();
    const manualObject = new THREE.Group();
    const idleObject = new THREE.Group();
    const tiltObject = new THREE.Group();
    object.add(manualObject);
    manualObject.add(idleObject);
    idleObject.add(tiltObject);
    tiltObject.add(model);
    object.scale.copy(modelScale);
    manualObject.rotation.copy(initialRotation);
    model.position.set(0, 0, 0);
    model.scale.setScalar(1);
    model.rotation.set(0, 0, 0);
    parent?.add(object);

    const entry: MotionEntry = {
      id: options.id,
      object,
      manualObject,
      idleObject,
      tiltObject,
      position: { ...options.position },
      scale: options.scale ?? 1,
      floatAmplitude: options.floatAmplitude ?? 0.045,
      floatSpeed: options.floatSpeed ?? 0.7,
      floatPhase: options.floatPhase ?? 0,
      rotationSpeed: options.rotationSpeed ?? 0.08,
      idleTiltAmplitude: options.idleTiltAmplitude ?? { x: 0, y: 0, z: 0 },
      scrollOffset: options.scrollOffset ?? { x: 0, y: 0, z: 0 },
      scrollRotation: options.scrollRotation ?? { x: 0, y: 0, z: 0 },
      userRotationX: initialRotation.x,
      userRotationY: initialRotation.y,
      idleElapsed: 0,
    };
    this.entries.set(options.id, entry);
    return object;
  }

  unregister(id: string): void {
    this.entries.delete(id);
  }

  setRotation(id: string, x: number, y: number): void {
    const entry = this.get(id);
    entry.userRotationX = x;
    entry.userRotationY = y;
  }

  setPosition(id: string, position: THREE.Vector3Like): void {
    const entry = this.get(id);
    entry.position = { ...position };
  }

  rotateBy(id: string, deltaX: number, deltaY: number): void {
    const entry = this.get(id);
    entry.userRotationX += deltaX;
    entry.userRotationY += deltaY;
  }

  resetRotation(id: string): void {
    this.setRotation(id, 0, 0);
  }

  setScrollProgress(progress: number): void {
    this.scrollProgress = THREE.MathUtils.clamp(progress, 0, 1);
  }

  resetClock(): void {
    this.lastUpdateTime = null;
  }

  update(timeSeconds: number, reducedMotion = false): void {
    const frameDelta = this.lastUpdateTime === null ? 0 : Math.max(0, timeSeconds - this.lastUpdateTime);
    const elapsed = frameDelta > 0.25 ? 0 : frameDelta;
    this.lastUpdateTime = timeSeconds;
    for (const entry of this.entries.values()) {
      const activeElapsed = reducedMotion ? 0 : elapsed;
      entry.idleElapsed += activeElapsed;
      const float = reducedMotion
        ? 0
        : Math.sin(entry.idleElapsed * entry.floatSpeed + entry.floatPhase) * entry.floatAmplitude;
      const scroll = entry.scrollOffset;
      const scrollRotation = entry.scrollRotation;
      entry.object.position.set(
        entry.position.x + scroll.x * this.scrollProgress,
        entry.position.y + float + scroll.y * this.scrollProgress,
        entry.position.z + scroll.z * this.scrollProgress,
      );
      const tilt = entry.idleTiltAmplitude;
      if (!reducedMotion) {
        entry.idleObject.rotateY(entry.rotationSpeed * activeElapsed);
        entry.tiltObject.rotation.x = Math.sin(entry.idleElapsed * entry.rotationSpeed * 0.73 + entry.floatPhase + 1.1) * tilt.x;
        entry.tiltObject.rotation.z = Math.sin(entry.idleElapsed * entry.rotationSpeed * 0.61 + entry.floatPhase + 2.4) * tilt.z;
      }
      entry.manualObject.rotation.set(
        entry.userRotationX + scrollRotation.x * this.scrollProgress,
        entry.userRotationY + scrollRotation.y * this.scrollProgress,
        scrollRotation.z * this.scrollProgress,
      );
    }
  }

  dispose(): void {
    this.entries.clear();
    this.scrollProgress = 0;
    this.lastUpdateTime = null;
  }

  private get(id: string): MotionEntry {
    const entry = this.entries.get(id);
    if (!entry) throw new Error(`No motion entry is registered for "${id}".`);
    return entry;
  }
}
