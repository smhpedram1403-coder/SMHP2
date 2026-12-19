import React from 'react';
import * as THREE from 'three';
import {
  Box,
  Check,
  Eye,
  EyeOff,
  FolderOpen,
  Layers,
  Lock,
  Palette,
  SlidersHorizontal,
  Sun,
  Trash2,
  Unlock,
  Wrench,
} from 'lucide-react';
import { useStudioStore, type InspectorTab } from '../store/useStudioStore';
import {
  ENVIRONMENT_PRESETS,
  fromDisplayUnit,
  MATERIAL_PRESETS,
  toDisplayUnit,
  UNIT_LABELS,
} from '../data/presets';
import type { EnvironmentPreset, MaterialConfig, SceneModifier, SceneObject } from '../types/studio';

const TABS: Array<{ id: InspectorTab; label: string; icon: React.ReactNode }> = [
  { id: 'outliner', label: 'Scene', icon: <Layers className="w-3.5 h-3.5" /> },
  { id: 'object', label: 'Object', icon: <SlidersHorizontal className="w-3.5 h-3.5" /> },
  { id: 'modifiers', label: 'Mods', icon: <Wrench className="w-3.5 h-3.5" /> },
  { id: 'materials', label: 'Mat', icon: <Palette className="w-3.5 h-3.5" /> },
  { id: 'lighting', label: 'Light', icon: <Sun className="w-3.5 h-3.5" /> },
];

