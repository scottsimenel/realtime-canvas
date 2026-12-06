import { useState, useRef, useEffect, useCallback } from 'react';
import ActiveUsersWidget from '../sidebar/ActiveUsersWidget.jsx';
import Icon from '../common/Icon.jsx';
import { copyTextToClipboard } from '../../lib/dom.js';
import { useNotificationStore } from '../../state/notificationStore.js';
import { useUiStore } from '../../state/uiStore.js';

export default function Header({
  showHeader,
  roomIdInput,
  connected,
  reconnectFailed = false,
  users,
  currentUser,
  tabs,
  handleRecolorUser,
  handleRenameUser,
  handleUndo,
  undoDisabled,
  handleRedo,
  redoDisabled,
  onOpenSaves,
  onOpenShortcuts,
  onLeaveRoom,
}) {
  const { notify, confirmDialog } = useNotificationStore();
  const {
    showShortcutsModal,
    showSavesModal,
    showUsersPopover,
    setShowUsersPopover,
    setShowDiceRoller,
  } = useUiStore();
  const [isEditingName, setIsEditingName] = useState(false);
  const [tempName, setTempName] = useState('');
  const [copied, setCopied] = useState(false);
  const usersPopoverRef = useRef(null);
  const usersTriggerRef = useRef(null);
  const usersCloseButtonRef = useRef(null);
  const nameButtonRef = useRef(null);
  const isSubmittingNameRef = useRef(false);

  const closeUsersPopover = useCallback((restoreFocus = false) => {
    setShowUsersPopover(false);
    if (restoreFocus) {
      setTimeout(() => {
        usersTriggerRef.current?.focus();
      }, 0);
    }
  }, [setShowUsersPopover]);

  useEffect(() => {
    if (!showUsersPopover) return undefined;
    const focusTimer = setTimeout(() => {
      usersCloseButtonRef.current?.focus();
    }, 0);
    return () => clearTimeout(focusTimer);
  }, [showUsersPopover]);

  useEffect(() => {
    if (!showUsersPopover) return;
    const handleOutsideClick = (e) => {
      if (usersPopoverRef.current && !usersPopoverRef.current.contains(e.target)) {
        setShowUsersPopover(false);
      }
    };
    const handleKeyDown = (e) => {
      if (confirmDialog || showShortcutsModal || showSavesModal) {
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeUsersPopover(true);
        return;
      }
      if (e.key === 'Tab' && usersPopoverRef.current) {
        const focusables = Array.from(
          usersPopoverRef.current.querySelectorAll(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length > 0) {
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          } else if (!usersPopoverRef.current.contains(document.activeElement)) {
            e.preventDefault();
            (e.shiftKey ? last : first).focus();
          }
        }
      }
    };
    document.addEventListener('pointerdown', handleOutsideClick);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handleOutsideClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showUsersPopover, setShowUsersPopover, closeUsersPopover, confirmDialog, showShortcutsModal, showSavesModal]);

  const handleCopyInvite = async () => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('roomId');
      url.searchParams.set('room', roomIdInput);
      const ok = await copyTextToClipboard(url.toString());
      if (ok) {
        setCopied(true);
        notify({ type: 'success', message: 'Invite link copied.', duration: 2200 });
        setTimeout(() => setCopied(false), 2000);
      } else {
        notify({ type: 'error', message: "Couldn't copy the invite link." });
      }
    } catch {
      notify({ type: 'error', message: "Couldn't copy the invite link." });
    }
  };

  const commitNameEdit = (restoreFocus = false) => {
    if (isSubmittingNameRef.current) return;
    isSubmittingNameRef.current = true;
    setIsEditingName(false);
    const trimmed = tempName.trim();
    if (trimmed && trimmed !== currentUser?.name) {
      handleRenameUser(trimmed);
    }
    setTimeout(() => {
      isSubmittingNameRef.current = false;
      if (restoreFocus) {
        nameButtonRef.current?.focus();
      }
    }, 0);
  };

  return (
    <header
      inert={!showHeader}
      aria-hidden={!showHeader}
      className={`relative transition-all duration-300 ease-in-out flex items-center justify-between gap-1.5 sm:gap-2 z-50 ${
        showHeader
          ? 'min-h-16 py-1.5 sm:py-2 px-2 sm:px-6 flex-wrap gap-y-1.5 border-b border-slate-800/80 bg-slate-900/30 backdrop-blur-md opacity-100 overflow-visible'
          : 'h-0 py-0 px-6 border-b-0 opacity-0 pointer-events-none overflow-hidden invisible'
      }`}
    >
      <div className="flex items-center gap-1.5 sm:gap-3 min-w-0 flex-1">
        <div
          className={`${
            isEditingName ? 'hidden sm:flex' : 'hidden min-[420px]:flex'
          } w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-gradient-to-tr from-blue-600 to-indigo-600 items-center justify-center text-xs sm:text-sm font-bold text-white shadow-md shadow-blue-500/20 shrink-0`}
        >
          AG
        </div>
        <div className="min-w-0">
          <h1 className="hidden sm:block text-sm sm:text-base font-bold tracking-tight text-slate-200 line-clamp-1">
            Antigravity Canvas
          </h1>
          <div className="flex items-center gap-1 sm:gap-2">
            <p className="text-[10px] text-slate-400 font-mono truncate max-w-[54px] sm:max-w-[180px]">
              <span className="hidden sm:inline">Room: </span>
              <span className="text-indigo-300 font-semibold">{roomIdInput}</span>
            </p>
            <button
              type="button"
              onClick={handleCopyInvite}
              aria-label="Copy invite link"
              className={`min-h-[26px] text-[10px] font-mono px-2 py-1 rounded border transition flex items-center gap-1 cursor-pointer select-none active:scale-95 shrink-0 ${
                copied
                  ? 'bg-emerald-950/60 border-emerald-500/60 text-emerald-300'
                  : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:text-indigo-300 hover:border-indigo-500/50'
              }`}
              title="Copy invite link"
            >
              <Icon name={copied ? 'check' : 'link'} className="w-3 h-3" />
              <span className="hidden lg:inline">{copied ? 'Link copied' : 'Invite'}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-1 sm:gap-2 lg:gap-3 max-w-full">
        {/* Undo / Redo / Saves / Shortcuts / Lobby */}
        <div className="flex items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoDisabled}
            aria-label="Undo (Ctrl+Z)"
            className={`flex items-center gap-1.5 px-1.5 sm:px-3 py-1.5 rounded-full text-xs font-semibold border transition select-none active:scale-95 ${
              undoDisabled
                ? 'bg-slate-900/20 border-slate-800/40 text-slate-500 cursor-not-allowed'
                : 'bg-slate-950/60 border-slate-800 text-slate-200 hover:bg-slate-900 hover:border-slate-700 cursor-pointer shadow-md'
            }`}
            title="Undo (Ctrl+Z)"
          >
            <Icon name="undo" className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Undo</span>
          </button>

          <button
            type="button"
            onClick={handleRedo}
            disabled={redoDisabled}
            aria-label="Redo (Ctrl+Shift+Z)"
            className={`flex items-center gap-1.5 px-1.5 sm:px-3 py-1.5 rounded-full text-xs font-semibold border transition select-none active:scale-95 ${
              redoDisabled
                ? 'bg-slate-900/20 border-slate-800/40 text-slate-500 cursor-not-allowed'
                : 'bg-slate-950/60 border-slate-800 text-slate-200 hover:bg-slate-900 hover:border-slate-700 cursor-pointer shadow-md'
            }`}
            title="Redo (Ctrl+Shift+Z)"
          >
            <Icon name="redo" className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Redo</span>
          </button>

          <button
            type="button"
            onClick={onOpenSaves}
            aria-label="Open saves"
            className="flex items-center gap-1.5 px-1.5 sm:px-3 py-1.5 rounded-full text-xs font-semibold border transition select-none active:scale-95 bg-slate-950/60 border-slate-800 text-slate-200 hover:bg-slate-900 hover:border-slate-700 cursor-pointer shadow-md"
            title="Open saves"
          >
            <Icon name="save" className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Saves</span>
          </button>

          {onOpenShortcuts && (
            <button
              type="button"
              onClick={onOpenShortcuts}
              aria-label="Keyboard shortcuts"
              className="hidden sm:flex items-center justify-center w-8 h-8 rounded-full text-xs font-semibold border transition select-none active:scale-95 bg-slate-950/60 border-slate-800 text-slate-300 hover:bg-slate-900 hover:text-white hover:border-slate-700 cursor-pointer shadow-md"
              title="Keyboard shortcuts (?)"
            >
              <Icon name="keyboard" className="w-3.5 h-3.5" />
            </button>
          )}

          {onLeaveRoom && (
            <button
              type="button"
              onClick={onLeaveRoom}
              aria-label="Back to lobby"
              className="flex items-center gap-1.5 px-1.5 sm:px-3 py-1.5 rounded-full text-xs font-semibold border transition select-none active:scale-95 bg-slate-950/60 border-slate-800 text-slate-200 hover:bg-slate-900 hover:border-slate-700 hover:text-indigo-300 cursor-pointer shadow-md"
              title="Back to lobby"
            >
              <Icon name="log-out" className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Lobby</span>
            </button>
          )}
        </div>

        {/* Connection status badge */}
        <div
          className="hidden sm:flex items-center gap-2 px-2.5 xl:px-3 py-1.5 rounded-full bg-slate-950/60 border border-slate-800/60 text-xs"
          title={connected ? 'Connected' : (reconnectFailed ? 'Disconnected' : 'Reconnecting…')}
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              connected ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'
            }`}
          />
          <span className="hidden xl:inline font-semibold text-slate-200">
            {connected ? 'Connected' : (reconnectFailed ? 'Disconnected' : 'Reconnecting…')}
          </span>
        </div>

        {/* User count badge */}
        <div ref={usersPopoverRef} className="sm:relative">
          <button
            ref={usersTriggerRef}
            type="button"
            onClick={() => {
              const nextOpen = !showUsersPopover;
              if (nextOpen) {
                setShowDiceRoller(false);
              }
              setShowUsersPopover(nextOpen);
            }}
            aria-expanded={showUsersPopover}
            aria-haspopup="dialog"
            aria-label={`People in this room (${users.length} online)`}
            className="flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-3 py-1.5 rounded-full bg-slate-950/60 border border-slate-800/60 text-xs text-slate-200 cursor-pointer hover:bg-slate-900 transition"
            title="People in this room"
          >
            <Icon name="users" className="w-3.5 h-3.5 text-slate-300" />
            <span className="font-bold">{users.length}</span>
            <span className="hidden lg:inline"> online</span>
          </button>
          {showUsersPopover && (
            <div
              role="dialog"
              aria-label="In this room"
              className="absolute top-full right-2 sm:right-0 pt-2 z-50 animate-in fade-in duration-150"
            >
              <div className="w-72 sm:w-80 max-w-[calc(100vw-1.5rem)] bg-slate-950/95 backdrop-blur-md border border-slate-800/80 rounded-2xl p-4 shadow-2xl flex flex-col gap-3 text-left">
                <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
                  <h3 className="text-xs font-bold text-slate-300 uppercase tracking-widest">
                    In this room
                  </h3>
                  <button
                    ref={usersCloseButtonRef}
                    type="button"
                    onClick={() => closeUsersPopover(true)}
                    aria-label="Close people list"
                    className="w-6 h-6 flex items-center justify-center rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                  >
                    <Icon name="x" className="w-3.5 h-3.5" />
                  </button>
                </div>
                <ActiveUsersWidget
                  users={users}
                  currentUser={currentUser}
                  tabs={tabs}
                  handleRecolorUser={handleRecolorUser}
                  isCollapsedDisabled={true}
                  maxHeightClass="max-h-[50vh]"
                />
              </div>
            </div>
          )}
        </div>

        {/* User profile capsule */}
        <div className="flex items-center gap-1 sm:gap-2.5 pl-1 sm:pl-3 border-l border-slate-800">
          <div
            className="relative w-6 h-6 rounded-full border border-white/25 shadow-sm shrink-0 cursor-pointer overflow-hidden hover:scale-110 active:scale-95 focus-within:ring-2 focus-within:ring-sky-400 focus-within:ring-offset-1 focus-within:ring-offset-slate-950 transition"
            style={{ backgroundColor: currentUser?.color }}
            title="Cursor color"
          >
            <input
              type="color"
              aria-label="Change your cursor color"
              value={currentUser?.color || '#3b82f6'}
              onChange={(e) => handleRecolorUser(e.target.value)}
              className="absolute inset-0 w-full h-full p-0 border-0 opacity-0 cursor-pointer"
            />
          </div>
          {isEditingName ? (
            <input
              type="text"
              aria-label="Your name"
              maxLength={20}
              value={tempName}
              onChange={(e) => setTempName(e.target.value)}
              onBlur={() => commitNameEdit(false)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  commitNameEdit(true);
                } else if (e.key === 'Escape') {
                  isSubmittingNameRef.current = true;
                  setIsEditingName(false);
                  setTempName(currentUser?.name || '');
                  setTimeout(() => {
                    isSubmittingNameRef.current = false;
                    nameButtonRef.current?.focus();
                  }, 0);
                }
              }}
              autoFocus
              className="bg-slate-900 border border-sky-500 rounded px-1.5 py-0.5 text-xs text-sky-300 font-semibold focus-visible:ring-2 focus-visible:ring-sky-400 w-16 sm:w-28"
            />
          ) : (
            <button
              ref={nameButtonRef}
              type="button"
              className="min-h-[26px] flex items-center gap-1 group cursor-pointer max-w-[48px] min-[400px]:max-w-[76px] sm:max-w-[140px] rounded px-1.5 py-1 hover:bg-slate-800/50 transition"
              onClick={() => {
                setTempName(currentUser?.name || '');
                setIsEditingName(true);
              }}
              aria-label="Edit your name"
              title="Edit name"
            >
              <span className="font-semibold text-xs sm:text-sm text-slate-200 group-hover:text-white transition truncate">
                {currentUser?.name}
              </span>
              <span className="hidden sm:inline text-slate-400 group-hover:text-slate-200 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition shrink-0">
                <Icon name="pencil" className="w-2.5 h-2.5" />
              </span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
