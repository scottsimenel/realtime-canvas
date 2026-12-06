import { useUiStore } from '../../state/uiStore.js';
import { useSelectionStore } from '../../state/selectionStore.js';
import { useCanvasStore } from '../../state/canvasStore.js';
import Icon from '../common/Icon.jsx';

/**
 * CanvasDock Component.
 * Contains the bottom toolbar dock, including tool selectors (select, pan, pen, eraser, measure),
 * actions (delete item, clear drawings), and panel toggles.
 */
export default function CanvasDock({ handleDeleteSelected, handleClearDrawings }) {
  const {
    showLeftSidebar, setShowLeftSidebar,
    showRightSidebar, setShowRightSidebar,
    showDiceRoller, setShowDiceRoller,
    leftPanelCollapsed, setLeftPanelCollapsed,
    rightPanelCollapsed, setRightPanelCollapsed,
    isZenMode, handleToggleZenMode,
    activeTool, setActiveTool,
    penColor, setPenColor,
    penSize, setPenSize,
    eraserSize, setEraserSize
  } = useUiStore();

  const { selectedElementIds } = useSelectionStore();
  const { elements, locks } = useCanvasStore();

  const unlockableDrawingsCount = elements.filter(
    (el) => el.type === 'path' && !el.properties?.locked && !locks[el.id]
  ).length;

  return (
    <div className="fixed bottom-4 sm:bottom-6 left-1/2 -translate-x-1/2 z-40 flex flex-col items-center gap-1.5 sm:gap-2 max-w-[calc(100vw-1rem)] select-none">
      {/* Slide-out sub-toolbar when Pen Tool is active */}
      {activeTool === 'pen' && (
        <div className="backdrop-blur-md bg-slate-900/90 border border-slate-800 rounded-2xl px-2.5 sm:px-4 py-1.5 sm:py-2 shadow-2xl flex items-center gap-2 sm:gap-4 max-w-full overflow-x-auto custom-scrollbar sm:no-scrollbar transition-all duration-300 animate-in fade-in slide-in-from-top-2">
          {/* Pen Color presets */}
          <div className="flex items-center gap-1.5">
            {['#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6', '#ffffff'].map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => setPenColor(color)}
                aria-label={`Pen color ${color}`}
                aria-pressed={penColor === color}
                style={{ backgroundColor: color }}
                className={`w-6 h-6 rounded-full transition-all border border-black/20 cursor-pointer ${
                  penColor === color
                    ? 'ring-2 ring-sky-400 ring-offset-2 ring-offset-slate-900 scale-110'
                    : 'hover:scale-105'
                }`}
              />
            ))}
            {/* Custom color picker */}
            <div
              className="relative w-6 h-6 rounded-full overflow-hidden border border-slate-600 cursor-pointer flex items-center justify-center focus-within:ring-2 focus-within:ring-sky-400 focus-within:ring-offset-1 focus-within:ring-offset-slate-950"
              title="Custom pen color"
            >
              <input
                type="color"
                aria-label="Custom pen color"
                value={penColor}
                onChange={(e) => setPenColor(e.target.value)}
                className="absolute inset-0 w-full h-full p-0 border-0 cursor-pointer opacity-0"
              />
              <Icon name="plus" className="w-3 h-3 text-slate-300 pointer-events-none" />
            </div>
          </div>

          <div className="w-px h-4 bg-slate-800" />

          {/* Pen size selector */}
          <div className="flex items-center gap-2">
            <label htmlFor="dock-pen-size" className="text-[10px] font-mono text-slate-300 select-none">
              Size
            </label>
            <input
              id="dock-pen-size"
              type="range"
              aria-label="Pen size"
              min="2"
              max="24"
              value={penSize}
              onChange={(e) => setPenSize(parseInt(e.target.value, 10))}
              className="w-20 h-6 bg-transparent cursor-pointer accent-sky-500"
            />
            <span className="text-[10px] font-mono text-slate-300 select-none w-6 text-right">
              {penSize}px
            </span>
          </div>
        </div>
      )}

      {/* Slide-out sub-toolbar when Eraser Tool is active */}
      {activeTool === 'eraser' && (
        <div className="backdrop-blur-md bg-slate-900/90 border border-slate-800 rounded-2xl px-2.5 sm:px-4 py-1.5 sm:py-2 shadow-2xl flex items-center gap-4 max-w-full overflow-x-auto custom-scrollbar sm:no-scrollbar transition-all duration-300 animate-in fade-in slide-in-from-top-2">
          <div className="flex items-center gap-2">
            <label htmlFor="dock-eraser-size" className="text-[10px] font-mono text-slate-300 select-none">
              Size
            </label>
            <input
              id="dock-eraser-size"
              type="range"
              aria-label="Eraser size"
              min="5"
              max="100"
              value={eraserSize}
              onChange={(e) => setEraserSize(parseInt(e.target.value, 10))}
              className="w-24 h-6 bg-transparent cursor-pointer accent-sky-500"
            />
            <span className="text-[10px] font-mono text-slate-300 select-none w-8 text-right">
              {eraserSize}px
            </span>
          </div>
        </div>
      )}

      {/* Main Dock bar */}
      <div className="backdrop-blur-lg bg-slate-950/85 border border-slate-800/80 rounded-2xl p-1 sm:p-1.5 shadow-2xl flex items-center gap-1 sm:gap-1.5 max-w-full overflow-x-auto custom-scrollbar sm:no-scrollbar">
        {/* 1. Tool Selectors */}
        <button
          type="button"
          onClick={() => setActiveTool('select')}
          aria-label="Select (V)"
          aria-pressed={activeTool === 'select'}
          className={`p-2 sm:p-2.5 rounded-xl transition-all cursor-pointer shrink-0 ${
            activeTool === 'select'
              ? 'bg-sky-400 text-slate-950 shadow-md shadow-sky-500/20'
              : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
          }`}
          title="Select (V)"
        >
          <Icon name="mouse-pointer" className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => setActiveTool('pan')}
          aria-label="Pan (H or hold Space)"
          aria-pressed={activeTool === 'pan'}
          className={`p-2 sm:p-2.5 rounded-xl transition-all cursor-pointer shrink-0 ${
            activeTool === 'pan'
              ? 'bg-sky-400 text-slate-950 shadow-md shadow-sky-500/20'
              : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
          }`}
          title="Pan (H or hold Space)"
        >
          <Icon name="hand" className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => setActiveTool('pen')}
          aria-label="Pen (P)"
          aria-pressed={activeTool === 'pen'}
          className={`p-2 sm:p-2.5 rounded-xl transition-all cursor-pointer shrink-0 ${
            activeTool === 'pen'
              ? 'bg-sky-400 text-slate-950 shadow-md shadow-sky-500/20'
              : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
          }`}
          title="Pen (P)"
        >
          <Icon name="pencil" className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => setActiveTool('eraser')}
          aria-label="Eraser (E)"
          aria-pressed={activeTool === 'eraser'}
          className={`p-2 sm:p-2.5 rounded-xl transition-all cursor-pointer shrink-0 ${
            activeTool === 'eraser'
              ? 'bg-sky-400 text-slate-950 shadow-md shadow-sky-500/20'
              : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
          }`}
          title="Eraser (E)"
        >
          <Icon name="eraser" className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => setActiveTool('measure')}
          aria-label="Measure distance (R)"
          aria-pressed={activeTool === 'measure'}
          className={`p-2 sm:p-2.5 rounded-xl transition-all cursor-pointer shrink-0 ${
            activeTool === 'measure'
              ? 'bg-sky-400 text-slate-950 shadow-md shadow-sky-500/20'
              : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
          }`}
          title="Measure distance (R)"
        >
          <Icon name="ruler" className="w-5 h-5" />
        </button>

        <div className="w-px h-6 bg-slate-800 self-center mx-1 shrink-0" />

        {/* 2. Actions */}
        <button
          type="button"
          onClick={handleDeleteSelected}
          disabled={selectedElementIds.length === 0}
          aria-label="Delete selected (Del)"
          className={`p-2 sm:p-2.5 rounded-xl transition-all shrink-0 ${
            selectedElementIds.length === 0
              ? 'text-slate-500 cursor-not-allowed opacity-40'
              : 'text-slate-300 hover:bg-rose-500/10 hover:text-rose-400 active:scale-95 cursor-pointer'
          }`}
          title="Delete selected (Del)"
        >
          <Icon name="trash" className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={handleClearDrawings}
          disabled={unlockableDrawingsCount === 0}
          aria-label="Clear drawings on this board"
          className={`p-2 sm:p-2.5 rounded-xl transition-all shrink-0 ${
            unlockableDrawingsCount === 0
              ? 'text-slate-500 cursor-not-allowed opacity-40'
              : 'text-slate-300 hover:bg-rose-500/10 hover:text-rose-400 active:scale-95 cursor-pointer'
          }`}
          title={
            unlockableDrawingsCount === 0
              ? 'No drawings to clear'
              : `Clear ${unlockableDrawingsCount === 1 ? '1 drawing' : `${unlockableDrawingsCount} drawings`} on this board`
          }
        >
          <Icon name="clear-drawings" className="w-5 h-5" />
        </button>

        <div className="w-px h-6 bg-slate-800 self-center mx-1 shrink-0" />

        {/* 3. Panel Toggles */}
        <button
          type="button"
          data-library-toggle="true"
          onClick={() => {
            const isExpanded = showLeftSidebar && !leftPanelCollapsed;
            const next = !isExpanded;
            setShowLeftSidebar(next);
            setLeftPanelCollapsed(false);
            if (next && typeof window !== 'undefined' && window.innerWidth < 1024) {
              setShowRightSidebar(false);
              setShowDiceRoller(false);
            }
          }}
          aria-label="Library"
          aria-pressed={showLeftSidebar && !leftPanelCollapsed}
          className={`p-2 sm:p-2.5 rounded-xl transition-all cursor-pointer border shrink-0 ${
            showLeftSidebar && !leftPanelCollapsed
              ? 'bg-sky-400 border-sky-300 text-slate-950 shadow-md shadow-sky-500/20'
              : 'text-slate-300 border-transparent hover:bg-slate-800/80 hover:text-white'
          }`}
          title="Library"
        >
          <Icon name="shapes" className="w-5 h-5" />
        </button>

        <button
          type="button"
          data-dice-toggle="true"
          onClick={() => {
            const next = !showDiceRoller;
            setShowDiceRoller(next);
            if (next && typeof window !== 'undefined' && window.innerWidth < 1024) {
              setShowLeftSidebar(false);
              setShowRightSidebar(false);
            }
          }}
          aria-label="Dice roller"
          aria-pressed={showDiceRoller}
          className={`p-2 sm:p-2.5 rounded-xl transition-all cursor-pointer border shrink-0 ${
            showDiceRoller
              ? 'bg-indigo-650 border-indigo-500 text-white shadow-md shadow-indigo-650/20'
              : 'text-slate-300 border-transparent hover:bg-slate-800/80 hover:text-white'
          }`}
          title="Dice roller"
        >
          <Icon name="dices" className="w-5 h-5" />
        </button>

        <button
          type="button"
          data-inspector-toggle="true"
          onClick={() => {
            const isExpanded = showRightSidebar && !rightPanelCollapsed;
            const next = !isExpanded;
            setShowRightSidebar(next);
            setRightPanelCollapsed(false);
            if (next && typeof window !== 'undefined' && window.innerWidth < 1024) {
              setShowLeftSidebar(false);
              setShowDiceRoller(false);
            }
          }}
          aria-label="Inspector"
          aria-pressed={showRightSidebar && !rightPanelCollapsed}
          className={`p-2 sm:p-2.5 rounded-xl transition-all cursor-pointer border shrink-0 ${
            showRightSidebar && !rightPanelCollapsed
              ? 'bg-sky-400 border-sky-300 text-slate-950 shadow-md shadow-sky-500/20'
              : 'text-slate-300 border-transparent hover:bg-slate-800/80 hover:text-white'
          }`}
          title="Inspector"
        >
          <Icon name="sliders" className="w-5 h-5" />
        </button>

        <div className="w-px h-6 bg-slate-800 self-center mx-1 shrink-0" />

        <button
          type="button"
          onClick={handleToggleZenMode}
          aria-label="Focus mode (\)"
          aria-pressed={isZenMode}
          className={`p-2 sm:p-2.5 rounded-xl transition-all cursor-pointer shrink-0 ${
            isZenMode
              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
              : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
          }`}
          title="Focus mode (\)"
        >
          <Icon name={isZenMode ? 'minimize' : 'maximize'} className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
