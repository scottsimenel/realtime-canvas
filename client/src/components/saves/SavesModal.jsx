import { useState, useEffect, useRef } from 'react';
import Icon from '../common/Icon.jsx';
import { useNotificationStore } from '../../state/notificationStore.js';

export default function SavesModal({
  saves,
  isLoading = false,
  error = '',
  isSaving = false,
  pendingSaveId = null,
  pendingSaveAction = null,
  onRetry,
  onClose,
  onCreateSave,
  onOverwriteSave,
  onLoadSave,
  onDeleteSave,
}) {
  const { confirmDialog } = useNotificationStore();
  const [saveName, setSaveName] = useState('');
  const modalRef = useRef(null);
  const inputRef = useRef(null);
  const previousFocusRef = useRef(null);

  useEffect(() => {
    previousFocusRef.current = document.activeElement;
    const focusTimer = setTimeout(() => {
      inputRef.current?.focus();
    }, 0);

    return () => {
      clearTimeout(focusTimer);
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

  const isAnyActionPending = isSaving || Boolean(pendingSaveId);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!saveName.trim() || isAnyActionPending) return;
    const succeeded = await onCreateSave(saveName.trim());
    if (succeeded !== false) {
      setSaveName('');
    }
  };

  const formatDate = (isoString) => {
    try {
      const d = new Date(isoString);
      return d.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return isoString;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 pointer-events-auto"
      onClick={onClose}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="saves-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[85vh] backdrop-blur-xl bg-slate-900/95 border border-slate-800 rounded-2xl p-6 shadow-2xl flex flex-col gap-4 text-slate-100 animate-in zoom-in-95 duration-200 select-none"
      >
        {/* Header Title */}
        <div className="flex items-center justify-between border-b border-slate-800/80 pb-3 shrink-0">
          <div className="flex items-center gap-2">
            <Icon name="save" className="w-5 h-5 text-indigo-400" />
            <h2 id="saves-modal-title" className="text-sm sm:text-base font-bold text-slate-100">
              Saves
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close saves"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-800/70 transition cursor-pointer"
            title="Close"
          >
            <Icon name="x" className="w-4 h-4" />
          </button>
        </div>

        {/* Create Save Form */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-2 shrink-0">
          <label htmlFor="new-save-name-input" className="text-[11px] font-bold text-slate-300 uppercase tracking-widest">
            New save
          </label>
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              id="new-save-name-input"
              type="text"
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
              placeholder="e.g., Castle map, Pre-battle"
              maxLength={40}
              disabled={isAnyActionPending}
              className="min-w-0 flex-1 bg-slate-950/70 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-100 placeholder-slate-400 focus-visible:ring-2 focus-visible:ring-sky-400 focus:border-indigo-500/80 transition disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!saveName.trim() || isAnyActionPending}
              className={`px-4 py-2 text-xs font-bold rounded-xl transition cursor-pointer shadow-md select-none active:scale-95 ${
                saveName.trim() && !isAnyActionPending
                  ? 'bg-gradient-to-r from-blue-700 to-indigo-700 hover:from-blue-600 hover:to-indigo-600 text-white shadow-indigo-500/10'
                  : 'bg-slate-900 border border-slate-800 text-slate-400 cursor-not-allowed'
              }`}
            >
              {isSaving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>

        {/* Saves List */}
        <div className="flex flex-col gap-2 flex-1 min-h-0">
          <h3 className="text-[11px] font-bold text-slate-300 uppercase tracking-widest shrink-0">
            Saved versions ({saves.length})
          </h3>

          <div className="max-h-[55vh] flex-1 min-h-0 overflow-y-auto pr-1 flex flex-col gap-2 custom-scrollbar">
            {isLoading ? (
              <div className="flex flex-col items-center justify-center py-8 text-xs text-slate-300 gap-2">
                <Icon name="loader" className="w-5 h-5 animate-spin text-indigo-400" />
                <span>Loading saves…</span>
              </div>
            ) : error ? (
              <div className="flex flex-col items-center justify-center py-8 text-xs text-slate-300 gap-3 border border-dashed border-rose-500/30 rounded-xl bg-rose-950/10 px-4 text-center">
                <Icon name="alert-triangle" className="w-6 h-6 text-amber-400" />
                <span>{error}</span>
                {onRetry && (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold transition cursor-pointer"
                  >
                    Retry
                  </button>
                )}
              </div>
            ) : saves.length === 0 ? (
              <div className="text-center text-xs text-slate-300 py-8 px-4 border border-dashed border-slate-800/80 rounded-xl bg-slate-950/20">
                No saves yet. Your room auto-saves every 2 minutes.
              </div>
            ) : (
              saves.map((save) => {
                const isAutosave = save.id === 'autosave';
                const isPending = pendingSaveId === save.id;
                const isLoadingThisSave = isPending && (!pendingSaveAction || pendingSaveAction === 'load');
                const isOverwritingThisSave = isPending && pendingSaveAction === 'overwrite';
                const isDeletingThisSave = isPending && pendingSaveAction === 'delete';

                return (
                  <div
                    key={save.id}
                    className="flex flex-col min-[420px]:flex-row min-[420px]:items-center justify-between gap-2.5 p-3 rounded-xl bg-slate-950/50 border border-slate-800/80 hover:bg-slate-950/80 transition group"
                  >
                    <div className="flex flex-col gap-0.5 text-left overflow-hidden min-w-0 min-[420px]:mr-3">
                      <span className="text-xs font-semibold text-slate-100 line-clamp-1">
                        {save.name}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {formatDate(save.timestamp)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={isAnyActionPending}
                        onClick={() => onLoadSave(save.id)}
                        className="px-3 py-1.5 bg-indigo-600/15 border border-indigo-500/30 text-indigo-300 hover:bg-indigo-600 hover:text-white rounded-lg text-[11px] font-bold transition active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        title="Load save"
                      >
                        {isLoadingThisSave ? 'Loading…' : 'Load'}
                      </button>

                      {!isAutosave && onOverwriteSave && (
                        <button
                          type="button"
                          disabled={isAnyActionPending}
                          onClick={() => onOverwriteSave(save)}
                          aria-label={`Overwrite save ${save.name}`}
                          className="px-2.5 py-1.5 bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg text-[11px] font-semibold transition active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          title="Overwrite with current room"
                        >
                          {isOverwritingThisSave ? 'Saving…' : 'Overwrite'}
                        </button>
                      )}

                      {!isAutosave && (
                        <button
                          type="button"
                          disabled={isAnyActionPending}
                          onClick={() => onDeleteSave(save.id, save.name)}
                          aria-label={`Delete save ${save.name}`}
                          className="w-8 h-8 bg-slate-900 border border-slate-800/80 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 hover:border-rose-500/20 rounded-lg text-xs transition active:scale-95 cursor-pointer flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
                          title="Delete save"
                        >
                          {isDeletingThisSave ? (
                            <Icon name="loader" className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Icon name="trash" className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
