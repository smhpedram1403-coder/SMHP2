import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import type { SceneObject, StudioProject } from '../types/studio';
import { buildSceneObjectGeometry, geometryToCustomData } from './geometryBuilder';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function safeFileName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'solstice-scene';
}

export function buildExportGroup(objects: SceneObject[]): THREE.Group {
  const root = new THREE.Group();
  root.name = 'SolsticeScene';

  const nodeMap = new Map<string, THREE.Object3D>();
  for (const obj of objects) {
    if (!obj.visible) continue;
    let node: THREE.Object3D;
    if (obj.type === 'empty') {
      node = new THREE.Group();
    } else {
      const geo = buildSceneObjectGeometry(obj);
      const mat = new THREE.MeshPhysicalMaterial({
        name: obj.material.name,
        color: new THREE.Color(obj.material.color),
        metalness: obj.material.metalness,
        roughness: obj.material.roughness,
        clearcoat: obj.material.clearcoat,
        emissive: new THREE.Color(obj.material.emissive),
        emissiveIntensity: obj.material.emissiveIntensity,
        transparent: obj.material.opacity < 0.99,
        opacity: obj.material.opacity,
      });
      node = new THREE.Mesh(geo, mat);
    }
    node.name = obj.name;
    node.position.set(obj.position[0], obj.position[1], obj.position[2]);
    node.rotation.set(obj.rotation[0], obj.rotation[1], obj.rotation[2]);
    node.scale.set(obj.scale[0], obj.scale[1], obj.scale[2]);
    nodeMap.set(obj.id, node);
  }

  for (const obj of objects) {
    const node = nodeMap.get(obj.id);
    if (!node) continue;
    if (obj.parentId && nodeMap.has(obj.parentId)) {
      nodeMap.get(obj.parentId)!.add(node);
    } else {
      root.add(node);
    }
  }
  return root;
}

function disposeExportGroup(group: THREE.Group): void {
  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
      else child.material.dispose();
    }
  });
}

export function exportProjectJson(project: StudioProject): void {
  const payload = {
    format: 'solstice-3d-project',
    version: 1,
    name: project.name,
    description: project.description,
    lighting: project.lighting,
    cursor3D: project.cursor3D,
    objects: project.objects,
    accentColor: project.accentColor,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  triggerDownload(blob, `${safeFileName(project.name)}.json`);
}

export function exportProjectObj(project: StudioProject): void {
  const group = buildExportGroup(project.objects);
  const exporter = new OBJExporter();
  const objText = exporter.parse(group);
  disposeExportGroup(group);
  triggerDownload(new Blob([objText], { type: 'text/plain;charset=utf-8' }), `${safeFileName(project.name)}.obj`);
}

export async function exportProjectGltf(project: StudioProject, binary: boolean): Promise<void> {
  const group = buildExportGroup(project.objects);
  const exporter = new GLTFExporter();
  await new Promise<void>((resolve, reject) => {
    exporter.parse(
      group,
      (result) => {
        if (binary && result instanceof ArrayBuffer) {
          triggerDownload(new Blob([result], { type: 'model/gltf-binary' }), `${safeFileName(project.name)}.glb`);
        } else {
          const json = JSON.stringify(result, null, 2);
          triggerDownload(new Blob([json], { type: 'model/gltf+json' }), `${safeFileName(project.name)}.gltf`);
        }
        resolve();
      },
      (err) => reject(err),
      { binary },
    );
  });
  disposeExportGroup(group);
}

export async function importLocalFile(file: File): Promise<{
  kind: 'project' | 'meshes';
  name: string;
  projectData?: Partial<StudioProject>;
  meshes?: SceneObject[];
}> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const baseName = file.name.replace(/\.[^.]+$/, '') || 'Imported Asset';

  if (ext === 'json') {
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed?.objects)) {
      return {
        kind: 'project',
        name: typeof parsed.name === 'string' ? parsed.name : baseName,
        projectData: {
          name: typeof parsed.name === 'string' ? parsed.name : baseName,
          description: typeof parsed.description === 'string' ? parsed.description : 'Imported from local JSON file.',
          objects: parsed.objects,
          lighting: parsed.lighting,
          cursor3D: parsed.cursor3D,
          accentColor: parsed.accentColor,
        },
      };
    }
    throw new Error('JSON file does not contain a valid Solstice 3D scene objects array.');
  }

  const meshesFromGroup = (root: THREE.Object3D): SceneObject[] => {
    const imported: SceneObject[] = [];
    root.updateMatrixWorld(true);
    let idx = 1;
    root.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const geo = child.geometry.clone();
      const mat = Array.isArray(child.material) ? child.material[0] : child.material;
      const stdMat = mat instanceof THREE.MeshStandardMaterial ? mat : null;
      const pos = new THREE.Vector3();
      const quat = new THREE.Quaternion();
      const scale = new THREE.Vector3();
      child.matrixWorld.decompose(pos, quat, scale);
      const euler = new THREE.Euler().setFromQuaternion(quat);

      imported.push({
        id: `imp_${Date.now().toString(36)}_${idx}`,
        name: child.name || `${baseName} ${idx}`,
        type: 'box',
        parentId: null,
        visible: true,
        locked: false,
        position: [pos.x, pos.y, pos.z],
        rotation: [euler.x, euler.y, euler.z],
        scale: [scale.x, scale.y, scale.z],
        params: {},
        material: {
          name: stdMat?.name || 'Imported Mat',
          color: stdMat ? `#${stdMat.color.getHexString()}` : '#cfd8dc',
          metalness: stdMat?.metalness ?? 0.1,
          roughness: stdMat?.roughness ?? 0.55,
          clearcoat: 0,
          emissive: stdMat ? `#${stdMat.emissive.getHexString()}` : '#000000',
          emissiveIntensity: stdMat?.emissiveIntensity ?? 0,
          opacity: stdMat?.opacity ?? 1,
          bumpType: 'none',
          bumpScale: 0.01,
          wireframe: false,
        },
        modifiers: [],
        customGeometry: geometryToCustomData(geo),
      });
      geo.dispose();
      idx += 1;
    });
    return imported;
  };

  if (ext === 'obj') {
    const text = await file.text();
    const loader = new OBJLoader();
    const group = loader.parse(text);
    const meshes = meshesFromGroup(group);
    if (meshes.length === 0) throw new Error('No mesh geometry found in OBJ file.');
    return { kind: 'meshes', name: baseName, meshes };
  }

  if (ext === 'glb' || ext === 'gltf') {
    const buffer = await file.arrayBuffer();
    const loader = new GLTFLoader();
    const gltf = await new Promise<any>((resolve, reject) => {
      loader.parse(buffer, '', resolve, reject);
    });
    const meshes = meshesFromGroup(gltf.scene);
    if (meshes.length === 0) throw new Error('No mesh geometry found in GLTF/GLB file.');
    return { kind: 'meshes', name: baseName, meshes };
  }

  throw new Error(`Unsupported file format ".${ext}". Use .json, .obj, .gltf, or .glb.`);
}
