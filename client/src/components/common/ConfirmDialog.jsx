import { useEffect, useRef } from 'react';
import Icon from './Icon.jsx';
import { useNotificationStore } from '../../state/notificationStore.js';

/**
 * ConfirmDialog Component.
 * Accessible, dark-themed confirmation modal replacing native window.confirm().
 */
export default function ConfirmDialog() {
  const { confirmDialog, resolveConfirm } = useNotificationStore();
  const dialogRef = useRef(null);
  const cancelBtnRef = useRef(null);
  const confirmBtnRef = useRef(null);
  const previousFocusRef = useRef(null);

  useEffect(() => {
    if (!confirmDialog) return;

    previousFocusRef.current = document.activeElement;
    const focusTarget = confirmDialog.tone === 'danger' ? cancelBtnRef.current : confirmBtnRef.current;
    const timer = setTimeout(() => {
      focusTarget?.focus();
    }, 0);

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        resolveConfirm(false);
        return;
      }

      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll(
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
        } else if (!dialogRef.current.contains(document.activeElement)) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus();
      }
    };
  }, [confirmDialog, resolveConfirm]);

  if (!confirmDialog) return null;

  const isDanger = confirmDialog.tone === 'danger';

  return (
    <div
      className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-[70] flex items-center justify-center p-4"
      onClick={() => resolveConfirm(false)}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-message"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl p-5 flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-150"
      >
        <div className="flex items-start gap-3">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
              isDanger
                ? 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                : 'bg-sky-500/10 border-sky-500/30 text-sky-400'
            }`}
          >
            <Icon name={isDanger ? 'alert-triangle' : 'info'} className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 id="confirm-dialog-title" className="text-sm font-bold text-slate-100">
              {confirmDialog.title}
            </h2>
            <p id="confirm-dialog-message" className="mt-1 text-xs text-slate-300 leading-relaxed">
              {confirmDialog.message}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            ref={cancelBtnRef}
            type="button"
            onClick={() => resolveConfirm(false)}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition cursor-pointer"
          >
            {confirmDialog.cancelLabel || 'Cancel'}
          </button>
          <button
            ref={confirmBtnRef}
            type="button"
            onClick={() => resolveConfirm(true)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer shadow-lg ${
              isDanger
                ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/20'
                : 'bg-sky-400 hover:bg-sky-300 text-slate-950 shadow-sky-500/20'
            }`}
          >
            {confirmDialog.confirmLabel || 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
}
