import { EVENTS } from '../../../shared/protocol.js';
import { createContext, useContext, useState, useCallback, useRef, useEffect, createElement } from 'react';
import { getSocket } from '../lib/socket.js';
import { useSelectionStore } from './selectionStore.js';
import { useCanvasStore } from './canvasStore.js';
import { useNotificationStore } from './notificationStore.js';

const HistoryContext = createContext(null);
const HISTORY_REQUEST_TIMEOUT_MS = 8000;

function emitWithRecovery(socket, eventName, payload, onResult, onFail) {
  let settled = false;
  let timerId = null;
  const finish = () => {
    if (settled) return false;
    settled = true;
    if (timerId) clearTimeout(timerId);
    if (typeof socket.off === 'function') {
      socket.off(EVENTS.DISCONNECT, onDisconnect);
    }
    return true;
  };
  const onDisconnect = () => {
    if (!finish()) return;
    onFail?.('disconnect');
  };
  timerId = setTimeout(() => {
    if (!finish()) return;
    onFail?.('timeout');
  }, HISTORY_REQUEST_TIMEOUT_MS);
  if (typeof socket.once === 'function') {
    socket.once(EVENTS.DISCONNECT, onDisconnect);
  } else if (typeof socket.on === 'function') {
    socket.on(EVENTS.DISCONNECT, onDisconnect);
  }
  socket.emit(eventName, payload, (res) => {
    if (!finish()) return;
    onResult(res);
  });
}

/**
 * History State Store Provider.
 * Manages undo and redo actions stack.
 */
