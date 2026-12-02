import { InjectionToken } from '@angular/core';
import * as THREE from 'three';

export interface AubergineSceneHandle {
  resize(width: number, height: number, pixelRatio: number): void;
  setRotation(x: number, y: number): void;
  render(): void;
  dispose(): void;
}

export type AubergineSceneFactory = (canvas: HTMLCanvasElement) => AubergineSceneHandle;

export const AUBERGINE_SCENE_FACTORY = new InjectionToken<AubergineSceneFactory>('AUBERGINE_SCENE_FACTORY', {
  providedIn: 'root',
  factory: () => createAubergineScene,
});

interface SkinTextures {
  color: THREE.CanvasTexture;
  detail: THREE.CanvasTexture;
}

const SKIN_WIDTH = 512;
const SKIN_HEIGHT = 1024;

function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state ^ (state >>> 15), 1 | state) + 0x6d2b79f5) | 0;
    state ^= state + Math.imul(state ^ (state >>> 7), 61 | state);
    return ((state ^ (state >>> 14)) >>> 0) / 4294967296;
  };
}

function createNoiseGrid(width: number, height: number, seed: number): Float32Array {
  const random = createRandom(seed);
  return Float32Array.from({ length: width * height }, () => random() * 2 - 1);
}

function sampleTiledNoise(grid: Float32Array, gridWidth: number, gridHeight: number, u: number, v: number): number {
  const x = u * gridWidth;
  const y = v * gridHeight;
  const xFloor = Math.floor(x);
  const yFloor = Math.floor(y);
  const x0 = xFloor % gridWidth;
  const y0 = yFloor % gridHeight;
  const x1 = (x0 + 1) % gridWidth;
  const y1 = (y0 + 1) % gridHeight;
  const tx = x - xFloor;
  const ty = y - yFloor;
  const fx = tx * tx * (3 - 2 * tx);
  const fy = ty * ty * (3 - 2 * ty);
  const a = grid[y0 * gridWidth + x0] * (1 - fx) + grid[y0 * gridWidth + x1] * fx;
  const b = grid[y1 * gridWidth + x0] * (1 - fx) + grid[y1 * gridWidth + x1] * fx;
  return a * (1 - fy) + b * fy;
}

