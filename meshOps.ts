import * as THREE from 'three';
import type { CustomGeometryData, EditSelectionMode, SculptBrush } from '../types/studio';

function toNonIndexedCopy(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  if (!g.getAttribute('uv')) {
    const pos = g.getAttribute('position');
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uvs[i * 2] = pos.getX(i) * 0.5 + 0.5;
      uvs[i * 2 + 1] = pos.getY(i) * 0.5 + 0.5;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  return g;
}

function posKey(x: number, y: number, z: number): string {
  return `${Math.round(x * 1000)}_${Math.round(y * 1000)}_${Math.round(z * 1000)}`;
}

/**
 * 1-to-4 midpoint triangle subdivision with optional smooth Laplacian relaxation
 * (approximating Catmull/Loop subdivision surface cleanly for interactive editing).
 */
export function subdivideGeometry(
  input: THREE.BufferGeometry,
  smooth = false,
): THREE.BufferGeometry {
  const src = toNonIndexedCopy(input);
  const pos = src.getAttribute('position');
  const uv = src.getAttribute('uv');
  const triCount = Math.floor(pos.count / 3);

  const newPos: number[] = [];
  const newUv: number[] = [];

  const pushVert = (v: THREE.Vector3, u: THREE.Vector2) => {
    newPos.push(v.x, v.y, v.z);
    newUv.push(u.x, u.y);
  };

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const bc = new THREE.Vector3();
  const ca = new THREE.Vector3();

  const ua = new THREE.Vector2();
  const ub = new THREE.Vector2();
  const uc = new THREE.Vector2();
  const uab = new THREE.Vector2();
  const ubc = new THREE.Vector2();
  const uca = new THREE.Vector2();

  for (let i = 0; i < triCount; i++) {
    const i0 = i * 3;
    const i1 = i * 3 + 1;
    const i2 = i * 3 + 2;

    a.fromBufferAttribute(pos, i0);
    b.fromBufferAttribute(pos, i1);
    c.fromBufferAttribute(pos, i2);
    ab.copy(a).add(b).multiplyScalar(0.5);
    bc.copy(b).add(c).multiplyScalar(0.5);
    ca.copy(c).add(a).multiplyScalar(0.5);

    ua.set(uv.getX(i0), uv.getY(i0));
    ub.set(uv.getX(i1), uv.getY(i1));
    uc.set(uv.getX(i2), uv.getY(i2));
    uab.copy(ua).add(ub).multiplyScalar(0.5);
    ubc.copy(ub).add(uc).multiplyScalar(0.5);
    uca.copy(uc).add(ua).multiplyScalar(0.5);

    // 4 sub-triangles
    pushVert(a, ua); pushVert(ab, uab); pushVert(ca, uca);
    pushVert(ab, uab); pushVert(b, ub); pushVert(bc, ubc);
    pushVert(ca, uca); pushVert(bc, ubc); pushVert(c, uc);
    pushVert(ab, uab); pushVert(bc, ubc); pushVert(ca, uca);
  }

  src.dispose();

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(newPos, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(newUv, 2));

  if (smooth) {
    relaxVertices(out, 0.38);
  }

  out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

function relaxVertices(geo: THREE.BufferGeometry, factor: number): void {
  const pos = geo.getAttribute('position');
  const neighborSums = new Map<string, { sum: THREE.Vector3; count: number }>();

  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();

  const addNeighbor = (key: string, other: THREE.Vector3) => {
    let entry = neighborSums.get(key);
    if (!entry) {
      entry = { sum: new THREE.Vector3(), count: 0 };
      neighborSums.set(key, entry);
    }
    entry.sum.add(other);
    entry.count += 1;
  };

  for (let i = 0; i < pos.count; i += 3) {
    v0.fromBufferAttribute(pos, i);
    v1.fromBufferAttribute(pos, i + 1);
    v2.fromBufferAttribute(pos, i + 2);
    const k0 = posKey(v0.x, v0.y, v0.z);
    const k1 = posKey(v1.x, v1.y, v1.z);
    const k2 = posKey(v2.x, v2.y, v2.z);
    addNeighbor(k0, v1); addNeighbor(k0, v2);
    addNeighbor(k1, v0); addNeighbor(k1, v2);
    addNeighbor(k2, v0); addNeighbor(k2, v1);
  }

  const nextMap = new Map<string, THREE.Vector3>();
  for (let i = 0; i < pos.count; i++) {
    v0.fromBufferAttribute(pos, i);
    const k = posKey(v0.x, v0.y, v0.z);
    if (nextMap.has(k)) continue;
    const entry = neighborSums.get(k);
    if (entry && entry.count > 0) {
      const avg = entry.sum.clone().divideScalar(entry.count);
      nextMap.set(k, v0.clone().lerp(avg, factor));
    }
  }

  for (let i = 0; i < pos.count; i++) {
    v0.fromBufferAttribute(pos, i);
    const np = nextMap.get(posKey(v0.x, v0.y, v0.z));
    if (np) pos.setXYZ(i, np.x, np.y, np.z);
  }
  pos.needsUpdate = true;
}

/**
 * Extrudes the selected face indices outward along each face normal, creating side walls.
 * If no face indices are selected, extrudes the top-most face(s) by normal Y or all selected.
 */
export function extrudeFacesGeometry(
  input: THREE.BufferGeometry,
  faceIndices: number[],
  amount = 0.25,
): THREE.BufferGeometry {
  const src = toNonIndexedCopy(input);
  const pos = src.getAttribute('position');
  const uv = src.getAttribute('uv');
  const triCount = Math.floor(pos.count / 3);

  const selectedSet = new Set<number>(
    faceIndices.length > 0
      ? faceIndices.filter((f) => f >= 0 && f < triCount)
      : (() => {
          // Default: pick faces pointing strongly toward +Y
          const top: number[] = [];
          const a = new THREE.Vector3();
          const b = new THREE.Vector3();
          const c = new THREE.Vector3();
          const n = new THREE.Vector3();
          for (let i = 0; i < triCount; i++) {
            a.fromBufferAttribute(pos, i * 3);
            b.fromBufferAttribute(pos, i * 3 + 1);
            c.fromBufferAttribute(pos, i * 3 + 2);
            n.crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
            if (n.y > 0.6) top.push(i);
          }
          return top.length > 0 ? top : [0];
        })(),
  );

  const outPos: number[] = [];
  const outUv: number[] = [];
  const pushTri = (
    p0: THREE.Vector3, p1: THREE.Vector3, p2: THREE.Vector3,
    u0: THREE.Vector2, u1: THREE.Vector2, u2: THREE.Vector2,
  ) => {
    outPos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
    outUv.push(u0.x, u0.y, u1.x, u1.y, u2.x, u2.y);
  };

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ua = new THREE.Vector2();
  const ub = new THREE.Vector2();
  const uc = new THREE.Vector2();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const normal = new THREE.Vector3();

  for (let i = 0; i < triCount; i++) {
    a.fromBufferAttribute(pos, i * 3);
    b.fromBufferAttribute(pos, i * 3 + 1);
    c.fromBufferAttribute(pos, i * 3 + 2);
    ua.set(uv.getX(i * 3), uv.getY(i * 3));
    ub.set(uv.getX(i * 3 + 1), uv.getY(i * 3 + 1));
    uc.set(uv.getX(i * 3 + 2), uv.getY(i * 3 + 2));

    if (!selectedSet.has(i)) {
      pushTri(a, b, c, ua, ub, uc);
      continue;
    }

    e1.subVectors(b, a);
    e2.subVectors(c, a);
    normal.crossVectors(e1, e2).normalize();
    const offset = normal.multiplyScalar(amount);

    const a2 = a.clone().add(offset);
    const b2 = b.clone().add(offset);
    const c2 = c.clone().add(offset);

    // Extruded cap
    pushTri(a2, b2, c2, ua, ub, uc);
    // Side walls (3 quads = 6 triangles)
    pushTri(a, b, b2, ua, ub, ub);
    pushTri(a, b2, a2, ua, ub, ua);
    pushTri(b, c, c2, ub, uc, uc);
    pushTri(b, c2, b2, ub, uc, ub);
    pushTri(c, a, a2, uc, ua, ua);
    pushTri(c, a2, c2, uc, ua, uc);
  }

  src.dispose();
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(outUv, 2));
  out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

/**
 * Insets selected face(s) toward their centroid, creating clean border rim faces.
 */
export function insetFacesGeometry(
  input: THREE.BufferGeometry,
  faceIndices: number[],
  amount = 0.22,
): THREE.BufferGeometry {
  const src = toNonIndexedCopy(input);
  const pos = src.getAttribute('position');
  const uv = src.getAttribute('uv');
  const triCount = Math.floor(pos.count / 3);
  const factor = Math.max(0.05, Math.min(0.85, amount));
  const selectedSet = new Set<number>(
    faceIndices.length > 0 ? faceIndices.filter((f) => f >= 0 && f < triCount) : Array.from({ length: triCount }, (_, i) => i),
  );

  const outPos: number[] = [];
  const outUv: number[] = [];
  const pushTri = (
    p0: THREE.Vector3, p1: THREE.Vector3, p2: THREE.Vector3,
    u0: THREE.Vector2, u1: THREE.Vector2, u2: THREE.Vector2,
  ) => {
    outPos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
    outUv.push(u0.x, u0.y, u1.x, u1.y, u2.x, u2.y);
  };

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ua = new THREE.Vector2();
  const ub = new THREE.Vector2();
  const uc = new THREE.Vector2();

  for (let i = 0; i < triCount; i++) {
    a.fromBufferAttribute(pos, i * 3);
    b.fromBufferAttribute(pos, i * 3 + 1);
    c.fromBufferAttribute(pos, i * 3 + 2);
    ua.set(uv.getX(i * 3), uv.getY(i * 3));
    ub.set(uv.getX(i * 3 + 1), uv.getY(i * 3 + 1));
    uc.set(uv.getX(i * 3 + 2), uv.getY(i * 3 + 2));

    if (!selectedSet.has(i)) {
      pushTri(a, b, c, ua, ub, uc);
      continue;
    }

    const center = a.clone().add(b).add(c).multiplyScalar(1 / 3);
    const uCenter = ua.clone().add(ub).add(uc).multiplyScalar(1 / 3);
    const ai = a.clone().lerp(center, factor);
    const bi = b.clone().lerp(center, factor);
    const ci = c.clone().lerp(center, factor);
    const uai = ua.clone().lerp(uCenter, factor);
    const ubi = ub.clone().lerp(uCenter, factor);
    const uci = uc.clone().lerp(uCenter, factor);

    // Inner inset face
    pushTri(ai, bi, ci, uai, ubi, uci);
    // Rim quads
    pushTri(a, b, bi, ua, ub, ubi);
    pushTri(a, bi, ai, ua, ubi, uai);
    pushTri(b, c, ci, ub, uc, uci);
    pushTri(b, ci, bi, ub, uci, ubi);
    pushTri(c, a, ai, uc, ua, uai);
    pushTri(c, ai, ci, uc, uai, uci);
  }

  src.dispose();
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(outUv, 2));
  out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

/**
 * Chamfers sharp corners by subdividing once and relaxing boundary-shared vertices softly.
 */
export function bevelMeshGeometry(input: THREE.BufferGeometry, strength = 0.25): THREE.BufferGeometry {
  const sub = subdivideGeometry(input, false);
  relaxVertices(sub, Math.max(0.12, Math.min(0.65, strength)));
  sub.computeVertexNormals();
  sub.computeBoundingBox();
  sub.computeBoundingSphere();
  return sub;
}

/**
 * Returns unique welded vertex positions (for Edit Mode vertex selection overlay).
 */
export function extractUniqueVertices(geo: THREE.BufferGeometry): Array<{
  key: string;
  position: THREE.Vector3;
  indices: number[];
}> {
  const pos = geo.getAttribute('position');
  if (!pos) return [];
  const map = new Map<string, { key: string; position: THREE.Vector3; indices: number[] }>();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const k = posKey(x, y, z);
    let entry = map.get(k);
    if (!entry) {
      entry = { key: k, position: new THREE.Vector3(x, y, z), indices: [] };
      map.set(k, entry);
    }
    entry.indices.push(i);
  }
  return Array.from(map.values());
}

/**
 * Nudges selected vertices / edges / faces by a local delta vector.
 */
export function applySubObjectDelta(
  input: THREE.BufferGeometry,
  mode: EditSelectionMode,
  selection: number[],
  delta: [number, number, number],
): CustomGeometryData {
  const geo = toNonIndexedCopy(input);
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  const vertexSet = new Set<string>();

  if (mode === 'vertex') {
    const uniques = extractUniqueVertices(geo);
    for (const selIdx of selection) {
      const entry = uniques[selIdx];
      if (entry) vertexSet.add(entry.key);
    }
  } else if (mode === 'face') {
    for (const fIdx of selection) {
      const base = fIdx * 3;
      if (base + 2 >= pos.count) continue;
      for (let k = 0; k < 3; k++) {
        vertexSet.add(posKey(pos.getX(base + k), pos.getY(base + k), pos.getZ(base + k)));
      }
    }
  } else if (mode === 'edge') {
    for (const eIdx of selection) {
      const fIdx = Math.floor(eIdx / 3);
      const localEdge = eIdx % 3;
      const base = fIdx * 3;
      if (base + 2 >= pos.count) continue;
      const i0 = base + localEdge;
      const i1 = base + ((localEdge + 1) % 3);
      vertexSet.add(posKey(pos.getX(i0), pos.getY(i0), pos.getZ(i0)));
      vertexSet.add(posKey(pos.getX(i1), pos.getY(i1), pos.getZ(i1)));
    }
  }

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (vertexSet.has(posKey(x, y, z))) {
      pos.setXYZ(i, x + delta[0], y + delta[1], z + delta[2]);
    }
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  const data: CustomGeometryData = {
    positions: Array.from(pos.array as Float32Array),
    normals: Array.from(geo.getAttribute('normal').array as Float32Array),
    uvs: uv ? Array.from(uv.array as Float32Array) : undefined,
  };
  geo.dispose();
  return data;
}

/**
 * Applies a single interactive Sculpt-lite stroke centered at localHit.
 */
export function applySculptStroke(
  geo: THREE.BufferGeometry,
  brush: SculptBrush,
  localHit: THREE.Vector3,
  localNormal: THREE.Vector3,
  radius: number,
  strength: number,
): boolean {
  const pos = geo.getAttribute('position');
  let norm = geo.getAttribute('normal');
  if (!pos) return false;
  if (!norm) {
    geo.computeVertexNormals();
    norm = geo.getAttribute('normal');
  }

  const rSq = radius * radius;
  const affected: number[] = [];
  const v = new THREE.Vector3();
  const avg = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    if (v.distanceToSquared(localHit) <= rSq) {
      affected.push(i);
      avg.add(v);
    }
  }

  if (affected.length === 0) return false;
  avg.divideScalar(affected.length);

  // Welded vertex consistency map so seams never tear during sculpting
  const deltaMap = new Map<string, THREE.Vector3>();

  for (const idx of affected) {
    v.fromBufferAttribute(pos, idx);
    const key = posKey(v.x, v.y, v.z);
    if (deltaMap.has(key)) continue;
    const dist = v.distanceTo(localHit);
    const t = 1 - dist / radius;
    const falloff = t * t * (3 - 2 * t); // smoothstep
    const w = falloff * strength * 0.08;

    const d = new THREE.Vector3();
    if (brush === 'inflate') {
      n.fromBufferAttribute(norm, idx).normalize();
      d.copy(n).multiplyScalar(w * 1.4);
    } else if (brush === 'smooth') {
      d.subVectors(avg, v).multiplyScalar(Math.min(0.65, w * 3.8));
    } else if (brush === 'pinch') {
      d.subVectors(localHit, v).multiplyScalar(Math.min(0.6, w * 3.2));
    } else if (brush === 'flatten') {
      const planeDist = v.clone().sub(localHit).dot(localNormal);
      d.copy(localNormal).multiplyScalar(-planeDist * Math.min(0.85, w * 5.0));
    }
    deltaMap.set(key, d);
  }

  for (const idx of affected) {
    v.fromBufferAttribute(pos, idx);
    const d = deltaMap.get(posKey(v.x, v.y, v.z));
    if (d) {
      pos.setXYZ(idx, v.x + d.x, v.y + d.y, v.z + d.z);
    }
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return true;
}
