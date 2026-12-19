import React from 'react';
import { ChevronDown, ChevronUp, History, Redo2, Sparkles, Undo2 } from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';

export const TimelineScrubber: React.FC = () => {
  const project = useStudioStore((s) => s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0]);
  const timelineOpen = useStudioStore((s) => s.timelineOpen);
  const setTimelineOpen = useStudioStore((s) => s.setTimelineOpen);
  const undo = useStudioStore((s) => s.undo);
  const redo = useStudioStore((s) => s.redo);
  const jumpToHistory = useStudioStore((s) => s.jumpToHistory);
  const setAiDrawerOpen = useStudioStore((s) => s.setAiDrawerOpen);

  if (!project) return null;

  const canUndo = project.historyIndex > 0;
  const canRedo = project.historyIndex < project.history.length - 1;
  const currentSnap = project.history[project.historyIndex];

  return (
    <footer className="shrink-0 bg-[#faf8f3] border-t border-[#1f3138]/12 z-20">
      <div className="h-9 px-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={!canUndo}
            onClick={undo}
            title="Undo (Ctrl+Z)"
            className="p-1 rounded-md text-[#1f3138] hover:bg-[#f1eee7] disabled:opacity-35"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={redo}
            title="Redo (Ctrl+Shift+Z)"
            className="p-1 rounded-md text-[#1f3138] hover:bg-[#f1eee7] disabled:opacity-35"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <span className="h-3.5 w-px bg-[#1f3138]/14 mx-1" />
          <History className="w-3.5 h-3.5 text-[#52676f]" />
          <span className="text-[11px] font-medium text-[#52676f] truncate max-w-[200px]">
            {currentSnap?.label ?? 'Initial state'}
          </span>
        </div>

        {/* History Scrubber Bar */}
        <div className="flex-1 min-w-0 flex items-center gap-2 max-w-xl">
          <span className="text-[10.5px] font-mono text-[#71868d] studio-tabular shrink-0">
            {project.historyIndex + 1}/{project.history.length}
          </span>
          <input
            type="range"
            aria-label="History timeline scrubber"
            min={0}
            max={Math.max(0, project.history.length - 1)}
            value={project.historyIndex}
            disabled={project.history.length <= 1}
            onChange={(e) => jumpToHistory(Number(e.target.value))}
            className="flex-1 h-1.5"
          />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setAiDrawerOpen(true, 'detail')}
            className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium text-[#1f567d] hover:underline"
          >
            <Sparkles className="w-3 h-3" />
            Detail Pass
          </button>
          <button
            type="button"
            onClick={() => setTimelineOpen(!timelineOpen)}
            title={timelineOpen ? 'Collapse history strip' : 'Expand history strip'}
            className="p-1 rounded-md text-[#52676f] hover:bg-[#f1eee7]"
          >
            {timelineOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {timelineOpen && project.history.length > 0 && (
        <div className="px-3 pb-2 flex items-center gap-1.5 overflow-x-auto">
          {project.history.map((snap, idx) => {
            const isCurrent = idx === project.historyIndex;
            const isFuture = idx > project.historyIndex;
            return (
              <button
                key={snap.id}
                type="button"
                onClick={() => jumpToHistory(idx)}
                className={`px-2 py-0.5 rounded-md text-[10.5px] whitespace-nowrap shrink-0 border transition-colors ${
                  isCurrent
                    ? 'bg-[#327db3] text-white border-[#327db3]'
                    : isFuture
                    ? 'bg-[#f1eee7] text-[#71868d] border-transparent hover:border-[#1f3138]/15'
                    : 'bg-white text-[#1f3138] border-[#1f3138]/12 hover:bg-[#dfeff9]'
                }`}
              >
                {idx + 1}. {snap.label}
              </button>
            );
          })}
        </div>
      )}
    </footer>
  );
};
