import { useEffect, useRef, useState } from 'react';
import TabButton from '../common/TabButton.jsx';
import Icon from '../common/Icon.jsx';
import { useUiStore } from '../../state/uiStore.js';
import { useCanvasStore } from '../../state/canvasStore.js';

/**
 * CanvasTabsBar Component.
 * Renders a pure WAI-ARIA role="tablist" for board selection alongside an external
 * board-actions toolbar (rename, delete, add).
 */
export default function CanvasTabsBar({
  users,
  handleSwitchTab,
  handleDeleteTab,
  handleRenameTab,
  handleCreateTab
}) {
  const { showTabsBar } = useUiStore();
  const { tabs, activeTabId } = useCanvasStore();
  const tablistRef = useRef(null);
  const tabButtonRefs = useRef(new Map());
  const renameInputRef = useRef(null);
  const isSubmittingRef = useRef(false);

  const [editingTabId, setEditingTabId] = useState(null);
  const [editName, setEditName] = useState('');

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const isDeleteDisabled = tabs.length <= 1;

  useEffect(() => {
    if (editingTabId && renameInputRef.current) {
      renameInputRef.current.focus();
      renameInputRef.current.select();
    }
  }, [editingTabId]);

  const startRename = (targetTab = activeTab) => {
    if (!targetTab) return;
    isSubmittingRef.current = false;
    setEditingTabId(targetTab.id);
    setEditName(targetTab.name);
  };

  const restoreTabFocus = (tabId) => {
    setTimeout(() => {
      tabButtonRefs.current.get(tabId)?.focus();
    }, 0);
  };

  const commitRename = (restoreFocus = false) => {
    if (isSubmittingRef.current || !editingTabId) return;
    isSubmittingRef.current = true;
    const targetId = editingTabId;
    const originalTab = tabs.find((t) => t.id === targetId);
    const trimmed = editName.trim();
    setEditingTabId(null);

    if (trimmed && originalTab && trimmed !== originalTab.name) {
      handleRenameTab(targetId, trimmed);
    }
    setTimeout(() => {
      isSubmittingRef.current = false;
    }, 0);
    if (restoreFocus) {
      restoreTabFocus(targetId);
    }
  };

  const cancelRename = () => {
    const targetId = editingTabId;
    isSubmittingRef.current = true;
    setEditingTabId(null);
    setEditName('');
    setTimeout(() => {
      isSubmittingRef.current = false;
    }, 0);
    if (targetId) {
      restoreTabFocus(targetId);
    }
  };

  const handleTablistKeyDown = (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    const container = tablistRef.current;
    if (!container) return;
    const tabButtons = Array.from(container.querySelectorAll('[role="tab"]'));
    if (tabButtons.length === 0) return;

    const currentIndex = tabButtons.indexOf(document.activeElement);
    if (currentIndex === -1) return;

    let nextIndex = currentIndex;
    if (e.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % tabButtons.length;
    } else if (e.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + tabButtons.length) % tabButtons.length;
    } else if (e.key === 'Home') {
      nextIndex = 0;
    } else if (e.key === 'End') {
      nextIndex = tabButtons.length - 1;
    }

    e.preventDefault();
    e.stopPropagation();
    tabButtons[nextIndex]?.focus();
  };

  return (
    <div
      inert={!showTabsBar}
      aria-hidden={!showTabsBar}
      className={`flex items-center justify-between gap-2 backdrop-blur-md bg-slate-900/30 border border-slate-800/80 rounded-xl p-1.5 shadow-lg z-20 overflow-hidden transition-all duration-300 ease-in-out ${
        showTabsBar
          ? 'max-h-16 opacity-100 mb-3 sm:mb-4 pointer-events-auto'
          : 'max-h-0 opacity-0 mb-0 p-0 border-0 pointer-events-none invisible'
      }`}
    >
      <div
        ref={tablistRef}
        role="tablist"
        aria-label="Boards"
        onKeyDown={handleTablistKeyDown}
        className="flex items-center gap-1.5 overflow-x-auto flex-1 py-0.5 no-scrollbar"
      >
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          const tabUsers = users.filter((u) => (u.activeTabId || 'tab-default') === tab.id);

          return (
            <TabButton
              key={tab.id}
              tab={tab}
              isActive={isActive}
              tabUsers={tabUsers}
              onSwitch={handleSwitchTab}
              onStartRename={startRename}
              buttonRef={(node) => {
                if (node) tabButtonRefs.current.set(tab.id, node);
                else tabButtonRefs.current.delete(tab.id);
              }}
            />
          );
        })}
      </div>

      {/* Sibling Board Actions Toolbar (outside role="tablist" per WAI-ARIA 1.2) */}
      <div role="toolbar" aria-label="Board actions" className="flex items-center gap-1.5 shrink-0">
        {editingTabId ? (
          <input
            ref={renameInputRef}
            type="text"
            aria-label="Board name"
            maxLength={32}
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            onBlur={() => commitRename(false)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitRename(true);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                cancelRename();
              }
            }}
            className="bg-slate-950/90 border border-sky-500 rounded-lg px-2 py-1 text-xs text-sky-300 focus-visible:ring-2 focus-visible:ring-sky-400 w-28 sm:w-36 font-semibold"
          />
        ) : (
          activeTab && (
            <button
              type="button"
              onClick={() => startRename(activeTab)}
              aria-label={`Rename board ${activeTab.name}`}
              className="w-8 h-8 bg-slate-800/70 hover:bg-slate-700 text-slate-300 hover:text-sky-300 rounded-lg transition active:scale-95 flex items-center justify-center cursor-pointer border border-slate-700/50 shrink-0"
              title={`Rename ${activeTab.name}`}
            >
              <Icon name="pencil" className="w-3.5 h-3.5" />
            </button>
          )
        )}

        {activeTab && (
          <button
            type="button"
            disabled={isDeleteDisabled}
            onClick={() => handleDeleteTab(activeTab.id)}
            aria-label={`Delete board ${activeTab.name}`}
            className={`w-8 h-8 rounded-lg transition flex items-center justify-center border shrink-0 ${
              isDeleteDisabled
                ? 'bg-slate-900/40 border-slate-800/50 text-slate-600 cursor-not-allowed'
                : 'bg-slate-800/70 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 border-slate-700/50 hover:border-rose-500/40 active:scale-95 cursor-pointer'
            }`}
            title={isDeleteDisabled ? 'Cannot delete the only board' : `Delete ${activeTab.name}`}
          >
            <Icon name="trash" className="w-3.5 h-3.5" />
          </button>
        )}

        <button
          type="button"
          onClick={handleCreateTab}
          aria-label="New board"
          className="w-8 h-8 bg-slate-800/80 hover:bg-slate-700 text-sky-400 hover:text-sky-300 rounded-lg transition active:scale-95 flex items-center justify-center cursor-pointer shadow-md border border-slate-700/50 shrink-0"
          title="New board"
        >
          <Icon name="plus" className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
