import type { MaterialConfig, SceneObject, StudioProject } from '../types/studio';
import { createDefaultLighting, DEFAULT_MATERIAL } from './presets';

function mat(overrides: Partial<MaterialConfig>): MaterialConfig {
  return { ...DEFAULT_MATERIAL, ...overrides };
}

function obj(partial: Partial<SceneObject> & Pick<SceneObject, 'id' | 'name' | 'type'>): SceneObject {
  return {
    parentId: null,
    visible: true,
    locked: false,
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    params: {},
    material: DEFAULT_MATERIAL,
    modifiers: [],
    ...partial,
  };
}

function buildBotanicalDeskObjects(): SceneObject[] {
  const oak = mat({ name: 'Warm Oak', color: '#c89b6d', metalness: 0, roughness: 0.62, clearcoat: 0.08, bumpType: 'grain', bumpScale: 0.016 });
  const darkOak = mat({ name: 'Smoked Oak', color: '#9f764e', metalness: 0, roughness: 0.68, bumpType: 'grain', bumpScale: 0.016 });
  const brass = mat({ name: 'Satin Brass', color: '#d7af61', metalness: 0.9, roughness: 0.24, bumpType: 'brushed', bumpScale: 0.01 });
  const creamCeramic = mat({ name: 'Cream Ceramic', color: '#f3ede3', metalness: 0, roughness: 0.3, clearcoat: 0.5, bumpType: 'ceramic', bumpScale: 0.006 });
  const terracotta = mat({ name: 'Terracotta', color: '#d88168', metalness: 0, roughness: 0.82, bumpType: 'concrete', bumpScale: 0.012 });
  const sage = mat({ name: 'Succulent Sage', color: '#61987e', metalness: 0, roughness: 0.58 });
  const sageLight = mat({ name: 'Leaf Mint', color: '#83b59a', metalness: 0, roughness: 0.55 });
  const skyShade = mat({ name: 'Sky Enamel', color: '#669ec6', metalness: 0.18, roughness: 0.34, clearcoat: 0.45 });
  const bulbGlow = mat({ name: 'Warm Bulb', color: '#fff4d6', emissive: '#ffcf76', emissiveIntensity: 1.25, roughness: 0.2 });
  const slateBook = mat({ name: 'Slate Linen', color: '#4c6572', metalness: 0, roughness: 0.85, bumpType: 'fabric', bumpScale: 0.01 });
  const paper = mat({ name: 'Sketch Paper', color: '#faf6ee', metalness: 0, roughness: 0.9 });
  const soil = mat({ name: 'Potting Soil', color: '#58483c', metalness: 0, roughness: 0.95, bumpType: 'concrete', bumpScale: 0.025 });

  return [
    obj({
      id: 'desk_top',
      name: 'Desk Tabletop',
      type: 'bevelBox',
      position: [0, 0.94, 0],
      params: { width: 2.6, height: 0.09, depth: 1.35, bevel: 0.028 },
      material: oak,
    }),
    obj({
      id: 'desk_drawer_rail',
      name: 'Underframe Apron',
      type: 'box',
      parentId: 'desk_top',
      position: [0, -0.09, -0.04],
      params: { width: 2.28, height: 0.12, depth: 1.05 },
      material: darkOak,
    }),
    obj({
      id: 'desk_drawer_pull_l',
      name: 'Brass Pull Left',
      type: 'capsule',
      parentId: 'desk_drawer_rail',
      position: [-0.52, 0, 0.54],
      rotation: [0, 0, Math.PI / 2],
      params: { radius: 0.018, length: 0.18 },
      material: brass,
    }),
    obj({
      id: 'desk_drawer_pull_r',
      name: 'Brass Pull Right',
      type: 'capsule',
      parentId: 'desk_drawer_rail',
      position: [0.52, 0, 0.54],
      rotation: [0, 0, Math.PI / 2],
      params: { radius: 0.018, length: 0.18 },
      material: brass,
    }),
    obj({
      id: 'desk_leg_fl',
      name: 'Leg Front Left',
      type: 'cylinder',
      position: [-1.05, 0.46, 0.46],
      rotation: [0.06, 0, -0.08],
      params: { radiusTop: 0.052, radiusBottom: 0.032, height: 0.94, radialSegments: 18 },
      material: darkOak,
    }),
    obj({
      id: 'desk_leg_fr',
      name: 'Leg Front Right',
      type: 'cylinder',
      position: [1.05, 0.46, 0.46],
      rotation: [0.06, 0, 0.08],
      params: { radiusTop: 0.052, radiusBottom: 0.032, height: 0.94, radialSegments: 18 },
      material: darkOak,
    }),
    obj({
      id: 'desk_leg_bl',
      name: 'Leg Back Left',
      type: 'cylinder',
      position: [-1.05, 0.46, -0.46],
      rotation: [-0.06, 0, -0.08],
      params: { radiusTop: 0.052, radiusBottom: 0.032, height: 0.94, radialSegments: 18 },
      material: darkOak,
    }),
    obj({
      id: 'desk_leg_br',
      name: 'Leg Back Right',
      type: 'cylinder',
      position: [1.05, 0.46, -0.46],
      rotation: [-0.06, 0, 0.08],
      params: { radiusTop: 0.052, radiusBottom: 0.032, height: 0.94, radialSegments: 18 },
      material: darkOak,
    }),
    // Desk lamp assembly
    obj({
      id: 'lamp_base',
      name: 'Desk Lamp Base',
      type: 'cylinder',
      position: [-0.76, 1.015, -0.18],
      params: { radiusTop: 0.16, radiusBottom: 0.2, height: 0.06, radialSegments: 24 },
      material: skyShade,
    }),
    obj({
      id: 'lamp_stem',
      name: 'Brass Lamp Stem',
      type: 'cylinder',
      parentId: 'lamp_base',
      position: [0, 0.34, -0.04],
      rotation: [-0.15, 0, -0.12],
      params: { radiusTop: 0.018, radiusBottom: 0.022, height: 0.68, radialSegments: 14 },
      material: brass,
    }),
    obj({
      id: 'lamp_arm',
      name: 'Lamp Cantilever Arm',
      type: 'cylinder',
      parentId: 'lamp_base',
      position: [0.16, 0.64, 0.08],
      rotation: [0.22, 0, -1.15],
      params: { radiusTop: 0.016, radiusBottom: 0.016, height: 0.42, radialSegments: 14 },
      material: brass,
    }),
    obj({
      id: 'lamp_shade',
      name: 'Enamel Lamp Shade',
      type: 'cone',
      parentId: 'lamp_base',
      position: [0.32, 0.59, 0.16],
      rotation: [0.15, 0, 0.25],
      params: { radiusBottom: 0.18, height: 0.22, radialSegments: 28 },
      material: skyShade,
    }),
    obj({
      id: 'lamp_bulb',
      name: 'Lamp Warm Bulb',
      type: 'sphere',
      parentId: 'lamp_shade',
      position: [0, -0.08, 0],
      params: { radius: 0.068, radialSegments: 18 },
      material: bulbGlow,
    }),
    // Succulent planter
    obj({
      id: 'pot_body',
      name: 'Terracotta Planter',
      type: 'lathe',
      position: [0.78, 1.15, -0.18],
      params: {
        radialSegments: 26,
        profile: [
          [0.01, -0.16],
          [0.14, -0.16],
          [0.19, 0.1],
          [0.21, 0.12],
          [0.21, 0.17],
          [0.17, 0.17],
          [0.16, 0.12],
        ],
      },
      material: terracotta,
    }),
    obj({
      id: 'pot_soil',
      name: 'Planter Soil',
      type: 'cylinder',
      parentId: 'pot_body',
      position: [0, 0.11, 0],
      params: { radiusTop: 0.165, radiusBottom: 0.15, height: 0.04, radialSegments: 18 },
      material: soil,
    }),
    obj({
      id: 'plant_center',
      name: 'Succulent Crown',
      type: 'sphere',
      parentId: 'pot_body',
      position: [0, 0.2, 0],
      scale: [1, 0.72, 1],
      params: { radius: 0.095, radialSegments: 16 },
      material: sageLight,
    }),
    obj({
      id: 'plant_leaf_1',
      name: 'Succulent Petal A',
      type: 'capsule',
      parentId: 'pot_body',
      position: [0.09, 0.17, 0.04],
      rotation: [0.35, 0.4, -1.05],
      params: { radius: 0.042, length: 0.11 },
      material: sage,
    }),
    obj({
      id: 'plant_leaf_2',
      name: 'Succulent Petal B',
      type: 'capsule',
      parentId: 'pot_body',
      position: [-0.09, 0.17, 0.03],
      rotation: [0.25, -0.35, 1.05],
      params: { radius: 0.042, length: 0.11 },
      material: sage,
    }),
    obj({
      id: 'plant_leaf_3',
      name: 'Succulent Petal C',
      type: 'capsule',
      parentId: 'pot_body',
      position: [0, 0.17, -0.1],
      rotation: [-1.02, 0, 0],
      params: { radius: 0.04, length: 0.1 },
      material: sageLight,
    }),
    // Sketchbook & Ceramic mug
    obj({
      id: 'sketchbook_cover',
      name: 'Linen Sketchbook',
      type: 'bevelBox',
      position: [-0.04, 1.015, 0.2],
      rotation: [0, 0.14, 0],
      params: { width: 0.68, height: 0.055, depth: 0.48, bevel: 0.012 },
      material: slateBook,
    }),
    obj({
      id: 'sketchbook_pages',
      name: 'Sketchbook Pages',
      type: 'box',
      parentId: 'sketchbook_cover',
      position: [0.01, 0.002, 0.005],
      params: { width: 0.65, height: 0.036, depth: 0.45 },
      material: paper,
    }),
    obj({
      id: 'mug_body',
      name: 'Ceramic Espresso Mug',
      type: 'cylinder',
      position: [0.58, 1.06, 0.3],
      params: { radiusTop: 0.072, radiusBottom: 0.068, height: 0.15, radialSegments: 22 },
      material: creamCeramic,
    }),
    obj({
      id: 'mug_handle',
      name: 'Mug Handle',
      type: 'torus',
      parentId: 'mug_body',
      position: [0.072, 0, 0],
      rotation: [0, 0, -Math.PI / 2],
      params: { radius: 0.044, tube: 0.014, radialSegments: 18 },
      material: creamCeramic,
    }),
  ];
}

