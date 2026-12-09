import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/assets/models');
const point = (x, y, z) => [x, y, z];
const subtract = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const length = (vector) => Math.hypot(vector[0], vector[1], vector[2]);
const normalize = (vector) => {
  const magnitude = length(vector);
  return magnitude > 1e-8 ? vector.map((value) => value / magnitude) : [0, 1, 0];
};

function createPart(name, color) {
  return { name, color, positions: [], normals: [] };
}

function triangle(part, a, b, c, normalHint) {
  const normal = normalize(cross(subtract(b, a), subtract(c, a)));
  if (normalHint && dot(normal, normalHint) < 0) {
    [b, c] = [c, b];
    normal.splice(0, 3, ...normalize(cross(subtract(b, a), subtract(c, a))));
  }
  if (length(cross(subtract(b, a), subtract(c, a))) < 1e-8) return;
  for (const vertex of [a, b, c]) {
    part.positions.push(...vertex);
    part.normals.push(...normal);
  }
}

function quad(part, a, b, c, d, normalHint) {
  triangle(part, a, b, c, normalHint);
  triangle(part, a, c, d, normalHint);
}

function addEllipsoid(part, center, radii, segments = 14, rings = 9) {
  const vertices = [];
  for (let ring = 0; ring <= rings; ring++) {
    const latitude = (ring / rings) * Math.PI;
    const row = [];
    for (let segment = 0; segment <= segments; segment++) {
      const longitude = (segment / segments) * Math.PI * 2;
      row.push(point(
        center[0] + Math.sin(latitude) * Math.cos(longitude) * radii[0],
        center[1] + Math.cos(latitude) * radii[1],
        center[2] + Math.sin(latitude) * Math.sin(longitude) * radii[2],
      ));
    }
    vertices.push(row);
  }

  for (let ring = 0; ring < rings; ring++) {
    for (let segment = 0; segment < segments; segment++) {
      const a = vertices[ring][segment];
      const b = vertices[ring + 1][segment];
      const c = vertices[ring][segment + 1];
      const d = vertices[ring + 1][segment + 1];
      const midpoint = point((a[0] + d[0]) / 2, (a[1] + d[1]) / 2, (a[2] + d[2]) / 2);
      const normalHint = point(
        (midpoint[0] - center[0]) / (radii[0] * radii[0]),
        (midpoint[1] - center[1]) / (radii[1] * radii[1]),
        (midpoint[2] - center[2]) / (radii[2] * radii[2]),
      );
      quad(part, a, b, d, c, normalHint);
    }
  }
}

function addCylinder(part, center, radiusTop, radiusBottom, height, segments = 16) {
  const bottomY = center[1] - height / 2;
  const topY = center[1] + height / 2;
  const bottom = [];
  const top = [];
  for (let segment = 0; segment <= segments; segment++) {
    const angle = (segment / segments) * Math.PI * 2;
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    bottom.push(point(center[0] + cosine * radiusBottom, bottomY, center[2] + sine * radiusBottom));
    top.push(point(center[0] + cosine * radiusTop, topY, center[2] + sine * radiusTop));
  }

  for (let segment = 0; segment < segments; segment++) {
    const angle = ((segment + 0.5) / segments) * Math.PI * 2;
    const radial = point(Math.cos(angle), 0, Math.sin(angle));
    quad(part, bottom[segment], bottom[segment + 1], top[segment + 1], top[segment], radial);
    triangle(part, point(center[0], bottomY, center[2]), bottom[segment + 1], bottom[segment], point(0, -1, 0));
    triangle(part, point(center[0], topY, center[2]), top[segment], top[segment + 1], point(0, 1, 0));
  }
}

