import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ModelAssetsService } from './model-assets.service';

function makeScene(): THREE.Group {
  const scene = new THREE.Group();
  const texture = new THREE.DataTexture(new Uint8Array([255, 120, 80, 255]), 1, 1);
  texture.needsUpdate = true;
  const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.8 });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 4, 2), material);
  mesh.name = 'test-model';
  scene.add(mesh);
  return scene;
}

describe('ModelAssetsService', () => {
  afterEach(() => vi.restoreAllMocks());

  it('loads a GLB scene and normalizes its longest dimension to the requested size and position', async () => {
    const load = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue({ scene: makeScene() } as never);
    const instance = await new ModelAssetsService().load('/assets/models/test.glb', {
      maxDimension: 2,
      position: { x: 2, y: 3, z: 4 },
    });
    const bounds = new THREE.Box3().setFromObject(instance.object);

    expect(load).toHaveBeenCalledWith('/assets/models/test.glb');
    expect(instance.dimensions.toArray()).toEqual([1, 2, 1]);
    expect(bounds.min.y).toBeCloseTo(3);
    expect(bounds.getCenter(new THREE.Vector3()).x).toBeCloseTo(2);
    instance.dispose();
  });

  it('propagates loading failures for the caller to present and retry', async () => {
    vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockRejectedValue(new Error('network error'));
    await expect(new ModelAssetsService().load('/missing.glb')).rejects.toThrow('network error');
  });

  it('clones geometry, materials and textures so each instance owns disposable resources', async () => {
    vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue({ scene: makeScene() } as never);
    const original = await new ModelAssetsService().load('/assets/models/test.glb');
    const copy = original.clone({ maxDimension: 0.5, position: { x: -2, y: 1, z: 0 } });
    const originalMesh = original.object.children[0].children[0] as THREE.Mesh;
    const copyMesh = copy.object.children[0].children[0] as THREE.Mesh;
    const originalMaterial = originalMesh.material as THREE.MeshStandardMaterial;
    const copyMaterial = copyMesh.material as THREE.MeshStandardMaterial;

    expect(copy.object).not.toBe(original.object);
    expect(copyMesh.geometry).not.toBe(originalMesh.geometry);
    expect(copyMaterial).not.toBe(originalMaterial);
    expect(copyMaterial.map).not.toBe(originalMaterial.map);
    expect(copy.dimensions.y).toBeCloseTo(0.5);
    expect(copy.object.position.x).toBeCloseTo(-2);
    expect(() => original.dispose()).not.toThrow();
    expect(() => copy.dispose()).not.toThrow();
    expect(() => original.clone()).toThrow('Cannot clone a disposed model instance.');
  });

  it('disposes each owned resource once even when cleanup is called repeatedly', async () => {
    const scene = makeScene();
    const geometry = (scene.children[0] as THREE.Mesh).geometry;
    const material = (scene.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial;
    const geometryDispose = vi.spyOn(geometry, 'dispose');
    const materialDispose = vi.spyOn(material, 'dispose');
    const textureDispose = vi.spyOn(material.map!, 'dispose');
    vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue({ scene } as never);
    const instance = await new ModelAssetsService().load('/assets/models/test.glb');

    instance.dispose();
    instance.dispose();
    expect(geometryDispose).toHaveBeenCalledTimes(1);
    expect(materialDispose).toHaveBeenCalledTimes(1);
    expect(textureDispose).toHaveBeenCalledTimes(1);
  });
});