function buildLighthouseObjects(): SceneObject[] {
  const stone = mat({ name: 'Coastal Rock', color: '#8f9c9f', roughness: 0.9, bumpType: 'concrete', bumpScale: 0.03 });
  const grass = mat({ name: 'Meadow Turf', color: '#78aa86', roughness: 0.86, bumpType: 'fabric', bumpScale: 0.014 });
  const sea = mat({ name: 'Calm Cove Water', color: '#64a5c7', roughness: 0.16, clearcoat: 0.85, opacity: 0.92 });
  const plaster = mat({ name: 'Whitewash Plaster', color: '#f6f2ea', roughness: 0.72, bumpType: 'ceramic', bumpScale: 0.008 });
  const coralRed = mat({ name: 'Signal Coral', color: '#d86957', roughness: 0.52, clearcoat: 0.15 });
  const slateRoof = mat({ name: 'Slate Roof', color: '#3e535e', roughness: 0.58, bumpType: 'panel', bumpScale: 0.012 });
  const glass = mat({ name: 'Lantern Glass', color: '#dff2fc', roughness: 0.12, clearcoat: 1, opacity: 0.45 });
  const beacon = mat({ name: 'Beacon Lamp', color: '#fff3c8', emissive: '#ffbf59', emissiveIntensity: 1.5, roughness: 0.2 });
  const wood = mat({ name: 'Weathered Jetty', color: '#b48a62', roughness: 0.78, bumpType: 'grain', bumpScale: 0.018 });
  const pine = mat({ name: 'Coastal Pine', color: '#4d8267', roughness: 0.82 });

  return [
    obj({
      id: 'lh_water',
      name: 'Cove Water Base',
      type: 'cylinder',
      position: [0, 0.06, 0],
      params: { radiusTop: 2.0, radiusBottom: 2.05, height: 0.12, radialSegments: 36 },
      material: sea,
    }),
    obj({
      id: 'lh_cliff',
      name: 'Cliff Headland',
      type: 'cylinder',
      position: [-0.22, 0.34, -0.18],
      params: { radiusTop: 1.25, radiusBottom: 1.52, height: 0.56, radialSegments: 10 },
      material: stone,
    }),
    obj({
      id: 'lh_meadow',
      name: 'Grassy Plateau',
      type: 'cylinder',
      position: [-0.22, 0.65, -0.18],
      params: { radiusTop: 1.18, radiusBottom: 1.24, height: 0.12, radialSegments: 12 },
      material: grass,
    }),
    // Lighthouse Tower
    obj({
      id: 'lh_tower_base',
      name: 'Tower Lower Band',
      type: 'cylinder',
      position: [-0.45, 1.05, -0.25],
      params: { radiusTop: 0.36, radiusBottom: 0.44, height: 0.7, radialSegments: 24 },
      material: plaster,
    }),
    obj({
      id: 'lh_tower_mid',
      name: 'Tower Coral Stripe',
      type: 'cylinder',
      parentId: 'lh_tower_base',
      position: [0, 0.64, 0],
      params: { radiusTop: 0.31, radiusBottom: 0.36, height: 0.58, radialSegments: 24 },
      material: coralRed,
    }),
    obj({
      id: 'lh_tower_top',
      name: 'Tower Upper Band',
      type: 'cylinder',
      parentId: 'lh_tower_base',
      position: [0, 1.2, 0],
      params: { radiusTop: 0.27, radiusBottom: 0.31, height: 0.55, radialSegments: 24 },
      material: plaster,
    }),
    obj({
      id: 'lh_gallery',
      name: 'Gallery Deck',
      type: 'cylinder',
      parentId: 'lh_tower_base',
      position: [0, 1.5, 0],
      params: { radiusTop: 0.36, radiusBottom: 0.33, height: 0.08, radialSegments: 24 },
      material: slateRoof,
    }),
    obj({
      id: 'lh_railing',
      name: 'Gallery Railing Ring',
      type: 'torus',
      parentId: 'lh_gallery',
      position: [0, 0.12, 0],
      rotation: [Math.PI / 2, 0, 0],
      params: { radius: 0.33, tube: 0.018, radialSegments: 24 },
      material: plaster,
    }),
    obj({
      id: 'lh_glass',
      name: 'Lantern Glass Room',
      type: 'cylinder',
      parentId: 'lh_gallery',
      position: [0, 0.22, 0],
      params: { radiusTop: 0.21, radiusBottom: 0.21, height: 0.36, radialSegments: 18 },
      material: glass,
    }),
    obj({
      id: 'lh_beacon',
      name: 'Rotating Beacon Core',
      type: 'sphere',
      parentId: 'lh_gallery',
      position: [0, 0.22, 0],
      params: { radius: 0.12, radialSegments: 16 },
      material: beacon,
    }),
    obj({
      id: 'lh_roof',
      name: 'Lantern Dome Roof',
      type: 'cone',
      parentId: 'lh_gallery',
      position: [0, 0.52, 0],
      params: { radiusBottom: 0.26, height: 0.28, radialSegments: 22 },
      material: coralRed,
    }),
    obj({
      id: 'lh_finial',
      name: 'Roof Finial Spire',
      type: 'sphere',
      parentId: 'lh_roof',
      position: [0, 0.16, 0],
      params: { radius: 0.04, radialSegments: 12 },
      material: slateRoof,
    }),
    // Keeper's cottage
    obj({
      id: 'lh_cottage',
      name: 'Keeper Cottage',
      type: 'bevelBox',
      position: [0.34, 0.9, 0.02],
      rotation: [0, -0.35, 0],
      params: { width: 0.68, height: 0.42, depth: 0.5, bevel: 0.02 },
      material: plaster,
    }),
    obj({
      id: 'lh_cottage_roof',
      name: 'Cottage Pitched Roof',
      type: 'cone',
      parentId: 'lh_cottage',
      position: [0, 0.34, 0],
      rotation: [0, Math.PI / 4, 0],
      scale: [1.18, 0.72, 0.95],
      params: { radiusBottom: 0.48, height: 0.45, radialSegments: 4 },
      material: coralRed,
    }),
    obj({
      id: 'lh_chimney',
      name: 'Cottage Chimney',
      type: 'box',
      parentId: 'lh_cottage',
      position: [-0.2, 0.44, -0.1],
      params: { width: 0.1, height: 0.26, depth: 0.1 },
      material: slateRoof,
    }),
    // Pier & Pines
    obj({
      id: 'lh_pier',
      name: 'Timber Jetty',
      type: 'bevelBox',
      position: [1.12, 0.18, 0.55],
      rotation: [0, 0.48, 0],
      params: { width: 0.95, height: 0.07, depth: 0.38, bevel: 0.015 },
      material: wood,
    }),
    obj({
      id: 'lh_pine_1',
      name: 'Pine Tree Tall',
      type: 'cone',
      position: [-0.88, 1.04, 0.38],
      params: { radiusBottom: 0.22, height: 0.62, radialSegments: 8 },
      material: pine,
    }),
    obj({
      id: 'lh_pine_2',
      name: 'Pine Tree Small',
      type: 'cone',
      position: [0.02, 0.94, -0.82],
      params: { radiusBottom: 0.18, height: 0.46, radialSegments: 8 },
      material: pine,
    }),
  ];
}

