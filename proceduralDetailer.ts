import * as THREE from 'three';
import type { DetailPassType, MaterialConfig, SceneObject } from '../types/studio';
import { buildSceneObjectGeometry } from './geometryBuilder';

let uidCounter = 1;
const nextId = (prefix: string) => `${prefix}_${Date.now().toString(36)}_${(uidCounter++).toString(36)}`;

function makeMat(overrides: Partial<MaterialConfig>): MaterialConfig {
  return {
    name: overrides.name ?? 'Detail Accent',
    color: overrides.color ?? '#4a5a63',
    metalness: overrides.metalness ?? 0.65,
    roughness: overrides.roughness ?? 0.32,
    clearcoat: overrides.clearcoat ?? 0,
    emissive: overrides.emissive ?? '#000000',
    emissiveIntensity: overrides.emissiveIntensity ?? 0,
    opacity: overrides.opacity ?? 1,
    bumpType: overrides.bumpType ?? 'none',
    bumpScale: overrides.bumpScale ?? 0.01,
    wireframe: false,
  };
}

function darkenHex(hex: string, factor = 0.72): string {
  const c = new THREE.Color(hex);
  c.multiplyScalar(factor);
  return `#${c.getHexString()}`;
}

export function getObjectLocalBounds(obj: SceneObject): { size: [number, number, number]; center: [number, number, number] } {
  const geo = buildSceneObjectGeometry(obj);
  geo.computeBoundingBox();
  const bb = geo.boundingBox ?? new THREE.Box3(new THREE.Vector3(-0.5, -0.5, -0.5), new THREE.Vector3(0.5, 0.5, 0.5));
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  bb.getSize(size);
  bb.getCenter(center);
  geo.dispose();
  return {
    size: [Math.max(0.08, size.x), Math.max(0.08, size.y), Math.max(0.08, size.z)],
    center: [center.x, center.y, center.z],
  };
}

/**
 * Generates crisp, editable child kitbash parts flush with the parent object's local bounds.
 * Zero latency, offline-safe, and preserves the parent silhouette.
 */