function addLathe(part, profile, segments = 16) {
  const rings = profile.map(({ y, radius }) =>
    Array.from({ length: segments + 1 }, (_, segment) => {
      const angle = (segment / segments) * Math.PI * 2;
      return point(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    }),
  );
  for (let ring = 0; ring < profile.length - 1; ring++) {
    for (let segment = 0; segment < segments; segment++) {
      const a = rings[ring][segment];
      const b = rings[ring + 1][segment];
      const c = rings[ring][segment + 1];
      const d = rings[ring + 1][segment + 1];
      const angle = ((segment + 0.5) / segments) * Math.PI * 2;
      const radialSlope = (profile[ring].radius - profile[ring + 1].radius) /
        Math.max(0.001, profile[ring + 1].y - profile[ring].y);
      quad(part, a, b, d, c, point(Math.cos(angle), radialSlope, Math.sin(angle)));
    }
  }
}

function addCurvedTube(part, curve, radiusAt, segments = 28, radialSegments = 9) {
  const rings = [];
  const centers = [];
  for (let segment = 0; segment <= segments; segment++) {
    const t = segment / segments;
    const center = curve(t);
    centers.push(center);
    const previous = curve(Math.max(0, t - 0.002));
    const next = curve(Math.min(1, t + 0.002));
    const tangent = normalize(subtract(next, previous));
    const inPlane = normalize(point(-tangent[1], tangent[0], 0));
    const radius = radiusAt(t);
    rings.push(Array.from({ length: radialSegments + 1 }, (_, side) => {
      const angle = (side / radialSegments) * Math.PI * 2;
      return point(
        center[0] + (inPlane[0] * Math.cos(angle)) * radius,
        center[1] + (inPlane[1] * Math.cos(angle)) * radius,
        center[2] + Math.sin(angle) * radius,
      );
    }));
  }

  for (let segment = 0; segment < segments; segment++) {
    for (let side = 0; side < radialSegments; side++) {
      const angle = ((side + 0.5) / radialSegments) * Math.PI * 2;
      const tangentStart = curve((segment + 0.5) / segments - 0.002);
      const tangentEnd = curve((segment + 0.5) / segments + 0.002);
      const tangent = normalize(subtract(tangentEnd, tangentStart));
      const inPlane = normalize(point(-tangent[1], tangent[0], 0));
      const radial = point(
        inPlane[0] * Math.cos(angle),
        inPlane[1] * Math.cos(angle),
        Math.sin(angle),
      );
      quad(
        part,
        rings[segment][side],
        rings[segment + 1][side],
        rings[segment + 1][side + 1],
        rings[segment][side + 1],
        radial,
      );
    }
  }

  const startTangent = normalize(subtract(curve(0.002), curve(0)));
  const endTangent = normalize(subtract(curve(1), curve(0.998)));
  for (let side = 0; side < radialSegments; side++) {
    triangle(part, centers[0], rings[0][side + 1], rings[0][side], point(-startTangent[0], -startTangent[1], -startTangent[2]));
    triangle(part, centers[segments], rings[segments][side], rings[segments][side + 1], endTangent);
  }
}

function addBagBody(part) {
  const frontBottomLeft = point(-0.4, -0.56, 0.27);
  const frontBottomRight = point(0.4, -0.56, 0.27);
  const frontTopRight = point(0.52, 0.38, 0.27);
  const frontTopLeft = point(-0.52, 0.38, 0.27);
  const backBottomLeft = point(-0.4, -0.56, -0.27);
  const backBottomRight = point(0.4, -0.56, -0.27);
  const backTopRight = point(0.52, 0.38, -0.27);
  const backTopLeft = point(-0.52, 0.38, -0.27);
  quad(part, frontBottomLeft, frontBottomRight, frontTopRight, frontTopLeft, point(0, 0, 1));
  quad(part, backBottomRight, backBottomLeft, backTopLeft, backTopRight, point(0, 0, -1));
  quad(part, frontBottomRight, backBottomRight, backTopRight, frontTopRight, point(1, 0, 0));
  quad(part, backBottomLeft, frontBottomLeft, frontTopLeft, backTopLeft, point(-1, 0, 0));
  quad(part, frontBottomLeft, backBottomLeft, backBottomRight, frontBottomRight, point(0, -1, 0));
}

function makeModels() {
  const models = [];

  let croissant = [
    createPart('Croissant', '#d99b58'),
    createPart('Toasted folds', '#b86f3e'),
  ];
  addCurvedTube(croissant[0], (t) => point(-0.72 + 1.44 * t, -0.08 + 0.5 * Math.sin(Math.PI * t), 0), (t) => 0.105 + 0.07 * Math.sin(Math.PI * t));
  for (const t of [0.31, 0.5, 0.69]) {
    const x = -0.72 + 1.44 * t;
    const y = -0.08 + 0.5 * Math.sin(Math.PI * t);
    addEllipsoid(croissant[1], point(x, y, 0.095), point(0.12, 0.055, 0.025), 9, 5);
  }
  models.push({ file: 'viennoiserie/butter-croissant.glb', name: 'Butter croissant', parts: croissant });

  const loaf = [createPart('Crusty loaf', '#c8894d'), createPart('Scored crust', '#e3b777')];
  addEllipsoid(loaf[0], point(0, 0, 0), point(0.86, 0.34, 0.38), 16, 10);
  for (const x of [-0.42, -0.14, 0.14, 0.42]) {
    addEllipsoid(loaf[1], point(x, 0.28, 0.03), point(0.075, 0.024, 0.2), 8, 4);
  }
  models.push({ file: 'bakery/crusty-bread-loaf.glb', name: 'Crusty bread loaf', parts: loaf });

  const broccoli = [
    createPart('Stem', '#91a55c'),
    createPart('Broccoli florets', '#557b42'),
    createPart('Lighter florets', '#6f914e'),
  ];
  addCylinder(broccoli[0], point(0, -0.28, 0), 0.12, 0.17, 0.62, 12);
  const florets = [
    [-0.28, 0.2, 0, 0.27], [0.28, 0.2, 0, 0.27], [0, 0.3, 0.24, 0.25],
    [0, 0.3, -0.24, 0.25], [-0.15, 0.47, 0.12, 0.27], [0.16, 0.47, -0.08, 0.27],
    [0, 0.61, 0.02, 0.24],
  ];
  florets.forEach(([x, y, z, radius], index) => {
    addEllipsoid(broccoli[index % 2 === 0 ? 1 : 2], point(x, y, z), point(radius, radius, radius), 10, 7);
  });
  models.push({ file: 'vegetables/green-broccoli-head.glb', name: 'Broccoli', parts: broccoli });

  const pear = [createPart('Pear', '#91a852'), createPart('Stem', '#74583a'), createPart('Leaf', '#66834a')];
  const pearProfile = Array.from({ length: 15 }, (_, index) => {
    const t = index / 14;
    return {
      y: -0.68 + 1.36 * t,
      radius: 0.035 + 0.42 * Math.pow(Math.sin(Math.PI * t), 0.68) * (0.58 + 0.62 * (1 - t)),
    };
  });
  addLathe(pear[0], pearProfile, 14);
  addCylinder(pear[1], point(0.02, 0.75, 0), 0.035, 0.05, 0.18, 8);
  addEllipsoid(pear[2], point(0.16, 0.76, 0), point(0.14, 0.035, 0.07), 8, 4);
  models.push({ file: 'fruits/green-pear.glb', name: 'Green pear', parts: pear });

  const banana = [createPart('Banana', '#edc84c'), createPart('Stem tips', '#826137')];
  addCurvedTube(banana[0], (t) => point(-0.74 + 1.48 * t, -0.06 + 0.57 * Math.sin(Math.PI * t), 0), (t) => 0.085 + 0.045 * Math.sin(Math.PI * t), 26, 8);
  addEllipsoid(banana[1], point(-0.74, -0.06, 0), point(0.095, 0.065, 0.085), 8, 5);
  addEllipsoid(banana[1], point(0.74, -0.06, 0), point(0.095, 0.065, 0.085), 8, 5);
  models.push({ file: 'fruits/ripe-yellow-banana.glb', name: 'Yellow banana', parts: banana });

  const bag = [createPart('Paper bag', '#c89c69'), createPart('Handles', '#a97d4f')];
  addBagBody(bag[0]);
  for (const z of [-0.12, 0.12]) {
    addCurvedTube(bag[1], (t) => point(-0.27 + 0.54 * t, 0.37 + 0.34 * Math.sin(Math.PI * t), z), () => 0.035, 18, 7);
  }
  models.push({ file: 'shopping/grocery-bag.glb', name: 'Grocery bag', parts: bag });

  const burger = [
    createPart('Bottom bun', '#d59a50'),
    createPart('Grilled patty', '#62402f'),
    createPart('Cheese', '#e2bb4d'),
    createPart('Top bun', '#d99f55'),
    createPart('Sesame seeds', '#f3e2b9'),
  ];
  addEllipsoid(burger[0], point(0, -0.33, 0), point(0.53, 0.15, 0.43), 14, 8);
  addCylinder(burger[1], point(0, -0.13, 0), 0.48, 0.48, 0.15, 14);
  addCylinder(burger[2], point(0, -0.025, 0), 0.52, 0.52, 0.055, 14);
  addEllipsoid(burger[3], point(0, 0.18, 0), point(0.54, 0.26, 0.44), 14, 8);
  for (const [x, z] of [[-0.22, -0.12], [0.08, -0.23], [0.27, -0.05], [-0.04, 0.12], [0.19, 0.18]]) {
    addEllipsoid(burger[4], point(x, 0.395, z), point(0.045, 0.018, 0.023), 7, 4);
  }
  models.push({ file: 'prepared-food/classic-cheeseburger.glb', name: 'Cheeseburger', parts: burger });

  const pizza = [
    createPart('Golden crust', '#c88d4c'),
    createPart('Cheese', '#e6c45f'),
    createPart('Pepperoni', '#a94d3b'),
    createPart('Herbs', '#657e45'),
  ];
  addCylinder(pizza[0], point(0, -0.015, 0), 0.73, 0.73, 0.14, 20);
  addCylinder(pizza[1], point(0, 0.063, 0), 0.65, 0.65, 0.035, 20);
  for (const [x, z] of [[-0.31, -0.2], [0.05, -0.34], [0.34, -0.1], [-0.23, 0.18], [0.15, 0.24], [0, 0]]) {
    addEllipsoid(pizza[2], point(x, 0.092, z), point(0.105, 0.025, 0.09), 9, 4);
  }
  for (const [x, z] of [[-0.43, 0.03], [0.22, -0.18], [-0.06, 0.38], [0.42, 0.2]]) {
    addEllipsoid(pizza[3], point(x, 0.098, z), point(0.045, 0.012, 0.035), 7, 4);
  }
  models.push({ file: 'prepared-food/pepperoni-pizza.glb', name: 'Pepperoni pizza', parts: pizza });

  return models;
}

function srgbToLinear(value) {
  const channel = value / 255;
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function makeGlb(name, parts) {
  const binaryChunks = [];
  const bufferViews = [];
  const accessors = [];
  const materials = [];
  const meshes = [];
  const nodes = [];
  let byteOffset = 0;

  const append = (values) => {
    const bytes = Buffer.alloc(values.length * 4);
    values.forEach((value, index) => bytes.writeFloatLE(value, index * 4));
    const viewIndex = bufferViews.length;
    bufferViews.push({ buffer: 0, byteOffset, byteLength: bytes.length, target: 34962 });
    binaryChunks.push(bytes);
    byteOffset += bytes.length;
    return viewIndex;
  };

  for (const [index, part] of parts.entries()) {
    if (part.positions.length === 0) continue;
    const positionView = append(part.positions);
    const normalView = append(part.normals);
    const positions = part.positions;
    const min = [0, 1, 2].map((axis) => Math.min(...positions.filter((_, offset) => offset % 3 === axis)));
    const max = [0, 1, 2].map((axis) => Math.max(...positions.filter((_, offset) => offset % 3 === axis)));
    const count = positions.length / 3;
    const positionAccessor = accessors.length;
    accessors.push({ bufferView: positionView, componentType: 5126, count, type: 'VEC3', min, max });
    const normalAccessor = accessors.length;
    accessors.push({ bufferView: normalView, componentType: 5126, count, type: 'VEC3' });

    const hex = part.color.slice(1);
    materials.push({
      name: `${name} ${part.name}`,
      pbrMetallicRoughness: {
        baseColorFactor: [
          srgbToLinear(parseInt(hex.slice(0, 2), 16)),
          srgbToLinear(parseInt(hex.slice(2, 4), 16)),
          srgbToLinear(parseInt(hex.slice(4, 6), 16)),
          1,
        ],
        metallicFactor: 0,
        roughnessFactor: 0.82,
      },
      doubleSided: true,
    });
    meshes.push({
      name: part.name,
      primitives: [{
        attributes: { POSITION: positionAccessor, NORMAL: normalAccessor },
        material: materials.length - 1,
        mode: 4,
      }],
    });
    nodes.push({ name: part.name, mesh: meshes.length - 1 });
  }

  const binary = Buffer.concat(binaryChunks);
  const document = {
    asset: { version: '2.0', generator: 'Late Plate original low-poly model generator' },
    scene: 0,
    scenes: [{ nodes: nodes.map((_, index) => index) }],
    nodes,
    meshes,
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength: binary.length }],
  };
  const json = Buffer.from(JSON.stringify(document));
  const jsonPadding = (4 - (json.length % 4)) % 4;
  const binaryPadding = (4 - (binary.length % 4)) % 4;
  const jsonChunk = Buffer.concat([json, Buffer.alloc(jsonPadding, 0x20)]);
  const binaryChunk = Buffer.concat([binary, Buffer.alloc(binaryPadding)]);
  const totalLength = 12 + 8 + jsonChunk.length + 8 + binaryChunk.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLength, 8);
  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonChunk.length, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4);
  const binaryHeader = Buffer.alloc(8);
  binaryHeader.writeUInt32LE(binaryChunk.length, 0);
  binaryHeader.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, jsonHeader, jsonChunk, binaryHeader, binaryChunk]);
}

for (const model of makeModels()) {
  const destination = path.join(root, model.file);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, makeGlb(model.name, model.parts));
  console.log(`${model.file}: ${fs.statSync(destination).size} bytes`);
}
