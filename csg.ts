import * as THREE from 'three';

/**
 * Compact, dependency-free BSP CSG evaluator (Evan Wallace algorithm)
 * supporting Union, Subtract, and Intersect between two Three.js meshes.
 */

const EPSILON = 1e-5;
const COPLANAR = 0;
const FRONT = 1;
const BACK = 2;
const SPANNING = 3;

class CSGVertex {
  constructor(
    public pos: THREE.Vector3,
    public normal: THREE.Vector3,
    public uv: THREE.Vector2,
  ) {}

  clone(): CSGVertex {
    return new CSGVertex(this.pos.clone(), this.normal.clone(), this.uv.clone());
  }

  flip(): void {
    this.normal.negate();
  }

  interpolate(other: CSGVertex, t: number): CSGVertex {
    return new CSGVertex(
      this.pos.clone().lerp(other.pos, t),
      this.normal.clone().lerp(other.normal, t).normalize(),
      this.uv.clone().lerp(other.uv, t),
    );
  }
}

class CSGPlane {
  constructor(
    public normal: THREE.Vector3,
    public w: number,
  ) {}

  static fromPoints(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): CSGPlane | null {
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
    if (n.lengthSq() < 1e-12) return null;
    n.normalize();
    return new CSGPlane(n, n.dot(a));
  }

  clone(): CSGPlane {
    return new CSGPlane(this.normal.clone(), this.w);
  }

  flip(): void {
    this.normal.negate();
    this.w = -this.w;
  }

  splitPolygon(
    polygon: CSGPolygon,
    coplanarFront: CSGPolygon[],
    coplanarBack: CSGPolygon[],
    front: CSGPolygon[],
    back: CSGPolygon[],
  ): void {
    let polygonType = 0;
    const types: number[] = [];
    for (let i = 0; i < polygon.vertices.length; i++) {
      const t = this.normal.dot(polygon.vertices[i].pos) - this.w;
      const type = t < -EPSILON ? BACK : t > EPSILON ? FRONT : COPLANAR;
      polygonType |= type;
      types.push(type);
    }

    switch (polygonType) {
      case COPLANAR:
        (this.normal.dot(polygon.plane.normal) > 0 ? coplanarFront : coplanarBack).push(polygon);
        break;
      case FRONT:
        front.push(polygon);
        break;
      case BACK:
        back.push(polygon);
        break;
      case SPANNING: {
        const f: CSGVertex[] = [];
        const b: CSGVertex[] = [];
        for (let i = 0; i < polygon.vertices.length; i++) {
          const j = (i + 1) % polygon.vertices.length;
          const ti = types[i];
          const tj = types[j];
          const vi = polygon.vertices[i];
          const vj = polygon.vertices[j];
          if (ti !== BACK) f.push(vi);
          if (ti !== FRONT) b.push(ti !== BACK ? vi.clone() : vi);
          if ((ti | tj) === SPANNING) {
            const denom = this.normal.dot(vj.pos.clone().sub(vi.pos));
            if (Math.abs(denom) > 1e-10) {
              const t = (this.w - this.normal.dot(vi.pos)) / denom;
              const v = vi.interpolate(vj, Math.max(0, Math.min(1, t)));
              f.push(v);
              b.push(v.clone());
            }
          }
        }
        if (f.length >= 3) front.push(new CSGPolygon(f));
        if (b.length >= 3) back.push(new CSGPolygon(b));
        break;
      }
    }
  }
}

class CSGPolygon {
  public plane: CSGPlane;
  constructor(public vertices: CSGVertex[]) {
    const p = CSGPlane.fromPoints(vertices[0].pos, vertices[1].pos, vertices[2].pos);
    this.plane = p ?? new CSGPlane(new THREE.Vector3(0, 1, 0), 0);
  }

  clone(): CSGPolygon {
    return new CSGPolygon(this.vertices.map((v) => v.clone()));
  }

  flip(): void {
    this.vertices.reverse().forEach((v) => v.flip());
    this.plane.flip();
  }
}

class CSGNode {
  public plane: CSGPlane | null = null;
  public front: CSGNode | null = null;
  public back: CSGNode | null = null;
  public polygons: CSGPolygon[] = [];

  constructor(polygons?: CSGPolygon[], depth = 0) {
    if (polygons && polygons.length > 0) {
      this.build(polygons, depth);
    }
  }

  invert(): void {
    for (const p of this.polygons) p.flip();
    this.plane?.flip();
    this.front?.invert();
    this.back?.invert();
    const tmp = this.front;
    this.front = this.back;
    this.back = tmp;
  }

  clipPolygons(polygons: CSGPolygon[]): CSGPolygon[] {
    if (!this.plane) return polygons.slice();
    let front: CSGPolygon[] = [];
    let back: CSGPolygon[] = [];
    for (const p of polygons) {
      this.plane.splitPolygon(p, front, back, front, back);
    }
    if (this.front) front = this.front.clipPolygons(front);
    back = this.back ? this.back.clipPolygons(back) : [];
    return front.concat(back);
  }

