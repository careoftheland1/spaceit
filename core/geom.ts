// §2.2 Geometry primitives.
import type { Face, FaceIndex, OBB, Obstacle, Polygon, Vec2 } from './params.js';

const DEG2RAD = Math.PI / 180;

// Corners CCW, starting at the corner between face 3 (-y) and face 0 (+x): (+x,-y) -> (+x,+y) ->
// (-x,+y) -> (-x,-y). Face i runs from corner i to corner (i+1)%4.
export function corners(obb: OBB): [Vec2, Vec2, Vec2, Vec2] {
  const hw = obb.w / 2;
  const hd = obb.d / 2;
  const local: [number, number][] = [
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
    [-hw, -hd],
  ];
  const rad = obb.angle * DEG2RAD;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return local.map(([lx, ly]) => ({
    x: obb.c.x + lx! * cos - ly! * sin,
    y: obb.c.y + lx! * sin + ly! * cos,
  })) as [Vec2, Vec2, Vec2, Vec2];
}

export function faces(obb: OBB, owner = ''): [Face, Face, Face, Face] {
  const cs = corners(obb);
  const rad = obb.angle * DEG2RAD;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const localNormals: [number, number][] = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ];
  return localNormals.map(([nx, ny], i) => {
    const a = cs[i]!;
    const b = cs[(i + 1) % 4]!;
    const normal = { x: nx! * cos - ny! * sin, y: nx! * sin + ny! * cos };
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    return { owner, index: i as FaceIndex, a, b, normal, length };
  }) as [Face, Face, Face, Face];
}

function uniqueAxes(obb: OBB): [Vec2, Vec2] {
  const rad = obb.angle * DEG2RAD;
  return [
    { x: Math.cos(rad), y: Math.sin(rad) },
    { x: -Math.sin(rad), y: Math.cos(rad) },
  ];
}

function projectOBB(obb: OBB, axis: Vec2): [number, number] {
  const cs = corners(obb);
  const dots = cs.map((p) => p.x * axis.x + p.y * axis.y);
  return [Math.min(...dots), Math.max(...dots)];
}

// SAT on the four face normals of the two OBBs (two unique axes each). Touching counts as
// overlapping — strict inequality only.
export function overlaps(a: OBB, b: OBB): boolean {
  const axes = [...uniqueAxes(a), ...uniqueAxes(b)];
  for (const axis of axes) {
    const [aMin, aMax] = projectOBB(a, axis);
    const [bMin, bMax] = projectOBB(b, axis);
    if (aMax < bMin || bMax < aMin) return false;
  }
  return true;
}

export function pointSegmentDistance(p: Vec2, a: Vec2, b: Vec2): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const apx = p.x - a.x;
  const apy = p.y - a.y;
  const lenSq = abx * abx + aby * aby;
  let t = lenSq > 0 ? (apx * abx + apy * aby) / lenSq : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = a.x + t * abx;
  const cy = a.y + t * aby;
  return Math.hypot(p.x - cx, p.y - cy);
}

// Minimum distance between two non-overlapping convex quadrilaterals: min over all
// (vertex of one, edge of other) pairs, both ways. Exact for convex polygons.
export function separation(a: OBB, b: OBB): number {
  const ca = corners(a);
  const cb = corners(b);
  let min = Infinity;
  for (const p of ca) {
    for (let i = 0; i < 4; i++) min = Math.min(min, pointSegmentDistance(p, cb[i]!, cb[(i + 1) % 4]!));
  }
  for (const p of cb) {
    for (let i = 0; i < 4; i++) min = Math.min(min, pointSegmentDistance(p, ca[i]!, ca[(i + 1) % 4]!));
  }
  return min;
}

// Point-to-OBB distance: 0 if inside, else nearest-edge distance.
export function distancePointToOBB(p: Vec2, obb: OBB): number {
  if (contains(obb, p)) return 0;
  const cs = corners(obb);
  let min = Infinity;
  for (let i = 0; i < 4; i++) min = Math.min(min, pointSegmentDistance(p, cs[i]!, cs[(i + 1) % 4]!));
  return min;
}

export function contains(obb: OBB, p: Vec2): boolean {
  const rad = obb.angle * DEG2RAD;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = p.x - obb.c.x;
  const dy = p.y - obb.c.y;
  const lx = dx * cos + dy * sin;
  const ly = -dx * sin + dy * cos;
  return Math.abs(lx) <= obb.w / 2 && Math.abs(ly) <= obb.d / 2;
}

function pointInPolygon(p: Vec2, poly: Polygon): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const pi = poly[i]!;
    const pj = poly[j]!;
    const intersect = pi.y > p.y !== pj.y > p.y && p.x < ((pj.x - pi.x) * (p.y - pi.y)) / (pj.y - pi.y) + pi.x;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function insideBoundary(obb: OBB, polygon: Polygon): boolean {
  return corners(obb).every((p) => pointInPolygon(p, polygon));
}

// Polygon–polygon separation (reusing the OBB routine's edge-distance approach), or circle:
// distance from centre to the OBB minus radius. Negative/zero implies overlap or touching.
export function distToObstacle(obb: OBB, obstacle: Obstacle): number {
  if ('circle' in obstacle.geometry) {
    const { c, r } = obstacle.geometry.circle;
    const rad = obb.angle * DEG2RAD;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const dx = c.x - obb.c.x;
    const dy = c.y - obb.c.y;
    const lx = Math.max(-obb.w / 2, Math.min(obb.w / 2, dx * cos + dy * sin));
    const ly = Math.max(-obb.d / 2, Math.min(obb.d / 2, -dx * sin + dy * cos));
    const wx = obb.c.x + lx * cos - ly * sin;
    const wy = obb.c.y + lx * sin + ly * cos;
    return Math.hypot(c.x - wx, c.y - wy) - r;
  }
  const poly = obstacle.geometry.polygon;
  const cs = corners(obb);
  let min = Infinity;
  for (const p of cs) {
    for (let i = 0; i < poly.length; i++) min = Math.min(min, pointSegmentDistance(p, poly[i]!, poly[(i + 1) % poly.length]!));
  }
  for (const p of poly) {
    for (let i = 0; i < 4; i++) min = Math.min(min, pointSegmentDistance(p, cs[i]!, cs[(i + 1) % 4]!));
  }
  return min;
}

function segmentsIntersect(p1: Vec2, p2: Vec2, p3: Vec2, p4: Vec2): boolean {
  const d = (ax: Vec2, bx: Vec2, cx: Vec2) => (bx.x - ax.x) * (cx.y - ax.y) - (bx.y - ax.y) * (cx.x - ax.x);
  const d1 = d(p3, p4, p1);
  const d2 = d(p3, p4, p2);
  const d3 = d(p1, p2, p3);
  const d4 = d(p1, p2, p4);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
  return false;
}

// §2.3.3: "the segment from pf midpoint to of midpoint intersects no other OBB."
export function segmentBlockedByVolume(a: Vec2, b: Vec2, obb: OBB): boolean {
  const cs = corners(obb);
  for (let i = 0; i < 4; i++) {
    if (segmentsIntersect(a, b, cs[i]!, cs[(i + 1) % 4]!)) return true;
  }
  return contains(obb, a) || contains(obb, b);
}