export function generateProceduralDetailPass(
  parent: SceneObject,
  passType: DetailPassType,
): { summary: string; parts: SceneObject[] } {
  const { size, center } = getObjectLocalBounds(parent);
  const [sx, sy, sz] = size;
  const [cx, cy, cz] = center;
  const hx = sx / 2;
  const hy = sy / 2;
  const hz = sz / 2;
  const minDim = Math.min(sx, sy, sz);

  const darkAccent = darkenHex(parent.material.color, 0.68);
  const trimMat = makeMat({
    name: 'Brushed Trim',
    color: '#d6dde0',
    metalness: 0.78,
    roughness: 0.28,
    bumpType: 'brushed',
    bumpScale: 0.012,
  });
  const fastenerMat = makeMat({
    name: 'Hex Bolt Steel',
    color: '#5c6b73',
    metalness: 0.85,
    roughness: 0.24,
  });
  const seamMat = makeMat({
    name: 'Panel Seam',
    color: darkAccent,
    metalness: 0.25,
    roughness: 0.72,
    bumpType: 'panel',
    bumpScale: 0.015,
  });
  const ventMat = makeMat({
    name: 'Vent Louver',
    color: '#344148',
    metalness: 0.45,
    roughness: 0.52,
  });
  const warmAccentMat = makeMat({
    name: 'Anodized Coral Trim',
    color: '#d96b59',
    metalness: 0.2,
    roughness: 0.42,
    clearcoat: 0.25,
  });

  const makeChild = (
    name: string,
    type: SceneObject['type'],
    position: [number, number, number],
    rotation: [number, number, number],
    params: SceneObject['params'],
    material: MaterialConfig,
  ): SceneObject => ({
    id: nextId(`kb_${passType}`),
    name,
    type,
    parentId: parent.id,
    visible: true,
    locked: false,
    position,
    rotation,
    scale: [1, 1, 1],
    params,
    material,
    modifiers: [],
    isKitbash: true,
    detailTag: passType,
  });

  const parts: SceneObject[] = [];

  if (passType === 'bevels' || passType === 'trims') {
    const t = Math.max(0.018, minDim * 0.055);
    const pad = t * 0.35;
    // Upper & lower perimeter collar rails
    parts.push(
      makeChild(
        `${parent.name} Top Collar`,
        'bevelBox',
        [cx, cy + hy - t * 0.5, cz],
        [0, 0, 0],
        { width: sx + pad, height: t * 1.1, depth: sz + pad, bevel: t * 0.28 },
        trimMat,
      ),
      makeChild(
        `${parent.name} Base Collar`,
        'bevelBox',
        [cx, cy - hy + t * 0.5, cz],
        [0, 0, 0],
        { width: sx + pad * 1.2, height: t * 1.2, depth: sz + pad * 1.2, bevel: t * 0.25 },
        trimMat,
      ),
      makeChild(
        `${parent.name} Accent Band`,
        'box',
        [cx, cy, cz],
        [0, 0, 0],
        { width: sx + pad * 0.5, height: t * 0.7, depth: sz + pad * 0.5 },
        warmAccentMat,
      ),
    );
    return { summary: `Added chamfered collar trims & accent band to ${parent.name}.`, parts };
  }

  if (passType === 'fasteners') {
    const r = Math.max(0.014, minDim * 0.036);
    const h = r * 0.75;
    const ox = Math.max(0.04, hx * 0.72);
    const oy = Math.max(0.04, hy * 0.72);
    const corners: Array<[number, number]> = [
      [-ox, -oy],
      [ox, -oy],
      [-ox, oy],
      [ox, oy],
    ];
    corners.forEach(([x, y], i) => {
      parts.push(
        makeChild(
          `${parent.name} Fastener F${i + 1}`,
          'cylinder',
          [cx + x, cy + y, cz + hz + h * 0.35],
          [Math.PI / 2, 0, 0],
          { radiusTop: r, radiusBottom: r, height: h, radialSegments: 6 },
          fastenerMat,
        ),
        makeChild(
          `${parent.name} Fastener B${i + 1}`,
          'cylinder',
          [cx + x, cy + y, cz - hz - h * 0.35],
          [Math.PI / 2, 0, 0],
          { radiusTop: r, radiusBottom: r, height: h, radialSegments: 6 },
          fastenerMat,
        ),
      );
    });
    return { summary: `Mounted 8 hex fasteners on front & back faces of ${parent.name}.`, parts };
  }

  if (passType === 'panels') {
    const thick = Math.max(0.01, minDim * 0.025);
    parts.push(
      makeChild(
        `${parent.name} Front Plate`,
        'bevelBox',
        [cx, cy, cz + hz + thick * 0.35],
        [0, 0, 0],
        { width: sx * 0.74, height: sy * 0.7, depth: thick, bevel: thick * 0.35 },
        seamMat,
      ),
      makeChild(
        `${parent.name} Back Plate`,
        'bevelBox',
        [cx, cy, cz - hz - thick * 0.35],
        [0, 0, 0],
        { width: sx * 0.74, height: sy * 0.7, depth: thick, bevel: thick * 0.35 },
        seamMat,
      ),
      makeChild(
        `${parent.name} Side Hatch L`,
        'bevelBox',
        [cx - hx - thick * 0.35, cy, cz],
        [0, 0, 0],
        { width: thick, height: sy * 0.52, depth: sz * 0.56, bevel: thick * 0.3 },
        seamMat,
      ),
      makeChild(
        `${parent.name} Side Hatch R`,
        'bevelBox',
        [cx + hx + thick * 0.35, cy, cz],
        [0, 0, 0],
        { width: thick, height: sy * 0.52, depth: sz * 0.56, bevel: thick * 0.3 },
        seamMat,
      ),
    );
    return { summary: `Added recessed perimeter service panels on ${parent.name}.`, parts };
  }

  if (passType === 'vents') {
    const slatCount = 5;
    const slatW = sx * 0.58;
    const slatH = Math.max(0.012, (sy * 0.38) / (slatCount * 1.9));
    const slatD = Math.max(0.018, minDim * 0.045);
    for (let i = 0; i < slatCount; i++) {
      const yOff = ((i / (slatCount - 1)) - 0.5) * sy * 0.42;
      parts.push(
        makeChild(
          `${parent.name} Vent Slat ${i + 1}`,
          'box',
          [cx, cy + yOff, cz + hz + slatD * 0.25],
          [0.32, 0, 0],
          { width: slatW, height: slatH, depth: slatD },
          ventMat,
        ),
      );
    }
    return { summary: `Installed ${slatCount} angled cooling louvers along ${parent.name}.`, parts };
  }

  if (passType === 'wear') {
    const plate = Math.max(0.016, minDim * 0.06);
    const len = minDim * 0.26;
    const sxSign = [-1, 1];
    const szSign = [-1, 1];
    let idx = 1;
    for (const ax of sxSign) {
      for (const az of szSign) {
        parts.push(
          makeChild(
            `${parent.name} Corner Guard ${idx++}`,
            'bevelBox',
            [cx + ax * (hx - len * 0.22), cy + hy - plate * 0.15, cz + az * (hz - len * 0.22)],
            [0, 0, 0],
            { width: len * 0.5, height: plate * 0.9, depth: len * 0.5, bevel: plate * 0.22 },
            trimMat,
          ),
        );
      }
    }
    return { summary: `Applied 4 reinforced edge-wear corner plates to ${parent.name}.`, parts };
  }

  if (passType === 'props') {
    const r = Math.max(0.025, minDim * 0.07);
    parts.push(
      makeChild(
        `${parent.name} Grab Handle`,
        'capsule',
        [cx, cy + hy + r * 1.15, cz],
        [0, 0, Math.PI / 2],
        { radius: r * 0.55, length: sx * 0.36 },
        warmAccentMat,
      ),
      makeChild(
        `${parent.name} Handle Foot L`,
        'cylinder',
        [cx - sx * 0.2, cy + hy + r * 0.45, cz],
        [0, 0, 0],
        { radiusTop: r * 0.5, radiusBottom: r * 0.72, height: r * 1.1, radialSegments: 12 },
        fastenerMat,
      ),
      makeChild(
        `${parent.name} Handle Foot R`,
        'cylinder',
        [cx + sx * 0.2, cy + hy + r * 0.45, cz],
        [0, 0, 0],
        { radiusTop: r * 0.5, radiusBottom: r * 0.72, height: r * 1.1, radialSegments: 12 },
        fastenerMat,
      ),
      makeChild(
        `${parent.name} Status Indicator`,
        'sphere',
        [cx + hx * 0.55, cy + hy + r * 0.2, cz + hz * 0.55],
        [0, 0, 0],
        { radius: r * 0.55, radialSegments: 14 },
        makeMat({
          name: 'Soft Amber Lamp',
          color: '#f5be63',
          emissive: '#f5a638',
          emissiveIntensity: 0.75,
          roughness: 0.2,
          metalness: 0.05,
        }),
      ),
    );
    return { summary: `Added carry handle assembly & indicator beacon to ${parent.name}.`, parts };
  }

  // LOD sub-parts
  const footR = Math.max(0.03, minDim * 0.09);
  const footH = Math.max(0.03, minDim * 0.06);
  const fx = hx * 0.7;
  const fz = hz * 0.7;
  [
    [-fx, -fz],
    [fx, -fz],
    [-fx, fz],
    [fx, fz],
  ].forEach(([x, z], i) => {
    parts.push(
      makeChild(
        `${parent.name} Isolator Pad ${i + 1}`,
        'cylinder',
        [cx + x, cy - hy - footH * 0.35, cz + z],
        [0, 0, 0],
        { radiusTop: footR * 0.78, radiusBottom: footR, height: footH, radialSegments: 14 },
        ventMat,
      ),
    );
  });
  return { summary: `Added 4 grounded isolator foot sub-parts under ${parent.name}.`, parts };
}
