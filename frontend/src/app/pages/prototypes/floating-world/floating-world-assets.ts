export interface WorldAssetTrackPoint {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotateX: number;
  rotateY: number;
  rotateZ: number;
}

export interface WorldAssetDefinition {
  id: string;
  name: string;
  category: string;
  url: string;
  maxDimension: number;
  loadAtProgress: number;
  floatAmplitude: number;
  floatSpeed: number;
  floatPhase: number;
  rotationSpeed: number;
  scrollResponse: number;
  pointerResponse: number;
  track: readonly [WorldAssetTrackPoint, WorldAssetTrackPoint, WorldAssetTrackPoint, WorldAssetTrackPoint];
}

const point = (
  x: number,
  y: number,
  z: number,
  scale: number,
  rotateX = 0,
  rotateY = 0,
  rotateZ = 0,
): WorldAssetTrackPoint => ({
  x,
  y,
  z,
  scale,
  rotateX,
  rotateY,
  rotateZ,
});

export const FLOATING_WORLD_ASSETS: readonly WorldAssetDefinition[] = [
  {
    id: 'croissant',
    name: 'Butter croissant',
    category: 'Bakery',
    url: '/assets/models/viennoiserie/butter-croissant.glb',
    maxDimension: 1.45,
    loadAtProgress: 0,
    floatAmplitude: 0.08,
    floatSpeed: 0.46,
    floatPhase: 0.18,
    rotationSpeed: 0.035,
    scrollResponse: 1,
    pointerResponse: 0.12,
    track: [
      point(0.48, 0.42, -0.6, 0.92, 0.05, -0.2, 0.05),
      point(-0.3, -0.2, 0.85, 1.08, 0.1, 0.35, -0.05),
      point(1.15, 0.35, -2.2, 0.28, 0.2, 0.8, 0.1),
      point(-0.86, 0.15, -2.1, 0.3, -0.1, 1.3, 0.05),
    ],
  },
  {
    id: 'bread-loaf',
    name: 'Crusty bread loaf',
    category: 'Bakery',
    url: '/assets/models/bakery/crusty-bread-loaf.glb',
    maxDimension: 1.5,
    loadAtProgress: 0.2,
    floatAmplitude: 0.055,
    floatSpeed: 0.34,
    floatPhase: 2.1,
    rotationSpeed: -0.025,
    scrollResponse: 1,
    pointerResponse: 0.09,
    track: [
      point(0.34, 0.34, -2.2, 0.42, 0.1, 0.3, 0.15),
      point(-0.36, 0.32, 0.72, 0.98, 0.08, -0.35, 0.12),
      point(-1.15, -0.2, -2, 0.25, 0.2, 0.5, 0.2),
      point(0.82, 0.34, -2.3, 0.3, 0.1, 1.4, 0.2),
    ],
  },
  {
    id: 'broccoli',
    name: 'Green broccoli',
    category: 'Vegetables',
    url: '/assets/models/vegetables/green-broccoli-head.glb',
    maxDimension: 1.48,
    loadAtProgress: 0,
    floatAmplitude: 0.075,
    floatSpeed: 0.58,
    floatPhase: 3.4,
    rotationSpeed: 0.048,
    scrollResponse: 1,
    pointerResponse: 0.15,
    track: [
      point(0.38, -0.38, 0.4, 0.98, 0.08, 0.15, -0.05),
      point(-1.15, 0.22, -2, 0.3, 0.15, 0.75, 0.1),
      point(0.34, 0.08, 0.92, 1.04, -0.05, -0.35, 0.08),
      point(-1.15, 0.2, -2.2, 0.28, 0.2, 1.2, -0.1),
    ],
  },
  {
    id: 'pear',
    name: 'Green pear',
    category: 'Fruit',
    url: '/assets/models/fruits/green-pear.glb',
    maxDimension: 1.4,
    loadAtProgress: 0,
    floatAmplitude: 0.065,
    floatSpeed: 0.39,
    floatPhase: 1.45,
    rotationSpeed: -0.04,
    scrollResponse: 1,
    pointerResponse: 0.11,
    track: [
      point(0.62, -0.48, -1.45, 0.6, 0.05, 0.2, -0.08),
      point(-1.15, 0.38, -1.8, 0.28, 0.05, 1.1, 0.1),
      point(-0.36, 0.2, 0.78, 0.96, -0.12, 0.3, -0.08),
      point(-1.15, -0.3, -2.1, 0.3, 0.15, 1.5, 0.1),
    ],
  },
  {
    id: 'banana',
    name: 'Yellow banana',
    category: 'Fruit',
    url: '/assets/models/fruits/ripe-yellow-banana.glb',
    maxDimension: 1.45,
    loadAtProgress: 0.12,
    floatAmplitude: 0.07,
    floatSpeed: 0.51,
    floatPhase: 4.2,
    rotationSpeed: 0.032,
    scrollResponse: 1,
    pointerResponse: 0.1,
    track: [
      point(0.47, 0.1, -0.95, 0.68, 0.1, 1.55, 0.25),
      point(0.42, 0.34, -1.45, 0.58, -0.1, 1.8, -0.2),
      point(0.34, -0.34, 0.74, 0.86, 0.15, 1.9, 0.3),
      point(1.15, 0.38, -2.2, 0.28, 0.1, 2.4, 0.2),
    ],
  },
  {
    id: 'bell-pepper',
    name: 'Red bell pepper',
    category: 'Vegetables',
    url: '/assets/models/vegetables/red-bell-pepper.glb',
    maxDimension: 1.38,
    loadAtProgress: 0.12,
    floatAmplitude: 0.06,
    floatSpeed: 0.43,
    floatPhase: 5.1,
    rotationSpeed: -0.03,
    scrollResponse: 1,
    pointerResponse: 0.14,
    track: [
      point(0.55, 0.66, -1, 0.52, 0.06, 0.1, -0.08),
      point(-0.42, -0.34, -1.3, 0.54, -0.1, 0.55, 0.1),
      point(0.38, -0.34, 0.82, 0.91, 0.05, -0.25, 0.12),
      point(-1.15, -0.5, -1.2, 0.4, 0.12, 1.1, 0.05),
    ],
  },
  {
    id: 'grocery-bag',
    name: 'Grocery bag',
    category: 'Shopping',
    url: '/assets/models/shopping/grocery-bag.glb',
    maxDimension: 1.4,
    loadAtProgress: 0.46,
    floatAmplitude: 0.045,
    floatSpeed: 0.3,
    floatPhase: 0.95,
    rotationSpeed: 0.024,
    scrollResponse: 1,
    pointerResponse: 0.08,
    track: [
      point(0.45, 0.02, -2.3, 0.48, 0.02, -0.12, 0.03),
      point(0.45, 0.18, -1.6, 0.55, 0.02, 0.24, 0.03),
      point(0.43, -0.12, 0.9, 1.05, 0.02, -0.3, 0.03),
      point(0.55, -0.48, -0.2, 0.7, 0.02, 0.42, 0.03),
    ],
  },
  {
    id: 'cheeseburger',
    name: 'Cheeseburger',
    category: 'Prepared food',
    url: '/assets/models/prepared-food/classic-cheeseburger.glb',
    maxDimension: 1.42,
    loadAtProgress: 0.72,
    floatAmplitude: 0.085,
    floatSpeed: 0.36,
    floatPhase: 2.75,
    rotationSpeed: 0.04,
    scrollResponse: 1,
    pointerResponse: 0.1,
    track: [
      point(-0.42, -0.18, -2.1, 0.46, 0.06, -0.25, 0.08),
      point(-0.42, 0.25, -1.8, 0.48, -0.08, 0.42, -0.06),
      point(-1.15, 0.32, -2.2, 0.24, 0.1, 0.7, 0.04),
      point(0.4, -0.12, 1.12, 1.1, -0.06, 0.35, 0.04),
    ],
  },
  {
    id: 'pizza',
    name: 'Pepperoni pizza',
    category: 'Prepared food',
    url: '/assets/models/prepared-food/pepperoni-pizza.glb',
    maxDimension: 1.5,
    loadAtProgress: 0.72,
    floatAmplitude: 0.04,
    floatSpeed: 0.28,
    floatPhase: 3.8,
    rotationSpeed: -0.025,
    scrollResponse: 1,
    pointerResponse: 0.08,
    track: [
      point(0.36, 0.34, -1.8, 0.56, -0.3, -0.2, -0.2),
      point(-0.36, 0.29, -2, 0.55, -0.1, 0.35, -0.2),
      point(-1.15, 0.35, -2.1, 0.26, 0.08, 0.4, -0.2),
      point(0.48, 0.45, 0.9, 0.9, 1.45, 0.45, -0.12),
    ],
  },
];
