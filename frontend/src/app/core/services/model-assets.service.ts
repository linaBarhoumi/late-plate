import { Injectable } from '@angular/core';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export interface ModelAssetOptions {
  /** Uniformly scale the longest source dimension to this many world units. */
  maxDimension?: number;
  /** Position the normalized model's bottom-center at this world position. */
  position?: THREE.Vector3Like;
}

export interface ModelAssetInstance {
  readonly object: THREE.Group;
  readonly dimensions: THREE.Vector3;
  clone(options?: ModelAssetOptions): ModelAssetInstance;
  dispose(): void;
}

const DEFAULT_MAX_DIMENSION = 1.35;

function cloneObjectWithOwnedResources(source: THREE.Object3D): THREE.Object3D {
  const clone = source.clone(true);
  const geometries = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
  const materials = new Map<THREE.Material, THREE.Material>();
  const textures = new Map<THREE.Texture, THREE.Texture>();

  clone.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;

    if (!geometries.has(mesh.geometry)) geometries.set(mesh.geometry, mesh.geometry.clone());
    mesh.geometry = geometries.get(mesh.geometry)!;

    const cloneMaterial = (material: THREE.Material): THREE.Material => {
      let owned = materials.get(material);
      if (!owned) {
        owned = material.clone();
        materials.set(material, owned);
        for (const [key, value] of Object.entries(material)) {
          if (!value || typeof value !== 'object' || !('isTexture' in value) || !value.isTexture) continue;
          const texture = value as THREE.Texture;
          let ownedTexture = textures.get(texture);
          if (!ownedTexture) {
            ownedTexture = texture.clone();
            textures.set(texture, ownedTexture);
          }
          Reflect.set(owned, key, ownedTexture);
        }
      }
      return owned;
    };

    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(cloneMaterial) : cloneMaterial(mesh.material);
  });
  return clone;
}

function disposeObjectResources(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    geometries.add(mesh.geometry);
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      materials.add(material);
      for (const value of Object.values(material)) {
        if (value && typeof value === 'object' && 'isTexture' in value && value.isTexture)
          textures.add(value as THREE.Texture);
      }
    }
  });

  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
  textures.forEach((texture) => texture.dispose());
}

function createInstance(source: THREE.Object3D, options: ModelAssetOptions): ModelAssetInstance {
  const model = new THREE.Group();
  const ownedSource = source;
  model.add(ownedSource);

  const bounds = new THREE.Box3().setFromObject(ownedSource);
  if (bounds.isEmpty()) {
    disposeObjectResources(model);
    throw new Error('The GLB model contains no renderable geometry.');
  }

  const sourceSize = bounds.getSize(new THREE.Vector3());
  const dimensions = sourceSize.clone();
  const maxDimension = Math.max(0.001, options.maxDimension ?? DEFAULT_MAX_DIMENSION);
  const scale = maxDimension / Math.max(sourceSize.x, sourceSize.y, sourceSize.z);
  const center = bounds.getCenter(new THREE.Vector3());
  const position = options.position ?? { x: 0, y: 0, z: 0 };
  model.scale.setScalar(scale);
  model.position.set(position.x - center.x * scale, position.y - bounds.min.y * scale, position.z - center.z * scale);
  dimensions.multiplyScalar(scale);

  let disposed = false;
  return {
    object: model,
    dimensions,
    clone(cloneOptions = options) {
      if (disposed) throw new Error('Cannot clone a disposed model instance.');
      return createInstance(cloneObjectWithOwnedResources(ownedSource), cloneOptions);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      disposeObjectResources(model);
      model.clear();
    },
  };
}

@Injectable({ providedIn: 'root' })
export class ModelAssetsService {
  private readonly loader = new GLTFLoader();

  async load(url: string, options: ModelAssetOptions = {}): Promise<ModelAssetInstance> {
    const gltf = await this.loader.loadAsync(url);
    try {
      return createInstance(gltf.scene, options);
    } catch (error) {
      disposeObjectResources(gltf.scene);
      throw error;
    }
  }
}
