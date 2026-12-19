import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type {
  CustomGeometryData,
  PrimitiveParams,
  PrimitiveType,
  SceneModifier,
  SceneObject,
} from '../types/studio';
import { subdivideGeometry } from './meshOps';

function ensureNonIndexedWithNormalsAndUv(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!g.getAttribute('normal')) {
    g.computeVertexNormals();
  }
  const pos = g.getAttribute('position');
  if (!g.getAttribute('uv')) {
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uvs[i * 2] = pos.getX(i) * 0.5 + 0.5;
      uvs[i * 2 + 1] = pos.getY(i) * 0.5 + 0.5;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  // Keep only position, normal, uv for clean merges
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      g.deleteAttribute(key);
    }
  }
  return g;
}

function buildRoundedBoxGeometry(w: number, h: number, d: number, bevel: number, segments = 3): THREE.BufferGeometry {
  const r = Math.min(Math.max(bevel, 0.004), Math.min(w, h, d) * 0.35);
  const hw = Math.max(0.005, w / 2 - r);
  const hh = Math.max(0.005, h / 2 - r);

  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh - r);
  shape.lineTo(hw, -hh - r);
  shape.quadraticCurveTo(hw + r, -hh - r, hw + r, -hh);
  shape.lineTo(hw + r, hh);
  shape.quadraticCurveTo(hw + r, hh + r, hw, hh + r);
  shape.lineTo(-hw, hh + r);
  shape.quadraticCurveTo(-hw - r, hh + r, -hw - r, hh);
  shape.lineTo(-hw - r, -hh);
  shape.quadraticCurveTo(-hw - r, -hh - r, -hw, -hh - r);

  const depthInner = Math.max(0.005, d - r * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: depthInner,
    bevelEnabled: true,
    bevelThickness: r,
    bevelSize: r * 0.72,
    bevelSegments: Math.max(1, Math.min(4, segments)),
    curveSegments: 6,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

export function buildBaseGeometry(
  type: PrimitiveType,
  params: PrimitiveParams = {},
  customGeometry?: CustomGeometryData,
): THREE.BufferGeometry {
  if (customGeometry && customGeometry.positions.length >= 9) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(customGeometry.positions, 3));
    if (customGeometry.indices && customGeometry.indices.length > 0) {
      geo.setIndex(customGeometry.indices);
    }
    if (customGeometry.uvs && customGeometry.uvs.length === (customGeometry.positions.length / 3) * 2) {
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(customGeometry.uvs, 2));
    } else {
      const count = customGeometry.positions.length / 3;
      const uvs = new Float32Array(count * 2);
      for (let i = 0; i < count; i++) {
        uvs[i * 2] = customGeometry.positions[i * 3] * 0.5 + 0.5;
        uvs[i * 2 + 1] = customGeometry.positions[i * 3 + 1] * 0.5 + 0.5;
      }
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    }
    if (customGeometry.normals && customGeometry.normals.length === customGeometry.positions.length) {
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(customGeometry.normals, 3));
    } else {
      geo.computeVertexNormals();
    }
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return geo;
  }

  const segs = Math.max(1, params.segments ?? 1);
  const radSegs = Math.max(6, params.radialSegments ?? 24);

  switch (type) {
    case 'box': {
      const w = params.width ?? 1;
      const h = params.height ?? 1;
      const d = params.depth ?? 1;
      const bSeg = Math.min(8, Math.max(1, segs));
      return new THREE.BoxGeometry(w, h, d, bSeg, bSeg, bSeg);
    }
    case 'bevelBox': {
      const w = params.width ?? 1;
      const h = params.height ?? 1;
      const d = params.depth ?? 1;
      const bevel = params.bevel ?? 0.06;
      return buildRoundedBoxGeometry(w, h, d, bevel, Math.min(3, Math.max(1, Math.round(segs / 4) || 2)));
    }
    case 'cylinder': {
      const rTop = params.radiusTop ?? params.radius ?? 0.5;
      const rBot = params.radiusBottom ?? params.radius ?? 0.5;
      const h = params.height ?? 1;
      return new THREE.CylinderGeometry(rTop, rBot, h, radSegs, Math.min(6, segs));
    }
    case 'sphere': {
      const r = params.radius ?? 0.5;
      const s = Math.max(8, Math.min(36, radSegs));
      return new THREE.SphereGeometry(r, s, Math.round(s * 0.75));
    }
    case 'cone': {
      const r = params.radiusBottom ?? params.radius ?? 0.5;
      const h = params.height ?? 1;
      return new THREE.ConeGeometry(r, h, radSegs, Math.min(4, segs));
    }
    case 'torus': {
      const r = params.radius ?? 0.5;
      const tube = params.tube ?? 0.14;
      return new THREE.TorusGeometry(r, tube, Math.max(8, Math.min(20, segs * 4 || 14)), Math.max(14, radSegs));
    }
    case 'capsule': {
      const r = params.radius ?? 0.35;
      const len = params.length ?? 0.8;
      return new THREE.CapsuleGeometry(r, len, 6, Math.max(12, radSegs));
    }
    case 'plane': {
      const w = params.width ?? 2;
      const d = params.depth ?? params.height ?? 2;
      const pSeg = Math.max(1, Math.min(16, segs));
      const g = new THREE.PlaneGeometry(w, d, pSeg, pSeg);
      g.rotateX(-Math.PI / 2);
      return g;
    }
    case 'lathe': {
      const profile =
        params.profile && params.profile.length >= 2
          ? params.profile.map(([x, y]) => new THREE.Vector2(Math.max(0.001, x), y))
          : [
              new THREE.Vector2(0.01, -0.5),
              new THREE.Vector2(0.32, -0.5),
              new THREE.Vector2(0.45, -0.15),
              new THREE.Vector2(0.36, 0.2),
              new THREE.Vector2(0.24, 0.42),
              new THREE.Vector2(0.29, 0.5),
            ];
      const g = new THREE.LatheGeometry(profile, Math.max(12, radSegs));
      g.computeVertexNormals();
      return g;
    }
    case 'extrude': {
      const contour =
        params.contour && params.contour.length >= 3
          ? params.contour
          : [
              [-0.5, -0.4],
              [0.5, -0.4],
              [0.6, 0.1],
              [0, 0.5],
              [-0.6, 0.1],
            ];
      const shape = new THREE.Shape();
      shape.moveTo(contour[0][0], contour[0][1]);
      for (let i = 1; i < contour.length; i++) {
        shape.lineTo(contour[i][0], contour[i][1]);
      }
      shape.closePath();
      const depth = params.extrudeDepth ?? params.depth ?? 0.35;
      const bevel = params.bevel ?? 0.03;
      const g = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: bevel > 0.002,
        bevelThickness: bevel,
        bevelSize: bevel * 0.85,
        bevelSegments: 2,
      });
      g.center();
      g.computeVertexNormals();
      return g;
    }
    case 'empty':
    default: {
      return new THREE.BufferGeometry();
    }
  }
}

