import { useEffect, useRef } from 'react';
import Icon from './Icon.jsx';
import { useNotificationStore } from '../../state/notificationStore.js';

const SHORTCUT_GROUPS = [
  {
    title: 'Tools',
    items: [
      { keys: ['V'], label: 'Select' },
      { keys: ['H'], label: 'Pan' },
      { keys: ['P'], label: 'Pen' },
      { keys: ['E'], label: 'Eraser' },
      { keys: ['R'], label: 'Measure distance' },
    ],
  },
  {
    title: 'Selection & editing',
    items: [
      { keys: ['Ctrl', 'Z'], label: 'Undo' },
      { keys: ['Ctrl', 'Shift', 'Z'], label: 'Redo' },
      { keys: ['Ctrl', 'C'], label: 'Copy selected' },
      { keys: ['Ctrl', 'X'], label: 'Cut selected' },
      { keys: ['Ctrl', 'V'], label: 'Paste' },
      { keys: ['Ctrl', 'D'], label: 'Duplicate selected' },
      { keys: ['Ctrl', 'A'], label: 'Select all unlocked' },
      { keys: ['Del'], label: 'Delete selected' },
      { keys: ['Arrows'], label: 'Nudge 1px (Shift: 10px)' },
      { keys: ['Shift', 'Click'], label: 'Add or remove selection' },
      { keys: ['Esc'], label: 'Clear ruler, deselect, or exit tool' },
    ],
  },
  {
    title: 'View',
    items: [
      { keys: ['Space', 'Drag'], label: 'Pan temporarily' },
      { keys: ['Scroll / Pinch'], label: 'Zoom in or out' },
      { keys: ['+ / -'], label: 'Zoom in or out' },
      { keys: ['0'], label: 'Reset view' },
      { keys: ['\\'], label: 'Focus mode (hide panels)' },
      { keys: ['?'], label: 'Keyboard shortcuts' },
    ],
  },
];

/**
 * ShortcutsModal Component.
 * Displays an accessible keyboard and gesture reference dialog.
 */
export default function ShortcutsModal({ onClose }) {
  const { confirmDialog } = useNotificationStore();
  const modalRef = useRef(null);
  const closeBtnRef = useRef(null);
  const previousFocusRef = useRef(null);

  useEffect(() => {
    previousFocusRef.current = document.activeElement;
    const timer = setTimeout(() => closeBtnRef.current?.focus(), 0);
    return () => {
      clearTimeout(timer);
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus();
      }
    };
  }, []);

  useEffect(() => {
    if (confirmDialog) return undefined;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
        return;
      }
      if (e.key === 'Tab' && modalRef.current) {
        const focusables = modalRef.current.querySelectorAll(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        } else if (!modalRef.current.contains(document.activeElement)) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose, confirmDialog]);

  return (
    <div
      className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-[65] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[85vh] bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl p-5 flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-150"
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-3 shrink-0">
          <div className="flex items-center gap-2">
            <Icon name="keyboard" className="w-5 h-5 text-sky-400" />
            <h2 id="shortcuts-modal-title" className="text-sm font-bold text-slate-100">
              Keyboard shortcuts
            </h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition cursor-pointer"
          >
            <Icon name="x" className="w-4 h-4" />
          </button>
        </div>

        <div
          tabIndex={0}
          aria-label="Keyboard shortcuts list"
          className="flex-1 min-h-0 overflow-y-auto custom-scrollbar pr-1 space-y-5 rounded-xl focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          {SHORTCUT_GROUPS.map((group) => (
            <section key={group.title} className="space-y-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {group.title}
              </h3>
              <div className="divide-y divide-slate-800/60 rounded-xl border border-slate-800/80 bg-slate-950/50">
                {group.items.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                  >
                    <span className="text-slate-200">{item.label}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k, idx) => (
                        <span key={idx} className="inline-flex items-center gap-1">
                          {idx > 0 && <span className="text-slate-400 text-[10px]">+</span>}
                          <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-mono text-slate-200">
                            {k}
                          </kbd>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