export function HistoryProvider({ children }) {
  const { setSelectedElementIds } = useSelectionStore();
  const { tabs, setTabs, activeTabId, setActiveTabId } = useCanvasStore();
  const { notify } = useNotificationStore();
  const [history, setHistory] = useState([]);
  const [redoStack, setRedoStack] = useState([]);
  const tabsRef = useRef(tabs);
  useEffect(() => {
    tabsRef.current = tabs;
  }, [tabs]);

  const clearHistory = useCallback(() => {
    setHistory([]);
    setRedoStack([]);
  }, []);

  const pruneTabHistory = useCallback((tabId) => {
    if (!tabId) return;
    setHistory((prev) => prev.filter((item) => (item.tabId || 'tab-default') !== tabId));
    setRedoStack((prev) => prev.filter((item) => (item.tabId || 'tab-default') !== tabId));
  }, []);

  const pushHistoryAction = useCallback((action) => {
    setHistory((prev) => {
      const next = [action, ...prev];
      if (next.length > 50) {
        next.pop();
      }
      return next;
    });
    setRedoStack([]);
  }, []);

  const handleUndo = useCallback(() => {
    if (history.length === 0) return;
    const action = history[0];
    const socket = getSocket();
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return;
    }

    const targetTabId = action.tabId || 'tab-default';
    const targetTab = (tabs || []).find((t) => t.id === targetTabId);
    if (!targetTab) {
      pruneTabHistory(targetTabId);
      notify({ type: 'info', message: 'Cannot undo — that board no longer exists.', duration: 2800 });
      return;
    }

    const existingById = new Map((targetTab.elements || []).map((el) => [el.id, el]));
    const existingIds = new Set(existingById.keys());
    const isBoardLocked = (id) => Boolean(existingById.get(id)?.properties?.locked);
    if (action.type === 'create') {
      const existingElementIds = action.elements.map((el) => el.id).filter((id) => existingIds.has(id));
      if (existingElementIds.length === 0) {
        setHistory((prev) => prev.slice(1));
        notify({
          type: 'info',
          message: action.elements.length === 1
            ? 'Skipped undo — that item was already removed.'
            : 'Skipped undo — those items were already removed.',
          duration: 2800,
        });
        return;
      }
      const unlockedElementIds = existingElementIds.filter((id) => !isBoardLocked(id));
      if (unlockedElementIds.length === 0) {
        notify({
          type: 'warning',
          message: existingElementIds.length === 1
            ? 'Cannot undo — this item is locked. Unlock it in Layers first.'
            : 'Cannot undo — those items are locked. Unlock them in Layers first.',
        });
        return;
      }
    } else if (action.type === 'delete') {
      const missingElements = action.elements.filter((el) => !existingIds.has(el.id));
      if (missingElements.length === 0) {
        setHistory((prev) => prev.slice(1));
        notify({
          type: 'info',
          message: action.elements.length === 1
            ? 'Skipped undo — that item is already on the board.'
            : 'Skipped undo — those items are already on the board.',
          duration: 2800,
        });
        return;
      }
    } else if (action.type === 'transform') {
      const survivingBefore = action.elementsBefore.filter((el) => existingIds.has(el.id));
      if (survivingBefore.length === 0) {
        setHistory((prev) => prev.slice(1));
        notify({
          type: 'info',
          message: action.elementsBefore.length === 1
            ? 'Skipped undo — that item was already removed.'
            : 'Skipped undo — those items were already removed.',
          duration: 2800,
        });
        return;
      }
      const unlockedBefore = survivingBefore.filter((el) => !isBoardLocked(el.id));
      if (unlockedBefore.length === 0) {
        notify({
          type: 'warning',
          message: survivingBefore.length === 1
            ? 'Cannot undo — this item is locked. Unlock it in Layers first.'
            : 'Cannot undo — those items are locked. Unlock them in Layers first.',
        });
        return;
      }
    } else if (action.type === 'erase') {
      const hasLockedFragment = (action.elementsAfter || []).some(
        (el) => existingIds.has(el.id) && isBoardLocked(el.id)
      );
      if (hasLockedFragment) {
        notify({
          type: 'warning',
          message: 'Cannot undo — a locked drawing is part of this action. Unlock it in Layers first.',
        });
        return;
      }
    }

    const prevActiveTabId = activeTabId;
    if (activeTabId !== targetTabId) {
      setActiveTabId(targetTabId);
      socket.emit(EVENTS.TAB_SWITCH, { tabId: targetTabId });
      notify({ type: 'info', message: `Switched to "${targetTab.name}" to undo.`, duration: 2200 });
    }

    let didFail = false;
    const restoreOnError = (reason = 'error') => {
      if (didFail) return;
      didFail = true;
      setRedoStack((prev) => prev.filter((item) => item !== action));
      setHistory((prev) => [action, ...prev]);
      if (prevActiveTabId && prevActiveTabId !== targetTabId && (tabs || []).some((t) => t.id === prevActiveTabId)) {
        setActiveTabId(prevActiveTabId);
        if (reason !== 'disconnect') {
          socket.emit(EVENTS.TAB_SWITCH, { tabId: prevActiveTabId });
        }
      }
      if (reason === 'disconnect') {
        notify({ type: 'warning', message: 'Connection lost — undo was cancelled.' });
      } else if (reason === 'timeout') {
        notify({ type: 'error', message: 'Undo timed out. Please try again.' });
      } else {
        notify({ type: 'error', message: "Couldn't undo that action." });
      }
    };

    switch (action.type) {
      case 'create': {
        const survivingIds = action.elements.map((el) => el.id).filter((id) => existingIds.has(id));
        const elementIds = survivingIds.filter((id) => !isBoardLocked(id));
        if (elementIds.length < survivingIds.length) {
          const lockedSkipped = survivingIds.length - elementIds.length;
          notify({
            type: 'info',
            message: lockedSkipped === 1
              ? '1 item could not be undone because it is locked.'
              : `${lockedSkipped} items could not be undone because they are locked.`,
          });
        }
        emitWithRecovery(socket, EVENTS.ELEMENT_DELETE, { elementIds, tabId: targetTabId }, (res) => {
          if (res && res.success) {
            const deletedIds = Array.isArray(res.deletedIds) ? res.deletedIds : elementIds;
            setTabs((prev) =>
              prev.map((t) =>
                t.id === targetTabId
                  ? {
                      ...t,
                      elements: t.elements.filter((el) => !deletedIds.includes(el.id)),
                    }
                  : t
              )
            );
            setSelectedElementIds((prev) => prev.filter((id) => !deletedIds.includes(id)));
            if (deletedIds.length < elementIds.length) {
              const skippedCount = elementIds.length - deletedIds.length;
              notify({
                type: 'info',
                message: skippedCount === 1
                  ? '1 item could not be undone because someone else is editing it.'
                  : `${skippedCount} items could not be undone because someone else is editing them.`,
              });
            }
          } else {
            restoreOnError();
          }
        }, restoreOnError);
        break;
      }
      case 'delete': {
        const sortedElements = action.elements
          .filter((el) => !existingIds.has(el.id))
          .sort((a, b) => (a._layerIndex ?? 999999) - (b._layerIndex ?? 999999));
        let restoredCount = 0;
        sortedElements.forEach((element) => {
          const cleanElement = { ...element };
          const targetIndex = cleanElement._layerIndex;
          delete cleanElement._layerIndex;

          emitWithRecovery(socket, EVENTS.ELEMENT_CREATE, { element: cleanElement, tabId: targetTabId }, (res) => {
            if (res && res.success) {
              setTabs((prev) =>
                prev.map((t) => {
                  if (t.id !== targetTabId) return t;
                  const nextElements = [...t.elements.filter((el) => el.id !== cleanElement.id)];
                  if (typeof targetIndex === 'number' && targetIndex >= 0 && targetIndex <= nextElements.length) {
                    nextElements.splice(targetIndex, 0, cleanElement);
                  } else {
                    nextElements.push(cleanElement);
                  }
                  return {
                    ...t,
                    elements: nextElements,
                  };
                })
              );
              restoredCount++;
              if (restoredCount === sortedElements.length && sortedElements.some((e) => typeof e._layerIndex === 'number')) {
                setTimeout(() => {
                  const currentTab = (tabsRef.current || []).find((t) => t.id === targetTabId);
                  if (currentTab) {
                    socket.emit(EVENTS.ELEMENTS_REORDER, {
                      orderedIds: currentTab.elements.map((el) => el.id),
                      tabId: targetTabId,
                    });
                  }
                }, 50);
              }
            } else {
              restoreOnError();
            }
          }, restoreOnError);
        });
        break;
      }
      case 'transform': {
        const survivingBeforeAll = action.elementsBefore.filter((el) => existingIds.has(el.id));
        const survivingBefore = survivingBeforeAll.filter((el) => !isBoardLocked(el.id));
        if (survivingBefore.length < survivingBeforeAll.length) {
          const lockedSkipped = survivingBeforeAll.length - survivingBefore.length;
          notify({
            type: 'info',
            message: lockedSkipped === 1
              ? '1 item could not be undone because it is locked.'
              : `${lockedSkipped} items could not be undone because they are locked.`,
          });
        }
        const batch = survivingBefore.map((el) => {
          const updates = {
            x: el.x,
            y: el.y,
            width: el.width,
            height: el.height,
            properties: el.properties ? { ...el.properties } : {},
            replaceProperties: true,
          };
          if (el.type !== undefined) {
            updates.type = el.type;
          }
          return {
            elementId: el.id,
            updates,
          };
        });
        emitWithRecovery(socket, EVENTS.ELEMENT_UPDATE, { batch, tabId: targetTabId }, (res) => {
          if (res && res.success) {
            const updatedIds = Array.isArray(res.elements)
              ? new Set(res.elements.map((el) => el.id))
              : null;
            setTabs((prev) =>
              prev.map((t) =>
                t.id === targetTabId
                  ? {
                      ...t,
                      elements: t.elements.map((el) => {
                        if (updatedIds && !updatedIds.has(el.id)) return el;
                        const before = survivingBefore.find((b) => b.id === el.id);
                        if (before) {
                          const clean = { ...before };
                          delete clean._layerIndex;
                          return JSON.parse(JSON.stringify(clean));
                        }
                        return el;
                      }),
                    }
                  : t
              )
            );
            if (updatedIds && updatedIds.size < batch.length) {
              const skippedCount = batch.length - updatedIds.size;
              notify({
                type: 'info',
                message: skippedCount === 1
                  ? '1 item could not be undone because someone else is editing it.'
                  : `${skippedCount} items could not be undone because someone else is editing them.`,
              });
            }
          } else {
            restoreOnError();
          }
        }, restoreOnError);
        break;
      }
      case 'erase': {
        const toDeleteIds = (action.elementsAfter || []).map((el) => el.id).filter((id) => existingIds.has(id));
        const recreateBeforeElements = () => {
          const sortedBefore = action.elementsBefore
            .filter((el) => !existingIds.has(el.id))
            .sort((a, b) => (a._layerIndex ?? 999999) - (b._layerIndex ?? 999999));
          const currentTab = (tabsRef.current || []).find((t) => t.id === targetTabId);
          const orderedSnapshot = currentTab
            ? currentTab.elements.filter((el) => !toDeleteIds.includes(el.id))
            : [];
          let restoredCount = 0;
          let hasFailed = false;

          sortedBefore.forEach((element) => {
            const cleanElement = { ...element };
            const targetIndex = cleanElement._layerIndex;
            delete cleanElement._layerIndex;

            emitWithRecovery(socket, EVENTS.ELEMENT_CREATE, { element: cleanElement, tabId: targetTabId }, (res) => {
              if (res && res.success) {
                const filtered = orderedSnapshot.filter((el) => el.id !== cleanElement.id);
                orderedSnapshot.length = 0;
                orderedSnapshot.push(...filtered);
                if (typeof targetIndex === 'number' && targetIndex >= 0 && targetIndex <= orderedSnapshot.length) {
                  orderedSnapshot.splice(targetIndex, 0, cleanElement);
                } else {
                  orderedSnapshot.push(cleanElement);
                }

                setTabs((prev) =>
                  prev.map((t) => {
                    if (t.id !== targetTabId) return t;
                    const nextElements = [...t.elements.filter((el) => el.id !== cleanElement.id)];
                    if (typeof targetIndex === 'number' && targetIndex >= 0 && targetIndex <= nextElements.length) {
                      nextElements.splice(targetIndex, 0, cleanElement);
                    } else {
                      nextElements.push(cleanElement);
                    }
                    return {
                      ...t,
                      elements: nextElements,
                    };
                  })
                );

                restoredCount++;
                if (
                  restoredCount === sortedBefore.length &&
                  !hasFailed &&
                  sortedBefore.some((e) => typeof e._layerIndex === 'number')
                ) {
                  socket.emit(EVENTS.ELEMENTS_REORDER, {
                    orderedIds: orderedSnapshot.map((el) => el.id),
                    tabId: targetTabId,
                  });
                }
              } else {
                hasFailed = true;
                restoreOnError();
              }
            }, (reason) => {
              hasFailed = true;
              restoreOnError(reason);
            });
          });
        };

        if (toDeleteIds.length === 0) {
          recreateBeforeElements();
          break;
        }

        emitWithRecovery(socket, EVENTS.ELEMENT_DELETE, { elementIds: toDeleteIds, tabId: targetTabId }, (res) => {
          if (res && res.success) {
            const deletedIds = Array.isArray(res.deletedIds) ? res.deletedIds : toDeleteIds;
            setTabs((prev) =>
              prev.map((t) => {
                if (t.id !== targetTabId) return t;
                return {
                  ...t,
                  elements: t.elements.filter((el) => !deletedIds.includes(el.id)),
                };
              })
            );
            setSelectedElementIds((prev) => prev.filter((id) => !deletedIds.includes(id)));
            if (deletedIds.length < toDeleteIds.length) {
              const skippedCount = toDeleteIds.length - deletedIds.length;
              notify({
                type: 'info',
                message: skippedCount === 1
                  ? '1 item could not be undone because someone else is editing it.'
                  : `${skippedCount} items could not be undone because someone else is editing them.`,
              });
            }
            recreateBeforeElements();
          } else {
            restoreOnError();
          }
        }, restoreOnError);
        break;
      }
      case 'reorder': {
        emitWithRecovery(socket, EVENTS.ELEMENTS_REORDER, { orderedIds: action.orderedIdsBefore, tabId: targetTabId }, (res) => {
          if (res && res.success) {
            setTabs((prev) =>
              prev.map((t) => {
                if (t.id !== targetTabId) return t;
                const elementMap = new Map(t.elements.map((el) => [el.id, el]));
                const sorted = [];
                action.orderedIdsBefore.forEach((id) => {
                  if (elementMap.has(id)) {
                    sorted.push(elementMap.get(id));
                  }
                });
                t.elements.forEach((el) => {
                  if (!action.orderedIdsBefore.includes(el.id)) {
                    sorted.push(el);
                  }
                });
                return {
                  ...t,
                  elements: sorted,
                };
              })
            );
          } else {
            restoreOnError();
          }
        }, restoreOnError);
        break;
      }
      default:
        console.warn('Unknown undo action type:', action.type);
    }

    setRedoStack((prev) => [action, ...prev]);
    setHistory((prev) => prev.slice(1));
  }, [history, tabs, activeTabId, setActiveTabId, setTabs, setSelectedElementIds, pruneTabHistory, notify]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const action = redoStack[0];
    const socket = getSocket();
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return;
    }

    const targetTabId = action.tabId || 'tab-default';
    const targetTab = (tabs || []).find((t) => t.id === targetTabId);
    if (!targetTab) {
      pruneTabHistory(targetTabId);
      notify({ type: 'info', message: 'Cannot redo — that board no longer exists.', duration: 2800 });
      return;
    }

    const existingById = new Map((targetTab.elements || []).map((el) => [el.id, el]));
    const existingIds = new Set(existingById.keys());
    const isBoardLocked = (id) => Boolean(existingById.get(id)?.properties?.locked);
    if (action.type === 'delete') {
      const existingElementIds = action.elements.map((el) => el.id).filter((id) => existingIds.has(id));
      if (existingElementIds.length === 0) {
        setRedoStack((prev) => prev.slice(1));
        notify({
          type: 'info',
          message: action.elements.length === 1
            ? 'Skipped redo — that item was already removed.'
            : 'Skipped redo — those items were already removed.',
          duration: 2800,
        });
        return;
      }
      const unlockedElementIds = existingElementIds.filter((id) => !isBoardLocked(id));
      if (unlockedElementIds.length === 0) {
        notify({
          type: 'warning',
          message: existingElementIds.length === 1
            ? 'Cannot redo — this item is locked. Unlock it in Layers first.'
            : 'Cannot redo — those items are locked. Unlock them in Layers first.',
        });
        return;
      }
    } else if (action.type === 'transform') {
      const survivingAfter = action.elementsAfter.filter((el) => existingIds.has(el.id));
      if (survivingAfter.length === 0) {
        setRedoStack((prev) => prev.slice(1));
        notify({
          type: 'info',
          message: action.elementsAfter.length === 1
            ? 'Skipped redo — that item was already removed.'
            : 'Skipped redo — those items were already removed.',
          duration: 2800,
        });
        return;
      }
      const unlockedAfter = survivingAfter.filter((el) => !isBoardLocked(el.id));
      if (unlockedAfter.length === 0) {
        notify({
          type: 'warning',
          message: survivingAfter.length === 1
            ? 'Cannot redo — this item is locked. Unlock it in Layers first.'
            : 'Cannot redo — those items are locked. Unlock them in Layers first.',
        });
        return;
      }
    } else if (action.type === 'erase') {
      const toDeleteIds = action.elementsBefore.map((el) => el.id).filter((id) => existingIds.has(id));
      if (toDeleteIds.some((id) => isBoardLocked(id))) {
        notify({
          type: 'warning',
          message: 'Cannot redo — a locked drawing is part of this action. Unlock it in Layers first.',
        });
        return;
      }
      const missingAfter = (action.elementsAfter || []).filter((el) => !existingIds.has(el.id));
      if (toDeleteIds.length === 0 && missingAfter.length === 0) {
        setRedoStack((prev) => prev.slice(1));
        notify({
          type: 'info',
          message: action.elementsBefore.length === 1
            ? 'Skipped redo — that item was already removed.'
            : 'Skipped redo — those items were already removed.',
          duration: 2800,
        });
        return;
      }
    } else if (action.type === 'create') {
      const missingElements = action.elements.filter((el) => !existingIds.has(el.id));
      if (missingElements.length === 0) {
        setRedoStack((prev) => prev.slice(1));
        notify({
          type: 'info',
          message: action.elements.length === 1
            ? 'Skipped redo — that item is already on the board.'
            : 'Skipped redo — those items are already on the board.',
          duration: 2800,
        });
        return;
      }
    }

    const prevActiveTabId = activeTabId;
    if (activeTabId !== targetTabId) {
      setActiveTabId(targetTabId);
      socket.emit(EVENTS.TAB_SWITCH, { tabId: targetTabId });
      notify({ type: 'info', message: `Switched to "${targetTab.name}" to redo.`, duration: 2200 });
    }

    let didFail = false;
    const restoreRedoOnError = (reason = 'error') => {
      if (didFail) return;
      didFail = true;
      setHistory((prev) => prev.filter((item) => item !== action));
      setRedoStack((prev) => [action, ...prev]);
      if (prevActiveTabId && prevActiveTabId !== targetTabId && (tabs || []).some((t) => t.id === prevActiveTabId)) {
        setActiveTabId(prevActiveTabId);
        if (reason !== 'disconnect') {
          socket.emit(EVENTS.TAB_SWITCH, { tabId: prevActiveTabId });
        }
      }
      if (reason === 'disconnect') {
        notify({ type: 'warning', message: 'Connection lost — redo was cancelled.' });
      } else if (reason === 'timeout') {
        notify({ type: 'error', message: 'Redo timed out. Please try again.' });
      } else {
        notify({ type: 'error', message: "Couldn't redo that action." });
      }
    };

    switch (action.type) {
      case 'create': {
        action.elements
          .filter((el) => !existingIds.has(el.id))
          .forEach((element) => {
            const cleanElement = { ...element };
            delete cleanElement._layerIndex;
            emitWithRecovery(socket, EVENTS.ELEMENT_CREATE, { element: cleanElement, tabId: targetTabId }, (res) => {
            if (res && res.success) {
              setTabs((prev) =>
                prev.map((t) =>
                  t.id === targetTabId
                    ? {
                        ...t,
                        elements: [...t.elements.filter((el) => el.id !== cleanElement.id), cleanElement],
                      }
                    : t
                )
              );
            } else {
              restoreRedoOnError();
            }
          }, restoreRedoOnError);
        });
        break;
      }
      case 'delete': {
        const survivingIds = action.elements.map((el) => el.id).filter((id) => existingIds.has(id));
        const elementIds = survivingIds.filter((id) => !isBoardLocked(id));
        if (elementIds.length < survivingIds.length) {
          const lockedSkipped = survivingIds.length - elementIds.length;
          notify({
            type: 'info',
            message: lockedSkipped === 1
              ? '1 item could not be redone because it is locked.'
              : `${lockedSkipped} items could not be redone because they are locked.`,
          });
        }
        emitWithRecovery(socket, EVENTS.ELEMENT_DELETE, { elementIds, tabId: targetTabId }, (res) => {
          if (res && res.success) {
            const deletedIds = Array.isArray(res.deletedIds) ? res.deletedIds : elementIds;
            setTabs((prev) =>
              prev.map((t) =>
                t.id === targetTabId
                  ? {
                      ...t,
                      elements: t.elements.filter((el) => !deletedIds.includes(el.id)),
                    }
                  : t
              )
            );
            setSelectedElementIds((prev) => prev.filter((id) => !deletedIds.includes(id)));
            if (deletedIds.length < elementIds.length) {
              const skippedCount = elementIds.length - deletedIds.length;
              notify({
                type: 'info',
                message: skippedCount === 1
                  ? '1 item could not be redone because someone else is editing it.'
                  : `${skippedCount} items could not be redone because someone else is editing them.`,
              });
            }
          } else {
            restoreRedoOnError();
          }
        }, restoreRedoOnError);
        break;
      }
      case 'transform': {
        const survivingAfterAll = action.elementsAfter.filter((el) => existingIds.has(el.id));
        const survivingAfter = survivingAfterAll.filter((el) => !isBoardLocked(el.id));
        if (survivingAfter.length < survivingAfterAll.length) {
          const lockedSkipped = survivingAfterAll.length - survivingAfter.length;
          notify({
            type: 'info',
            message: lockedSkipped === 1
              ? '1 item could not be redone because it is locked.'
              : `${lockedSkipped} items could not be redone because they are locked.`,
          });
        }
        const batch = survivingAfter.map((el) => {
          const updates = {
            x: el.x,
            y: el.y,
            width: el.width,
            height: el.height,
            properties: el.properties ? { ...el.properties } : {},
            replaceProperties: true,
          };
          if (el.type !== undefined) {
            updates.type = el.type;
          }
          return {
            elementId: el.id,
            updates,
          };
        });
        emitWithRecovery(socket, EVENTS.ELEMENT_UPDATE, { batch, tabId: targetTabId }, (res) => {
          if (res && res.success) {
            const updatedIds = Array.isArray(res.elements)
              ? new Set(res.elements.map((el) => el.id))
              : null;
            setTabs((prev) =>
              prev.map((t) =>
                t.id === targetTabId
                  ? {
                      ...t,
                      elements: t.elements.map((el) => {
                        if (updatedIds && !updatedIds.has(el.id)) return el;
                        const after = survivingAfter.find((b) => b.id === el.id);
                        if (after) {
                          const clean = { ...after };
                          delete clean._layerIndex;
                          return JSON.parse(JSON.stringify(clean));
                        }
                        return el;
                      }),
                    }
                  : t
              )
            );
            if (updatedIds && updatedIds.size < batch.length) {
              const skippedCount = batch.length - updatedIds.size;
              notify({
                type: 'info',
                message: skippedCount === 1
                  ? '1 item could not be redone because someone else is editing it.'
                  : `${skippedCount} items could not be redone because someone else is editing them.`,
              });
            }
          } else {
            restoreRedoOnError();
          }
        }, restoreRedoOnError);
        break;
      }
      case 'erase': {
        const toDeleteIds = action.elementsBefore.map((el) => el.id).filter((id) => existingIds.has(id));
        const recreateAfterElements = () => {
          (action.elementsAfter || [])
            .filter((el) => !existingIds.has(el.id))
            .forEach((element) => {
              const cleanElement = { ...element };
            delete cleanElement._layerIndex;
            emitWithRecovery(socket, EVENTS.ELEMENT_CREATE, { element: cleanElement, tabId: targetTabId }, (res) => {
              if (res && res.success) {
                setTabs((prev) =>
                  prev.map((t) =>
                    t.id === targetTabId
                      ? {
                          ...t,
                          elements: [...t.elements.filter((el) => el.id !== cleanElement.id), cleanElement],
                        }
                      : t
                  )
                );
              } else {
                restoreRedoOnError();
              }
            }, restoreRedoOnError);
          });
        };

        if (toDeleteIds.length === 0) {
          recreateAfterElements();
          break;
        }

        emitWithRecovery(socket, EVENTS.ELEMENT_DELETE, { elementIds: toDeleteIds, tabId: targetTabId }, (res) => {
          if (res && res.success) {
            const deletedIds = Array.isArray(res.deletedIds) ? res.deletedIds : toDeleteIds;
            setTabs((prev) =>
              prev.map((t) => {
                if (t.id !== targetTabId) return t;
                return {
                  ...t,
                  elements: t.elements.filter((el) => !deletedIds.includes(el.id)),
                };
              })
            );
            setSelectedElementIds((prev) => prev.filter((id) => !deletedIds.includes(id)));
            if (deletedIds.length < toDeleteIds.length) {
              const skippedCount = toDeleteIds.length - deletedIds.length;
              notify({
                type: 'info',
                message: skippedCount === 1
                  ? '1 item could not be redone because someone else is editing it.'
                  : `${skippedCount} items could not be redone because someone else is editing them.`,
              });
            }

            recreateAfterElements();
          } else {
            restoreRedoOnError();
          }
        }, restoreRedoOnError);
        break;
      }
      case 'reorder': {
        emitWithRecovery(socket, EVENTS.ELEMENTS_REORDER, { orderedIds: action.orderedIdsAfter, tabId: targetTabId }, (res) => {
          if (res && res.success) {
            setTabs((prev) =>
              prev.map((t) => {
                if (t.id !== targetTabId) return t;
                const elementMap = new Map(t.elements.map((el) => [el.id, el]));
                const sorted = [];
                action.orderedIdsAfter.forEach((id) => {
                  if (elementMap.has(id)) {
                    sorted.push(elementMap.get(id));
                  }
                });
                t.elements.forEach((el) => {
                  if (!action.orderedIdsAfter.includes(el.id)) {
                    sorted.push(el);
                  }
                });
                return {
                  ...t,
                  elements: sorted,
                };
              })
            );
          } else {
            restoreRedoOnError();
          }
        }, restoreRedoOnError);
        break;
      }
      default:
        console.warn('Unknown redo action type:', action.type);
    }

    setHistory((prev) => [action, ...prev]);
    setRedoStack((prev) => prev.slice(1));
  }, [redoStack, tabs, activeTabId, setActiveTabId, setTabs, setSelectedElementIds, pruneTabHistory, notify]);

  const value = {
    history,
    setHistory,
    redoStack,
    setRedoStack,
    pushHistoryAction,
    handleUndo,
    handleRedo,
    clearHistory,
    pruneTabHistory
  };

  // eslint-disable-next-line react-hooks/refs
  return createElement(HistoryContext.Provider, { value }, children);
}

/**
 * Hook to consume the History state store context.
 * @returns {object} The History state store values and setters.
 */
export function useHistoryStore() {
  const context = useContext(HistoryContext);
  if (!context) {
    throw new Error('useHistoryStore must be used within a HistoryProvider');
  }
  return context;
}
