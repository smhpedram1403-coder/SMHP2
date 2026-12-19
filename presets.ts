import type { DisplayUnit, EnvironmentPreset, LightConfig, MaterialConfig } from '../types/studio';

export const UNIT_FACTORS: Record<DisplayUnit, number> = {
  m: 1,
  cm: 100,
  mm: 1000,
};

export const UNIT_LABELS: Record<DisplayUnit, string> = {
  m: 'm',
  cm: 'cm',
  mm: 'mm',
};

export function toDisplayUnit(meters: number, unit: DisplayUnit): number {
  const scaled = meters * UNIT_FACTORS[unit];
  return unit === 'm' ? Number(scaled.toFixed(3)) : unit === 'cm' ? Number(scaled.toFixed(1)) : Math.round(scaled);
}

export function fromDisplayUnit(value: number, unit: DisplayUnit): number {
  return value / UNIT_FACTORS[unit];
}

export interface EnvVisuals {
  label: string;
  background: string;
  fogColor: string;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  floorColor: string;
  gridPrimary: string;
  gridSecondary: string;
  keyColor: string;
  keyIntensity: number;
  rimColor: string;
  rimIntensity: number;
  exposure: number;
}

export const ENVIRONMENT_PRESETS: Record<EnvironmentPreset, EnvVisuals> = {
  daylight: {
    label: 'Daylight Studio',
    background: '#eaf2f1',
    fogColor: '#eaf2f1',
    hemiSky: '#eef7fc',
    hemiGround: '#d8d2c6',
    hemiIntensity: 1.05,
    floorColor: '#f3f1eb',
    gridPrimary: '#b8c8ca',
    gridSecondary: '#d5e0e1',
    keyColor: '#fff4e0',
    keyIntensity: 2.25,
    rimColor: '#b9ddf6',
    rimIntensity: 0.9,
    exposure: 1.06,
  },
  mintStudio: {
    label: 'Soft Mint Loft',
    background: '#e3f1ed',
    fogColor: '#e3f1ed',
    hemiSky: '#e8faf5',
    hemiGround: '#c8d6d0',
    hemiIntensity: 1.15,
    floorColor: '#ecf5f2',
    gridPrimary: '#a9c7be',
    gridSecondary: '#cde0da',
    keyColor: '#fffaf0',
    keyIntensity: 2.0,
    rimColor: '#a8e0d0',
    rimIntensity: 0.85,
    exposure: 1.05,
  },
  warmMorning: {
    label: 'Warm Morning',
    background: '#f5efe6',
    fogColor: '#f5efe6',
    hemiSky: '#fff6ea',
    hemiGround: '#d5c1ab',
    hemiIntensity: 0.95,
    floorColor: '#f7f1e7',
    gridPrimary: '#cbbda9',
    gridSecondary: '#e4dacb',
    keyColor: '#ffe0b3',
    keyIntensity: 2.55,
    rimColor: '#c3d9ee',
    rimIntensity: 0.75,
    exposure: 1.08,
  },
  overcast: {
    label: 'Calm Overcast',
    background: '#e7ecef',
    fogColor: '#e7ecef',
    hemiSky: '#edf3f7',
    hemiGround: '#c9cfd3',
    hemiIntensity: 1.35,
    floorColor: '#eef1f2',
    gridPrimary: '#b8c1c7',
    gridSecondary: '#d6dce0',
    keyColor: '#f6f8fa',
    keyIntensity: 1.45,
    rimColor: '#d4e2ed',
    rimIntensity: 0.65,
    exposure: 1.04,
  },
  sunsetRim: {
    label: 'Golden Hour Rim',
    background: '#eee8e2',
    fogColor: '#eee8e2',
    hemiSky: '#f7e5d7',
    hemiGround: '#b5b8c2',
    hemiIntensity: 0.85,
    floorColor: '#efe9e2',
    gridPrimary: '#bfb6ad',
    gridSecondary: '#ded6ce',
    keyColor: '#ffcf91',
    keyIntensity: 2.6,
    rimColor: '#8ebee8',
    rimIntensity: 1.35,
    exposure: 1.08,
  },
  clay: {
    label: 'Sculptor Clay',
    background: '#ebe9e4',
    fogColor: '#ebe9e4',
    hemiSky: '#f4f2ed',
    hemiGround: '#cbc5ba',
    hemiIntensity: 0.95,
    floorColor: '#ece9e3',
    gridPrimary: '#c0bcb2',
    gridSecondary: '#dbd7cf',
    keyColor: '#fff8ec',
    keyIntensity: 2.1,
    rimColor: '#d8e0e6',
    rimIntensity: 0.75,
    exposure: 1.02,
  },
};

