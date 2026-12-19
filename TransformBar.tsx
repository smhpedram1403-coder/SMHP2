import React from 'react';
import {
  Crosshair,
  Eye,
  Focus,
  Grid3x3,
  Magnet,
  Maximize2,
  MousePointer2,
  Move3d,
  PanelLeft,
  PanelRight,
  Rotate3d,
  Scale3d,
  Sparkle,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import type {
  AxisConstraint,
  DisplayUnit,
  EditSelectionMode,
  PivotOrientation,
  ShadingMode,
  StudioMode,
  TransformTool,
} from '../types/studio';

export const TransformBar: React.FC = () => {
  const mode = useStudioStore((s) => s.mode);
  const setMode = useStudioStore((s) => s.setMode);
  const editSubMode = useStudioStore((s) => s.editSubMode);
  const setEditSubMode = useStudioStore((s) => s.setEditSubMode);
  const transformTool = useStudioStore((s) => s.transformTool);
  const setTransformTool = useStudioStore((s) => s.setTransformTool);
  const axisConstraint = useStudioStore((s) => s.axisConstraint);
  const setAxisConstraint = useStudioStore((s) => s.setAxisConstraint);
  const pivotOrientation = useStudioStore((s) => s.pivotOrientation);
  const setPivotOrientation = useStudioStore((s) => s.setPivotOrientation);
  const displayUnit = useStudioStore((s) => s.displayUnit);
  const setDisplayUnit = useStudioStore((s) => s.setDisplayUnit);
  const shadingMode = useStudioStore((s) => s.shadingMode);
  const setShadingMode = useStudioStore((s) => s.setShadingMode);
  const showWireframeOverlay = useStudioStore((s) => s.showWireframeOverlay);
  const setShowWireframeOverlay = useStudioStore((s) => s.setShowWireframeOverlay);
  const snapToGrid = useStudioStore((s) => s.snapToGrid);
  const setSnapToGrid = useStudioStore((s) => s.setSnapToGrid);
  const snapAngle = useStudioStore((s) => s.snapAngle);
  const setSnapAngle = useStudioStore((s) => s.setSnapAngle);
  const snapToVertex = useStudioStore((s) => s.snapToVertex);
  const setSnapToVertex = useStudioStore((s) => s.setSnapToVertex);
  const leftShelfOpen = useStudioStore((s) => s.leftShelfOpen);
  const setLeftShelfOpen = useStudioStore((s) => s.setLeftShelfOpen);
  const rightInspectorOpen = useStudioStore((s) => s.rightInspectorOpen);
  const setRightInspectorOpen = useStudioStore((s) => s.setRightInspectorOpen);
  const requestFocusSelected = useStudioStore((s) => s.requestFocusSelected);

  const modes: Array<{ id: StudioMode; label: string }> = [
    { id: 'object', label: 'Object' },
    { id: 'edit', label: 'Edit' },
    { id: 'sculpt', label: 'Sculpt' },
    { id: 'lookdev', label: 'Look-Dev' },
  ];

  const tools: Array<{ id: TransformTool; label: string; icon: React.ReactNode }> = [
    { id: 'select', label: 'Select (Q)', icon: <MousePointer2 className="w-3.5 h-3.5" /> },
    { id: 'move', label: 'Move (G)', icon: <Move3d className="w-3.5 h-3.5" /> },
    { id: 'rotate', label: 'Rotate (R)', icon: <Rotate3d className="w-3.5 h-3.5" /> },
    { id: 'scale', label: 'Scale (S)', icon: <Scale3d className="w-3.5 h-3.5" /> },
    { id: 'cursor', label: '3D Cursor (C)', icon: <Crosshair className="w-3.5 h-3.5" /> },
  ];

  const axes: Array<{ id: AxisConstraint; label: string; color: string }> = [
    { id: 'none', label: 'Free', color: 'text-[#52676f]' },
    { id: 'x', label: 'X', color: 'text-[#c94a3d]' },
    { id: 'y', label: 'Y', color: 'text-[#2f855a]' },
    { id: 'z', label: 'Z', color: 'text-[#2b6cb0]' },
  ];

  return (
    <div className="h-10 shrink-0 bg-[#f4f1ea] border-b border-[#1f3138]/12 px-2.5 flex items-center justify-between gap-2 overflow-x-auto z-10">
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => setLeftShelfOpen(!leftShelfOpen)}
          title={leftShelfOpen ? 'Collapse Tool Shelf' : 'Expand Tool Shelf'}
          className={`p-1.5 rounded-md border studio-btn ${
            leftShelfOpen
              ? 'bg-white text-[#1f3138] border-[#1f3138]/14'
              : 'bg-transparent text-[#52676f] border-transparent hover:bg-white/70'
          }`}
        >
          <PanelLeft className="w-3.5 h-3.5" />
        </button>

        {/* Studio Mode Switcher */}
        <div className="flex items-center p-0.5 bg-[#e8e4da] rounded-lg">
          {modes.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md whitespace-nowrap transition-colors ${
                mode === m.id
                  ? 'bg-white text-[#1f3138] shadow-xs'
                  : 'text-[#52676f] hover:text-[#1f3138]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Edit Sub-Mode (Vertex / Edge / Face) */}
        {mode === 'edit' && (
          <div className="flex items-center p-0.5 bg-[#fbe8e4] rounded-lg border border-[#d96b59]/25">
            {(['vertex', 'edge', 'face'] as EditSelectionMode[]).map((sub) => (
              <button
                key={sub}
                type="button"
                onClick={() => setEditSubMode(sub)}
                className={`px-2 py-0.5 text-[11px] font-medium rounded capitalize whitespace-nowrap transition-colors ${
                  editSubMode === sub
                    ? 'bg-[#d96b59] text-white'
                    : 'text-[#9e4537] hover:bg-white/60'
                }`}
              >
                {sub}
              </button>
            ))}
          </div>
        )}

        {/* Transform Tools */}
        {mode === 'object' && (
          <div className="flex items-center gap-0.5 pl-1 border-l border-[#1f3138]/12">
            {tools.map((t) => (
              <button
                key={t.id}
                type="button"
                title={t.label}
                onClick={() => setTransformTool(t.id)}
                className={`p-1.5 rounded-md transition-colors ${
                  transformTool === t.id
                    ? 'bg-[#327db3] text-white'
                    : 'text-[#52676f] hover:bg-white hover:text-[#1f3138]'
                }`}
              >
                {t.icon}
              </button>
            ))}
          </div>
        )}

        {/* Axis Constraint */}
        {mode === 'object' && (transformTool === 'move' || transformTool === 'rotate' || transformTool === 'scale') && (
          <div className="flex items-center gap-0.5 pl-1 border-l border-[#1f3138]/12">
            {axes.map((a) => (
              <button
                key={a.id}
                type="button"
                title={`Axis constraint: ${a.label}`}
                onClick={() => setAxisConstraint(a.id)}
                className={`px-1.5 py-0.5 text-[11px] font-mono font-semibold rounded transition-colors ${
                  axisConstraint === a.id
                    ? 'bg-white border border-[#1f3138]/20 shadow-xs ' + a.color
                    : 'text-[#71868d] hover:bg-white/60'
                }`}
              >
                {a.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Right side: Pivot, Snap, Units, Shading, Focus, Inspector toggle */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Pivot Orientation */}
        <select
          aria-label="Pivot orientation"
          value={pivotOrientation}
          onChange={(e) => setPivotOrientation(e.target.value as PivotOrientation)}
          className="h-7 px-2 text-[11px] font-medium rounded-md studio-input"
        >
          <option value="world">World</option>
          <option value="local">Local</option>
          <option value="cursor">Cursor</option>
        </select>

        {/* Snap Toggles */}
        <div className="flex items-center gap-0.5 pl-1 border-l border-[#1f3138]/12">
          <button
            type="button"
            title="Toggle Grid Snapping"
            onClick={() => setSnapToGrid(!snapToGrid)}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
              snapToGrid ? 'bg-[#dfeff9] text-[#1f567d] border border-[#327db3]/30' : 'text-[#52676f] hover:bg-white'
            }`}
          >
            <Grid3x3 className="w-3 h-3" />
            Grid
          </button>
          <button
            type="button"
            title="Toggle Angle Snapping"
            onClick={() => setSnapAngle(!snapAngle)}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
              snapAngle ? 'bg-[#dfeff9] text-[#1f567d] border border-[#327db3]/30' : 'text-[#52676f] hover:bg-white'
            }`}
          >
            <Maximize2 className="w-3 h-3" />
            Angle
          </button>
          <button
            type="button"
            title="Toggle Vertex Snapping"
            onClick={() => setSnapToVertex(!snapToVertex)}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
              snapToVertex ? 'bg-[#dfeff9] text-[#1f567d] border border-[#327db3]/30' : 'text-[#52676f] hover:bg-white'
            }`}
          >
            <Magnet className="w-3 h-3" />
            Vert
          </button>
        </div>

        {/* Unit Selector */}
        <select
          aria-label="Display units"
          value={displayUnit}
          onChange={(e) => setDisplayUnit(e.target.value as DisplayUnit)}
          className="h-7 px-1.5 text-[11px] font-mono rounded-md studio-input"
        >
          <option value="m">m</option>
          <option value="cm">cm</option>
          <option value="mm">mm</option>
        </select>

        {/* Viewport Shading Modes */}
        <div className="flex items-center gap-0.5 pl-1 border-l border-[#1f3138]/12">
          <select
            aria-label="Viewport shading"
            value={shadingMode}
            onChange={(e) => setShadingMode(e.target.value as ShadingMode)}
            className="h-7 px-2 text-[11px] font-medium rounded-md studio-input"
          >
            <option value="material">Material</option>
            <option value="solid">Solid</option>
            <option value="matcap">Matcap Clay</option>
            <option value="wireframe">Wireframe</option>
          </select>
          <button
            type="button"
            title="Toggle Wireframe Overlay"
            onClick={() => setShowWireframeOverlay(!showWireframeOverlay)}
            className={`p-1.5 rounded-md transition-colors ${
              showWireframeOverlay
                ? 'bg-[#dfeff9] text-[#1f567d]'
                : 'text-[#52676f] hover:bg-white'
            }`}
          >
            {showWireframeOverlay ? <Eye className="w-3.5 h-3.5" /> : <Sparkle className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            title="Focus selected object (F)"
            onClick={requestFocusSelected}
            className="p-1.5 rounded-md text-[#52676f] hover:bg-white hover:text-[#1f3138]"
          >
            <Focus className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setRightInspectorOpen(!rightInspectorOpen)}
          title={rightInspectorOpen ? 'Collapse Inspector' : 'Expand Inspector'}
          className={`p-1.5 rounded-md border studio-btn ${
            rightInspectorOpen
              ? 'bg-white text-[#1f3138] border-[#1f3138]/14'
              : 'bg-transparent text-[#52676f] border-transparent hover:bg-white/70'
          }`}
        >
          <PanelRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
