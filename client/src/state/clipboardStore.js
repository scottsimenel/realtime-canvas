import { EVENTS } from '../../../shared/protocol.js';
import { createContext, useContext, useRef, useCallback, createElement, useMemo } from 'react';
import { getSocket } from '../lib/socket.js';
import { emitSocketRequest } from '../lib/socketRequest.js';
import { newElementId } from '../lib/ids.js';
import { useHistoryStore } from './historyStore.js';
import { useSelectionStore } from './selectionStore.js';
import { useCanvasStore } from './canvasStore.js';
import { useNotificationStore } from './notificationStore.js';

const ClipboardContext = createContext(null);

/**
 * Clipboard State Store Provider.
 * Manages element copying, cutting, and pasting operations.
 */
export function ClipboardProvider({
  children
}) {
  const { pushHistoryAction } = useHistoryStore();
  const { selectedElementIds, setSelectedElementIds } = useSelectionStore();
  const { elements, setTabs, activeTabId, locks } = useCanvasStore();
  const { notify } = useNotificationStore();
  const clipboardRef = useRef([]);
  const pasteOffsetRef = useRef(20);

  const clearClipboard = useCallback(() => {
    clipboardRef.current = [];
    pasteOffsetRef.current = 20;
  }, []);

  const handleCopy = useCallback(() => {
    if (selectedElementIds.length === 0) return;
    const elementsToCopy = selectedElementIds
      .map((id) => elements.find((item) => item.id === id))
      .filter(Boolean)
      .map((el) => JSON.parse(JSON.stringify(el)));

    if (elementsToCopy.length === 0) return;
    clipboardRef.current = elementsToCopy;
    pasteOffsetRef.current = 20;
    notify({
      type: 'info',
      message: elementsToCopy.length === 1 ? 'Copied 1 item.' : `Copied ${elementsToCopy.length} items.`,
      duration: 2200,
    });
  }, [selectedElementIds, elements, notify]);

  const handleCut = useCallback(() => {
    const socket = getSocket();
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return;
    }
    if (selectedElementIds.length === 0) return;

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

    const elementsToCut = unlockedIds
      .map((id) => {
        const idx = elements.findIndex((item) => item.id === id);
        if (idx === -1) return null;
        return {
          ...JSON.parse(JSON.stringify(elements[idx])),
          _layerIndex: idx,
        };
      })
      .filter(Boolean);

    const clipboardCandidates = elementsToCut.map((el) => {
      const copy = { ...el };
      delete copy._layerIndex;
      return copy;
    });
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
              ? { ...t, elements: (t.elements || []).filter((el) => !removeLocalSet.has(el.id)) }
              : t
          )
        );
        setSelectedElementIds((prev) => prev.filter((id) => !removeLocalSet.has(id)));
      }

      if (res && res.success) {
        const actualCutHistory = elementsToCut.filter((el) => deletedSet.has(el.id));
        const actualClipboard = clipboardCandidates.filter((el) => deletedSet.has(el.id));

        if (actualClipboard.length > 0) {
          clipboardRef.current = actualClipboard;
          pasteOffsetRef.current = 20;
        }

        if (actualDeletedIds.length > 0) {
          pushHistoryAction({
            type: 'delete',
            elements: actualCutHistory,
            tabId: targetTabId,
          });
          notify({
            type: 'info',
            message: actualCutHistory.length === 1 ? 'Cut 1 item.' : `Cut ${actualCutHistory.length} items.`,
            duration: 2200,
          });
        }
        const skippedLockedCount = Array.isArray(res.lockedByOtherIds)
          ? res.lockedByOtherIds.length
          : Math.max(0, unlockedIds.length - actualDeletedIds.length - missingIds.length - boardLockedIds.length);
        if (skippedLockedCount > 0) {
          notify({
            type: 'info',
            message: skippedLockedCount === 1
              ? '1 item could not be cut because someone else is editing it.'
              : `${skippedLockedCount} items could not be cut because someone else is editing them.`,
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
              ? "Couldn't cut the selected item."
              : "Couldn't cut the selected items.",
          });
        }
      }
    });
  }, [selectedElementIds, elements, locks, pushHistoryAction, setTabs, setSelectedElementIds, activeTabId, notify]);

  const spawnClonedElements = useCallback((sourceList, offset, errorMessage) => {
    const socket = getSocket();
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return false;
    }
    if (!Array.isArray(sourceList) || sourceList.length === 0) {
      return false;
    }

    const targetTabId = activeTabId;
    const newElements = sourceList.map((el) => {
      const cloned = JSON.parse(JSON.stringify(el));
      cloned.id = `${newElementId()}_${cloned.id.substring(3, 8)}`;
      cloned.x += offset;
      cloned.y += offset;
      if (cloned.properties) {
        delete cloned.properties.locked;
      }
      return cloned;
    });

    setTabs((prev) =>
      prev.map((t) =>
        t.id === targetTabId
          ? { ...t, elements: [...(t.elements || []), ...newElements] }
          : t
      )
    );
    setSelectedElementIds(newElements.map((el) => el.id));

    const succeededElements = [];
    let completedCount = 0;
    let notifiedDisconnect = false;
    let notifiedError = false;

    newElements.forEach((element) => {
      emitSocketRequest(socket, EVENTS.ELEMENT_CREATE, { element, tabId: targetTabId }, (res) => {
        completedCount += 1;
        if (res && res.success) {
          succeededElements.push(element);
        } else {
          // Rollback failed/disconnected optimistic clone on originating tab
          setTabs((prev) =>
            prev.map((t) =>
              t.id === targetTabId
                ? { ...t, elements: (t.elements || []).filter((el) => el.id !== element.id) }
                : t
            )
          );
          setSelectedElementIds((prev) => prev.filter((id) => id !== element.id));
          if (res?.disconnected) {
            if (!notifiedDisconnect) {
              notifiedDisconnect = true;
              notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
            }
          } else if (!notifiedError) {
            notifiedError = true;
            notify({ type: 'error', message: errorMessage });
          }
        }

        if (completedCount === newElements.length && succeededElements.length > 0) {
          pushHistoryAction({
            type: 'create',
            elements: succeededElements,
            tabId: targetTabId,
          });
        }
      });
    });

    return true;
  }, [setTabs, setSelectedElementIds, pushHistoryAction, activeTabId, notify]);

  const handlePaste = useCallback(() => {
    const socket = getSocket();
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return;
    }
    if (clipboardRef.current.length === 0) {
      notify({ type: 'info', message: 'Clipboard is empty.', duration: 2200 });
      return;
    }

    const offset = pasteOffsetRef.current;
    pasteOffsetRef.current += 20;
    const pasteError = clipboardRef.current.length === 1
      ? "Couldn't paste item to the board."
      : "Couldn't paste items to the board.";
    spawnClonedElements(clipboardRef.current, offset, pasteError);
  }, [spawnClonedElements, notify]);

  const handleDuplicate = useCallback(() => {
    if (selectedElementIds.length === 0) return;

    const socket = getSocket();
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return;
    }

    const sourceElements = selectedElementIds
      .map((id) => elements.find((item) => item.id === id))
      .filter(Boolean);
    if (sourceElements.length === 0) return;

    const duplicateError = sourceElements.length === 1
      ? "Couldn't duplicate item."
      : "Couldn't duplicate items.";
    spawnClonedElements(sourceElements, 20, duplicateError);
  }, [selectedElementIds, elements, spawnClonedElements, notify]);

  const value = useMemo(() => ({
    handleCopy,
    handleCut,
    handlePaste,
    handleDuplicate,
    clearClipboard,
  }), [handleCopy, handleCut, handlePaste, handleDuplicate, clearClipboard]);

  // eslint-disable-next-line react-hooks/refs
  return createElement(ClipboardContext.Provider, { value }, children);
}

/**
 * Hook to consume the Clipboard state store context.
 * @returns {object} The Clipboard state store values.
 */
export function useClipboardStore() {
  const context = useContext(ClipboardContext);
  if (!context) {
    throw new Error('useClipboardStore must be used within a ClipboardProvider');
  }
  return context;
}
