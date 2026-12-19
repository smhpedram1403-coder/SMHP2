import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { useStudioStore } from '../store/useStudioStore';
import { ENVIRONMENT_PRESETS } from '../data/presets';
import { buildSceneObjectGeometry, geometryToCustomData } from '../engine/geometryBuilder';
import {
  getBumpTexture,
  getClayMatcapTexture,
  getContactShadowTexture,
} from '../engine/proceduralTextures';
import { applySculptStroke, extractUniqueVertices } from '../engine/meshOps';
import type { SceneObject } from '../types/studio';

// Module-level reusable math helpers (zero GC inside render loop)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _invMat = new THREE.Matrix4();
const _normalMat = new THREE.Matrix3();
const _box3 = new THREE.Box3();
const _pointer = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

interface RendererInfoState {
  backendLabel: string;
  contextLost: boolean;
  webgpuStatus: 'checking' | 'available' | 'fallback';
}

export const Viewport3D: React.FC<{
  onBackendStatus?: (label: string) => void;
}> = ({ onBackendStatus }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [info, setInfo] = useState<RendererInfoState>({
    backendLabel: 'WebGL2 Studio',
    contextLost: false,
    webgpuStatus: 'checking',
  });

  // Store-synced refs so the WebGL lifecycle never tears down on UI state changes
  const projects = useStudioStore((s) => s.projects);
  const activeProjectId = useStudioStore((s) => s.activeProjectId);
  const activeProject = projects.find((p) => p.id === activeProjectId) ?? projects[0];

  const mode = useStudioStore((s) => s.mode);
  const editSubMode = useStudioStore((s) => s.editSubMode);
  const editSelection = useStudioStore((s) => s.editSelection);
  const transformTool = useStudioStore((s) => s.transformTool);
  const axisConstraint = useStudioStore((s) => s.axisConstraint);
  const pivotOrientation = useStudioStore((s) => s.pivotOrientation);
  const shadingMode = useStudioStore((s) => s.shadingMode);
  const showWireframeOverlay = useStudioStore((s) => s.showWireframeOverlay);
  const snapToGrid = useStudioStore((s) => s.snapToGrid);
  const gridSnapStep = useStudioStore((s) => s.gridSnapStep);
  const snapAngle = useStudioStore((s) => s.snapAngle);
  const angleSnapStep = useStudioStore((s) => s.angleSnapStep);
  const snapToVertex = useStudioStore((s) => s.snapToVertex);
  const sculptBrush = useStudioStore((s) => s.sculptBrush);
  const sculptRadius = useStudioStore((s) => s.sculptRadius);
  const sculptStrength = useStudioStore((s) => s.sculptStrength);
  const focusRequestCounter = useStudioStore((s) => s.focusRequestCounter);

  const sceneCtxRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    orbit: OrbitControls;
    transform: TransformControls;
    contentRoot: THREE.Group;
    overlayGroup: THREE.Group;
    editOverlayGroup: THREE.Group;
    cursorMesh: THREE.Group;
    brushRing: THREE.Mesh;
    gridHelper: THREE.GridHelper | null;
    floorMesh: THREE.Mesh;
    contactShadow: THREE.Mesh;
    keyLight: THREE.DirectionalLight;
    hemiLight: THREE.HemisphereLight;
    rimLight: THREE.DirectionalLight;
    spotLight: THREE.SpotLight;
    areaLight: THREE.RectAreaLight | null;
    isSoftwareGl: boolean;
    objectMap: Map<string, THREE.Object3D>;
    meshMap: Map<string, THREE.Mesh>;
    signatureMap: Map<string, string>;
    requestRender: () => void;
    cameraGoal: { pos: THREE.Vector3; target: THREE.Vector3 } | null;
    sculpting: { active: boolean; objId: string | null; dirty: boolean };
    draggingGizmo: boolean;
  } | null>(null);

  const storeSnapshotRef = useRef({
    mode,
    editSubMode,
    editSelection,
    transformTool,
    axisConstraint,
    pivotOrientation,
    shadingMode,
    showWireframeOverlay,
    snapToGrid,
    gridSnapStep,
    snapAngle,
    angleSnapStep,
    snapToVertex,
    sculptBrush,
    sculptRadius,
    sculptStrength,
    activeProject,
  });

  useEffect(() => {
    storeSnapshotRef.current = {
      mode,
      editSubMode,
      editSelection,
      transformTool,
      axisConstraint,
      pivotOrientation,
      shadingMode,
      showWireframeOverlay,
      snapToGrid,
      gridSnapStep,
      snapAngle,
      angleSnapStep,
      snapToVertex,
      sculptBrush,
      sculptRadius,
      sculptStrength,
      activeProject,
    };
  });

  // One-time WebGL2 initialization + WebGPU capability probe
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let cancelled = false;

    // Probe WebGPU availability honestly while safely falling back to WebGL2 for full Three.js tool support
    (async () => {
      try {
        const navAny = navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } };
        if (navAny.gpu && typeof navAny.gpu.requestAdapter === 'function') {
          const adapter = await navAny.gpu.requestAdapter();
          if (!cancelled) {
            const label = adapter ? 'WebGPU Ready · WebGL2 Active' : 'WebGL2 (WebGPU Fallback)';
            setInfo((prev) => ({
              ...prev,
              webgpuStatus: adapter ? 'available' : 'fallback',
              backendLabel: label,
            }));
            onBackendStatus?.(label);
          }
          return;
        }
      } catch {
        // Fallback silently to WebGL2
      }
      if (!cancelled) {
        const label = 'WebGL2 (WebGPU Unavailable)';
        setInfo((prev) => ({ ...prev, webgpuStatus: 'fallback', backendLabel: label }));
        onBackendStatus?.(label);
      }
    })();

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#eaf2f1');
    scene.fog = new THREE.Fog('#eaf2f1', 16, 44);

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.05, 120);
    camera.position.set(4.6, 3.3, 5.2);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.outline = 'none';
    container.appendChild(renderer.domElement);

    // Mandatory Studio Reflection Map via RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    // Lighting Rig
    const hemiLight = new THREE.HemisphereLight('#eef7fc', '#d8d2c6', 1.05);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff4e0', 2.25);
    keyLight.position.set(6, 9, 5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.left = -7;
    keyLight.shadow.camera.right = 7;
    keyLight.shadow.camera.top = 7;
    keyLight.shadow.camera.bottom = -7;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 28;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#b9ddf6', 0.9);
    rimLight.position.set(-6, 4.5, -5);
    scene.add(rimLight);

    const spotLight = new THREE.SpotLight('#fff0d6', 0, 26, Math.PI / 5, 0.55, 1.4);
    spotLight.position.set(-4, 6, 4);
    spotLight.visible = false;
    scene.add(spotLight);

    let areaLight: THREE.RectAreaLight | null = null;
    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      areaLight = new THREE.RectAreaLight('#f7fbff', 2.4, 5.5, 3.5);
      areaLight.position.set(-3.5, 5.2, 4.2);
      areaLight.lookAt(0, 0.8, 0);
      scene.add(areaLight);
    }

    // Studio floor & soft radial contact shadow
    const floorGeo = new THREE.CircleGeometry(28, 64);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#f3f1eb',
      roughness: 0.92,
      metalness: 0,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.y = -0.005;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const contactGeo = new THREE.PlaneGeometry(5.6, 5.6);
    contactGeo.rotateX(-Math.PI / 2);
    const contactMat = new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    });
    const contactShadow = new THREE.Mesh(contactGeo, contactMat);
    contactShadow.position.y = 0.002;
    scene.add(contactShadow);

    const gridHelper = new THREE.GridHelper(16, 32, '#b8c8ca', '#d5e0e1');
    gridHelper.position.y = 0.004;
    scene.add(gridHelper);

    const contentRoot = new THREE.Group();
    scene.add(contentRoot);

    const overlayGroup = new THREE.Group();
    scene.add(overlayGroup);

    const editOverlayGroup = new THREE.Group();
    scene.add(editOverlayGroup);

    // 3D Cursor reticle (Blender-style crosshair + dashed ring)
    const cursorMesh = new THREE.Group();
    const ringGeo = new THREE.RingGeometry(0.11, 0.145, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ color: '#d96b59', side: THREE.DoubleSide, depthTest: false });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    const crossGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-0.22, 0, 0), new THREE.Vector3(0.22, 0, 0),
      new THREE.Vector3(0, 0, -0.22), new THREE.Vector3(0, 0, 0.22),
      new THREE.Vector3(0, -0.18, 0), new THREE.Vector3(0, 0.18, 0),
    ]);
    const cross = new THREE.LineSegments(crossGeo, new THREE.LineBasicMaterial({ color: '#1f3138', depthTest: false }));
    cursorMesh.add(ring, cross);
    cursorMesh.renderOrder = 999;
    scene.add(cursorMesh);

    // Sculpt brush cursor ring
    const brushGeo = new THREE.RingGeometry(0.92, 1.0, 36);
    const brushMat = new THREE.MeshBasicMaterial({ color: '#327db3', side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthTest: false });
    const brushRing = new THREE.Mesh(brushGeo, brushMat);
    brushRing.visible = false;
    brushRing.renderOrder = 998;
    scene.add(brushRing);

    // Controls
    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.enableDamping = !isSoftwareGl;
    orbit.dampingFactor = 0.08;
    orbit.target.set(0, 0.78, 0);
    orbit.minDistance = 0.8;
    orbit.maxDistance = 32;
    orbit.maxPolarAngle = Math.PI * 0.495;
    orbit.update();

    const transform = new TransformControls(camera, renderer.domElement);
    transform.setSize(0.85);
    const transformHelper = transform.getHelper();
    scene.add(transformHelper);

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;

        const ctx = sceneCtxRef.current;
        let animating = false;
        if (ctx?.cameraGoal) {
          const dt = 0.016;
          camera.position.x = THREE.MathUtils.damp(camera.position.x, ctx.cameraGoal.pos.x, 8, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, ctx.cameraGoal.pos.y, 8, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, ctx.cameraGoal.pos.z, 8, dt);
          orbit.target.x = THREE.MathUtils.damp(orbit.target.x, ctx.cameraGoal.target.x, 8, dt);
          orbit.target.y = THREE.MathUtils.damp(orbit.target.y, ctx.cameraGoal.target.y, 8, dt);
          orbit.target.z = THREE.MathUtils.damp(orbit.target.z, ctx.cameraGoal.target.z, 8, dt);
          if (
            camera.position.distanceTo(ctx.cameraGoal.pos) < 0.02 &&
            orbit.target.distanceTo(ctx.cameraGoal.target) < 0.02
          ) {
            ctx.cameraGoal = null;
          } else {
            animating = true;
          }
        }

        orbit.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || animating) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    const ctxObj = {
      scene,
      camera,
      renderer,
      orbit,
      transform,
      contentRoot,
      overlayGroup,
      editOverlayGroup,
      cursorMesh,
      brushRing,
      gridHelper,
      floorMesh,
      contactShadow,
      keyLight,
      hemiLight,
      rimLight,
      spotLight,
      areaLight,
      isSoftwareGl,
      objectMap: new Map<string, THREE.Object3D>(),
      meshMap: new Map<string, THREE.Mesh>(),
      signatureMap: new Map<string, string>(),
      requestRender,
      cameraGoal: null as { pos: THREE.Vector3; target: THREE.Vector3 } | null,
      sculpting: { active: false, objId: null as string | null, dirty: false },
      draggingGizmo: false,
    };
    sceneCtxRef.current = ctxObj;

    orbit.addEventListener('change', requestRender);
    orbit.addEventListener('start', () => {
      ctxObj.cameraGoal = null;
    });

    // TransformControls event wiring
    transform.addEventListener('dragging-changed', (event: any) => {
      const isDragging = Boolean(event.value);
      ctxObj.draggingGizmo = isDragging;
      orbit.enabled = !isDragging;
      if (!isDragging) {
        const attached = transform.object;
        const objId = attached?.userData?.studioId as string | undefined;
        if (objId && attached) {
          useStudioStore.getState().updateObjectTransform(
            objId,
            {
              position: [attached.position.x, attached.position.y, attached.position.z],
              rotation: [attached.rotation.x, attached.rotation.y, attached.rotation.z],
              scale: [attached.scale.x, attached.scale.y, attached.scale.z],
            },
            `Transformed ${attached.name || 'object'}`,
          );
        }
      }
      requestRender();
    });

    transform.addEventListener('objectChange', () => {
      const s = storeSnapshotRef.current;
      const attached = transform.object;
      if (ctxObj.draggingGizmo && s.snapToVertex && s.transformTool === 'move' && attached) {
        const objId = attached.userData.studioId as string | undefined;
        let bestDist = 0.25;
        let bestPos: THREE.Vector3 | null = null;
        const worldPos = attached.position;
        ctxObj.meshMap.forEach((otherMesh, id) => {
          if (id === objId || !otherMesh.visible) return;
          const posAttr = otherMesh.geometry.getAttribute('position');
          if (!posAttr || posAttr.count > 1200) return;
          otherMesh.updateWorldMatrix(true, false);
          for (let i = 0; i < posAttr.count; i += Math.max(1, Math.floor(posAttr.count / 80))) {
            _vecA.fromBufferAttribute(posAttr, i).applyMatrix4(otherMesh.matrixWorld);
            const d = _vecA.distanceTo(worldPos);
            if (d < bestDist) {
              bestDist = d;
              bestPos = _vecA.clone();
            }
          }
        });
        if (bestPos) {
          attached.position.copy(bestPos);
        }
      }
      requestRender();
    });

    // Context loss safety
    const onContextLost = (e: Event) => {
      e.preventDefault();
      setInfo((prev) => ({ ...prev, contextLost: true }));
    };
    const onContextRestored = () => {
      setInfo((prev) => ({ ...prev, contextLost: false }));
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // Pointer interactions (Select / 3D Cursor / Edit sub-selection / Sculpt strokes)
    let downX = 0;
    let downY = 0;

    const updatePointer = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const getRaycastMeshes = () => {
      const meshes: THREE.Mesh[] = [];
      ctxObj.meshMap.forEach((m) => {
        if (m.visible) meshes.push(m);
      });
      return meshes;
    };

    const applySculptAtEvent = (ev: PointerEvent) => {
      const s = storeSnapshotRef.current;
      const targetId = s.activeProject?.selectedIds[0];
      if (!targetId) return;
      const mesh = ctxObj.meshMap.get(targetId);
      if (!mesh) return;
      updatePointer(ev);
      _raycaster.setFromCamera(_pointer, camera);
      const hits = _raycaster.intersectObject(mesh, false);
      if (hits.length === 0) {
        brushRing.visible = false;
        requestRender();
        return;
      }
      const hit = hits[0];
      brushRing.visible = true;
      brushRing.position.copy(hit.point);
      if (hit.face) {
        _normalMat.getNormalMatrix(mesh.matrixWorld);
        _normal.copy(hit.face.normal).applyMatrix3(_normalMat).normalize();
        brushRing.position.addScaledVector(_normal, 0.012);
        _vecA.copy(brushRing.position).add(_normal);
        brushRing.lookAt(_vecA);
      }
      brushRing.scale.setScalar(s.sculptRadius);

      if (ctxObj.sculpting.active) {
        _invMat.copy(mesh.matrixWorld).invert();
        _vecB.copy(hit.point).applyMatrix4(_invMat);
        _normal.copy(hit.face?.normal ?? _vecC.set(0, 1, 0)).normalize();
        const changed = applySculptStroke(
          mesh.geometry,
          s.sculptBrush,
          _vecB,
          _normal,
          s.sculptRadius,
          s.sculptStrength,
        );
        if (changed) {
          ctxObj.sculpting.dirty = true;
          ctxObj.sculpting.objId = targetId;
        }
      }
      requestRender();
    };

    const onPointerDown = (ev: PointerEvent) => {
      if (ev.button !== 0 || ctxObj.draggingGizmo) return;
      downX = ev.clientX;
      downY = ev.clientY;
      const s = storeSnapshotRef.current;
      if (s.mode === 'sculpt') {
        const targetId = s.activeProject?.selectedIds[0];
        const mesh = targetId ? ctxObj.meshMap.get(targetId) : undefined;
        if (mesh) {
          updatePointer(ev);
          _raycaster.setFromCamera(_pointer, camera);
          if (_raycaster.intersectObject(mesh, false).length > 0) {
            orbit.enabled = false;
            ctxObj.sculpting.active = true;
            ctxObj.sculpting.dirty = false;
            ctxObj.sculpting.objId = targetId ?? null;
            applySculptAtEvent(ev);
          }
        }
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      const s = storeSnapshotRef.current;
      if (s.mode === 'sculpt') {
        applySculptAtEvent(ev);
      } else if (brushRing.visible) {
        brushRing.visible = false;
        requestRender();
      }
    };

    const onPointerUp = (ev: PointerEvent) => {
      const s = storeSnapshotRef.current;
      if (ctxObj.sculpting.active) {
        orbit.enabled = true;
        if (ctxObj.sculpting.dirty && ctxObj.sculpting.objId) {
          const mesh = ctxObj.meshMap.get(ctxObj.sculpting.objId);
          if (mesh) {
            const data = geometryToCustomData(mesh.geometry);
            useStudioStore.getState().commitCustomGeometry(
              ctxObj.sculpting.objId,
              data,
              `Sculpt (${s.sculptBrush})`,
            );
          }
        }
        ctxObj.sculpting.active = false;
        ctxObj.sculpting.dirty = false;
        return;
      }

      if (ev.button !== 0 || ctxObj.draggingGizmo) return;
      const moveDist = Math.hypot(ev.clientX - downX, ev.clientY - downY);
      if (moveDist > 5) return; // Ignore orbit drags

      updatePointer(ev);
      _raycaster.setFromCamera(_pointer, camera);

      // 3D Cursor placement tool
      if (s.transformTool === 'cursor' && s.mode === 'object') {
        const meshes = getRaycastMeshes();
        const hits = _raycaster.intersectObjects(meshes, false);
        if (hits.length > 0) {
          const pt = hits[0].point;
          useStudioStore.getState().setCursor3D([
            Number(pt.x.toFixed(3)),
            Number(pt.y.toFixed(3)),
            Number(pt.z.toFixed(3)),
          ]);
        } else if (_raycaster.ray.intersectPlane(_groundPlane, _vecA)) {
          useStudioStore.getState().setCursor3D([
            Number(_vecA.x.toFixed(3)),
            Number(_vecA.y.toFixed(3)),
            Number(_vecA.z.toFixed(3)),
          ]);
        }
        requestRender();
        return;
      }

      // Edit Mode sub-object picking
      if (s.mode === 'edit') {
        const targetId = s.activeProject?.selectedIds[0];
        const mesh = targetId ? ctxObj.meshMap.get(targetId) : undefined;
        if (!mesh) return;
        const hits = _raycaster.intersectObject(mesh, false);
        if (hits.length > 0) {
          const hit = hits[0];
          if (s.editSubMode === 'face' && hit.faceIndex != null) {
            useStudioStore.getState().toggleEditSelection(hit.faceIndex, ev.shiftKey);
          } else if (s.editSubMode === 'vertex') {
            _invMat.copy(mesh.matrixWorld).invert();
            _vecB.copy(hit.point).applyMatrix4(_invMat);
            const uniques = extractUniqueVertices(mesh.geometry);
            let bestIdx = 0;
            let bestDist = Infinity;
            uniques.forEach((u, i) => {
              const d = u.position.distanceToSquared(_vecB);
              if (d < bestDist) {
                bestDist = d;
                bestIdx = i;
              }
            });
            useStudioStore.getState().toggleEditSelection(bestIdx, ev.shiftKey);
          } else if (s.editSubMode === 'edge' && hit.faceIndex != null) {
            _invMat.copy(mesh.matrixWorld).invert();
            _vecB.copy(hit.point).applyMatrix4(_invMat);
            const posAttr = mesh.geometry.getAttribute('position');
            const base = hit.faceIndex * 3;
            let bestEdge = 0;
            let bestD = Infinity;
            for (let e = 0; e < 3; e++) {
              const i0 = base + e;
              const i1 = base + ((e + 1) % 3);
              _vecA.fromBufferAttribute(posAttr, i0);
              _vecC.fromBufferAttribute(posAttr, i1);
              _normal.copy(_vecA).add(_vecC).multiplyScalar(0.5);
              const d = _normal.distanceToSquared(_vecB);
              if (d < bestD) {
                bestD = d;
                bestEdge = e;
              }
            }
            useStudioStore.getState().toggleEditSelection(hit.faceIndex * 3 + bestEdge, ev.shiftKey);
          }
        }
        return;
      }

      // Object Mode selection
      const meshes = getRaycastMeshes();
      const hits = _raycaster.intersectObjects(meshes, false);
      if (hits.length > 0) {
        const hitId = hits[0].object.userData.studioId as string | undefined;
        if (hitId) {
          useStudioStore.getState().selectObject(hitId, ev.shiftKey);
        }
      } else {
        useStudioStore.getState().selectObject(null, false);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    // ResizeObserver for crisp container fitting
    const ro = new ResizeObserver(() => {
      if (disposed || !container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    ro.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    requestRender();

    return () => {
      disposed = true;
      cancelled = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      transform.dispose();
      orbit.dispose();
      envTex.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      contactGeo.dispose();
      contactMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      crossGeo.dispose();
      brushGeo.dispose();
      brushMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneCtxRef.current = null;
    };
  }, [onBackendStatus]);

  // Sync Scene Objects, Hierarchy, Materials & Lighting
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx || !activeProject) return;

    const { scene, contentRoot, objectMap, meshMap, signatureMap, keyLight, hemiLight, rimLight, spotLight, areaLight, floorMesh, gridHelper, cursorMesh, renderer } = ctx;

    // 1. Lighting & Environment preset
    const l = activeProject.lighting;
    const preset = ENVIRONMENT_PRESETS[l.environmentPreset];
    scene.background = new THREE.Color(preset.background);
    scene.fog = new THREE.Fog(preset.fogColor, 16, 44);
    renderer.toneMappingExposure = preset.exposure;

    hemiLight.color.set(l.fillColor);
    hemiLight.groundColor.set(preset.hemiGround);
    hemiLight.intensity = l.fillIntensity;

    keyLight.visible = l.keyEnabled;
    keyLight.color.set(l.keyColor);
    keyLight.intensity = l.keyIntensity;
    keyLight.position.set(l.keyPosition[0], l.keyPosition[1], l.keyPosition[2]);
    keyLight.castShadow = l.shadowsEnabled && !ctx.isSoftwareGl;

    rimLight.visible = l.rimEnabled;
    rimLight.color.set(l.rimColor);
    rimLight.intensity = l.rimIntensity;

    spotLight.visible = l.spotEnabled;
    spotLight.color.set(l.spotColor);
    spotLight.intensity = l.spotEnabled ? l.spotIntensity * 8 : 0;
    spotLight.position.set(l.spotPosition[0], l.spotPosition[1], l.spotPosition[2]);

    if (areaLight) {
      areaLight.visible = l.areaEnabled;
      areaLight.intensity = l.areaIntensity;
    }

    (floorMesh.material as THREE.MeshStandardMaterial).color.set(preset.floorColor);
    floorMesh.visible = l.showFloor;
    ctx.contactShadow.visible = l.showFloor;
    if (gridHelper) {
      gridHelper.visible = l.showGrid;
    }

    cursorMesh.position.set(activeProject.cursor3D[0], activeProject.cursor3D[1], activeProject.cursor3D[2]);

    // 2. Reconcile Scene Graph objects
    const incomingIds = new Set(activeProject.objects.map((o) => o.id));

    // Remove stale objects
    Array.from(objectMap.keys()).forEach((id) => {
      if (!incomingIds.has(id)) {
        const node = objectMap.get(id);
        node?.parent?.remove(node);
        const mesh = meshMap.get(id);
        if (mesh) {
          mesh.geometry.dispose();
          if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
          else mesh.material.dispose();
          meshMap.delete(id);
        }
        objectMap.delete(id);
        signatureMap.delete(id);
      }
    });

    const buildMat = (obj: SceneObject): THREE.Material => {
      if (shadingMode === 'matcap') {
        return new THREE.MeshMatcapMaterial({
          matcap: getClayMatcapTexture(),
          wireframe: obj.material.wireframe,
        });
      }
      if (shadingMode === 'solid') {
        return new THREE.MeshStandardMaterial({
          color: '#dce2e4',
          roughness: 0.72,
          metalness: 0.05,
          wireframe: obj.material.wireframe,
        });
      }
      if (shadingMode === 'wireframe') {
        return new THREE.MeshBasicMaterial({
          color: '#2c5470',
          wireframe: true,
        });
      }
      const bumpMap = getBumpTexture(obj.material.bumpType);
      return new THREE.MeshPhysicalMaterial({
        name: obj.material.name,
        color: new THREE.Color(obj.material.color),
        metalness: obj.material.metalness,
        roughness: obj.material.roughness,
        clearcoat: obj.material.clearcoat,
        clearcoatRoughness: 0.14,
        emissive: new THREE.Color(obj.material.emissive),
        emissiveIntensity: obj.material.emissiveIntensity,
        transparent: obj.material.opacity < 0.99,
        opacity: obj.material.opacity,
        bumpMap,
        bumpScale: bumpMap ? obj.material.bumpScale : 0,
        wireframe: obj.material.wireframe,
      });
    };

    // Create / update nodes
    for (const obj of activeProject.objects) {
      const geoSig = JSON.stringify({
        t: obj.type,
        p: obj.params,
        m: obj.modifiers,
        cgLen: obj.customGeometry?.positions.length ?? 0,
        cgHash: obj.customGeometry ? `${obj.customGeometry.positions[0] ?? 0}_${obj.customGeometry.positions[obj.customGeometry.positions.length - 1] ?? 0}` : '',
      });
      const matSig = `${shadingMode}_${JSON.stringify(obj.material)}`;

      let node = objectMap.get(obj.id);
      const prevSig = signatureMap.get(obj.id) ?? '';
      const [prevGeoSig, prevMatSig] = prevSig.split('||MAT||');

      if (!node) {
        if (obj.type === 'empty') {
          node = new THREE.Group();
        } else {
          const geo = buildSceneObjectGeometry(obj);
          const mat = buildMat(obj);
          const mesh = new THREE.Mesh(geo, mat);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          meshMap.set(obj.id, mesh);
          node = mesh;
        }
        node.userData.studioId = obj.id;
        objectMap.set(obj.id, node);
      } else if (obj.type !== 'empty' && node instanceof THREE.Mesh) {
        if (prevGeoSig !== geoSig) {
          const nextGeo = buildSceneObjectGeometry(obj);
          node.geometry.dispose();
          node.geometry = nextGeo;
        }
        if (prevMatSig !== matSig) {
          const oldMat = node.material;
          if (Array.isArray(oldMat)) oldMat.forEach((m) => m.dispose());
          else oldMat.dispose();
          node.material = buildMat(obj);
        }
      }

      signatureMap.set(obj.id, `${geoSig}||MAT||${matSig}`);
      node.name = obj.name;
      node.visible = obj.visible;

      // Avoid overwriting live transform while user is dragging gizmo on this object
      if (!(ctx.draggingGizmo && ctx.transform.object === node)) {
        node.position.set(obj.position[0], obj.position[1], obj.position[2]);
        node.rotation.set(obj.rotation[0], obj.rotation[1], obj.rotation[2]);
        node.scale.set(obj.scale[0], obj.scale[1], obj.scale[2]);
      }
    }

    // Re-link parent-child hierarchy
    for (const obj of activeProject.objects) {
      const node = objectMap.get(obj.id);
      if (!node) continue;
      const desiredParent = obj.parentId && objectMap.has(obj.parentId) ? objectMap.get(obj.parentId)! : contentRoot;
      if (node.parent !== desiredParent) {
        desiredParent.add(node);
      }
    }

    ctx.requestRender();
  }, [activeProject, shadingMode]);

  // Sync Selection Overlays, TransformControls Gizmo & Edit Mode Sub-Object Overlays
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx || !activeProject) return;

    const { overlayGroup, editOverlayGroup, transform, objectMap, meshMap } = ctx;

    // Clear previous overlays
    while (overlayGroup.children.length > 0) {
      const c = overlayGroup.children[0];
      overlayGroup.remove(c);
      if (c instanceof THREE.LineSegments || c instanceof THREE.Mesh || c instanceof THREE.Points) {
        c.geometry.dispose();
        if (Array.isArray(c.material)) c.material.forEach((m) => m.dispose());
        else c.material.dispose();
      }
    }
    while (editOverlayGroup.children.length > 0) {
      const c = editOverlayGroup.children[0];
      editOverlayGroup.remove(c);
      if (c instanceof THREE.LineSegments || c instanceof THREE.Mesh || c instanceof THREE.Points) {
        c.geometry.dispose();
        if (Array.isArray(c.material)) c.material.forEach((m) => m.dispose());
        else c.material.dispose();
      }
    }

    // Wireframe overlay toggle across all meshes
    if (showWireframeOverlay && shadingMode !== 'wireframe') {
      meshMap.forEach((mesh) => {
        if (!mesh.visible) return;
        const wf = new THREE.LineSegments(
          new THREE.EdgesGeometry(mesh.geometry, 18),
          new THREE.LineBasicMaterial({ color: '#2b5570', transparent: true, opacity: 0.25 }),
        );
        mesh.updateWorldMatrix(true, false);
        wf.applyMatrix4(mesh.matrixWorld);
        overlayGroup.add(wf);
      });
    }

    // Selection highlights in Object / Lookdev / Edit modes
    const primaryId = activeProject.selectedIds[0];
    const primaryNode = primaryId ? objectMap.get(primaryId) : undefined;
    const primaryObj = activeProject.objects.find((o) => o.id === primaryId);

    for (const selId of activeProject.selectedIds) {
      const mesh = meshMap.get(selId);
      if (!mesh || !mesh.visible) continue;
      mesh.updateWorldMatrix(true, false);
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(mesh.geometry, 20),
        new THREE.LineBasicMaterial({
          color: mode === 'edit' ? '#d96b59' : '#327db3',
          transparent: true,
          opacity: 0.88,
        }),
      );
      edges.applyMatrix4(mesh.matrixWorld);
      overlayGroup.add(edges);
    }

    // Edit Mode sub-object visualization (Vertex / Edge / Face)
    if (mode === 'edit' && primaryId) {
      const mesh = meshMap.get(primaryId);
      if (mesh && mesh.visible) {
        mesh.updateWorldMatrix(true, false);
        const geo = mesh.geometry;

        // Wireframe cage
        const cage = new THREE.LineSegments(
          new THREE.WireframeGeometry(geo),
          new THREE.LineBasicMaterial({ color: '#3b4f58', transparent: true, opacity: 0.48 }),
        );
        cage.applyMatrix4(mesh.matrixWorld);
        editOverlayGroup.add(cage);

        if (editSubMode === 'vertex') {
          const uniques = extractUniqueVertices(geo);
          const allPts: number[] = [];
          const selPts: number[] = [];
          const selSet = new Set(editSelection);
          uniques.forEach((u, i) => {
            allPts.push(u.position.x, u.position.y, u.position.z);
            if (selSet.has(i)) selPts.push(u.position.x, u.position.y, u.position.z);
          });
          const pGeo = new THREE.BufferGeometry();
          pGeo.setAttribute('position', new THREE.Float32BufferAttribute(allPts, 3));
          const pts = new THREE.Points(
            pGeo,
            new THREE.PointsMaterial({ color: '#1f3138', size: 0.085, sizeAttenuation: true }),
          );
          pts.applyMatrix4(mesh.matrixWorld);
          editOverlayGroup.add(pts);

          if (selPts.length > 0) {
            const sGeo = new THREE.BufferGeometry();
            sGeo.setAttribute('position', new THREE.Float32BufferAttribute(selPts, 3));
            const sPts = new THREE.Points(
              sGeo,
              new THREE.PointsMaterial({ color: '#d96b59', size: 0.145, sizeAttenuation: true, depthTest: false }),
            );
            sPts.applyMatrix4(mesh.matrixWorld);
            sPts.renderOrder = 1000;
            editOverlayGroup.add(sPts);
          }
        } else if (editSubMode === 'face' && editSelection.length > 0) {
          const nonIdx = geo.index ? geo.toNonIndexed() : geo;
          const pos = nonIdx.getAttribute('position');
          const hiVerts: number[] = [];
          for (const fIdx of editSelection) {
            const base = fIdx * 3;
            if (base + 2 >= pos.count) continue;
            hiVerts.push(
              pos.getX(base), pos.getY(base), pos.getZ(base),
              pos.getX(base + 1), pos.getY(base + 1), pos.getZ(base + 1),
              pos.getX(base + 2), pos.getY(base + 2), pos.getZ(base + 2),
            );
          }
          if (nonIdx !== geo) nonIdx.dispose();
          if (hiVerts.length > 0) {
            const fGeo = new THREE.BufferGeometry();
            fGeo.setAttribute('position', new THREE.Float32BufferAttribute(hiVerts, 3));
            const fMesh = new THREE.Mesh(
              fGeo,
              new THREE.MeshBasicMaterial({
                color: '#e88b5a',
                transparent: true,
                opacity: 0.55,
                side: THREE.DoubleSide,
                depthTest: false,
              }),
            );
            fMesh.applyMatrix4(mesh.matrixWorld);
            fMesh.renderOrder = 990;
            editOverlayGroup.add(fMesh);
          }
        } else if (editSubMode === 'edge' && editSelection.length > 0) {
          const nonIdx = geo.index ? geo.toNonIndexed() : geo;
          const pos = nonIdx.getAttribute('position');
          const eVerts: number[] = [];
          for (const eIdx of editSelection) {
            const fIdx = Math.floor(eIdx / 3);
            const le = eIdx % 3;
            const base = fIdx * 3;
            if (base + 2 >= pos.count) continue;
            const i0 = base + le;
            const i1 = base + ((le + 1) % 3);
            eVerts.push(
              pos.getX(i0), pos.getY(i0), pos.getZ(i0),
              pos.getX(i1), pos.getY(i1), pos.getZ(i1),
            );
          }
          if (nonIdx !== geo) nonIdx.dispose();
          if (eVerts.length > 0) {
            const eGeo = new THREE.BufferGeometry();
            eGeo.setAttribute('position', new THREE.Float32BufferAttribute(eVerts, 3));
            const eLines = new THREE.LineSegments(
              eGeo,
              new THREE.LineBasicMaterial({ color: '#d96b59', depthTest: false }),
            );
            eLines.applyMatrix4(mesh.matrixWorld);
            eLines.renderOrder = 995;
            editOverlayGroup.add(eLines);
          }
        }
      }
    }

    // TransformControls configuration
    const gizmoActive =
      mode === 'object' &&
      primaryNode &&
      primaryObj &&
      !primaryObj.locked &&
      (transformTool === 'move' || transformTool === 'rotate' || transformTool === 'scale');

    if (gizmoActive && primaryNode) {
      transform.attach(primaryNode);
      transform.setMode(
        transformTool === 'move' ? 'translate' : transformTool === 'rotate' ? 'rotate' : 'scale',
      );
      transform.setSpace(pivotOrientation === 'local' ? 'local' : 'world');
      transform.showX = axisConstraint === 'none' || axisConstraint === 'x';
      transform.showY = axisConstraint === 'none' || axisConstraint === 'y';
      transform.showZ = axisConstraint === 'none' || axisConstraint === 'z';
      transform.setTranslationSnap(snapToGrid ? gridSnapStep : null);
      transform.setRotationSnap(snapAngle ? THREE.MathUtils.degToRad(angleSnapStep) : null);
      transform.setScaleSnap(snapToGrid ? 0.1 : null);
    } else {
      transform.detach();
    }

    ctx.requestRender();
  }, [
    activeProject,
    mode,
    editSubMode,
    editSelection,
    transformTool,
    axisConstraint,
    pivotOrientation,
    shadingMode,
    showWireframeOverlay,
    snapToGrid,
    gridSnapStep,
    snapAngle,
    angleSnapStep,
  ]);

  // Smooth damped camera focus on selected object (F key / button)
  useEffect(() => {
    if (focusRequestCounter === 0) return;
    const ctx = sceneCtxRef.current;
    if (!ctx || !activeProject) return;

    const primaryId = activeProject.selectedIds[0];
    const targetObj = primaryId ? ctx.objectMap.get(primaryId) : ctx.contentRoot;
    if (!targetObj) return;

    _box3.setFromObject(targetObj);
    if (_box3.isEmpty()) return;
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    _box3.getCenter(center);
    _box3.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z, 0.8);
    const dir = ctx.camera.position.clone().sub(ctx.orbit.target).normalize();
    ctx.cameraGoal = {
      target: center,
      pos: center.clone().addScaledVector(dir, maxDim * 2.4 + 1.2),
    };
    ctx.requestRender();
  }, [focusRequestCounter, activeProject]);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#eaf2f1]">
      <div
        ref={mountRef}
        className={`w-full h-full ${
          mode === 'sculpt'
            ? 'cursor-crosshair'
            : transformTool === 'cursor'
            ? 'cursor-cell'
            : 'cursor-default'
        }`}
      />

      {info.contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#eaf2f1]/90 z-30">
          <div className="rounded-xl bg-[#faf8f3] border border-[#1f3138]/14 px-6 py-4 text-center shadow-sm">
            <p className="text-sm font-semibold text-[#1f3138]">Graphics context lost — restoring...</p>
            <p className="text-xs text-[#52676f] mt-1">Your scene data remains intact in session memory.</p>
          </div>
        </div>
      )}

      {/* Quiet bottom-left viewport readout */}
      <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 text-[11px] font-mono text-[#52676f] bg-[#faf8f3]/88 border border-[#1f3138]/10 px-2.5 py-1 rounded-md studio-tabular">
        <span>{info.backendLabel}</span>
        <span aria-hidden="true">·</span>
        <span>{activeProject ? `${activeProject.objects.length} objects` : '0 objects'}</span>
        {mode === 'edit' && (
          <>
            <span aria-hidden="true">·</span>
            <span className="text-[#d96b59] font-medium">
              {editSelection.length} {editSubMode}{editSelection.length === 1 ? '' : 's'}
            </span>
          </>
        )}
      </div>

      {/* Subtle shortcut hint */}
      <div className="pointer-events-none absolute bottom-3 right-3 hidden xl:flex items-center gap-2 text-[11px] text-[#52676f] bg-[#faf8f3]/88 border border-[#1f3138]/10 px-2.5 py-1 rounded-md">
        <span>G Move</span>
        <span aria-hidden="true">·</span>
        <span>R Rotate</span>
        <span aria-hidden="true">·</span>
        <span>S Scale</span>
        <span aria-hidden="true">·</span>
        <span>F Focus</span>
        <span aria-hidden="true">·</span>
        <span>Del Delete</span>
      </div>
    </div>
  );
};