function createSoftShadowTexture(ownerDocument: Document): THREE.CanvasTexture | null {
  const canvas = ownerDocument.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  if (!context) return null;

  const gradient = context.createRadialGradient(64, 64, 2, 64, 64, 63);
  gradient.addColorStop(0, 'rgba(32, 25, 40, 0.2)');
  gradient.addColorStop(0.46, 'rgba(45, 38, 48, 0.1)');
  gradient.addColorStop(1, 'rgba(54, 47, 54, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

function createSkinTextures(ownerDocument: Document): SkinTextures | null {
  const colorCanvas = ownerDocument.createElement('canvas');
  colorCanvas.width = SKIN_WIDTH;
  colorCanvas.height = SKIN_HEIGHT;
  const colorContext = colorCanvas.getContext('2d');
  if (!colorContext) return null;

  const detailCanvas = ownerDocument.createElement('canvas');
  detailCanvas.width = SKIN_WIDTH;
  detailCanvas.height = SKIN_HEIGHT;
  const detailContext = detailCanvas.getContext('2d');
  if (!detailContext) return null;

  const colorPixels = colorContext.createImageData(SKIN_WIDTH, SKIN_HEIGHT);
  const detailPixels = detailContext.createImageData(SKIN_WIDTH, SKIN_HEIGHT);
  const broadNoise = createNoiseGrid(12, 12, 0x18ab39);
  const middleNoise = createNoiseGrid(48, 48, 0x0c71de);
  const fineNoise = createNoiseGrid(128, 128, 0x5eeda1);

  for (let y = 0; y < SKIN_HEIGHT; y++) {
    const v = y / SKIN_HEIGHT;
    for (let x = 0; x < SKIN_WIDTH; x++) {
      const u = x / SKIN_WIDTH;
      const broad =
        sampleTiledNoise(broadNoise, 12, 12, u, v) * 0.52 +
        sampleTiledNoise(middleNoise, 48, 48, u, v) * 0.32 +
        sampleTiledNoise(fineNoise, 128, 256, u, v) * 0.12;
      const pigment = broad * 16;
      const colorOffset = (y * SKIN_WIDTH + x) * 4;
      colorPixels.data[colorOffset] = Math.max(0, Math.min(255, 47 + pigment * 0.86));
      colorPixels.data[colorOffset + 1] = Math.max(0, Math.min(255, 17 + pigment * 0.47));
      colorPixels.data[colorOffset + 2] = Math.max(0, Math.min(255, 76 + pigment * 1.22));
      colorPixels.data[colorOffset + 3] = 255;

      const detailOffset = colorOffset;
      const height = Math.max(0, Math.min(255, 212 + broad * 23));
      detailPixels.data[detailOffset] = height;
      detailPixels.data[detailOffset + 1] = height;
      detailPixels.data[detailOffset + 2] = height;
      detailPixels.data[detailOffset + 3] = 255;
    }
  }

  colorContext.putImageData(colorPixels, 0, 0);
  detailContext.putImageData(detailPixels, 0, 0);

  const random = createRandom(0x9e3779b9);

  for (let pore = 0; pore < 2800; pore++) {
    const x = random() * SKIN_WIDTH;
    const y = random() * SKIN_HEIGHT;
    const radiusX = 0.35 + random() * 0.75;
    const radiusY = radiusX * (1.15 + random() * 0.8);
    const angle = random() * 0.55;
    const dark = random() > 0.25;
    colorContext.fillStyle = dark ? 'rgba(22, 7, 39, 0.20)' : 'rgba(190, 151, 207, 0.16)';
    detailContext.fillStyle = dark ? 'rgba(15, 15, 15, 0.28)' : 'rgba(250, 250, 250, 0.20)';
    for (const wrapOffset of [-SKIN_WIDTH, 0, SKIN_WIDTH]) {
      colorContext.beginPath();
      colorContext.ellipse(x + wrapOffset, y, radiusX, radiusY, angle, 0, Math.PI * 2);
      colorContext.fill();
      detailContext.beginPath();
      detailContext.ellipse(x + wrapOffset, y, radiusX, radiusY, angle, 0, Math.PI * 2);
      detailContext.fill();
    }
  }

  const color = new THREE.CanvasTexture(colorCanvas);
  color.colorSpace = THREE.SRGBColorSpace;
  color.wrapS = THREE.RepeatWrapping;
  color.wrapT = THREE.ClampToEdgeWrapping;
  color.anisotropy = 4;
  const detail = new THREE.CanvasTexture(detailCanvas);
  detail.wrapS = THREE.RepeatWrapping;
  detail.wrapT = THREE.ClampToEdgeWrapping;
  detail.anisotropy = 4;
  return { color, detail };
}

function createAubergineBody(): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const rings = 96;
  const segments = 112;

  for (let ring = 0; ring <= rings; ring++) {
    const t = ring / rings;
    const y = (t - 0.5) * 2.55;
    const swell = Math.exp(-Math.pow((t - 0.48) / 0.25, 2));
    const profile = Math.max(0.01, Math.pow(Math.sin(Math.PI * t), 0.48) * (1.12 - 0.48 * t) * (0.96 + 0.16 * swell));
    const bendX = 0.045 * Math.sin(Math.PI * t) + 0.035 * t + 0.016 * Math.sin(Math.PI * 2 * t + 0.5);
    const bendZ = 0.025 * Math.sin(Math.PI * 2 * t + 1.3);

    for (let segment = 0; segment <= segments; segment++) {
      const u = segment / segments;
      const angle = u * Math.PI * 2;
      const organicRidge =
        1 +
        0.028 * Math.sin(3 * angle + 3.8 * t + 0.4) +
        0.016 * Math.cos(5 * angle - 2.2 * t) +
        0.008 * Math.sin(7 * angle + 6 * t);
      const shoulder = 1 - (0.12 * Math.max(0, t - 0.82)) / 0.18;
      const radius = profile * organicRidge * shoulder;
      const localNoise = 0.012 * Math.sin(angle * 2 + 4.5 * t) * Math.sin(Math.PI * t);
      const finalRadius = radius + localNoise;
      positions.push(
        bendX + Math.cos(angle) * finalRadius,
        y + 0.012 * Math.cos(angle + 1.1) * swell,
        bendZ + Math.sin(angle) * finalRadius,
      );
      uvs.push(u, 1 - t);

      if (ring < rings && segment < segments) {
        const a = ring * (segments + 1) + segment;
        const b = a + segments + 1;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }

  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createCalyxLobe(index: number): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const rows = 20;
  const columns = 10;
  const phase = index * 2.399963;
  const length = 0.48 + 0.08 * (0.5 + 0.5 * Math.sin(index * 3.1));
  const maxWidth = 0.125 + 0.025 * (0.5 + 0.5 * Math.cos(index * 2.4));
  const deepLeaf = new THREE.Color(index % 3 === 0 ? '#46613a' : '#4d6c3c');
  const lightVein = new THREE.Color('#91a052');

  for (let row = 0; row <= rows; row++) {
    const t = row / rows;
    const width = maxWidth * Math.pow(Math.sin(Math.PI * t), 0.72) * (0.94 + 0.08 * Math.sin(3 * Math.PI * t + phase));
    const centerY =
      1.19 + 0.018 * Math.sin(phase) + 0.065 * Math.sin(Math.PI * t) - (0.29 + 0.035 * Math.cos(phase)) * t;
    for (let column = 0; column <= columns; column++) {
      const across = (column / columns) * 2 - 1;
      const centerVein = 0.035 * (1 - Math.abs(across));
      const naturalFold = 0.009 * Math.sin(4 * Math.PI * t + phase) * Math.abs(across);
      const radialCurl = 0.028 * across * Math.sin(Math.PI * t);
      positions.push(0.035 + length * t + radialCurl, centerY + centerVein + naturalFold, across * width);
      uvs.push(t, (across + 1) * 0.5);

      const veinStrength = Math.exp(-Math.abs(across) * 15) * 0.38;
      const tipStrength = Math.max(0, t - 0.72) * 0.23;
      const color = deepLeaf.clone().lerp(lightVein, veinStrength + tipStrength);
      const lobeTint = 0.96 + 0.035 * Math.sin(phase + 1.7);
      colors.push(color.r * lobeTint, color.g * lobeTint, color.b * lobeTint);
      if (row < rows && column < columns) {
        const a = row * (columns + 1) + column;
        const b = a + columns + 1;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }

  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createNaturalStem(): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const tubularSegments = 48;
  const radialSegments = 12;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.01, 1.2, 0),
    new THREE.Vector3(-0.035, 1.34, 0.008),
    new THREE.Vector3(0.015, 1.48, -0.015),
    new THREE.Vector3(0.18, 1.64, 0.025),
  ]);
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const stemGreen = new THREE.Color('#596b38');
  const stemOchre = new THREE.Color('#8b7846');

  for (let ring = 0; ring <= tubularSegments; ring++) {
    const t = ring / tubularSegments;
    const center = curve.getPointAt(t);
    const taper = Math.pow(1 - t, 0.48) * 0.052 + 0.004;
    for (let segment = 0; segment <= radialSegments; segment++) {
      const u = segment / radialSegments;
      const angle = u * Math.PI * 2;
      const rib = 1 + 0.035 * Math.sin(7 * angle + 8 * t) + 0.018 * Math.sin(3 * angle - 12 * t);
      const normal = frames.normals[ring];
      const binormal = frames.binormals[ring];
      const offset = normal
        .clone()
        .multiplyScalar(Math.cos(angle) * taper * rib)
        .add(binormal.clone().multiplyScalar(Math.sin(angle) * taper * (0.9 + 0.1 * Math.sin(2 * t))));
      positions.push(center.x + offset.x, center.y + offset.y, center.z + offset.z);
      const color = stemGreen.clone().lerp(stemOchre, 0.12 + 0.26 * t + 0.06 * Math.sin(5 * angle + t * 9));
      colors.push(color.r, color.g, color.b);
      uvs.push(u, t);

      if (ring < tubularSegments && segment < radialSegments) {
        const a = ring * (radialSegments + 1) + segment;
        const b = a + radialSegments + 1;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }

  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function createAubergineScene(canvas: HTMLCanvasElement): AubergineSceneHandle {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#f5f0e6');
  const skinTextures = createSkinTextures(canvas.ownerDocument);

  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 40);
  camera.position.set(0.15, 0.16, 6.2);
  camera.lookAt(0, 0.1, 0);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'low-power' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;

  scene.add(new THREE.HemisphereLight('#fff9ec', '#766d73', 2.1));
  scene.add(new THREE.AmbientLight('#cfc6d2', 0.38));
  const keyLight = new THREE.DirectionalLight('#fff5df', 3.1);
  keyLight.position.set(-3.2, 4.5, 4.2);
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight('#dfd2e9', 1.85);
  fillLight.position.set(3, 0.7, 4.5);
  scene.add(fillLight);
  const rimLight = new THREE.DirectionalLight('#d8d1bb', 1.75);
  rimLight.position.set(2.8, 3, -4);
  scene.add(rimLight);

  const aubergine = new THREE.Group();
  const body = new THREE.Mesh(
    createAubergineBody(),
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: skinTextures?.color ?? null,
      roughnessMap: skinTextures?.detail ?? null,
      bumpMap: skinTextures?.detail ?? null,
      bumpScale: 0.009,
      roughness: 0.56,
      metalness: 0,
      clearcoat: 0.16,
      clearcoatRoughness: 0.42,
    }),
  );
  aubergine.add(body);

  const calyxMaterial = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughnessMap: skinTextures?.detail ?? null,
    bumpMap: skinTextures?.detail ?? null,
    bumpScale: 0.018,
    roughness: 0.76,
    clearcoat: 0.05,
    side: THREE.DoubleSide,
  });
  for (let index = 0; index < 7; index++) {
    const lobe = new THREE.Mesh(createCalyxLobe(index), calyxMaterial);
    lobe.rotation.y = (index / 7) * Math.PI * 2 + 0.035 * Math.sin(index * 2.1);
    lobe.rotation.x = 0.04 * Math.sin(index * 1.7);
    lobe.rotation.z = 0.025 * Math.cos(index * 2.4);
    aubergine.add(lobe);
  }

  const crownGeometry = new THREE.SphereGeometry(0.15, 28, 18);
  const crownPositions = crownGeometry.getAttribute('position');
  for (let index = 0; index < crownPositions.count; index++) {
    const x = crownPositions.getX(index);
    const y = crownPositions.getY(index);
    const z = crownPositions.getZ(index);
    const irregular =
      1 + 0.035 * Math.sin(5 * Math.atan2(z, x) + y * 5) + 0.018 * Math.cos(3 * Math.atan2(z, x) - y * 7);
    crownPositions.setXYZ(
      index,
      x * irregular,
      y * 0.62 + 1.19 + 0.012 * Math.sin(4 * Math.atan2(z, x)),
      z * irregular,
    );
  }
  crownGeometry.computeVertexNormals();
  const crownMaterial = new THREE.MeshPhysicalMaterial({
    color: '#526b36',
    roughnessMap: skinTextures?.detail ?? null,
    bumpMap: skinTextures?.detail ?? null,
    bumpScale: 0.016,
    roughness: 0.78,
    clearcoat: 0.04,
  });
  const crown = new THREE.Mesh(crownGeometry, crownMaterial);
  aubergine.add(crown);

  const stem = new THREE.Mesh(
    createNaturalStem(),
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.78,
      bumpMap: skinTextures?.detail ?? null,
      bumpScale: 0.014,
    }),
  );
  aubergine.add(stem);
  aubergine.scale.set(0.94, 1.12, 0.94);
  scene.add(aubergine);

  const shadowTexture = createSoftShadowTexture(canvas.ownerDocument);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 1.2),
    new THREE.MeshBasicMaterial({ map: shadowTexture, color: '#655b65', transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0.04, -1.45, 0);
  scene.add(shadow);

  return {
    resize(width, height, pixelRatio) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(width, height, false);
    },
    setRotation(x, y) {
      aubergine.rotation.set(x, y, 0);
    },
    render() {
      renderer.render(scene, camera);
    },
    dispose() {
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      const textures = new Set<THREE.Texture>();
      scene.traverse((object) => {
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
      textures.forEach((texture) => texture.dispose());
      materials.forEach((material) => material.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
