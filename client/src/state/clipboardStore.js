import { EVENTS } from '../../../shared/protocol.js';
import { createContext, useContext, useRef, useCallback, createElement, useMemo } from 'react';
import { getSocket } from '../lib/socket.js';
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
  const { elements, setElements, activeTabId, locks } = useCanvasStore();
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
    clipboardRef.current = clipboardCandidates;
    pasteOffsetRef.current = 20;

    socket.emit(EVENTS.ELEMENT_DELETE, { elementIds: unlockedIds, tabId: activeTabId }, (res) => {
      if (res && res.success) {
        const actualDeletedIds = Array.isArray(res.deletedIds) ? res.deletedIds : unlockedIds;
        const deletedSet = new Set(actualDeletedIds);
        const actualCutHistory = elementsToCut.filter((el) => deletedSet.has(el.id));
        const actualClipboard = clipboardCandidates.filter((el) => deletedSet.has(el.id));
        clipboardRef.current = actualClipboard;

        if (actualDeletedIds.length > 0) {
          setElements((prev) => prev.filter((el) => !deletedSet.has(el.id)));
          setSelectedElementIds((prev) => prev.filter((id) => !deletedSet.has(id)));
          pushHistoryAction({
            type: 'delete',
            elements: actualCutHistory,
            tabId: activeTabId,
          });
          notify({
            type: 'info',
            message: actualCutHistory.length === 1 ? 'Cut 1 item.' : `Cut ${actualCutHistory.length} items.`,
            duration: 2200,
          });
        }
        if (actualDeletedIds.length < unlockedIds.length) {
          const skippedCount = unlockedIds.length - actualDeletedIds.length;
          notify({
            type: 'info',
            message: skippedCount === 1
              ? '1 item could not be cut because someone else is editing it.'
              : `${skippedCount} items could not be cut because someone else is editing them.`,
          });
        }
      } else {
        notify({
          type: 'error',
          message: unlockedIds.length === 1
            ? "Couldn't cut the selected item."
            : "Couldn't cut the selected items.",
        });
      }
    });
  }, [selectedElementIds, elements, locks, pushHistoryAction, setElements, setSelectedElementIds, activeTabId, notify]);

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

    const newElements = clipboardRef.current.map((el) => {
      const cloned = JSON.parse(JSON.stringify(el));
      cloned.id = `${newElementId()}_${cloned.id.substring(3, 8)}`;
      cloned.x += offset;
      cloned.y += offset;
      if (cloned.properties) {
        delete cloned.properties.locked;
      }
      return cloned;
    });

    setElements((prev) => [...prev, ...newElements]);
    setSelectedElementIds(newElements.map((el) => el.id));

    const succeededElements = [];
    let completedCount = 0;

    newElements.forEach((element) => {
      socket.emit(EVENTS.ELEMENT_CREATE, { element, tabId: activeTabId }, (res) => {
        completedCount += 1;
        if (res && res.success) {
          succeededElements.push(element);
        } else {
          // Rollback failed optimistic paste
          setElements((prev) => prev.filter((el) => el.id !== element.id));
          setSelectedElementIds((prev) => prev.filter((id) => id !== element.id));
          notify({ type: 'error', message: "Couldn't paste item to the board." });
        }

        if (completedCount === newElements.length && succeededElements.length > 0) {
          pushHistoryAction({
            type: 'create',
            elements: succeededElements,
            tabId: activeTabId,
          });
        }
      });
    });
  }, [setElements, setSelectedElementIds, pushHistoryAction, activeTabId, notify]);

  const value = useMemo(() => ({
    handleCopy,
    handleCut,
    handlePaste,
    clearClipboard,
  }), [handleCopy, handleCut, handlePaste, clearClipboard]);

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
