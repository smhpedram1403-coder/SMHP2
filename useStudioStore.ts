import { create } from 'zustand';
import * as THREE from 'three';
import type {
  AxisConstraint,
  DetailPassType,
  DisplayUnit,
  EditSelectionMode,
  EnvironmentPreset,
  GeneratedProjectPayload,
  LightConfig,
  MaterialConfig,
  PivotOrientation,
  PrimitiveType,
  SceneModifier,
  SceneObject,
  SceneSnapshot,
  SculptBrush,
  ShadingMode,
  StudioMode,
  StudioProject,
  TransformTool,
  Vec3Tuple,
} from '../types/studio';
import { createDefaultLighting, DEFAULT_MATERIAL, ENVIRONMENT_PRESETS } from '../data/presets';
import { createStarterProjects } from '../data/starterScenes';
import {
  applyModifiersToGeometry,
  buildBaseGeometry,
  buildSceneObjectGeometry,
  geometryToCustomData,
} from '../engine/geometryBuilder';
import {
  applySubObjectDelta,
  bevelMeshGeometry,
  extrudeFacesGeometry,
  insetFacesGeometry,
  subdivideGeometry,
} from '../engine/meshOps';
import { performBooleanCSG, type BooleanOperation } from '../engine/csg';
import { generateProceduralDetailPass } from '../engine/proceduralDetailer';