export const RightInspector: React.FC = () => {
  const open = useStudioStore((s) => s.rightInspectorOpen);
  const tab = useStudioStore((s) => s.rightInspectorTab);
  const setTab = useStudioStore((s) => s.setRightInspectorTab);
  const displayUnit = useStudioStore((s) => s.displayUnit);

  const project = useStudioStore((s) => s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0]);
  const selectObject = useStudioStore((s) => s.selectObject);
  const toggleVisibility = useStudioStore((s) => s.toggleVisibility);
  const toggleLock = useStudioStore((s) => s.toggleLock);
  const renameObject = useStudioStore((s) => s.renameObject);
  const reparentObject = useStudioStore((s) => s.reparentObject);
  const deleteSelected = useStudioStore((s) => s.deleteSelected);
  const updateObjectTransform = useStudioStore((s) => s.updateObjectTransform);
  const updatePrimitiveParam = useStudioStore((s) => s.updatePrimitiveParam);
  const setCursor3D = useStudioStore((s) => s.setCursor3D);
  const addModifier = useStudioStore((s) => s.addModifier);
  const updateModifier = useStudioStore((s) => s.updateModifier);
  const removeModifier = useStudioStore((s) => s.removeModifier);
  const applyModifier = useStudioStore((s) => s.applyModifier);
  const updateMaterial = useStudioStore((s) => s.updateMaterial);
  const applyMaterialToSelected = useStudioStore((s) => s.applyMaterialToSelected);
  const updateLighting = useStudioStore((s) => s.updateLighting);
  const setEnvironmentPreset = useStudioStore((s) => s.setEnvironmentPreset);

  if (!open || !project) return null;

  const selectedObj = project.objects.find((o) => o.id === project.selectedIds[0]) ?? null;
  const unitLabel = UNIT_LABELS[displayUnit];

  // Build hierarchical tree order for Outliner
  const orderedOutliner: Array<{ obj: SceneObject; depth: number }> = [];
  const childrenMap = new Map<string | null, SceneObject[]>();
  project.objects.forEach((o) => {
    const key = o.parentId && project.objects.some((p) => p.id === o.parentId) ? o.parentId : null;
    const list = childrenMap.get(key) ?? [];
    list.push(o);
    childrenMap.set(key, list);
  });
  const walk = (parentId: string | null, depth: number, visited: Set<string>) => {
    const list = childrenMap.get(parentId) ?? [];
    for (const item of list) {
      if (visited.has(item.id)) continue;
      visited.add(item.id);
      orderedOutliner.push({ obj: item, depth });
      walk(item.id, depth + 1, visited);
    }
  };
  walk(null, 0, new Set());

  const handleVecChange = (
    field: 'position' | 'rotation' | 'scale',
    index: number,
    rawVal: string,
  ) => {
    if (!selectedObj) return;
    const parsed = Number(rawVal);
    if (!Number.isFinite(parsed)) return;
    const next: [number, number, number] = [...selectedObj[field]] as [number, number, number];
    if (field === 'position') {
      next[index] = fromDisplayUnit(parsed, displayUnit);
    } else if (field === 'rotation') {
      next[index] = THREE.MathUtils.degToRad(parsed);
    } else {
      next[index] = Math.max(0.02, parsed);
    }
    updateObjectTransform(selectedObj.id, { [field]: next }, `Updated ${field}`);
  };

  return (
    <aside className="w-[280px] shrink-0 h-full bg-[#faf8f3] border-l border-[#1f3138]/12 flex flex-col overflow-hidden z-10">
      {/* Tab Bar */}
      <div className="grid grid-cols-5 gap-0.5 p-1.5 bg-[#f1eee7] border-b border-[#1f3138]/10 shrink-0">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-md text-[10px] font-medium transition-colors ${
              tab === t.id
                ? 'bg-white text-[#1f3138] shadow-xs'
                : 'text-[#52676f] hover:text-[#1f3138]'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* Panel Content */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {/* OUTLINER */}
        {tab === 'outliner' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#52676f]">
              <span>Outliner</span>
              <span className="font-mono studio-tabular text-[#71868d]">{project.objects.length}</span>
            </div>
            <div className="space-y-0.5">
              {orderedOutliner.map(({ obj, depth }) => {
                const isSelected = project.selectedIds.includes(obj.id);
                return (
                  <div
                    key={obj.id}
                    onClick={(e) => selectObject(obj.id, e.shiftKey)}
                    className={`group flex items-center gap-1.5 py-1 pr-1.5 rounded-md text-xs cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[#dfeff9] text-[#144365] font-medium'
                        : 'text-[#1f3138] hover:bg-[#f1eee7]'
                    }`}
                    style={{ paddingLeft: `${8 + depth * 12}px` }}
                  >
                    <span className="shrink-0 opacity-75">
                      {obj.type === 'empty' ? (
                        <FolderOpen className="w-3.5 h-3.5 text-[#c98833]" />
                      ) : (
                        <Box className="w-3.5 h-3.5 text-[#327db3]" />
                      )}
                    </span>
                    <span className="flex-1 truncate text-[11.5px]">{obj.name}</span>
                    {obj.isKitbash && (
                      <span className="text-[9px] font-mono text-[#3c8c72] shrink-0">KB</span>
                    )}
                    <button
                      type="button"
                      aria-label={obj.visible ? 'Hide object' : 'Show object'}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleVisibility(obj.id);
                      }}
                      className="p-0.5 rounded opacity-60 hover:opacity-100"
                    >
                      {obj.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 text-[#d96b59]" />}
                    </button>
                    <button
                      type="button"
                      aria-label={obj.locked ? 'Unlock object' : 'Lock object'}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleLock(obj.id);
                      }}
                      className="p-0.5 rounded opacity-50 hover:opacity-100"
                    >
                      {obj.locked ? <Lock className="w-3 h-3 text-[#c98833]" /> : <Unlock className="w-3 h-3" />}
                    </button>
                  </div>
                );
              })}
            </div>

            {selectedObj && (
              <div className="pt-3 border-t border-[#1f3138]/10 space-y-2">
                <label className="block text-[11px] font-medium text-[#52676f]">
                  Parent Group
                  <select
                    value={selectedObj.parentId ?? ''}
                    onChange={(e) => reparentObject(selectedObj.id, e.target.value || null)}
                    className="mt-1 w-full h-7 px-2 text-xs rounded-md studio-input"
                  >
                    <option value="">Scene Root</option>
                    {project.objects
                      .filter((o) => o.id !== selectedObj.id)
                      .map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={deleteSelected}
                  className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium text-[#b54d3c] bg-[#fbe8e4] hover:bg-[#f5d5ce]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Selected
                </button>
              </div>
            )}
          </div>
        )}

        {/* OBJECT */}
        {tab === 'object' && (
          <div className="space-y-4">
            {!selectedObj ? (
              <p className="text-xs text-[#71868d]">Select an object in the viewport or Outliner to inspect exact transforms.</p>
            ) : (
              <>
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-medium text-[#52676f]">Name</label>
                  <input
                    key={selectedObj.id}
                    defaultValue={selectedObj.name}
                    onBlur={(e) => renameObject(selectedObj.id, e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        renameObject(selectedObj.id, e.currentTarget.value);
                        e.currentTarget.blur();
                      }
                    }}
                    className="w-full h-8 px-2.5 text-xs rounded-md studio-input"
                  />
                  <div className="text-[11px] text-[#71868d]">
                    Type: <span className="font-mono text-[#52676f]">{selectedObj.customGeometry ? 'edited mesh' : selectedObj.type}</span>
                    {selectedObj.modifiers.length > 0 && ` · ${selectedObj.modifiers.length} mod`}
                  </div>
                </div>

                {/* Transform Numeric Inputs */}
                {(['position', 'rotation', 'scale'] as const).map((field) => {
                  const labels = ['X', 'Y', 'Z'];
                  const colors = ['text-[#c94a3d]', 'text-[#2f855a]', 'text-[#2b6cb0]'];
                  const title =
                    field === 'position'
                      ? `Location (${unitLabel})`
                      : field === 'rotation'
                      ? 'Rotation (deg)'
                      : 'Scale';
                  return (
                    <div key={field} className="space-y-1">
                      <div className="text-[11px] font-semibold text-[#52676f]">{title}</div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {labels.map((lbl, idx) => {
                          const raw =
                            field === 'position'
                              ? toDisplayUnit(selectedObj.position[idx], displayUnit)
                              : field === 'rotation'
                              ? Number(THREE.MathUtils.radToDeg(selectedObj.rotation[idx]).toFixed(1))
                              : Number(selectedObj.scale[idx].toFixed(3));
                          return (
                            <label key={lbl} className="flex flex-col gap-0.5">
                              <span className={`text-[10px] font-mono font-semibold ${colors[idx]}`}>{lbl}</span>
                              <input
                                type="number"
                                step={field === 'rotation' ? 5 : field === 'position' && displayUnit === 'mm' ? 10 : 0.1}
                                value={raw}
                                onChange={(e) => handleVecChange(field, idx, e.target.value)}
                                className="h-7 px-1.5 text-[11px] font-mono studio-tabular rounded-md studio-input"
                              />
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                {/* Parametric dimensions when not baked */}
                {!selectedObj.customGeometry && selectedObj.type !== 'empty' && (
                  <div className="pt-3 border-t border-[#1f3138]/10 space-y-2">
                    <div className="text-[11px] font-semibold text-[#52676f]">Dimensions (m)</div>
                    <div className="grid grid-cols-2 gap-2">
                      {(['width', 'height', 'depth', 'radius', 'radiusTop', 'radiusBottom', 'tube', 'bevel'] as const)
                        .filter((k) => selectedObj.params[k] !== undefined || (selectedObj.type === 'box' && ['width', 'height', 'depth'].includes(k)) || (selectedObj.type === 'bevelBox' && ['width', 'height', 'depth', 'bevel'].includes(k)) || (selectedObj.type === 'sphere' && k === 'radius'))
                        .map((k) => (
                          <label key={k} className="block text-[10.5px] text-[#52676f]">
                            <span className="capitalize">{k}</span>
                            <input
                              type="number"
                              step={0.05}
                              min={0.01}
                              value={selectedObj.params[k] ?? (k === 'bevel' ? 0.06 : k === 'radius' ? 0.5 : 1)}
                              onChange={(e) => {
                                const v = Number(e.target.value);
                                if (Number.isFinite(v) && v >= 0) updatePrimitiveParam(selectedObj.id, k, v);
                              }}
                              className="mt-0.5 w-full h-7 px-1.5 text-[11px] font-mono studio-tabular rounded-md studio-input"
                            />
                          </label>
                        ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {/* 3D Cursor readout */}
            <div className="pt-3 border-t border-[#1f3138]/10 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[#52676f]">3D Cursor ({unitLabel})</span>
                <button
                  type="button"
                  onClick={() => setCursor3D([0, 0, 0])}
                  className="text-[10.5px] text-[#327db3] hover:underline"
                >
                  Origin
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['X', 'Y', 'Z'] as const).map((lbl, idx) => (
                  <input
                    key={lbl}
                    type="number"
                    step={0.1}
                    aria-label={`3D cursor ${lbl}`}
                    value={toDisplayUnit(project.cursor3D[idx], displayUnit)}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (!Number.isFinite(v)) return;
                      const next: [number, number, number] = [...project.cursor3D] as [number, number, number];
                      next[idx] = fromDisplayUnit(v, displayUnit);
                      setCursor3D(next);
                    }}
                    className="h-7 px-1.5 text-[11px] font-mono studio-tabular rounded-md studio-input"
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        {/* MODIFIERS */}
        {tab === 'modifiers' && (
          <div className="space-y-3">
            {!selectedObj || selectedObj.type === 'empty' ? (
              <p className="text-xs text-[#71868d]">Select a mesh to stack non-destructive modifiers.</p>
            ) : (
              <>
                <div className="text-[11px] font-semibold text-[#52676f]">Add Modifier</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['mirror', 'subsurf', 'array', 'bevel'] as Array<SceneModifier['type']>).map((mType) => (
                    <button
                      key={mType}
                      type="button"
                      onClick={() => addModifier(selectedObj.id, mType)}
                      className="py-1.5 px-2 rounded-lg text-[11px] font-medium bg-white border border-[#1f3138]/12 hover:bg-[#dfeff9] hover:text-[#1f567d] capitalize studio-btn"
                    >
                      + {mType === 'subsurf' ? 'Subdiv Surface' : mType}
                    </button>
                  ))}
                </div>

                <div className="space-y-2.5 pt-2">
                  {selectedObj.modifiers.length === 0 ? (
                    <p className="text-[11px] text-[#71868d] py-4 text-center">No active modifiers on {selectedObj.name}.</p>
                  ) : (
                    selectedObj.modifiers.map((mod) => (
                      <div key={mod.id} className="rounded-lg bg-white border border-[#1f3138]/12 p-2.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-1.5 text-xs font-semibold text-[#1f3138] capitalize">
                            <input
                              type="checkbox"
                              checked={mod.enabled}
                              onChange={(e) => updateModifier(selectedObj.id, mod.id, { enabled: e.target.checked })}
                            />
                            {mod.type === 'subsurf' ? 'Subdiv Surface' : mod.type}
                          </label>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => applyModifier(selectedObj.id, mod.id)}
                              title="Bake modifier into editable mesh"
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-medium rounded bg-[#e0f1eb] text-[#286651] hover:bg-[#cfe8df]"
                            >
                              <Check className="w-3 h-3" /> Apply
                            </button>
                            <button
                              type="button"
                              onClick={() => removeModifier(selectedObj.id, mod.id)}
                              aria-label="Remove modifier"
                              className="p-1 text-[#71868d] hover:text-[#d96b59]"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        {mod.type === 'mirror' && (
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-3 text-[11px]">
                              {(['axisX', 'axisY', 'axisZ'] as const).map((ax) => (
                                <label key={ax} className="flex items-center gap-1">
                                  <input
                                    type="checkbox"
                                    checked={mod[ax]}
                                    onChange={(e) => updateModifier(selectedObj.id, mod.id, { [ax]: e.target.checked })}
                                  />
                                  {ax.slice(-1)}
                                </label>
                              ))}
                            </div>
                            <label className="block text-[10.5px] text-[#52676f]">
                              Offset ({mod.offset.toFixed(2)}m)
                              <input
                                type="range"
                                min={0}
                                max={1.5}
                                step={0.05}
                                value={mod.offset}
                                onChange={(e) => updateModifier(selectedObj.id, mod.id, { offset: Number(e.target.value) })}
                                className="w-full"
                              />
                            </label>
                          </div>
                        )}

                        {mod.type === 'subsurf' && (
                          <div className="flex items-center gap-2">
                            {([1, 2] as const).map((lvl) => (
                              <button
                                key={lvl}
                                type="button"
                                onClick={() => updateModifier(selectedObj.id, mod.id, { levels: lvl })}
                                className={`flex-1 py-1 rounded text-[11px] font-medium border ${
                                  mod.levels === lvl
                                    ? 'bg-[#327db3] text-white border-[#327db3]'
                                    : 'bg-[#f6f4ef] text-[#52676f] border-transparent'
                                }`}
                              >
                                Level {lvl}
                              </button>
                            ))}
                          </div>
                        )}

                        {mod.type === 'array' && (
                          <div className="space-y-2">
                            <label className="flex items-center justify-between text-[11px] text-[#52676f]">
                              <span>Count</span>
                              <input
                                type="number"
                                min={1}
                                max={14}
                                value={mod.count}
                                onChange={(e) => updateModifier(selectedObj.id, mod.id, { count: Math.max(1, Math.min(14, Number(e.target.value) || 2)) })}
                                className="w-16 h-6 px-1.5 text-[11px] font-mono rounded studio-input text-right"
                              />
                            </label>
                            <label className="flex items-center gap-1.5 text-[11px] text-[#52676f]">
                              <input
                                type="checkbox"
                                checked={mod.radial}
                                onChange={(e) => updateModifier(selectedObj.id, mod.id, { radial: e.target.checked })}
                              />
                              Radial Circle Pattern
                            </label>
                            {mod.radial ? (
                              <label className="block text-[10.5px] text-[#52676f]">
                                Radius ({mod.radius.toFixed(2)}m)
                                <input
                                  type="range"
                                  min={0.2}
                                  max={3}
                                  step={0.1}
                                  value={mod.radius}
                                  onChange={(e) => updateModifier(selectedObj.id, mod.id, { radius: Number(e.target.value) })}
                                  className="w-full"
                                />
                              </label>
                            ) : (
                              <div className="grid grid-cols-3 gap-1">
                                {(['X', 'Y', 'Z'] as const).map((lbl, idx) => (
                                  <label key={lbl} className="text-[10px] text-[#52676f]">
                                    {lbl}
                                    <input
                                      type="number"
                                      step={0.1}
                                      value={mod.offset[idx]}
                                      onChange={(e) => {
                                        const next: [number, number, number] = [...mod.offset] as [number, number, number];
                                        next[idx] = Number(e.target.value) || 0;
                                        updateModifier(selectedObj.id, mod.id, { offset: next });
                                      }}
                                      className="w-full h-6 px-1 font-mono text-[10.5px] rounded studio-input"
                                    />
                                  </label>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {mod.type === 'bevel' && (
                          <label className="block text-[10.5px] text-[#52676f]">
                            Chamfer Amount ({mod.amount.toFixed(2)})
                            <input
                              type="range"
                              min={0.01}
                              max={0.2}
                              step={0.01}
                              value={mod.amount}
                              onChange={(e) => updateModifier(selectedObj.id, mod.id, { amount: Number(e.target.value) })}
                              className="w-full"
                            />
                          </label>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* MATERIALS */}
        {tab === 'materials' && (
          <div className="space-y-3">
            {!selectedObj || selectedObj.type === 'empty' ? (
              <p className="text-xs text-[#71868d]">Select a mesh to edit its PBR surface finish.</p>
            ) : (
              <>
                <div className="text-[11px] font-semibold text-[#52676f]">Material Presets</div>
                <div className="grid grid-cols-5 gap-1.5">
                  {MATERIAL_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      title={preset.label}
                      onClick={() => applyMaterialToSelected(preset.config, `Material: ${preset.label}`)}
                      className="h-7 rounded-md border border-[#1f3138]/16 hover:scale-105 transition-transform"
                      style={{ backgroundColor: preset.config.color }}
                    />
                  ))}
                </div>

                <div className="space-y-2.5 pt-2 border-t border-[#1f3138]/10">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[#52676f]">Base Color</span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-mono text-[#71868d]">{selectedObj.material.color}</span>
                      <input
                        type="color"
                        value={selectedObj.material.color}
                        onChange={(e) => updateMaterial(selectedObj.id, { color: e.target.value })}
                        className="w-7 h-6 rounded border border-[#1f3138]/15 cursor-pointer"
                      />
                    </div>
                  </div>

                  {([
                    ['metalness', 'Metalness'],
                    ['roughness', 'Roughness'],
                    ['clearcoat', 'Clearcoat'],
                    ['opacity', 'Opacity'],
                  ] as const).map(([key, label]) => (
                    <label key={key} className="block">
                      <div className="flex justify-between text-[11px] text-[#52676f]">
                        <span>{label}</span>
                        <span className="font-mono studio-tabular">{selectedObj.material[key].toFixed(2)}</span>
                      </div>
                      <input
                        type="range"
                        min={key === 'opacity' ? 0.1 : 0}
                        max={1}
                        step={0.02}
                        value={selectedObj.material[key]}
                        onChange={(e) => updateMaterial(selectedObj.id, { [key]: Number(e.target.value) })}
                        className="w-full"
                      />
                    </label>
                  ))}

                  <div className="pt-2 border-t border-[#1f3138]/10 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-[#52676f]">Emissive Glow</span>
                      <input
                        type="color"
                        value={selectedObj.material.emissive}
                        onChange={(e) => updateMaterial(selectedObj.id, { emissive: e.target.value })}
                        className="w-7 h-6 rounded border border-[#1f3138]/15 cursor-pointer"
                      />
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={2.5}
                      step={0.05}
                      value={selectedObj.material.emissiveIntensity}
                      onChange={(e) => updateMaterial(selectedObj.id, { emissiveIntensity: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>

                  <div className="pt-2 border-t border-[#1f3138]/10 space-y-2">
                    <label className="block text-[11px] font-medium text-[#52676f]">
                      Procedural Normal / Bump
                      <select
                        value={selectedObj.material.bumpType}
                        onChange={(e) =>
                          updateMaterial(
                            selectedObj.id,
                            { bumpType: e.target.value as MaterialConfig['bumpType'] },
                            'Updated bump texture',
                          )
                        }
                        className="mt-1 w-full h-7 px-2 text-xs rounded-md studio-input"
                      >
                        <option value="none">None (Smooth)</option>
                        <option value="grain">Wood Grain</option>
                        <option value="brushed">Brushed Metal</option>
                        <option value="ceramic">Ceramic Glaze</option>
                        <option value="concrete">Concrete / Stone</option>
                        <option value="panel">Panel Seams</option>
                        <option value="fabric">Woven Fabric</option>
                      </select>
                    </label>
                    {selectedObj.material.bumpType !== 'none' && (
                      <input
                        type="range"
                        min={0}
                        max={0.1}
                        step={0.004}
                        value={selectedObj.material.bumpScale}
                        onChange={(e) => updateMaterial(selectedObj.id, { bumpScale: Number(e.target.value) })}
                        className="w-full"
                      />
                    )}
                    <label className="flex items-center gap-2 text-[11px] text-[#52676f]">
                      <input
                        type="checkbox"
                        checked={selectedObj.material.wireframe}
                        onChange={(e) => updateMaterial(selectedObj.id, { wireframe: e.target.checked })}
                      />
                      Mesh Wireframe Material
                    </label>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* LIGHTING */}
        {tab === 'lighting' && (
          <div className="space-y-3.5">
            <div>
              <div className="text-[11px] font-semibold text-[#52676f] mb-1.5">Environment Presets</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(ENVIRONMENT_PRESETS) as EnvironmentPreset[]).map((key) => {
                  const preset = ENVIRONMENT_PRESETS[key];
                  const active = project.lighting.environmentPreset === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setEnvironmentPreset(key)}
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-medium border text-left transition-colors ${
                        active
                          ? 'bg-[#dfeff9] text-[#1f567d] border-[#327db3]/35'
                          : 'bg-white text-[#1f3138] border-[#1f3138]/12 hover:bg-[#f1eee7]'
                      }`}
                    >
                      <span
                        className="inline-block w-2.5 h-2.5 rounded-sm mr-1.5 align-middle border border-[#1f3138]/15"
                        style={{ backgroundColor: preset.background }}
                      />
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 border-t border-[#1f3138]/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[#52676f]">
                  <input
                    type="checkbox"
                    checked={project.lighting.keyEnabled}
                    onChange={(e) => updateLighting({ keyEnabled: e.target.checked })}
                  />
                  Directional Key Light
                </label>
                <input
                  type="color"
                  value={project.lighting.keyColor}
                  onChange={(e) => updateLighting({ keyColor: e.target.value })}
                  className="w-6 h-5 rounded border border-[#1f3138]/15 cursor-pointer"
                />
              </div>
              <input
                type="range"
                min={0}
                max={4}
                step={0.1}
                value={project.lighting.keyIntensity}
                onChange={(e) => updateLighting({ keyIntensity: Number(e.target.value) })}
                className="w-full"
              />

              <label className="block">
                <div className="flex justify-between text-[11px] text-[#52676f]">
                  <span>Hemisphere Fill</span>
                  <span className="font-mono studio-tabular">{project.lighting.fillIntensity.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2.5}
                  step={0.05}
                  value={project.lighting.fillIntensity}
                  onChange={(e) => updateLighting({ fillIntensity: Number(e.target.value) })}
                  className="w-full"
                />
              </label>

              <label className="flex items-center gap-2 text-[11px] font-medium text-[#52676f]">
                <input
                  type="checkbox"
                  checked={project.lighting.rimEnabled}
                  onChange={(e) => updateLighting({ rimEnabled: e.target.checked })}
                />
                Rim Backlight
              </label>

              <label className="flex items-center gap-2 text-[11px] font-medium text-[#52676f]">
                <input
                  type="checkbox"
                  checked={project.lighting.areaEnabled}
                  onChange={(e) => updateLighting({ areaEnabled: e.target.checked })}
                />
                Studio Softbox Area Light
              </label>

              <label className="flex items-center gap-2 text-[11px] font-medium text-[#52676f]">
                <input
                  type="checkbox"
                  checked={project.lighting.spotEnabled}
                  onChange={(e) => updateLighting({ spotEnabled: e.target.checked })}
                />
                Accent Spot Light
              </label>
              {project.lighting.spotEnabled && (
                <input
                  type="range"
                  min={0.2}
                  max={4}
                  step={0.1}
                  value={project.lighting.spotIntensity}
                  onChange={(e) => updateLighting({ spotIntensity: Number(e.target.value) })}
                  className="w-full"
                />
              )}
            </div>

            <div className="pt-2 border-t border-[#1f3138]/10 space-y-2">
              <label className="flex items-center gap-2 text-[11px] text-[#52676f]">
                <input
                  type="checkbox"
                  checked={project.lighting.shadowsEnabled}
                  onChange={(e) => updateLighting({ shadowsEnabled: e.target.checked })}
                />
                Cast Soft Shadows
              </label>
              <label className="flex items-center gap-2 text-[11px] text-[#52676f]">
                <input
                  type="checkbox"
                  checked={project.lighting.showGrid}
                  onChange={(e) => updateLighting({ showGrid: e.target.checked })}
                />
                Show Ground Grid
              </label>
              <label className="flex items-center gap-2 text-[11px] text-[#52676f]">
                <input
                  type="checkbox"
                  checked={project.lighting.showFloor}
                  onChange={(e) => updateLighting({ showFloor: e.target.checked })}
                />
                Show Studio Floor & Contact Shadow
              </label>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
