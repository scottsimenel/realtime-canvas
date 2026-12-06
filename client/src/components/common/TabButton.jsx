import { getContrastingTextColor } from '../../lib/dom.js';

/**
 * TabButton Component.
 * Pure WAI-ARIA role="tab" element representing a single board inside role="tablist".
 * Auxiliary board actions (rename, delete, add) are hosted in the sibling toolbar in CanvasTabsBar.
 */
export default function TabButton({
  tab,
  isActive,
  tabUsers,
  onSwitch,
  onStartRename,
  buttonRef,
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      role="tab"
      aria-selected={isActive}
      tabIndex={isActive ? 0 : -1}
      onClick={() => onSwitch(tab.id)}
      onDoubleClick={() => onStartRename?.(tab)}
      onKeyDown={(e) => {
        if (e.key === 'F2') {
          e.preventDefault();
          onStartRename?.(tab);
        }
      }}
      title={isActive ? `${tab.name} (double-click or press F2 to rename)` : tab.name}
      className={`min-h-[30px] flex items-center gap-2 px-3 py-1 rounded-xl transition duration-200 border cursor-pointer select-none shrink-0 text-left ${
        isActive
          ? 'bg-sky-500/15 border-sky-500/40 text-sky-300 font-bold shadow-md'
          : 'bg-slate-950/30 border-slate-800/90 text-slate-300 hover:bg-slate-900/60 hover:text-slate-100'
      }`}
    >
      <span className="text-xs truncate max-w-[120px] font-semibold">{tab.name}</span>

      {tabUsers.length > 0 && (
        <span className="flex items-center -space-x-1.5" aria-hidden="true">
          {tabUsers.map((u) => (
            <span
              key={u.id}
              style={{ backgroundColor: u.color, color: getContrastingTextColor(u.color) }}
              className="w-4 h-4 rounded-full border border-slate-900 flex items-center justify-center text-[8px] font-black shadow-sm"
              title={u.name}
            >
              {u.name.substring(0, 1).toUpperCase()}
            </span>
          ))}
        </span>
      )}
    </button>
  );
}