const MAX_HISTORY = 32;
let idCounter = 1;
const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}_${(idCounter++).toString(36)}`;

const PROJECT_ACCENTS = ['#327db3', '#3c8c72', '#d96b59', '#c98833', '#6b7db3', '#5299a3'];

export type InspectorTab = 'outliner' | 'object' | 'modifiers' | 'materials' | 'lighting';
export type AiDrawerTab = 'batch' | 'detail';

interface StudioState {
  // Strictly volatile in-memory state — NO localStorage, NO cookies, NO backend persistence
  projects: StudioProject[];
  activeProjectId: string;

  // Tool & viewport state
  mode: StudioMode;
  editSubMode: EditSelectionMode;
  editSelection: number[];
  transformTool: TransformTool;
  axisConstraint: AxisConstraint;
  pivotOrientation: PivotOrientation;
  displayUnit: DisplayUnit;
  shadingMode: ShadingMode;
  showWireframeOverlay: boolean;
  snapToGrid: boolean;
  gridSnapStep: number;
  snapAngle: boolean;
  angleSnapStep: number;
  snapToVertex: boolean;

  // Sculpt-lite state
  sculptBrush: SculptBrush;
  sculptRadius: number;
  sculptStrength: number;

  // UI chrome state
  leftShelfOpen: boolean;
  rightInspectorOpen: boolean;
  rightInspectorTab: InspectorTab;
  timelineOpen: boolean;
  aiDrawerOpen: boolean;
  aiDrawerTab: AiDrawerTab;
  focusRequestCounter: number;
  toast: { id: number; message: string; tone: 'info' | 'success' | 'error' } | null;

  // Computed / helper actions
  getActiveProject: () => StudioProject | undefined;
  showToast: (message: string, tone?: 'info' | 'success' | 'error') => void;
  clearToast: () => void;

  // Project / Tab management
  setActiveProject: (id: string) => void;
  addBlankProject: (name?: string) => void;
  closeProject: (id: string) => void;
  renameProject: (id: string, name: string) => void;
  addGeneratedProjects: (payloads: GeneratedProjectPayload[]) => void;
  importProjectAsTab: (data: Partial<StudioProject>, fallbackName: string) => void;
  importMeshesIntoActive: (meshes: SceneObject[], label: string) => void;
  resetEntireSession: () => void;

  // Mode / Tool toggles
  setMode: (mode: StudioMode) => void;
  setEditSubMode: (sub: EditSelectionMode) => void;
  setEditSelection: (sel: number[]) => void;
  toggleEditSelection: (index: number, multi: boolean) => void;
  setTransformTool: (tool: TransformTool) => void;
  setAxisConstraint: (axis: AxisConstraint) => void;
  setPivotOrientation: (pivot: PivotOrientation) => void;
  setDisplayUnit: (unit: DisplayUnit) => void;
  setShadingMode: (shading: ShadingMode) => void;
  setShowWireframeOverlay: (v: boolean) => void;
  setSnapToGrid: (v: boolean) => void;
  setGridSnapStep: (v: number) => void;
  setSnapAngle: (v: boolean) => void;
  setAngleSnapStep: (v: number) => void;
  setSnapToVertex: (v: boolean) => void;
  setSculptBrush: (brush: SculptBrush) => void;
  setSculptRadius: (r: number) => void;
  setSculptStrength: (s: number) => void;
  setLeftShelfOpen: (open: boolean) => void;
  setRightInspectorOpen: (open: boolean) => void;
  setRightInspectorTab: (tab: InspectorTab) => void;
  setTimelineOpen: (open: boolean) => void;
  setAiDrawerOpen: (open: boolean, tab?: AiDrawerTab) => void;
  requestFocusSelected: () => void;

  // Selection & Hierarchy
  selectObject: (id: string | null, multi?: boolean) => void;
  addPrimitive: (type: PrimitiveType, customName?: string) => void;
  duplicateSelected: () => void;
  deleteSelected: () => void;
  toggleVisibility: (id: string) => void;
  toggleLock: (id: string) => void;
  renameObject: (id: string, name: string) => void;
  reparentObject: (id: string, newParentId: string | null) => void;

  // Transforms & Cursor
  setCursor3D: (pos: Vec3Tuple) => void;
  updateObjectTransform: (
    id: string,
    patch: { position?: Vec3Tuple; rotation?: Vec3Tuple; scale?: Vec3Tuple },
    commitLabel?: string,
  ) => void;
  updatePrimitiveParam: (id: string, key: string, value: number) => void;
  commitSnapshot: (label: string) => void;

  // Materials & Lighting
  updateMaterial: (id: string, patch: Partial<MaterialConfig>, commitLabel?: string) => void;
  applyMaterialToSelected: (patch: Partial<MaterialConfig>, label: string) => void;
  updateLighting: (patch: Partial<LightConfig>, commitLabel?: string) => void;
  setEnvironmentPreset: (preset: EnvironmentPreset) => void;

  // Modifiers
  addModifier: (id: string, type: SceneModifier['type']) => void;
  updateModifier: (objId: string, modId: string, patch: Record<string, any>) => void;
  removeModifier: (objId: string, modId: string) => void;
  applyModifier: (objId: string, modId: string) => void;

  // Modeling Ops (Edit Mode / Boolean / Sculpt / Kitbash)
  runEditOperation: (op: 'extrude' | 'inset' | 'bevel' | 'subdivide', amount?: number) => void;
  nudgeEditSelection: (delta: Vec3Tuple) => void;
  commitCustomGeometry: (objId: string, data: SceneObject['customGeometry'], label: string) => void;
  runBooleanOperation: (targetId: string, op: BooleanOperation) => void;
  runProceduralDetailPass: (passType: DetailPassType) => void;
  appendKitbashChildren: (parentId: string, parts: any[], label: string) => void;

  // Undo / Redo / History scrub
  undo: () => void;
  redo: () => void;
  jumpToHistory: (index: number) => void;
}

function makeSnapshot(project: StudioProject, label: string): SceneSnapshot {
  return {
    id: uid('snap'),
    label,
    timestamp: Date.now(),
    objects: structuredClone(project.objects),
    lighting: structuredClone(project.lighting),
    cursor3D: [...project.cursor3D] as Vec3Tuple,
  };
}

function pushHistory(project: StudioProject, label: string): StudioProject {
  const base = project.history.slice(0, project.historyIndex + 1);
  base.push(makeSnapshot(project, label));
  const trimmed = base.length > MAX_HISTORY ? base.slice(base.length - MAX_HISTORY) : base;
  return {
    ...project,
    history: trimmed,
    historyIndex: trimmed.length - 1,
  };
}

function updateActive(
  projects: StudioProject[],
  activeId: string,
  updater: (p: StudioProject) => StudioProject,
): StudioProject[] {
  return projects.map((p) => (p.id === activeId ? updater(p) : p));
}

function getWorldMatrix(objId: string, objects: SceneObject[]): THREE.Matrix4 {
  const map = new Map(objects.map((o) => [o.id, o]));
  const chain: SceneObject[] = [];
  let cur = map.get(objId);
  const visited = new Set<string>();
  while (cur && !visited.has(cur.id)) {
    visited.add(cur.id);
    chain.unshift(cur);
    cur = cur.parentId ? map.get(cur.parentId) : undefined;
  }
  const mat = new THREE.Matrix4();
  const local = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  for (const node of chain) {
    pos.set(node.position[0], node.position[1], node.position[2]);
    euler.set(node.rotation[0], node.rotation[1], node.rotation[2]);
    quat.setFromEuler(euler);
    scl.set(node.scale[0], node.scale[1], node.scale[2]);
    local.compose(pos, quat, scl);
    mat.multiply(local);
  }
  return mat;
}

const initialProjects = createStarterProjects();

export const useStudioStore = create<StudioState>((set, get) => ({
  projects: initialProjects,
  activeProjectId: initialProjects[0].id,

  mode: 'object',
  editSubMode: 'face',
  editSelection: [],
  transformTool: 'move',
  axisConstraint: 'none',
  pivotOrientation: 'world',
  displayUnit: 'm',
  shadingMode: 'material',
  showWireframeOverlay: false,
  snapToGrid: false,
  gridSnapStep: 0.25,
  snapAngle: false,
  angleSnapStep: 15,
  snapToVertex: false,

  sculptBrush: 'inflate',
  sculptRadius: 0.35,
  sculptStrength: 0.45,

  leftShelfOpen: true,
  rightInspectorOpen: true,
  rightInspectorTab: 'outliner',
  timelineOpen: true,
  aiDrawerOpen: false,
  aiDrawerTab: 'batch',
  focusRequestCounter: 0,
  toast: null,

  getActiveProject: () => {
    const s = get();
    return s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0];
  },

  showToast: (message, tone = 'info') => {
    const id = Date.now() + Math.random();
    set({ toast: { id, message, tone } });
    setTimeout(() => {
      if (get().toast?.id === id) set({ toast: null });
    }, 3600);
  },
  clearToast: () => set({ toast: null }),

  setActiveProject: (id) => {
    set({ activeProjectId: id, editSelection: [] });
  },

  addBlankProject: (name) => {
    const idx = get().projects.length;
    const lighting = createDefaultLighting('daylight');
    const cube: SceneObject = {
      id: uid('obj'),
      name: 'Starter Block',
      type: 'bevelBox',
      parentId: null,
      visible: true,
      locked: false,
      position: [0, 0.5, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      params: { width: 1, height: 1, depth: 1, bevel: 0.08 },
      material: { ...DEFAULT_MATERIAL, name: 'Warm Chalk', color: '#e6dfd4', roughness: 0.5 },
      modifiers: [],
    };
    const proj: StudioProject = {
      id: uid('proj'),
      name: name || `Workspace ${idx + 1}`,
      description: 'Blank session-only 3D workspace.',
      objects: [cube],
      lighting,
      cursor3D: [0, 0, 0],
      selectedIds: [cube.id],
      history: [{ id: uid('snap'), label: 'Created blank workspace', timestamp: Date.now(), objects: structuredClone([cube]), lighting: structuredClone(lighting), cursor3D: [0, 0, 0] }],
      historyIndex: 0,
      source: 'blank',
      accentColor: PROJECT_ACCENTS[idx % PROJECT_ACCENTS.length],
    };
    set((s) => ({
      projects: [...s.projects, proj],
      activeProjectId: proj.id,
      editSelection: [],
      mode: 'object',
    }));
    get().showToast(`Opened "${proj.name}" in session memory.`, 'success');
  },

  closeProject: (id) => {
    const s = get();
    if (s.projects.length <= 1) {
      get().resetEntireSession();
      return;
    }
    const next = s.projects.filter((p) => p.id !== id);
    const activeProjectId = s.activeProjectId === id ? next[0].id : s.activeProjectId;
    set({ projects: next, activeProjectId, editSelection: [] });
  },

  renameProject: (id, name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    set((s) => ({
      projects: s.projects.map((p) => (p.id === id ? { ...p, name: trimmed.slice(0, 48) } : p)),
    }));
  },

  addGeneratedProjects: (payloads) => {
    if (!payloads.length) return;
    const baseIdx = get().projects.length;
    const created: StudioProject[] = payloads.map((pl, idx) => {
      const idRemap = new Map<string, string>();
      pl.parts.forEach((part) => {
        idRemap.set(part.id, uid('ai'));
      });
      const objects: SceneObject[] = pl.parts.map((part) => ({
        id: idRemap.get(part.id) ?? uid('ai'),
        name: part.name || 'Generated Part',
        type: part.type || 'box',
        parentId: part.parentId && idRemap.has(part.parentId) ? idRemap.get(part.parentId)! : null,
        visible: true,
        locked: false,
        position: part.position ?? [0, 0.5, 0],
        rotation: [
          THREE.MathUtils.degToRad(part.rotationDeg?.[0] ?? 0),
          THREE.MathUtils.degToRad(part.rotationDeg?.[1] ?? 0),
          THREE.MathUtils.degToRad(part.rotationDeg?.[2] ?? 0),
        ],
        scale: part.scale ?? [1, 1, 1],
        params: part.params ?? {},
        material: { ...DEFAULT_MATERIAL, ...part.material, wireframe: false },
        modifiers: [],
      }));
      const lighting = createDefaultLighting(pl.environmentPreset ?? 'daylight');
      return {
        id: uid('proj'),
        name: pl.name || `Generated ${idx + 1}`,
        description: pl.description || 'AI-generated editable scene graph.',
        objects,
        lighting,
        cursor3D: [0, 0, 0],
        selectedIds: objects[0] ? [objects[0].id] : [],
        history: [{ id: uid('snap'), label: 'AI scene generated', timestamp: Date.now(), objects: structuredClone(objects), lighting: structuredClone(lighting), cursor3D: [0, 0, 0] }],
        historyIndex: 0,
        source: 'ai',
        accentColor: PROJECT_ACCENTS[(baseIdx + idx) % PROJECT_ACCENTS.length],
      };
    });

    set((s) => ({
      projects: [...s.projects, ...created],
      activeProjectId: created[0].id,
      mode: 'object',
      editSelection: [],
    }));
    get().showToast(`Generated ${created.length} editable workspace tab${created.length > 1 ? 's' : ''}.`, 'success');
  },

  importProjectAsTab: (data, fallbackName) => {
    const lighting = data.lighting ?? createDefaultLighting('daylight');
    const objects = Array.isArray(data.objects) ? data.objects : [];
    const cursor3D: Vec3Tuple = Array.isArray(data.cursor3D) && data.cursor3D.length === 3 ? (data.cursor3D as Vec3Tuple) : [0, 0, 0];
    const proj: StudioProject = {
      id: uid('proj'),
      name: data.name || fallbackName,
      description: data.description || 'Imported local file (session-only).',
      objects,
      lighting,
      cursor3D,
      selectedIds: objects[0] ? [objects[0].id] : [],
      history: [{ id: uid('snap'), label: 'Imported local project', timestamp: Date.now(), objects: structuredClone(objects), lighting: structuredClone(lighting), cursor3D: [...cursor3D] as Vec3Tuple }],
      historyIndex: 0,
      source: 'imported',
      accentColor: data.accentColor || '#5299a3',
    };
    set((s) => ({
      projects: [...s.projects, proj],
      activeProjectId: proj.id,
      editSelection: [],
      mode: 'object',
    }));
    get().showToast(`Imported "${proj.name}" into volatile memory.`, 'success');
  },

  importMeshesIntoActive: (meshes, label) => {
    set((s) => ({
      projects: updateActive(s.projects, s.activeProjectId, (p) => {
        const next: StudioProject = {
          ...p,
          objects: [...p.objects, ...meshes],
          selectedIds: meshes.map((m) => m.id),
        };
        return pushHistory(next, `Imported ${label}`);
      }),
      editSelection: [],
      mode: 'object',
    }));
    get().showToast(`Imported ${meshes.length} mesh${meshes.length > 1 ? 'es' : ''} from ${label}.`, 'success');
  },

  resetEntireSession: () => {
    const fresh = createStarterProjects();
    set({
      projects: fresh,
      activeProjectId: fresh[0].id,
      mode: 'object',
      editSubMode: 'face',
      editSelection: [],
      transformTool: 'move',
      axisConstraint: 'none',
      shadingMode: 'material',
      showWireframeOverlay: false,
      aiDrawerOpen: false,
    });
    get().showToast('Session cleared. All in-memory edits were wiped.', 'info');
  },

  setMode: (mode) => {
    const active = get().getActiveProject();
    if ((mode === 'edit' || mode === 'sculpt') && (!active || active.selectedIds.length === 0)) {
      get().showToast('Select a mesh first to enter Edit or Sculpt mode.', 'info');
      return;
    }
    set({ mode, editSelection: [] });
  },
  setEditSubMode: (editSubMode) => set({ editSubMode, editSelection: [] }),
  setEditSelection: (editSelection) => set({ editSelection }),
  toggleEditSelection: (index, multi) =>
    set((s) => {
      if (!multi) return { editSelection: [index] };
      const exists = s.editSelection.includes(index);
      return {
        editSelection: exists ? s.editSelection.filter((i) => i !== index) : [...s.editSelection, index],
      };
    }),
  setTransformTool: (transformTool) => set({ transformTool }),
  setAxisConstraint: (axisConstraint) => set({ axisConstraint }),
  setPivotOrientation: (pivotOrientation) => set({ pivotOrientation }),
  setDisplayUnit: (displayUnit) => set({ displayUnit }),
  setShadingMode: (shadingMode) => set({ shadingMode }),
  setShowWireframeOverlay: (showWireframeOverlay) => set({ showWireframeOverlay }),
  setSnapToGrid: (snapToGrid) => set({ snapToGrid }),
  setGridSnapStep: (gridSnapStep) => set({ gridSnapStep }),
  setSnapAngle: (snapAngle) => set({ snapAngle }),
  setAngleSnapStep: (angleSnapStep) => set({ angleSnapStep }),
  setSnapToVertex: (snapToVertex) => set({ snapToVertex }),
  setSculptBrush: (sculptBrush) => set({ sculptBrush }),
  setSculptRadius: (sculptRadius) => set({ sculptRadius }),
  setSculptStrength: (sculptStrength) => set({ sculptStrength }),
  setLeftShelfOpen: (leftShelfOpen) => set({ leftShelfOpen }),
  setRightInspectorOpen: (rightInspectorOpen) => set({ rightInspectorOpen }),
  setRightInspectorTab: (rightInspectorTab) => set({ rightInspectorTab, rightInspectorOpen: true }),
  setTimelineOpen: (timelineOpen) => set({ timelineOpen }),
  setAiDrawerOpen: (open, tab) =>
    set((s) => ({
      aiDrawerOpen: open,
      aiDrawerTab: tab ?? s.aiDrawerTab,
    })),
  requestFocusSelected: () => set((s) => ({ focusRequestCounter: s.focusRequestCounter + 1 })),

  selectObject: (id, multi = false) =>
    set((s) => ({
      editSelection: [],
      projects: updateActive(s.projects, s.activeProjectId, (p) => {
        if (!id) return { ...p, selectedIds: [] };
        if (!multi) return { ...p, selectedIds: [id] };
        const exists = p.selectedIds.includes(id);
        return {
          ...p,
          selectedIds: exists ? p.selectedIds.filter((sid) => sid !== id) : [...p.selectedIds, id],
        };
      }),
    })),

  addPrimitive: (type, customName) => {
    const active = get().getActiveProject();
    if (!active) return;
    const cursor = active.cursor3D;
    const defaultHeight: Record<PrimitiveType, number> = {
      box: 0.5,
      bevelBox: 0.5,
      cylinder: 0.5,
      sphere: 0.5,
      cone: 0.5,
      torus: 0.5,
      capsule: 0.75,
      plane: 0.02,
      lathe: 0.5,
      extrude: 0.5,
      empty: 0,
    };
    const palette = ['#6aa6ce', '#e38a76', '#72ab91', '#e0b366', '#9bb5be', '#f0e8db'];
    const color = palette[active.objects.length % palette.length];
    const newObj: SceneObject = {
      id: uid('obj'),
      name: customName || `${type.charAt(0).toUpperCase() + type.slice(1)} ${active.objects.length + 1}`,
      type,
      parentId: null,
      visible: true,
      locked: false,
      position: [cursor[0], cursor[1] + defaultHeight[type], cursor[2]],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      params:
        type === 'bevelBox'
          ? { width: 1, height: 1, depth: 1, bevel: 0.08 }
          : type === 'plane'
          ? { width: 2.5, depth: 2.5, segments: 4 }
          : type === 'torus'
          ? { radius: 0.45, tube: 0.14, radialSegments: 24 }
          : type === 'capsule'
          ? { radius: 0.3, length: 0.9 }
          : type === 'cylinder'
          ? { radiusTop: 0.42, radiusBottom: 0.42, height: 1, radialSegments: 24 }
          : {},
      material: { ...DEFAULT_MATERIAL, color, roughness: 0.48, metalness: 0.08 },
      modifiers: [],
    };
    set((s) => ({
      projects: updateActive(s.projects, s.activeProjectId, (p) =>
        pushHistory({ ...p, objects: [...p.objects, newObj], selectedIds: [newObj.id] }, `Added ${newObj.name}`),
      ),
      mode: 'object',
      editSelection: [],
    }));
  },

  duplicateSelected: () => {
    const active = get().getActiveProject();
    if (!active || active.selectedIds.length === 0) return;
    const toClone = active.objects.filter((o) => active.selectedIds.includes(o.id));
    if (toClone.length === 0) return;
    const clones: SceneObject[] = toClone.map((orig) => ({
      ...structuredClone(orig),
      id: uid('obj'),
      name: `${orig.name} Copy`,
      position: [orig.position[0] + 0.45, orig.position[1], orig.position[2] + 0.25],
    }));
    set((s) => ({
      projects: updateActive(s.projects, s.activeProjectId, (p) =>
        pushHistory(
          { ...p, objects: [...p.objects, ...clones], selectedIds: clones.map((c) => c.id) },
          `Duplicated ${clones.length} object${clones.length > 1 ? 's' : ''}`,
        ),
      ),
    }));
  },

  deleteSelected: () => {
    const active = get().getActiveProject();
    if (!active || active.selectedIds.length === 0) return;
    const removeSet = new Set(active.selectedIds);
    // Cascade delete children
    let changed = true;
    while (changed) {
      changed = false;
      for (const obj of active.objects) {
        if (obj.parentId && removeSet.has(obj.parentId) && !removeSet.has(obj.id)) {
          removeSet.add(obj.id);
          changed = true;
        }
      }
    }
    set((s) => ({
      mode: 'object',
      editSelection: [],
      projects: updateActive(s.projects, s.activeProjectId, (p) =>
        pushHistory(
          { ...p, objects: p.objects.filter((o) => !removeSet.has(o.id)), selectedIds: [] },
          `Deleted ${removeSet.size} object${removeSet.size > 1 ? 's' : ''}`,
        ),
      ),
    }));
  },

  toggleVisibility: (id) =>
    set((s) => ({
      projects: updateActive(s.projects, s.activeProjectId, (p) => ({
        ...p,
        objects: p.objects.map((o) => (o.id === id ? { ...o, visible: !o.visible } : o)),
      })),
    })),

  toggleLock: (id) =>
    set((s) => ({
      projects: updateActive(s.projects, s.activeProjectId, (p) => ({
        ...p,
        objects: p.objects.map((o) => (o.id === id ? { ...o, locked: !o.locked } : o)),
      })),
    })),

  renameObject: (id, name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    set((s) => ({
      projects: updateActive(s.projects, s.activeProjectId, (p) =>
        pushHistory(
          { ...p, objects: p.objects.map((o) => (o.id === id ? { ...o, name: trimmed.slice(0, 48) } : o)) },
          `Renamed to ${trimmed}`,
        ),
      ),
    }));
  },

  reparentObject: (id, newParentId) => {
    if (id === newParentId) return;
    set((s) => ({
      projects: updateActive(s.projects, s.activeProjectId, (p) => {
        // Prevent cycles
        if (newParentId) {
          let cur: string | null = newParentId;
          while (cur) {
            if (cur === id) return p;
            const node = p.objects.find((o) => o.id === cur);
            cur = node?.parentId ?? null;
          }
        }
        return pushHistory(
          { ...p, objects: p.objects.map((o) => (o.id === id ? { ...o, parentId: newParentId } : o)) },
          'Updated hierarchy',
        );
      }),
    }));
  },

  setCursor3D: (pos) =>
    set((s) => ({
      projects: updateActive(s.projects, s.activeProjectId, (p) => ({ ...p, cursor3D: pos })),
    })),

  updateObjectTransform: (id, patch, commitLabel) =>
    set((s) => ({
      projects: updateActive(s.projects, s.activeProjectId, (p) => {
        const next: StudioProject = {
          ...p,
          objects: p.objects.map((o) => (o.id === id ? { ...o, ...patch } : o)),
        };
        return commitLabel ? pushHistory(next, commitLabel) : next;
      }),
    })),

  updatePrimitiveParam: (id, key, value) =>
    set((s) => ({
      projects: updateActive(s.projects, s.activeProjectId, (p) =>
        pushHistory(
          {
            ...p,
            objects: p.objects.map((o) =>
              o.id === id ? { ...o, customGeometry: undefined, params: { ...o.params, [key]: value } } : o,
            ),
          },
          `Adjusted ${key}`,
        ),
      ),
    })),

  commitSnapshot: (label) =>
    set((s) => ({
      projects: updateActive(s.projects, s.activeProjectId, (p) => pushHistory(p, label)),
    })),

  updateMaterial: (id, patch, commitLabel) =>
    set((s) => ({
      projects: updateActive(s.projects, s.activeProjectId, (p) => {
        const next: StudioProject = {
          ...p,
          objects: p.objects.map((o) => (o.id === id ? { ...o, material: { ...o.material, ...patch } } : o)),
        };
        return commitLabel ? pushHistory(next, commitLabel) : next;
      }),
    })),

  applyMaterialToSelected: (patch, label) =>
    set((s) => ({
      projects: updateActive(s.projects, s.activeProjectId, (p) => {
        if (p.selectedIds.length === 0) return p;
        const next: StudioProject = {
          ...p,
          objects: p.objects.map((o) =>
            p.selectedIds.includes(o.id) ? { ...o, material: { ...o.material, ...patch } } : o,
          ),
        };
        return pushHistory(next, label);
      }),
    })),

  updateLighting: (patch, commitLabel) =>
    set((s) => ({
      projects: updateActive(s.projects, s.activeProjectId, (p) => {
        const next: StudioProject = {
          ...p,
          lighting: { ...p.lighting, ...patch },
        };
        return commitLabel ? pushHistory(next, commitLabel) : next;
      }),
    })),

  setEnvironmentPreset: (preset) => {
    const p = ENVIRONMENT_PRESETS[preset];
    get().updateLighting(
      {
        environmentPreset: preset,
        keyColor: p.keyColor,
        keyIntensity: p.keyIntensity,
        fillColor: p.hemiSky,
        fillIntensity: p.hemiIntensity,
        rimColor: p.rimColor,
        rimIntensity: p.rimIntensity,
      },
      `Lighting: ${p.label}`,
    );
  },

  addModifier: (id, type) => {
    let mod: SceneModifier;
    if (type === 'mirror') {
      mod = { id: uid('mod'), type: 'mirror', enabled: true, axisX: true, axisY: false, axisZ: false, offset: 0.45 };
    } else if (type === 'subsurf') {
      mod = { id: uid('mod'), type: 'subsurf', enabled: true, levels: 1 };
    } else if (type === 'array') {
      mod = { id: uid('mod'), type: 'array', enabled: true, count: 3, offset: [1.15, 0, 0], radial: false, radius: 1.2 };
    } else {
      mod = { id: uid('mod'), type: 'bevel', enabled: true, amount: 0.06, segments: 1 };
    }
    set((s) => ({
      projects: updateActive(s.projects, s.activeProjectId, (p) =>
        pushHistory(
          { ...p, objects: p.objects.map((o) => (o.id === id ? { ...o, modifiers: [...o.modifiers, mod] } : o)) },
          `Added ${type} modifier`,
        ),
      ),
    }));
  },

  updateModifier: (objId, modId, patch) =>
    set((s) => ({
      projects: updateActive(s.projects, s.activeProjectId, (p) => ({
        ...p,
        objects: p.objects.map((o) =>
          o.id === objId
            ? {
                ...o,
                modifiers: o.modifiers.map((m) => (m.id === modId ? ({ ...m, ...patch } as SceneModifier) : m)),
              }
            : o,
        ),
      })),
    })),

  removeModifier: (objId, modId) =>
    set((s) => ({
      projects: updateActive(s.projects, s.activeProjectId, (p) =>
        pushHistory(
          {
            ...p,
            objects: p.objects.map((o) =>
              o.id === objId ? { ...o, modifiers: o.modifiers.filter((m) => m.id !== modId) } : o,
            ),
          },
          'Removed modifier',
        ),
      ),
    })),

  applyModifier: (objId, modId) => {
    const active = get().getActiveProject();
    const target = active?.objects.find((o) => o.id === objId);
    const mod = target?.modifiers.find((m) => m.id === modId);
    if (!target || !mod) return;
    const base = buildBaseGeometry(target.type, target.params, target.customGeometry);
    const baked = applyModifiersToGeometry(base, [mod]);
    const customGeometry = geometryToCustomData(baked);
    base.dispose();
    baked.dispose();
    set((s) => ({
      projects: updateActive(s.projects, s.activeProjectId, (p) =>
        pushHistory(
          {
            ...p,
            objects: p.objects.map((o) =>
              o.id === objId
                ? { ...o, customGeometry, modifiers: o.modifiers.filter((m) => m.id !== modId) }
                : o,
            ),
          },
          `Applied ${mod.type} modifier`,
        ),
      ),
    }));
    get().showToast(`Applied ${mod.type} modifier to ${target.name}.`, 'success');
  },

  runEditOperation: (op, amount) => {
    const s = get();
    const active = s.getActiveProject();
    const objId = active?.selectedIds[0];
    const target = active?.objects.find((o) => o.id === objId);
    if (!target || target.type === 'empty') {
      s.showToast('Select a mesh object first.', 'info');
      return;
    }

    const base = buildBaseGeometry(target.type, target.params, target.customGeometry);
    const faces = s.editSubMode === 'face' ? s.editSelection : [];
    let result: THREE.BufferGeometry;

    if (op === 'extrude') {
      result = extrudeFacesGeometry(base, faces, amount ?? 0.24);
    } else if (op === 'inset') {
      result = insetFacesGeometry(base, faces, amount ?? 0.24);
    } else if (op === 'bevel') {
      result = bevelMeshGeometry(base, amount ?? 0.3);
    } else {
      result = subdivideGeometry(base, true);
    }

    const customGeometry = geometryToCustomData(result);
    base.dispose();
    result.dispose();

    set((st) => ({
      editSelection: [],
      projects: updateActive(st.projects, st.activeProjectId, (p) =>
        pushHistory(
          {
            ...p,
            objects: p.objects.map((o) => (o.id === target.id ? { ...o, customGeometry } : o)),
          },
          `${op.charAt(0).toUpperCase() + op.slice(1)} ${target.name}`,
        ),
      ),
    }));
    get().showToast(`${op.charAt(0).toUpperCase() + op.slice(1)} applied to ${target.name}.`, 'success');
  },

  nudgeEditSelection: (delta) => {
    const s = get();
    const active = s.getActiveProject();
    const target = active?.objects.find((o) => o.id === active.selectedIds[0]);
    if (!target || s.editSelection.length === 0) return;
    const base = buildBaseGeometry(target.type, target.params, target.customGeometry);
    const customGeometry = applySubObjectDelta(base, s.editSubMode, s.editSelection, delta);
    base.dispose();
    set((st) => ({
      projects: updateActive(st.projects, st.activeProjectId, (p) =>
        pushHistory(
          { ...p, objects: p.objects.map((o) => (o.id === target.id ? { ...o, customGeometry } : o)) },
          `Moved ${st.editSubMode} selection`,
        ),
      ),
    }));
  },

  commitCustomGeometry: (objId, data, label) => {
    if (!data) return;
    set((s) => ({
      projects: updateActive(s.projects, s.activeProjectId, (p) =>
        pushHistory(
          { ...p, objects: p.objects.map((o) => (o.id === objId ? { ...o, customGeometry: data } : o)) },
          label,
        ),
      ),
    }));
  },

  runBooleanOperation: (targetId, op) => {
    const active = get().getActiveProject();
    if (!active || active.selectedIds.length === 0) return;
    const baseObj = active.objects.find((o) => o.id === active.selectedIds[0]);
    const toolObj = active.objects.find((o) => o.id === targetId);
    if (!baseObj || !toolObj || baseObj.id === toolObj.id || baseObj.type === 'empty' || toolObj.type === 'empty') {
      get().showToast('Choose two distinct mesh objects for a Boolean operation.', 'error');
      return;
    }

    try {
      const geoA = buildSceneObjectGeometry(baseObj);
      const geoB = buildSceneObjectGeometry(toolObj);
      const matA = getWorldMatrix(baseObj.id, active.objects);
      const matB = getWorldMatrix(toolObj.id, active.objects);

      const resGeo = performBooleanCSG(geoA, matA, geoB, matB, op);
      geoA.dispose();
      geoB.dispose();

      if (!resGeo.getAttribute('position') || resGeo.getAttribute('position').count === 0) {
        resGeo.dispose();
        get().showToast('Boolean result was empty — ensure the meshes overlap.', 'error');
        return;
      }

      const customGeometry = geometryToCustomData(resGeo);
      resGeo.dispose();

      set((s) => ({
        projects: updateActive(s.projects, s.activeProjectId, (p) =>
          pushHistory(
            {
              ...p,
              objects: p.objects
                .filter((o) => o.id !== toolObj.id)
                .map((o) => (o.id === baseObj.id ? { ...o, customGeometry, modifiers: [] } : o)),
              selectedIds: [baseObj.id],
            },
            `Boolean ${op}: ${baseObj.name}`,
          ),
        ),
        mode: 'object',
      }));
      get().showToast(`Boolean ${op} completed on ${baseObj.name}.`, 'success');
    } catch (err: any) {
      get().showToast(err?.message || 'Boolean operation failed.', 'error');
    }
  },

  runProceduralDetailPass: (passType) => {
    const active = get().getActiveProject();
    const target = active?.objects.find((o) => o.id === active.selectedIds[0]);
    if (!target || target.type === 'empty') {
      get().showToast('Select a mesh part to apply a detail pass.', 'info');
      return;
    }
    const { summary, parts } = generateProceduralDetailPass(target, passType);
    set((s) => ({
      projects: updateActive(s.projects, s.activeProjectId, (p) =>
        pushHistory(
          { ...p, objects: [...p.objects, ...parts], selectedIds: [target.id] },
          `Detail pass (${passType}) on ${target.name}`,
        ),
      ),
    }));
    get().showToast(summary, 'success');
  },

  appendKitbashChildren: (parentId, rawParts, label) => {
    const active = get().getActiveProject();
    const parent = active?.objects.find((o) => o.id === parentId);
    if (!parent) return;
    const parts: SceneObject[] = rawParts.map((part) => ({
      id: uid('akb'),
      name: part.name || 'Kitbash Detail',
      type: part.type || 'bevelBox',
      parentId: parent.id,
      visible: true,
      locked: false,
      position: part.position ?? [0, 0, 0],
      rotation: [
        THREE.MathUtils.degToRad(part.rotationDeg?.[0] ?? 0),
        THREE.MathUtils.degToRad(part.rotationDeg?.[1] ?? 0),
        THREE.MathUtils.degToRad(part.rotationDeg?.[2] ?? 0),
      ],
      scale: part.scale ?? [1, 1, 1],
      params: part.params ?? {},
      material: { ...DEFAULT_MATERIAL, ...part.material, wireframe: false },
      modifiers: [],
      isKitbash: true,
      detailTag: label,
    }));
    set((s) => ({
      projects: updateActive(s.projects, s.activeProjectId, (p) =>
        pushHistory({ ...p, objects: [...p.objects, ...parts] }, `AI Detail (${label}) on ${parent.name}`),
      ),
    }));
    get().showToast(`Added ${parts.length} editable detail sub-parts to ${parent.name}.`, 'success');
  },

  undo: () =>
    set((s) => ({
      editSelection: [],
      projects: updateActive(s.projects, s.activeProjectId, (p) => {
        if (p.historyIndex <= 0) return p;
        const nextIdx = p.historyIndex - 1;
        const snap = p.history[nextIdx];
        return {
          ...p,
          objects: structuredClone(snap.objects),
          lighting: structuredClone(snap.lighting),
          cursor3D: [...snap.cursor3D] as Vec3Tuple,
          historyIndex: nextIdx,
        };
      }),
    })),

  redo: () =>
    set((s) => ({
      editSelection: [],
      projects: updateActive(s.projects, s.activeProjectId, (p) => {
        if (p.historyIndex >= p.history.length - 1) return p;
        const nextIdx = p.historyIndex + 1;
        const snap = p.history[nextIdx];
        return {
          ...p,
          objects: structuredClone(snap.objects),
          lighting: structuredClone(snap.lighting),
          cursor3D: [...snap.cursor3D] as Vec3Tuple,
          historyIndex: nextIdx,
        };
      }),
    })),

  jumpToHistory: (index) =>
    set((s) => ({
      editSelection: [],
      projects: updateActive(s.projects, s.activeProjectId, (p) => {
        const clamped = Math.max(0, Math.min(p.history.length - 1, index));
        const snap = p.history[clamped];
        return {
          ...p,
          objects: structuredClone(snap.objects),
          lighting: structuredClone(snap.lighting),
          cursor3D: [...snap.cursor3D] as Vec3Tuple,
          historyIndex: clamped,
        };
      }),
    })),
}));
