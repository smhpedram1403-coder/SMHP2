import React, { useState } from 'react';
import {
  Box,
  Circle,
  Cone,
  Cylinder,
  Diff,
  FolderOpen,
  Hexagon,
  Layers,
  Minus,
  Plus,
  Scissors,
  Square,
  Wand2,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import type { PrimitiveType, SculptBrush } from '../types/studio';
import type { BooleanOperation } from '../engine/csg';

const PRIMITIVES: Array<{ type: PrimitiveType; label: string; icon: React.ReactNode }> = [
  { type: 'bevelBox', label: 'Bevel Box', icon: <Box className="w-3.5 h-3.5" /> },
  { type: 'box', label: 'Cube', icon: <Square className="w-3.5 h-3.5" /> },
  { type: 'cylinder', label: 'Cylinder', icon: <Cylinder className="w-3.5 h-3.5" /> },
  { type: 'sphere', label: 'Sphere', icon: <Circle className="w-3.5 h-3.5" /> },
  { type: 'cone', label: 'Cone', icon: <Cone className="w-3.5 h-3.5" /> },
  { type: 'torus', label: 'Torus', icon: <Circle className="w-3.5 h-3.5 stroke-[2.5]" /> },
  { type: 'capsule', label: 'Capsule', icon: <Hexagon className="w-3.5 h-3.5" /> },
  { type: 'lathe', label: 'Lathe Vessel', icon: <Layers className="w-3.5 h-3.5" /> },
  { type: 'extrude', label: 'Extrude Profile', icon: <Box className="w-3.5 h-3.5" /> },
  { type: 'plane', label: 'Plane', icon: <Square className="w-3.5 h-3.5 opacity-60" /> },
  { type: 'empty', label: 'Group Empty', icon: <FolderOpen className="w-3.5 h-3.5" /> },
];

export const ToolShelf: React.FC = () => {
  const leftShelfOpen = useStudioStore((s) => s.leftShelfOpen);
  const mode = useStudioStore((s) => s.mode);
  const editSubMode = useStudioStore((s) => s.editSubMode);
  const editSelection = useStudioStore((s) => s.editSelection);
  const addPrimitive = useStudioStore((s) => s.addPrimitive);
  const runEditOperation = useStudioStore((s) => s.runEditOperation);
  const nudgeEditSelection = useStudioStore((s) => s.nudgeEditSelection);
  const runBooleanOperation = useStudioStore((s) => s.runBooleanOperation);
  const sculptBrush = useStudioStore((s) => s.sculptBrush);
  const setSculptBrush = useStudioStore((s) => s.setSculptBrush);
  const sculptRadius = useStudioStore((s) => s.sculptRadius);
  const setSculptRadius = useStudioStore((s) => s.setSculptRadius);
  const sculptStrength = useStudioStore((s) => s.sculptStrength);
  const setSculptStrength = useStudioStore((s) => s.setSculptStrength);
  const setAiDrawerOpen = useStudioStore((s) => s.setAiDrawerOpen);
  const duplicateSelected = useStudioStore((s) => s.duplicateSelected);
  const deleteSelected = useStudioStore((s) => s.deleteSelected);

  const activeProject = useStudioStore((s) => s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0]);

  const [editAmount, setEditAmount] = useState(0.22);
  const [nudgeStep, setNudgeStep] = useState(0.1);
  const [boolTargetId, setBoolTargetId] = useState('');

  if (!leftShelfOpen) return null;

  const primaryId = activeProject?.selectedIds[0];
  const candidateTargets = (activeProject?.objects ?? []).filter(
    (o) => o.id !== primaryId && o.type !== 'empty',
  );
  const resolvedBoolTarget = candidateTargets.some((c) => c.id === boolTargetId)
    ? boolTargetId
    : candidateTargets[0]?.id ?? '';

  return (
    <aside className="w-[216px] shrink-0 h-full bg-[#faf8f3] border-r border-[#1f3138]/12 overflow-y-auto flex flex-col z-10">
      {/* Add Primitives */}
      <div className="p-3 border-b border-[#1f3138]/10">
        <div className="text-[11px] font-semibold text-[#52676f] mb-2">Add Mesh</div>
        <div className="grid grid-cols-2 gap-1.5">
          {PRIMITIVES.map((p) => (
            <button
              key={p.type}
              type="button"
              onClick={() => addPrimitive(p.type)}
              className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-medium text-[#1f3138] bg-white border border-[#1f3138]/10 hover:border-[#327db3]/40 hover:bg-[#dfeff9]/50 text-left studio-btn"
            >
              <span className="text-[#327db3] shrink-0">{p.icon}</span>
              <span className="truncate">{p.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Mode-Sensitive Modeling Operations */}
      {mode === 'sculpt' ? (
        <div className="p-3 border-b border-[#1f3138]/10 space-y-3">
          <div className="text-[11px] font-semibold text-[#52676f]">Sculpt Brushes</div>
          <div className="grid grid-cols-2 gap-1.5">
            {([
              ['inflate', 'Inflate'],
              ['smooth', 'Smooth'],
              ['pinch', 'Pinch'],
              ['flatten', 'Flatten'],
            ] as Array<[SculptBrush, string]>).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSculptBrush(id)}
                className={`px-2 py-1.5 rounded-lg text-[11px] font-medium border studio-btn ${
                  sculptBrush === id
                    ? 'bg-[#327db3] text-white border-[#327db3]'
                    : 'bg-white text-[#1f3138] border-[#1f3138]/10 hover:bg-[#dfeff9]/40'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="space-y-2 pt-1">
            <label className="block">
              <div className="flex justify-between text-[11px] text-[#52676f] mb-1">
                <span>Brush Radius</span>
                <span className="font-mono studio-tabular">{sculptRadius.toFixed(2)} m</span>
              </div>
              <input
                type="range"
                min={0.08}
                max={1.2}
                step={0.02}
                value={sculptRadius}
                onChange={(e) => setSculptRadius(Number(e.target.value))}
                className="w-full"
              />
            </label>
            <label className="block">
              <div className="flex justify-between text-[11px] text-[#52676f] mb-1">
                <span>Strength</span>
                <span className="font-mono studio-tabular">{Math.round(sculptStrength * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.05}
                max={1}
                step={0.05}
                value={sculptStrength}
                onChange={(e) => setSculptStrength(Number(e.target.value))}
                className="w-full"
              />
            </label>
          </div>
          <p className="text-[11px] text-[#71868d] leading-snug">
            Click and drag directly on the selected mesh. Subdivide first for smoother sculpting.
          </p>
        </div>
      ) : (
        <div className="p-3 border-b border-[#1f3138]/10 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#52676f]">Mesh Modeling</span>
            <span className="text-[11px] font-mono text-[#71868d]">{editAmount.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={0.05}
            max={0.75}
            step={0.02}
            value={editAmount}
            onChange={(e) => setEditAmount(Number(e.target.value))}
            className="w-full"
          />
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => runEditOperation('extrude', editAmount)}
              className="px-2 py-1.5 rounded-lg text-[11px] font-medium bg-white border border-[#1f3138]/12 hover:bg-[#dfeff9] hover:text-[#1f567d] studio-btn"
            >
              Extrude
            </button>
            <button
              type="button"
              onClick={() => runEditOperation('inset', Math.min(0.75, editAmount))}
              className="px-2 py-1.5 rounded-lg text-[11px] font-medium bg-white border border-[#1f3138]/12 hover:bg-[#dfeff9] hover:text-[#1f567d] studio-btn"
            >
              Inset
            </button>
            <button
              type="button"
              onClick={() => runEditOperation('bevel', editAmount)}
              className="px-2 py-1.5 rounded-lg text-[11px] font-medium bg-white border border-[#1f3138]/12 hover:bg-[#dfeff9] hover:text-[#1f567d] studio-btn"
            >
              Bevel
            </button>
            <button
              type="button"
              onClick={() => runEditOperation('subdivide')}
              className="px-2 py-1.5 rounded-lg text-[11px] font-medium bg-white border border-[#1f3138]/12 hover:bg-[#dfeff9] hover:text-[#1f567d] studio-btn"
            >
              Subdivide
            </button>
          </div>

          {mode === 'edit' && (
            <div className="pt-2 border-t border-[#1f3138]/10 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-[#52676f]">
                <span>Nudge {editSubMode} ({editSelection.length})</span>
                <input
                  type="number"
                  step={0.05}
                  value={nudgeStep}
                  onChange={(e) => setNudgeStep(Math.max(0.01, Number(e.target.value) || 0.1))}
                  className="w-14 h-6 px-1 text-[11px] font-mono rounded studio-input text-right"
                />
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(['x', 'y', 'z'] as const).map((axis, idx) => (
                  <div key={axis} className="flex flex-col gap-0.5">
                    <button
                      type="button"
                      disabled={editSelection.length === 0}
                      onClick={() => {
                        const d: [number, number, number] = [0, 0, 0];
                        d[idx] = nudgeStep;
                        nudgeEditSelection(d);
                      }}
                      className="h-6 rounded bg-white border border-[#1f3138]/12 text-[10px] font-mono hover:bg-[#dfeff9] disabled:opacity-40 flex items-center justify-center gap-0.5"
                    >
                      <Plus className="w-2.5 h-2.5" />
                      {axis.toUpperCase()}
                    </button>
                    <button
                      type="button"
                      disabled={editSelection.length === 0}
                      onClick={() => {
                        const d: [number, number, number] = [0, 0, 0];
                        d[idx] = -nudgeStep;
                        nudgeEditSelection(d);
                      }}
                      className="h-6 rounded bg-white border border-[#1f3138]/12 text-[10px] font-mono hover:bg-[#fbe8e4] disabled:opacity-40 flex items-center justify-center gap-0.5"
                    >
                      <Minus className="w-2.5 h-2.5" />
                      {axis.toUpperCase()}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Boolean CSG Operations */}
      <div className="p-3 border-b border-[#1f3138]/10 space-y-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#52676f]">
          <Diff className="w-3.5 h-3.5 text-[#3c8c72]" />
          Boolean CSG
        </div>
        <select
          aria-label="Boolean cutter target object"
          value={resolvedBoolTarget}
          onChange={(e) => setBoolTargetId(e.target.value)}
          className="w-full h-7 px-2 text-[11px] rounded-md studio-input"
          disabled={candidateTargets.length === 0}
        >
          {candidateTargets.length === 0 ? (
            <option value="">Need 2+ meshes</option>
          ) : (
            candidateTargets.map((o) => (
              <option key={o.id} value={o.id}>
                with {o.name}
              </option>
            ))
          )}
        </select>
        <div className="grid grid-cols-3 gap-1">
          {([
            ['union', 'Union'],
            ['subtract', 'Cut'],
            ['intersect', 'Inter'],
          ] as Array<[BooleanOperation, string]>).map(([op, label]) => (
            <button
              key={op}
              type="button"
              disabled={!primaryId || !resolvedBoolTarget}
              onClick={() => runBooleanOperation(resolvedBoolTarget, op)}
              className="py-1.5 rounded-md text-[11px] font-medium bg-white border border-[#1f3138]/12 hover:bg-[#e0f1eb] hover:text-[#286651] disabled:opacity-40 studio-btn"
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Quick Actions & Detailer shortcut */}
      <div className="p-3 space-y-2">
        <button
          type="button"
          onClick={() => setAiDrawerOpen(true, 'detail')}
          className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium bg-[#e0f1eb] text-[#286651] border border-[#3c8c72]/25 hover:bg-[#d0e9e0] studio-btn"
        >
          <Wand2 className="w-3.5 h-3.5" />
          Detail & Kitbash Pass
        </button>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={!primaryId}
            onClick={duplicateSelected}
            className="py-1.5 rounded-md text-[11px] font-medium bg-white border border-[#1f3138]/12 hover:bg-[#f1eee7] disabled:opacity-40 studio-btn"
          >
            Duplicate
          </button>
          <button
            type="button"
            disabled={!primaryId}
            onClick={deleteSelected}
            className="py-1.5 rounded-md text-[11px] font-medium bg-white border border-[#1f3138]/12 hover:bg-[#fbe8e4] hover:text-[#b54d3c] disabled:opacity-40 studio-btn flex items-center justify-center gap-1"
          >
            <Scissors className="w-3 h-3" />
            Delete
          </button>
        </div>
      </div>
    </aside>
  );
};