export function createDefaultLighting(preset: EnvironmentPreset = 'daylight'): LightConfig {
  const p = ENVIRONMENT_PRESETS[preset];
  return {
    keyEnabled: true,
    keyColor: p.keyColor,
    keyIntensity: p.keyIntensity,
    keyPosition: [6, 9, 5],
    fillColor: p.hemiSky,
    fillIntensity: p.hemiIntensity,
    rimEnabled: true,
    rimColor: p.rimColor,
    rimIntensity: p.rimIntensity,
    spotEnabled: false,
    spotColor: '#fff0d6',
    spotIntensity: 1.6,
    spotPosition: [-4, 6, 4],
    areaEnabled: true,
    areaIntensity: 2.4,
    shadowsEnabled: true,
    environmentPreset: preset,
    showGrid: true,
    showFloor: true,
  };
}

export const DEFAULT_MATERIAL: MaterialConfig = {
  name: 'Ceramic Chalk',
  color: '#d9e3e6',
  metalness: 0.05,
  roughness: 0.65,
  clearcoat: 0,
  emissive: '#000000',
  emissiveIntensity: 0,
  opacity: 1,
  bumpType: 'none',
  bumpScale: 0.015,
  wireframe: false,
};

export const MATERIAL_PRESETS: Array<{ label: string; config: Partial<MaterialConfig> }> = [
  {
    label: 'Warm Oak',
    config: { name: 'Warm Oak', color: '#c89b6e', metalness: 0.0, roughness: 0.68, clearcoat: 0.08, bumpType: 'grain', bumpScale: 0.018 },
  },
  {
    label: 'Cream Ceramic',
    config: { name: 'Cream Ceramic', color: '#f3eee4', metalness: 0.0, roughness: 0.28, clearcoat: 0.55, bumpType: 'ceramic', bumpScale: 0.008 },
  },
  {
    label: 'Brushed Steel',
    config: { name: 'Brushed Steel', color: '#c8d1d6', metalness: 0.88, roughness: 0.26, clearcoat: 0.0, bumpType: 'brushed', bumpScale: 0.012 },
  },
  {
    label: 'Satin Brass',
    config: { name: 'Satin Brass', color: '#d7af61', metalness: 0.9, roughness: 0.24, clearcoat: 0.05, bumpType: 'brushed', bumpScale: 0.01 },
  },
  {
    label: 'Sky Enamel',
    config: { name: 'Sky Enamel', color: '#6ba8d1', metalness: 0.15, roughness: 0.34, clearcoat: 0.45, bumpType: 'none', bumpScale: 0 },
  },
  {
    label: 'Soft Coral',
    config: { name: 'Soft Coral', color: '#df7b68', metalness: 0.05, roughness: 0.48, clearcoat: 0.15, bumpType: 'none', bumpScale: 0 },
  },
  {
    label: 'Sage Matte',
    config: { name: 'Sage Matte', color: '#6ea18b', metalness: 0.0, roughness: 0.72, clearcoat: 0.0, bumpType: 'fabric', bumpScale: 0.012 },
  },
  {
    label: 'Slate Concrete',
    config: { name: 'Slate Concrete', color: '#8f9aa0', metalness: 0.04, roughness: 0.86, clearcoat: 0.0, bumpType: 'concrete', bumpScale: 0.025 },
  },
  {
    label: 'Frosted Glass',
    config: { name: 'Frosted Glass', color: '#d8eef7', metalness: 0.0, roughness: 0.18, clearcoat: 0.9, opacity: 0.46, bumpType: 'none', bumpScale: 0 },
  },
  {
    label: 'Warm Lamp Glow',
    config: { name: 'Warm Lamp Glow', color: '#fff3d6', metalness: 0.0, roughness: 0.3, emissive: '#ffcf7a', emissiveIntensity: 1.1, bumpType: 'none', bumpScale: 0 },
  },
];