function buildRoverObjects(): SceneObject[] {
  const hullCream = mat({ name: 'Aero Ceramic', color: '#eff2ee', metalness: 0.18, roughness: 0.34, clearcoat: 0.35, bumpType: 'panel', bumpScale: 0.01 });
  const anodizedSky = mat({ name: 'Anodized Sky', color: '#4d92c4', metalness: 0.62, roughness: 0.28, bumpType: 'brushed', bumpScale: 0.01 });
  const coralTrim = mat({ name: 'Safety Coral', color: '#df6f5b', metalness: 0.15, roughness: 0.42, clearcoat: 0.2 });
  const tireMat = mat({ name: 'Molded Rubber', color: '#38434a', metalness: 0.05, roughness: 0.88, bumpType: 'concrete', bumpScale: 0.02 });
  const metal = mat({ name: 'Machined Aluminum', color: '#b9c4c9', metalness: 0.88, roughness: 0.24, bumpType: 'brushed', bumpScale: 0.012 });
  const solar = mat({ name: 'Photovoltaic Cell', color: '#2b5575', metalness: 0.55, roughness: 0.18, clearcoat: 0.9, bumpType: 'panel', bumpScale: 0.008 });
  const lens = mat({ name: 'Optical Lens', color: '#9cd6f5', emissive: '#6cbfe8', emissiveIntensity: 0.55, roughness: 0.1, metalness: 0.3 });

  const wheels: SceneObject[] = [];
  const wheelCoords: Array<[string, number, number]> = [
    ['FL', -0.78, 0.62],
    ['FR', 0.78, 0.62],
    ['ML', -0.82, 0],
    ['MR', 0.82, 0],
    ['RL', -0.78, -0.62],
    ['RR', 0.78, -0.62],
  ];
  for (const [label, x, z] of wheelCoords) {
    wheels.push(
      obj({
        id: `rv_wheel_${label}`,
        name: `Wheel ${label}`,
        type: 'cylinder',
        position: [x, 0.24, z],
        rotation: [0, 0, Math.PI / 2],
        params: { radiusTop: 0.24, radiusBottom: 0.24, height: 0.18, radialSegments: 22 },
        material: tireMat,
      }),
      obj({
        id: `rv_hub_${label}`,
        name: `Hubcap ${label}`,
        type: 'cylinder',
        parentId: `rv_wheel_${label}`,
        position: [0, x > 0 ? 0.08 : -0.08, 0],
        params: { radiusTop: 0.11, radiusBottom: 0.11, height: 0.05, radialSegments: 16 },
        material: anodizedSky,
      }),
    );
  }

  return [
    ...wheels,
    obj({
      id: 'rv_chassis',
      name: 'Rover Main Hull',
      type: 'bevelBox',
      position: [0, 0.64, 0],
      params: { width: 1.18, height: 0.42, depth: 1.56, bevel: 0.065 },
      material: hullCream,
    }),
    obj({
      id: 'rv_stripe',
      name: 'Hull Accent Band',
      type: 'box',
      parentId: 'rv_chassis',
      position: [0, 0.02, 0],
      params: { width: 1.21, height: 0.09, depth: 1.48 },
      material: coralTrim,
    }),
    obj({
      id: 'rv_axle_l',
      name: 'Rocker Arm Left',
      type: 'capsule',
      parentId: 'rv_chassis',
      position: [-0.66, -0.24, 0],
      rotation: [Math.PI / 2, 0, 0],
      params: { radius: 0.048, length: 1.26 },
      material: metal,
    }),
    obj({
      id: 'rv_axle_r',
      name: 'Rocker Arm Right',
      type: 'capsule',
      parentId: 'rv_chassis',
      position: [0.66, -0.24, 0],
      rotation: [Math.PI / 2, 0, 0],
      params: { radius: 0.048, length: 1.26 },
      material: metal,
    }),
    obj({
      id: 'rv_solar_deck',
      name: 'Solar Wing Array',
      type: 'bevelBox',
      parentId: 'rv_chassis',
      position: [0, 0.25, -0.2],
      params: { width: 1.46, height: 0.045, depth: 0.92, bevel: 0.015 },
      material: metal,
    }),
    obj({
      id: 'rv_solar_panel',
      name: 'Photovoltaic Surface',
      type: 'box',
      parentId: 'rv_solar_deck',
      position: [0, 0.025, 0],
      params: { width: 1.38, height: 0.012, depth: 0.84 },
      material: solar,
    }),
    obj({
      id: 'rv_mast',
      name: 'Sensor Mast Column',
      type: 'cylinder',
      parentId: 'rv_chassis',
      position: [0.22, 0.56, 0.44],
      params: { radiusTop: 0.045, radiusBottom: 0.06, height: 0.72, radialSegments: 16 },
      material: metal,
    }),
    obj({
      id: 'rv_cam_head',
      name: 'Stereo Camera Head',
      type: 'bevelBox',
      parentId: 'rv_mast',
      position: [0, 0.36, 0.02],
      params: { width: 0.34, height: 0.16, depth: 0.2, bevel: 0.035 },
      material: hullCream,
    }),
    obj({
      id: 'rv_lens_l',
      name: 'Camera Lens Left',
      type: 'cylinder',
      parentId: 'rv_cam_head',
      position: [-0.085, 0, 0.105],
      rotation: [Math.PI / 2, 0, 0],
      params: { radiusTop: 0.046, radiusBottom: 0.05, height: 0.04, radialSegments: 18 },
      material: lens,
    }),
    obj({
      id: 'rv_lens_r',
      name: 'Camera Lens Right',
      type: 'cylinder',
      parentId: 'rv_cam_head',
      position: [0.085, 0, 0.105],
      rotation: [Math.PI / 2, 0, 0],
      params: { radiusTop: 0.046, radiusBottom: 0.05, height: 0.04, radialSegments: 18 },
      material: lens,
    }),
    obj({
      id: 'rv_dish',
      name: 'Telemetry Dish',
      type: 'lathe',
      parentId: 'rv_chassis',
      position: [-0.36, 0.42, -0.45],
      rotation: [0.42, 0.2, -0.25],
      params: {
        radialSegments: 22,
        profile: [
          [0.01, -0.02],
          [0.14, 0.0],
          [0.24, 0.08],
          [0.25, 0.095],
          [0.14, 0.02],
        ],
      },
      material: anodizedSky,
    }),
  ];
}

