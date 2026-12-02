import * as THREE from 'three';

export interface WorldKeyframe {
  progress: number;
  position: THREE.Vector3Like;
  rotation?: THREE.Vector3Like;
  scale?: number;
}

export interface FloatingWorldEntryOptions {
  id: string;
  object: THREE.Object3D;
  keyframes: WorldKeyframe[];
  floatAmplitude?: number;
  floatSpeed?: number;
  floatPhase?: number;
  rotationSpeed?: number;
  scrollResponse?: number;
  pointerResponse?: number;
}

interface MotionEntry extends Required<Omit<FloatingWorldEntryOptions, 'object' | 'keyframes'>> {
  object: THREE.Object3D;
  keyframes: WorldKeyframe[];
  baseScale: THREE.Vector3;
}

export class FloatingWorldMotion {
  private readonly entries = new Map<string, MotionEntry>();
  private scrollProgress = 0;
  private pointerX = 0;
  private pointerY = 0;
  private halfWidth = 1;
  private halfHeight = 1;

  register(options: FloatingWorldEntryOptions): void {
    if (this.entries.has(options.id)) throw new Error(`A world object already exists for "${options.id}".`);
    const keyframes = this.normalizeKeyframes(options.keyframes);
    const entry: MotionEntry = {
      ...options,
      keyframes,
      floatAmplitude: options.floatAmplitude ?? 0.06,
      floatSpeed: options.floatSpeed ?? 0.5,
      floatPhase: options.floatPhase ?? 0,
      rotationSpeed: options.rotationSpeed ?? 0.05,
      scrollResponse: THREE.MathUtils.clamp(options.scrollResponse ?? 1, 0, 1),
      pointerResponse: Math.max(0, options.pointerResponse ?? 0),
      baseScale: options.object.scale.clone(),
    };
    this.entries.set(entry.id, entry);
  }

  setKeyframes(id: string, keyframes: WorldKeyframe[]): void {
    this.get(id).keyframes = this.normalizeKeyframes(keyframes);
  }

  unregister(id: string): void {
    this.entries.delete(id);
  }

  setScrollProgress(progress: number): void {
    this.scrollProgress = THREE.MathUtils.clamp(progress, 0, 1);
  }

  setPointerInfluence(x: number, y: number): void {
    this.pointerX = THREE.MathUtils.clamp(x, -1, 1);
    this.pointerY = THREE.MathUtils.clamp(y, -1, 1);
  }

  setViewportHalfExtents(width: number, height: number): void {
    this.halfWidth = Math.max(0.001, width);
    this.halfHeight = Math.max(0.001, height);
  }

  update(timeSeconds: number, reducedMotion = false): void {
    for (const entry of this.entries.values()) {
      const progress = entry.scrollResponse * this.scrollProgress;
      const frame = this.sample(entry.keyframes, progress);
      const float = reducedMotion
        ? 0
        : Math.sin(timeSeconds * entry.floatSpeed + entry.floatPhase) * entry.floatAmplitude;
      const response = entry.pointerResponse;
      const pointerWorldX = this.pointerX * this.halfWidth;
      const pointerWorldY = this.pointerY * this.halfHeight;
      const awayX = frame.position.x - pointerWorldX;
      const awayY = frame.position.y - pointerWorldY;
      const directionX = awayX / this.halfWidth;
      const directionY = awayY / this.halfHeight;
      const distance = Math.hypot(directionX, directionY);
      const proximity = Math.max(0, 1 - distance / 0.7);
      const influence = reducedMotion ? 0 : response * proximity;
      entry.object.position.set(
        frame.position.x + (distance > 0 ? (directionX / distance) * influence : 0),
        frame.position.y + float + (distance > 0 ? (directionY / distance) * influence : 0),
        frame.position.z,
      );
      const rotation = frame.rotation ?? { x: 0, y: 0, z: 0 };
      entry.object.rotation.set(
        rotation.x,
        rotation.y + (reducedMotion ? 0 : timeSeconds * entry.rotationSpeed),
        rotation.z,
      );
      const scale = frame.scale ?? 1;
      entry.object.scale.set(entry.baseScale.x * scale, entry.baseScale.y * scale, entry.baseScale.z * scale);
    }
  }

  dispose(): void {
    this.entries.clear();
    this.scrollProgress = 0;
    this.pointerX = 0;
    this.pointerY = 0;
    this.halfWidth = 1;
    this.halfHeight = 1;
  }

  private normalizeKeyframes(frames: WorldKeyframe[]): WorldKeyframe[] {
    if (!frames.length) throw new Error('A floating world object needs at least one keyframe.');
    return frames
      .map((frame) => ({ ...frame, progress: THREE.MathUtils.clamp(frame.progress, 0, 1) }))
      .sort((left, right) => left.progress - right.progress);
  }

  private sample(frames: WorldKeyframe[], progress: number): WorldKeyframe {
    if (progress <= frames[0].progress) return frames[0];
    const last = frames[frames.length - 1];
    if (progress >= last.progress) return last;

    for (let index = 0; index < frames.length - 1; index++) {
      const start = frames[index];
      const end = frames[index + 1];
      if (progress > end.progress) continue;
      const raw = (progress - start.progress) / Math.max(0.0001, end.progress - start.progress);
      const amount = raw * raw * (3 - 2 * raw);
      const lerp = (from: number, to: number): number => THREE.MathUtils.lerp(from, to, amount);
      const startRotation = start.rotation ?? { x: 0, y: 0, z: 0 };
      const endRotation = end.rotation ?? { x: 0, y: 0, z: 0 };
      return {
        progress,
        position: {
          x: lerp(start.position.x, end.position.x),
          y: lerp(start.position.y, end.position.y),
          z: lerp(start.position.z, end.position.z),
        },
        rotation: {
          x: lerp(startRotation.x, endRotation.x),
          y: lerp(startRotation.y, endRotation.y),
          z: lerp(startRotation.z, endRotation.z),
        },
        scale: lerp(start.scale ?? 1, end.scale ?? 1),
      };
    }
    return last;
  }

  private get(id: string): MotionEntry {
    const entry = this.entries.get(id);
    if (!entry) throw new Error(`No world object is registered for "${id}".`);
    return entry;
  }
}
