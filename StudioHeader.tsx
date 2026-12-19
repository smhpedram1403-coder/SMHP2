import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  Download,
  FolderPlus,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import {
  exportProjectGltf,
  exportProjectJson,
  exportProjectObj,
  importLocalFile,
} from '../engine/exportImport';

export const StudioHeader: React.FC = () => {
  const projects = useStudioStore((s) => s.projects);
  const activeProjectId = useStudioStore((s) => s.activeProjectId);
  const setActiveProject = useStudioStore((s) => s.setActiveProject);
  const addBlankProject = useStudioStore((s) => s.addBlankProject);
  const closeProject = useStudioStore((s) => s.closeProject);
  const renameProject = useStudioStore((s) => s.renameProject);
  const resetEntireSession = useStudioStore((s) => s.resetEntireSession);
  const importProjectAsTab = useStudioStore((s) => s.importProjectAsTab);
  const importMeshesIntoActive = useStudioStore((s) => s.importMeshesIntoActive);
  const aiDrawerOpen = useStudioStore((s) => s.aiDrawerOpen);
  const setAiDrawerOpen = useStudioStore((s) => s.setAiDrawerOpen);
  const showToast = useStudioStore((s) => s.showToast);

  const [exportOpen, setExportOpen] = useState(false);
  const [editingTabId, setEditingTabId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? projects[0];

  const handleImportChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const result = await importLocalFile(file);
      if (result.kind === 'project' && result.projectData) {
        importProjectAsTab(result.projectData, result.name);
      } else if (result.kind === 'meshes' && result.meshes) {
        importMeshesIntoActive(result.meshes, file.name);
      }
    } catch (err: any) {
      showToast(err?.message || 'Failed to import local file.', 'error');
    }
  };

  const handleExport = async (format: 'glb' | 'gltf' | 'obj' | 'json') => {
    setExportOpen(false);
    if (!activeProject) return;
    try {
      if (format === 'json') {
        exportProjectJson(activeProject);
      } else if (format === 'obj') {
        exportProjectObj(activeProject);
      } else if (format === 'glb') {
        await exportProjectGltf(activeProject, true);
      } else {
        await exportProjectGltf(activeProject, false);
      }
      showToast(`Exported "${activeProject.name}.${format}" locally.`, 'success');
    } catch (err: any) {
      showToast(err?.message || `Failed to export .${format}.`, 'error');
    }
  };

  return (
    <header className="h-12 shrink-0 bg-[#faf8f3] border-b border-[#1f3138]/12 px-3 flex items-center justify-between gap-3 z-20">
      {/* Brand + Session Privacy Notice */}
      <div className="flex items-center gap-3 shrink-0">
        <div className="flex items-center gap-2 whitespace-nowrap">
          <div className="w-6 h-6 rounded-lg bg-[#327db3] text-white flex items-center justify-center text-xs font-bold" style={{ fontFamily: 'var(--font-display)' }}>
            S
          </div>
          <span className="text-sm font-bold tracking-tight text-[#1f3138]" style={{ fontFamily: 'var(--font-display)' }}>
            Solstice Studio
          </span>
        </div>

        <span
          title="No cloud save, database, cookies, or localStorage. Refreshing the page clears all work."
          className="hidden lg:inline-flex items-center gap-1.5 text-[11px] font-medium text-[#8a5718] bg-[#fbf0dd] border border-[#c98833]/30 px-2 py-0.5 rounded-md whitespace-nowrap shrink-0"
        >
          <ShieldAlert className="w-3.5 h-3.5 text-[#c98833]" />
          Session-Only (Not Saved to Site)
        </span>
      </div>

      {/* Multi-Project Workspace Tabs */}
      <div className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto py-1">
        {projects.map((proj) => {
          const isActive = proj.id === activeProjectId;
          return (
            <div
              key={proj.id}
              onClick={() => setActiveProject(proj.id)}
              onDoubleClick={() => setEditingTabId(proj.id)}
              className={`group flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors border ${
                isActive
                  ? 'bg-white text-[#1f3138] border-[#1f3138]/16 shadow-xs'
                  : 'bg-transparent text-[#52676f] border-transparent hover:bg-[#f1eee7] hover:text-[#1f3138]'
              }`}
            >
              <span
                className="w-2 h-2 rounded-sm shrink-0"
                style={{ backgroundColor: proj.accentColor }}
                aria-hidden="true"
              />
              {editingTabId === proj.id ? (
                <input
                  autoFocus
                  defaultValue={proj.name}
                  className="w-28 bg-transparent border-b border-[#327db3] text-xs outline-none"
                  onBlur={(e) => {
                    renameProject(proj.id, e.target.value);
                    setEditingTabId(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      renameProject(proj.id, e.currentTarget.value);
                      setEditingTabId(null);
                    }
                    if (e.key === 'Escape') setEditingTabId(null);
                  }}
                />
              ) : (
                <span className="max-w-[130px] truncate">{proj.name}</span>
              )}
              {projects.length > 1 && (
                <button
                  type="button"
                  aria-label={`Close ${proj.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    closeProject(proj.id);
                  }}
                  className="opacity-45 hover:opacity-100 hover:text-[#d96b59] p-0.5 rounded transition-opacity"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => addBlankProject()}
          title="New blank workspace tab"
          className="inline-flex items-center justify-center w-7 h-7 rounded-lg text-[#52676f] hover:text-[#1f3138] hover:bg-[#f1eee7] shrink-0 studio-btn"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>

      {/* Explicit File Actions + AI Drawer + Reset */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => setAiDrawerOpen(!aiDrawerOpen, 'batch')}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border studio-btn ${
            aiDrawerOpen
              ? 'bg-[#327db3] text-white border-[#327db3]'
              : 'bg-[#dfeff9] text-[#1f567d] border-[#327db3]/25 hover:bg-[#cde5f5]'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          Generator & Detailer
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,.glb,.gltf,.obj"
          className="hidden"
          onChange={handleImportChange}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          title="Import local .json, .glb, .gltf, or .obj file into session memory"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#1f3138] bg-white border border-[#1f3138]/14 hover:bg-[#f1eee7] whitespace-nowrap shrink-0 studio-btn"
        >
          <Upload className="w-3.5 h-3.5 text-[#52676f]" />
          <span className="hidden sm:inline">Import</span>
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setExportOpen((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#1f3138] bg-white border border-[#1f3138]/14 hover:bg-[#f1eee7] whitespace-nowrap shrink-0 studio-btn"
          >
            <Download className="w-3.5 h-3.5 text-[#52676f]" />
            <span className="hidden sm:inline">Export</span>
            <ChevronDown className="w-3 h-3 text-[#71868d]" />
          </button>

          {exportOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setExportOpen(false)} />
              <div className="absolute right-0 mt-1.5 w-48 rounded-xl bg-[#faf8f3] border border-[#1f3138]/14 shadow-lg py-1.5 z-40">
                <div className="px-3 py-1 text-[11px] font-medium text-[#71868d]">
                  Download to device
                </div>
                {([
                  ['glb', 'Binary GLTF (.glb)'],
                  ['gltf', 'GLTF Scene (.gltf)'],
                  ['obj', 'Wavefront (.obj)'],
                  ['json', 'Editable Project (.json)'],
                ] as const).map(([fmt, label]) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => handleExport(fmt)}
                    className="w-full text-left px-3 py-1.5 text-xs text-[#1f3138] hover:bg-[#dfeff9] hover:text-[#1f567d] flex items-center justify-between"
                  >
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setConfirmReset(true)}
          title="Clear Session & Reset all in-memory projects"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#b54d3c] bg-[#fbe8e4] border border-[#d96b59]/25 hover:bg-[#f7dbd5] whitespace-nowrap shrink-0 studio-btn"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Reset Session</span>
        </button>
      </div>

      {/* Explicit Wipe Confirmation Modal */}
      {confirmReset && (
        <div className="fixed inset-0 z-50 bg-[#1f3138]/30 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-xl bg-[#faf8f3] border border-[#1f3138]/14 shadow-xl p-5">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#fbe8e4] text-[#d96b59] flex items-center justify-center shrink-0">
                <FolderPlus className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#1f3138]" style={{ fontFamily: 'var(--font-display)' }}>
                  Clear Session & Wipe Memory?
                </h3>
                <p className="text-xs text-[#52676f] mt-1 leading-relaxed">
                  All open workspaces, edits, and generated geometry exist strictly in memory. Resetting will immediately clear them and restore the starter tabs.
                </p>
              </div>
            </div>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-[#52676f] hover:bg-[#f1eee7]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmReset(false);
                  resetEntireSession();
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#d96b59] text-white hover:bg-[#c35947]"
              >
                Wipe & Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