  clipTo(bsp: CSGNode): void {
    this.polygons = bsp.clipPolygons(this.polygons);
    this.front?.clipTo(bsp);
    this.back?.clipTo(bsp);
  }

  allPolygons(): CSGPolygon[] {
    let polys = this.polygons.slice();
    if (this.front) polys = polys.concat(this.front.allPolygons());
    if (this.back) polys = polys.concat(this.back.allPolygons());
    return polys;
  }

  build(polygons: CSGPolygon[], depth = 0): void {
    if (polygons.length === 0 || depth > 28) {
      this.polygons.push(...polygons);
      return;
    }
    if (!this.plane) this.plane = polygons[0].plane.clone();
    const front: CSGPolygon[] = [];
    const back: CSGPolygon[] = [];
    for (const p of polygons) {
      this.plane.splitPolygon(p, this.polygons, this.polygons, front, back);
    }
    if (front.length > 0) {
      if (!this.front) this.front = new CSGNode();
      this.front.build(front, depth + 1);
    }
    if (back.length > 0) {
      if (!this.back) this.back = new CSGNode();
      this.back.build(back, depth + 1);
    }
  }
}

function geometryToPolygons(geo: THREE.BufferGeometry, matrix?: THREE.Matrix4): CSGPolygon[] {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (matrix) g.applyMatrix4(matrix);
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const pos = g.getAttribute('position');
  const norm = g.getAttribute('normal');
  const uv = g.getAttribute('uv');
  const polygons: CSGPolygon[] = [];

  for (let i = 0; i < pos.count; i += 3) {
    const verts: CSGVertex[] = [];
    for (let k = 0; k < 3; k++) {
      const idx = i + k;
      verts.push(
        new CSGVertex(
          new THREE.Vector3(pos.getX(idx), pos.getY(idx), pos.getZ(idx)),
          new THREE.Vector3(norm.getX(idx), norm.getY(idx), norm.getZ(idx)).normalize(),
          uv ? new THREE.Vector2(uv.getX(idx), uv.getY(idx)) : new THREE.Vector2(0, 0),
        ),
      );
    }
    if (CSGPlane.fromPoints(verts[0].pos, verts[1].pos, verts[2].pos)) {
      polygons.push(new CSGPolygon(verts));
    }
  }
  g.dispose();
  return polygons;
}

function polygonsToGeometry(polygons: CSGPolygon[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  for (const p of polygons) {
    for (let i = 2; i < p.vertices.length; i++) {
      const v0 = p.vertices[0];
      const v1 = p.vertices[i - 1];
      const v2 = p.vertices[i];
      positions.push(v0.pos.x, v0.pos.y, v0.pos.z, v1.pos.x, v1.pos.y, v1.pos.z, v2.pos.x, v2.pos.y, v2.pos.z);
      normals.push(v0.normal.x, v0.normal.y, v0.normal.z, v1.normal.x, v1.normal.y, v1.normal.z, v2.normal.x, v2.normal.y, v2.normal.z);
      uvs.push(v0.uv.x, v0.uv.y, v1.uv.x, v1.uv.y, v2.uv.x, v2.uv.y);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

export type BooleanOperation = 'union' | 'subtract' | 'intersect';

export function performBooleanCSG(
  geoA: THREE.BufferGeometry,
  matrixA: THREE.Matrix4,
  geoB: THREE.BufferGeometry,
  matrixB: THREE.Matrix4,
  operation: BooleanOperation,
): THREE.BufferGeometry {
  // Convert B into A's local space so the resulting mesh stays rooted at A's transform
  const invA = matrixA.clone().invert();
  const relB = new THREE.Matrix4().multiplyMatrices(invA, matrixB);

  const a = new CSGNode(geometryToPolygons(geoA));
  const b = new CSGNode(geometryToPolygons(geoB, relB));

  if (operation === 'union') {
    a.clipTo(b);
    b.clipTo(a);
    b.invert();
    b.clipTo(a);
    b.invert();
    a.build(b.allPolygons());
    return polygonsToGeometry(a.allPolygons());
  }

  if (operation === 'subtract') {
    a.invert();
    a.clipTo(b);
    b.clipTo(a);
    b.invert();
    b.clipTo(a);
    b.invert();
    a.build(b.allPolygons());
    a.invert();
    return polygonsToGeometry(a.allPolygons());
  }

  // intersect
  a.invert();
  b.clipTo(a);
  b.invert();
  a.clipTo(b);
  b.clipTo(a);
  a.build(b.allPolygons());
  a.invert();
  return polygonsToGeometry(a.allPolygons());
}
