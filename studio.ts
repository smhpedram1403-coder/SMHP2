export type StudioMode = 'object' | 'edit' | 'sculpt' | 'lookdev';
export type EditSelectionMode = 'vertex' | 'edge' | 'face';
export type TransformTool = 'select' | 'move' | 'rotate' | 'scale' | 'cursor';
export type PivotOrientation = 'world' | 'local' | 'cursor';
export type AxisConstraint = 'none' | 'x' | 'y' | 'z';
export type DisplayUnit = 'm' | 'cm' | 'mm';
export type ShadingMode = 'material' | 'solid' | 'wireframe' | 'matcap';
export type SculptBrush = 'smooth' | 'inflate' | 'pinch' | 'flatten';

export type PrimitiveType =
  | 'box'
  | 'bevelBox'
  | 'cylinder'
  | 'sphere'
  | 'cone'
  | 'torus'
  | 'capsule'
  | 'plane'
  | 'lathe'
  | 'extrude'
  | 'empty';

export type EnvironmentPreset =
  | 'daylight'
  | 'mintStudio'
  | 'warmMorning'
  | 'overcast'
  | 'sunsetRim'
  | 'clay';

export type DetailPassType =
  | 'bevels'
  | 'panels'
  | 'fasteners'
  | 'trims'
  | 'vents'
  | 'wear'
  | 'props'
  | 'lod';

export type Vec3Tuple = [number, number, number];

export interface MaterialConfig {
  name: string;
  color: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
  emissive: string;
  emissiveIntensity: number;
  opacity: number;
  bumpType: 'none' | 'grain' | 'brushed' | 'ceramic' | 'concrete' | 'panel' | 'fabric';
  bumpScale: number;
  wireframe: boolean;
}

export interface MirrorModifier {
  id: string;
  type: 'mirror';
  enabled: boolean;
  axisX: boolean;
  axisY: boolean;
  axisZ: boolean;
  offset: number;
}

export interface SubsurfModifier {
  id: string;
  type: 'subsurf';
  enabled: boolean;
  levels: 1 | 2;
}

export interface ArrayModifier {
  id: string;
  type: 'array';
  enabled: boolean;
  count: number;
  offset: Vec3Tuple;
  radial: boolean;
  radius: number;
}

export interface BevelModifier {
  id: string;
  type: 'bevel';
  enabled: boolean;
  amount: number;
  segments: 1 | 2;
}

export type SceneModifier =
  | MirrorModifier
  | SubsurfModifier
  | ArrayModifier
  | BevelModifier;

export interface CustomGeometryData {
  positions: number[];
  normals?: number[];
  uvs?: number[];
  indices?: number[];
}

export interface PrimitiveParams {
  width?: number;
  height?: number;
  depth?: number;
  radius?: number;
  radiusTop?: number;
  radiusBottom?: number;
  tube?: number;
  length?: number;
  bevel?: number;
  segments?: number;
  radialSegments?: number;
  /** Profile [r, y] pairs for LatheGeometry */
  profile?: Array<[number, number]>;
  /** 2D contour [x, y] pairs for ExtrudeGeometry */
  contour?: Array<[number, number]>;
  extrudeDepth?: number;
}

export interface SceneObject {
  id: string;
  name: string;
  type: PrimitiveType;
  parentId: string | null;
  visible: boolean;
  locked: boolean;
  position: Vec3Tuple;
  rotation: Vec3Tuple; // radians
  scale: Vec3Tuple;
  params: PrimitiveParams;
  material: MaterialConfig;
  modifiers: SceneModifier[];
  customGeometry?: CustomGeometryData;
  isKitbash?: boolean;
  detailTag?: string;
}

export interface LightConfig {
  keyEnabled: boolean;
  keyColor: string;
  keyIntensity: number;
  keyPosition: Vec3Tuple;
  fillColor: string;
  fillIntensity: number;
  rimEnabled: boolean;
  rimColor: string;
  rimIntensity: number;
  spotEnabled: boolean;
  spotColor: string;
  spotIntensity: number;
  spotPosition: Vec3Tuple;
  areaEnabled: boolean;
  areaIntensity: number;
  shadowsEnabled: boolean;
  environmentPreset: EnvironmentPreset;
  showGrid: boolean;
  showFloor: boolean;
}

export interface SceneSnapshot {
  id: string;
  label: string;
  timestamp: number;
  objects: SceneObject[];
  lighting: LightConfig;
  cursor3D: Vec3Tuple;
}

export interface StudioProject {
  id: string;
  name: string;
  description: string;
  objects: SceneObject[];
  lighting: LightConfig;
  cursor3D: Vec3Tuple;
  selectedIds: string[];
  history: SceneSnapshot[];
  historyIndex: number;
  source: 'starter' | 'blank' | 'ai' | 'imported';
  accentColor: string;
}

export interface GeneratedScenePartPayload {
  id: string;
  name: string;
  type: Exclude<PrimitiveType, 'empty'> | 'empty';
  parentId: string | null;
  position: Vec3Tuple;
  rotationDeg: Vec3Tuple;
  scale: Vec3Tuple;
  params: PrimitiveParams;
  material: Partial<MaterialConfig>;
}

export interface GeneratedProjectPayload {
  name: string;
  description: string;
  environmentPreset?: EnvironmentPreset;
  parts: GeneratedScenePartPayload[];
}