export function createStarterProjects(): StudioProject[] {
  const now = Date.now();
  const deskObjs = buildBotanicalDeskObjects();
  const deskLight = createDefaultLighting('warmMorning');
  const lhObjs = buildLighthouseObjects();
  const lhLight = createDefaultLighting('mintStudio');
  const roverObjs = buildRoverObjects();
  const roverLight = createDefaultLighting('daylight');

  return [
    {
      id: 'proj_desk',
      name: 'Botanical Desk',
      description: 'Mid-century oak desk with brass gooseneck lamp, terracotta succulent planter, sketchbook, and espresso mug.',
      objects: deskObjs,
      lighting: deskLight,
      cursor3D: [0, 0, 0],
      selectedIds: ['desk_top'],
      history: [{ id: 'snap_desk_0', label: 'Starter scene loaded', timestamp: now, objects: structuredClone(deskObjs), lighting: structuredClone(deskLight), cursor3D: [0, 0, 0] }],
      historyIndex: 0,
      source: 'starter',
      accentColor: '#327db3',
    },
    {
      id: 'proj_lighthouse',
      name: 'Coastal Lighthouse',
      description: 'Layered headland diorama featuring a striped lighthouse tower, glass lantern room, keeper cottage, and timber jetty.',
      objects: lhObjs,
      lighting: lhLight,
      cursor3D: [0, 0, 0],
      selectedIds: ['lh_tower_base'],
      history: [{ id: 'snap_lh_0', label: 'Starter scene loaded', timestamp: now, objects: structuredClone(lhObjs), lighting: structuredClone(lhLight), cursor3D: [0, 0, 0] }],
      historyIndex: 0,
      source: 'starter',
      accentColor: '#3c8c72',
    },
    {
      id: 'proj_rover',
      name: 'Micro-Rover',
      description: 'Six-wheeled modular planetary rover with chamfered cream hull, solar wing deck, telemetry dish, and stereo camera mast.',
      objects: roverObjs,
      lighting: roverLight,
      cursor3D: [0, 0, 0],
      selectedIds: ['rv_chassis'],
      history: [{ id: 'snap_rv_0', label: 'Starter scene loaded', timestamp: now, objects: structuredClone(roverObjs), lighting: structuredClone(roverLight), cursor3D: [0, 0, 0] }],
      historyIndex: 0,
      source: 'starter',
      accentColor: '#d96b59',
    },
  ];
}
