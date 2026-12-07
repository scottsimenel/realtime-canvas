import { useEffect } from 'react';
import { EVENTS } from '../../../../shared/protocol.js';
import { getSocket } from '../../lib/socket.js';
import { emitSocketRequest } from '../../lib/socketRequest.js';
import { isEditableTarget } from '../../lib/dom.js';
import { calculateNudgedPosition } from '../../components/canvas/CanvasSelection.js';
import { useHistoryStore } from '../../state/historyStore.js';
import { useClipboardStore } from '../../state/clipboardStore.js';
import { useUiStore } from '../../state/uiStore.js';
import { useCanvasStore } from '../../state/canvasStore.js';
import { useSelectionStore } from '../../state/selectionStore.js';
import { useNotificationStore } from '../../state/notificationStore.js';

/**
 * Hook to register global workspace keyboard shortcuts for editing, tools,
 * selection, nudging, and viewport zoom/reset.
 */
export function useKeyboardShortcuts() {
  const { handleUndo, handleRedo, pushHistoryAction } = useHistoryStore();
  const { handleCopy, handleCut, handlePaste, handleDuplicate } = useClipboardStore();
  const {
    activeTool,
    setActiveTool,
    showShortcutsModal,
    setShowShortcutsModal,
    showSavesModal,
    showDiceRoller,
    showUsersPopover,
    setViewportActionTrigger,
  } = useUiStore();
  const { elements, setTabs, activeTabId, locks } = useCanvasStore();
  const { selectedElementIds, setSelectedElementIds } = useSelectionStore();
  const { notify, confirmDialog } = useNotificationStore();

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.defaultPrevented) {
        return;
      }

      if (confirmDialog || showShortcutsModal || showSavesModal || showDiceRoller || showUsersPopover) {
        return;
      }

      if (isEditableTarget(e.target) || isEditableTarget(document.activeElement)) {
        return;
      }

      const key = e.key.toLowerCase();
      const hasMod = e.ctrlKey || e.metaKey;

      if (hasMod && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }
      if (hasMod && key === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (hasMod && key === 'c') {
        e.preventDefault();
        handleCopy();
        return;
      }
      if (hasMod && key === 'x') {
        e.preventDefault();
        handleCut();
        return;
      }
      if (hasMod && key === 'v') {
        e.preventDefault();
        handlePaste();
        return;
      }
      if (hasMod && key === 'a') {
        e.preventDefault();
        const unlockedIds = elements
          .filter((el) => !el.properties?.locked)
          .map((el) => el.id);
        setSelectedElementIds(unlockedIds);
        return;
      }
      if (hasMod && key === 'd') {
        e.preventDefault();
        if (selectedElementIds.length > 0) {
          handleDuplicate();
        }
        return;
      }

      // Help modal ('?')
      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setShowShortcutsModal((prev) => !prev);
        return;
      }

      // Escape: priority clear-ruler -> deselect -> return to select tool
      if (e.key === 'Escape') {
        if (activeTool === 'measure') {
          setViewportActionTrigger({ type: 'clear-ruler', ts: Date.now() });
        }
        if (selectedElementIds.length > 0) {
          setSelectedElementIds([]);
        } else if (activeTool !== 'select') {
          setActiveTool('select');
        }
        return;
      }

      // Delete / Backspace on selected items (preserving _layerIndex)
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedElementIds.length > 0) {
        e.preventDefault();
        const socket = getSocket();
        if (!socket || !socket.connected) {
          notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
          return;
        }
        const unlockedIds = selectedElementIds.filter((id) => {
          const el = elements.find((item) => item.id === id);
          if (!el || el.properties?.locked) return false;
          const lockHolderId = locks[id];
          return !lockHolderId || lockHolderId === socket.id;
        });
        if (unlockedIds.length === 0) {
          const hasBoardLocked = selectedElementIds.some(
            (id) => elements.find((item) => item.id === id)?.properties?.locked
          );
          notify({
            type: 'warning',
            message: hasBoardLocked
              ? (selectedElementIds.length === 1
                  ? 'This item is locked — unlock it in Layers first.'
                  : 'Selected items are locked — unlock them in Layers first.')
              : (selectedElementIds.length === 1
                  ? 'Someone else is editing this item.'
                  : 'Someone else is editing those items.'),
          });
          return;
        }
        const elementsToDelete = unlockedIds
          .map((id) => {
            const index = elements.findIndex((item) => item.id === id);
            const el = index !== -1 ? elements[index] : null;
            if (!el) return null;
            return { ...JSON.parse(JSON.stringify(el)), _layerIndex: index };
          })
          .filter(Boolean);

        const targetTabId = activeTabId;
        emitSocketRequest(socket, EVENTS.ELEMENT_DELETE, { elementIds: unlockedIds, tabId: targetTabId }, (res) => {
          const actualDeletedIds = Array.isArray(res?.deletedIds)
            ? res.deletedIds
            : (res && res.success ? unlockedIds : []);
          const missingIds = Array.isArray(res?.missingIds) ? res.missingIds : [];
          const boardLockedIds = Array.isArray(res?.boardLockedIds) ? res.boardLockedIds : [];
          const deletedSet = new Set(actualDeletedIds);
          const removeLocalSet = new Set([...actualDeletedIds, ...missingIds]);

          if (removeLocalSet.size > 0) {
            setTabs((prev) =>
              prev.map((t) =>
                t.id === targetTabId
                  ? { ...t, elements: t.elements.filter((el) => !removeLocalSet.has(el.id)) }
                  : t
              )
            );
            setSelectedElementIds((prev) => prev.filter((id) => !removeLocalSet.has(id)));
          }

          if (res && res.success) {
            const actualElementsToDelete = elementsToDelete.filter((el) => deletedSet.has(el.id));
            if (actualDeletedIds.length > 0) {
              pushHistoryAction({ type: 'delete', elements: actualElementsToDelete, tabId: targetTabId });
            }
            const skippedLockedCount = Array.isArray(res.lockedByOtherIds)
              ? res.lockedByOtherIds.length
              : Math.max(0, unlockedIds.length - actualDeletedIds.length - missingIds.length - boardLockedIds.length);
            if (skippedLockedCount > 0) {
              notify({
                type: 'info',
                message: skippedLockedCount === 1
                  ? '1 item could not be deleted because someone else is editing it.'
                  : `${skippedLockedCount} items could not be deleted because someone else is editing them.`,
              });
            }
          } else if (missingIds.length === 0 || res?.disconnected) {
            const lockedByOtherCount = Array.isArray(res?.lockedByOtherIds) ? res.lockedByOtherIds.length : 0;
            if (res?.disconnected) {
              notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
            } else if (lockedByOtherCount > 0) {
              notify({
                type: 'info',
                message: lockedByOtherCount === 1
                  ? 'Someone else is editing this item.'
                  : 'Someone else is editing those items.',
              });
            } else if (boardLockedIds.length > 0) {
              notify({
                type: 'warning',
                message: boardLockedIds.length === 1
                  ? 'This item is locked — unlock it in Layers first.'
                  : 'Selected items are locked — unlock them in Layers first.',
              });
            } else {
              notify({
                type: 'error',
                message: unlockedIds.length === 1
                  ? "Couldn't delete the selected item."
                  : "Couldn't delete the selected items.",
              });
            }
          }
        });
        return;
      }

      // Arrow key nudging
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) && selectedElementIds.length > 0) {
        const focusedInput = e.target?.tagName === 'INPUT'
          ? e.target
          : document.activeElement?.tagName === 'INPUT'
            ? document.activeElement
            : null;
        const focusedType = typeof focusedInput?.type === 'string' ? focusedInput.type.toLowerCase() : '';
        if (focusedType === 'range' || focusedType === 'radio') {
          return;
        }
        e.preventDefault();
        const socket = getSocket();
        if (!socket || !socket.connected) {
          notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
          return;
        }
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;

        const movableIds = selectedElementIds.filter((id) => {
          const el = elements.find((item) => item.id === id);
          if (!el || el.properties?.locked) return false;
          const holder = locks[id];
          return !holder || holder === socket.id;
        });
        if (movableIds.length === 0) {
          const hasBoardLocked = selectedElementIds.some(
            (id) => elements.find((item) => item.id === id)?.properties?.locked
          );
          notify({
            type: hasBoardLocked ? 'warning' : 'info',
            message: hasBoardLocked
              ? (selectedElementIds.length === 1
                  ? 'This item is locked — unlock it in Layers first.'
                  : 'Selected items are locked — unlock them in Layers first.')
              : (selectedElementIds.length === 1
                  ? 'Someone else is editing this item.'
                  : 'Someone else is editing those items.'),
          });
          return;
        }

        const elementsBefore = movableIds
          .map((id) => elements.find((item) => item.id === id))
          .filter(Boolean)
          .map((el) => JSON.parse(JSON.stringify(el)));

        const batch = elementsBefore.map((el) => {
          const pos = calculateNudgedPosition(el, dx, dy);
          return { elementId: el.id, updates: pos };
        });

        const elementsAfter = elementsBefore.map((el) => {
          const match = batch.find((b) => b.elementId === el.id);
          return match ? { ...el, ...match.updates } : el;
        });

        const targetTabId = activeTabId;
        setTabs((prev) =>
          prev.map((t) =>
            t.id === targetTabId
              ? {
                  ...t,
                  elements: t.elements.map((el) => {
                    const match = batch.find((b) => b.elementId === el.id);
                    return match ? { ...el, ...match.updates } : el;
                  }),
                }
              : t
          )
        );

        emitSocketRequest(socket, EVENTS.ELEMENT_UPDATE, { batch, tabId: targetTabId }, (res) => {
          if (res && res.success) {
            const updatedIds = Array.isArray(res.elements)
              ? new Set(res.elements.map((el) => el.id))
              : null;
            if (updatedIds && updatedIds.size < elementsBefore.length) {
              const rejectedById = new Map(
                elementsBefore.filter((el) => !updatedIds.has(el.id)).map((el) => [el.id, el])
              );
              setTabs((prev) =>
                prev.map((t) =>
                  t.id === targetTabId
                    ? {
                        ...t,
                        elements: t.elements.map((el) => rejectedById.get(el.id) || el),
                      }
                    : t
                )
              );
              const movedBefore = elementsBefore.filter((el) => updatedIds.has(el.id));
              const movedAfter = elementsAfter.filter((el) => updatedIds.has(el.id));
              if (movedBefore.length > 0) {
                pushHistoryAction({
                  type: 'transform',
                  elementsBefore: movedBefore,
                  elementsAfter: movedAfter,
                  tabId: targetTabId,
                });
              }
              notify({
                type: 'info',
                message: rejectedById.size === 1
                  ? '1 item could not be moved because someone else is editing it.'
                  : `${rejectedById.size} items could not be moved because someone else is editing them.`,
              });
            } else {
              pushHistoryAction({
                type: 'transform',
                elementsBefore,
                elementsAfter,
                tabId: targetTabId,
              });
            }
          } else {
            const beforeById = new Map(elementsBefore.map((el) => [el.id, el]));
            setTabs((prev) =>
              prev.map((t) =>
                t.id === targetTabId
                  ? {
                      ...t,
                      elements: t.elements.map((el) => beforeById.get(el.id) || el),
                    }
                  : t
              )
            );
            notify(
              res?.disconnected
                ? { type: 'warning', message: 'Offline — waiting to reconnect.' }
                : {
                    type: 'error',
                    message: res?.error || (movableIds.length === 1
                      ? "Couldn't move the selected item."
                      : "Couldn't move the selected items."),
                  }
            );
          }
        });
        return;
      }

      if (hasMod || e.altKey) {
        if (hasMod && key === '0') {
          e.preventDefault();
          setViewportActionTrigger({ type: 'reset', ts: Date.now() });
        }
        return;
      }

      // Single-key tool & zoom shortcuts
      if (key === 'v') {
        setActiveTool('select');
      } else if (key === 'h') {
        setActiveTool('pan');
      } else if (key === 'p') {
        setActiveTool('pen');
      } else if (key === 'e') {
        setActiveTool('eraser');
      } else if (key === 'r') {
        setActiveTool('measure');
      } else if (key === '0') {
        setViewportActionTrigger({ type: 'reset', ts: Date.now() });
      } else if (e.key === '=' || e.key === '+') {
        setViewportActionTrigger({ type: 'zoom-in', ts: Date.now() });
      } else if (e.key === '-') {
        setViewportActionTrigger({ type: 'zoom-out', ts: Date.now() });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [
    handleUndo,
    handleRedo,
    handleCopy,
    handleCut,
    handlePaste,
    handleDuplicate,
    pushHistoryAction,
    activeTool,
    setActiveTool,
    showShortcutsModal,
    setShowShortcutsModal,
    showSavesModal,
    showDiceRoller,
    showUsersPopover,
    setViewportActionTrigger,
    elements,
    setTabs,
    activeTabId,
    locks,
    selectedElementIds,
    setSelectedElementIds,
    confirmDialog,
    notify,
  ]);
}