function flipTriangleWinding(geo: THREE.BufferGeometry): void {
  const pos = geo.getAttribute('position');
  const norm = geo.getAttribute('normal');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < pos.count; i += 3) {
    const x1 = pos.getX(i + 1), y1 = pos.getY(i + 1), z1 = pos.getZ(i + 1);
    pos.setXYZ(i + 1, pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));
    pos.setXYZ(i + 2, x1, y1, z1);

    if (norm) {
      const nx1 = norm.getX(i + 1), ny1 = norm.getY(i + 1), nz1 = norm.getZ(i + 1);
      norm.setXYZ(i + 1, norm.getX(i + 2), norm.getY(i + 2), norm.getZ(i + 2));
      norm.setXYZ(i + 2, nx1, ny1, nz1);
    }
    if (uv) {
      const u1 = uv.getX(i + 1), v1 = uv.getY(i + 1);
      uv.setXY(i + 1, uv.getX(i + 2), uv.getY(i + 2));
      uv.setXY(i + 2, u1, v1);
    }
  }
  pos.needsUpdate = true;
  if (norm) norm.needsUpdate = true;
  if (uv) uv.needsUpdate = true;
}

export function applyModifiersToGeometry(
  input: THREE.BufferGeometry,
  modifiers: SceneModifier[],
): THREE.BufferGeometry {
  if (!input.getAttribute('position') || input.getAttribute('position').count === 0) {
    return input;
  }
  let current = input.clone();

  for (const mod of modifiers) {
    if (!mod.enabled) continue;

    if (mod.type === 'subsurf') {
      const levels = mod.levels === 2 ? 2 : 1;
      for (let l = 0; l < levels; l++) {
        // Safety cap so browser never locks on huge meshes
        if (current.getAttribute('position').count > 12000) break;
        const next = subdivideGeometry(current, true);
        current.dispose();
        current = next;
      }
    } else if (mod.type === 'bevel') {
      const amt = Math.max(0.005, Math.min(0.2, mod.amount));
      const pos = current.getAttribute('position');
      if (pos.count <= 8000) {
        current.computeVertexNormals();
        const next = ensureNonIndexedWithNormalsAndUv(current);
        const np = next.getAttribute('position');
        const nn = next.getAttribute('normal');
        const v0 = new THREE.Vector3();
        const v1 = new THREE.Vector3();
        const v2 = new THREE.Vector3();
        const center = new THREE.Vector3();
        // Inset / chamfer each triangle slightly toward its centroid and blend normals
        for (let i = 0; i < np.count; i += 3) {
          v0.fromBufferAttribute(np, i);
          v1.fromBufferAttribute(np, i + 1);
          v2.fromBufferAttribute(np, i + 2);
          center.copy(v0).add(v1).add(v2).multiplyScalar(1 / 3);
          const shrink = Math.min(0.18, amt * 1.4);
          v0.lerp(center, shrink * 0.25);
          v1.lerp(center, shrink * 0.25);
          v2.lerp(center, shrink * 0.25);
          np.setXYZ(i, v0.x + nn.getX(i) * amt * 0.08, v0.y + nn.getY(i) * amt * 0.08, v0.z + nn.getZ(i) * amt * 0.08);
          np.setXYZ(i + 1, v1.x + nn.getX(i + 1) * amt * 0.08, v1.y + nn.getY(i + 1) * amt * 0.08, v1.z + nn.getZ(i + 1) * amt * 0.08);
          np.setXYZ(i + 2, v2.x + nn.getX(i + 2) * amt * 0.08, v2.y + nn.getY(i + 2) * amt * 0.08, v2.z + nn.getZ(i + 2) * amt * 0.08);
        }
        next.computeVertexNormals();
        current.dispose();
        current = next;
      }
    } else if (mod.type === 'mirror') {
      const parts: THREE.BufferGeometry[] = [ensureNonIndexedWithNormalsAndUv(current)];
      const axes: Array<[boolean, number, number, number]> = [
        [mod.axisX, -1, 1, 1],
        [mod.axisY, 1, -1, 1],
        [mod.axisZ, 1, 1, -1],
      ];
      for (const [active, sx, sy, sz] of axes) {
        if (!active) continue;
        const snapshot = [...parts];
        for (const basePart of snapshot) {
          const clone = basePart.clone();
          if (mod.offset) {
            clone.translate(sx === -1 ? mod.offset : 0, sy === -1 ? mod.offset : 0, sz === -1 ? mod.offset : 0);
          }
          clone.scale(sx, sy, sz);
          flipTriangleWinding(clone);
          clone.computeVertexNormals();
          parts.push(clone);
        }
      }
      if (parts.length > 1) {
        const merged = mergeGeometries(parts, false);
        parts.forEach((p) => p.dispose());
        if (merged) {
          current.dispose();
          current = merged;
        }
      } else {
        parts.forEach((p) => p.dispose());
      }
    } else if (mod.type === 'array') {
      const count = Math.max(1, Math.min(16, Math.round(mod.count)));
      if (count > 1) {
        const parts: THREE.BufferGeometry[] = [];
        const base = ensureNonIndexedWithNormalsAndUv(current);
        for (let i = 0; i < count; i++) {
          const clone = base.clone();
          if (mod.radial) {
            const angle = (i / count) * Math.PI * 2;
            clone.translate(mod.radius, 0, 0);
            clone.rotateY(angle);
          } else {
            clone.translate(mod.offset[0] * i, mod.offset[1] * i, mod.offset[2] * i);
          }
          parts.push(clone);
        }
        base.dispose();
        const merged = mergeGeometries(parts, false);
        parts.forEach((p) => p.dispose());
        if (merged) {
          current.dispose();
          current = merged;
        }
      }
    }
  }

  current.computeBoundingBox();
  current.computeBoundingSphere();
  return current;
}

export function buildSceneObjectGeometry(obj: SceneObject): THREE.BufferGeometry {
  const base = buildBaseGeometry(obj.type, obj.params, obj.customGeometry);
  if (!obj.modifiers || obj.modifiers.length === 0) {
    return base;
  }
  const result = applyModifiersToGeometry(base, obj.modifiers);
  base.dispose();
  return result;
}

export function geometryToCustomData(geo: THREE.BufferGeometry): CustomGeometryData {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!nonIndexed.getAttribute('normal')) nonIndexed.computeVertexNormals();
  const posAttr = nonIndexed.getAttribute('position');
  const normAttr = nonIndexed.getAttribute('normal');
  const uvAttr = nonIndexed.getAttribute('uv');
  const data: CustomGeometryData = {
    positions: Array.from(posAttr.array as Float32Array),
    normals: normAttr ? Array.from(normAttr.array as Float32Array) : undefined,
    uvs: uvAttr ? Array.from(uvAttr.array as Float32Array) : undefined,
  };
  nonIndexed.dispose();
  return data;
}
