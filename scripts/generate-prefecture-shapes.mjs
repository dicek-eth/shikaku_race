import { readFile } from "node:fs/promises";

// Input: MLIT's 2025 administrative areas, as distributed by japan-choropleth.
const source = JSON.parse(await readFile(process.argv[2], "utf8"));

function area(ring) {
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i += 1) {
    sum += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  }
  return Math.abs(sum / 2);
}

function segmentDistance(point, start, end) {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const t = dx || dy ? Math.max(0, Math.min(1, ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy) / (dx * dx + dy * dy))) : 0;
  return Math.hypot(point[0] - start[0] - t * dx, point[1] - start[1] - t * dy);
}

function simplify(points, tolerance) {
  if (points.length <= 2) return points;
  let largest = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i += 1) {
    const distance = segmentDistance(points[i], points[0], points[points.length - 1]);
    if (distance > largest) { largest = distance; index = i; }
  }
  if (largest <= tolerance) return [points[0], points[points.length - 1]];
  return [...simplify(points.slice(0, index + 1), tolerance).slice(0, -1), ...simplify(points.slice(index), tolerance)];
}

function inside(point, ring) {
  let result = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if ((yi > point[1]) !== (yj > point[1]) && point[0] < (xj - xi) * (point[1] - yi) / (yj - yi) + xi) {
      result = !result;
    }
  }
  return result;
}

function makeShape(feature) {
  const polygons = feature.geometry.type === "Polygon" ? [feature.geometry.coordinates] : feature.geometry.coordinates;
  const ring = polygons.map((polygon) => polygon[0]).sort((a, b) => area(b) - area(a))[0];
  const latitude = ring.reduce((sum, point) => sum + point[1], 0) / ring.length;
  const projected = ring.map(([longitude, lat]) => [longitude * Math.cos(latitude * Math.PI / 180), -lat]);
  const xs = projected.map((point) => point[0]);
  const ys = projected.map((point) => point[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const scale = Math.max(maxX - minX, maxY - minY);
  const normalized = projected.map(([x, y]) => [(x - (minX + maxX) / 2) / scale, (y - (minY + maxY) / 2) / scale]);
  let split = 1;
  for (let i = 2; i < normalized.length - 1; i += 1) {
    if (Math.hypot(...normalized[i].map((v, j) => v - normalized[0][j])) > Math.hypot(...normalized[split].map((v, j) => v - normalized[0][j]))) split = i;
  }
  const outline = [...simplify(normalized.slice(0, split + 1), 0.006).slice(0, -1), ...simplify(normalized.slice(split), 0.006)];
  let face = [0, 0, 0];
  for (let y = -0.48; y <= 0.48; y += 0.02) {
    for (let x = -0.48; x <= 0.48; x += 0.02) {
      if (!inside([x, y], outline)) continue;
      let distance = Infinity;
      for (let i = 1; i < outline.length; i += 1) distance = Math.min(distance, segmentDistance([x, y], outline[i - 1], outline[i]));
      if (distance > face[2]) face = [x, y, distance];
    }
  }
  const round = (number) => Math.round(number * 1000) / 1000;
  return { points: outline.map((point) => point.map(round)), face: face.map(round) };
}

const shapes = Object.fromEntries(source.features.map((feature) => [feature.properties.name, makeShape(feature)]));
if (Object.keys(shapes).length !== 47) throw new Error("Expected 47 prefectures");
const entries = Object.entries(shapes).map(([name, shape]) => `  ${JSON.stringify(name)}: ${JSON.stringify(shape)}`);
console.log("// Simplified main-land outlines from MLIT 2025, via Kyodo News (CC BY 4.0).\nexport const PREFECTURE_SHAPES = {\n" + entries.join(",\n") + "\n};");
