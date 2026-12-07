import { EVENTS } from '../../../../shared/protocol.js';
import { useCallback, useEffect, useRef } from 'react';
import { getSocket } from '../../lib/socket.js';
import { emitSocketRequest } from '../../lib/socketRequest.js';
import { mergeElement } from '../../lib/mergeElement.js';
import { useCanvasStore } from '../../state/canvasStore.js';
import { useSelectionStore } from '../../state/selectionStore.js';
import { useHistoryStore } from '../../state/historyStore.js';
import { useNotificationStore } from '../../state/notificationStore.js';

/**
 * Hook to manage element selections, transformations, deletions, and lock toggles.
 * @param {object} currentUser - The current logged in user object.
 * @returns {object} Action handlers for selection.
 */
export function useSelectionActions(currentUser) {
  const {
    setTabs,
    tabsRef,
    activeTabId,
    elements,
    locks,
    setLocks
  } = useCanvasStore();

  const {
    selectedElementIds,
    setSelectedElementIds,
    isInspectorFocused,
    setIsInspectorFocused,
    inspectorLockRef,
    originalInspectorElementsRef,
    canvasActiveLockIdsRef
  } = useSelectionStore();

  const { pushHistoryAction } = useHistoryStore();
  const { notify, confirm } = useNotificationStore();

  const elementsRef = useRef(elements);
  const locksRef = useRef(locks);
  const selectedElementIdsRef = useRef(selectedElementIds);
  const activeTabIdRef = useRef(activeTabId);
  const currentUserRef = useRef(currentUser);
  const isInspectorFocusedRef = useRef(isInspectorFocused);
  const lockRequestIdRef = useRef(0);
  const hasPendingLockRef = useRef(false);
  const isSliderDragRef = useRef(false);
  const inspectorWantedIdsRef = useRef([]);
  const inspectorLockedIdsRef = useRef([]);
  const inspectorLockTabIdRef = useRef(null);
  const pendingGroupedUpdatesRef = useRef([]);
  const endTransformRef = useRef(null);

  useEffect(() => {
    elementsRef.current = elements;
  }, [elements]);

  const getCurrentElements = useCallback((targetTabId = activeTabIdRef.current) => {
    if (tabsRef?.current) {
      const tab = tabsRef.current.find((t) => t.id === targetTabId) || tabsRef.current[0];
      if (tab && Array.isArray(tab.elements)) {
        return tab.elements;
      }
    }
    return elementsRef.current || [];
  }, [tabsRef]);

  useEffect(() => {
    locksRef.current = locks;
  }, [locks]);

  useEffect(() => {
    selectedElementIdsRef.current = selectedElementIds;
  }, [selectedElementIds]);

  useEffect(() => {
    activeTabIdRef.current = activeTabId;
  }, [activeTabId]);

  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  useEffect(() => {
    isInspectorFocusedRef.current = isInspectorFocused;
  }, [isInspectorFocused]);

  const handleStartInspectorTransform = useCallback((opts = null) => {
    const isSlider = Boolean(opts && typeof opts === 'object' && opts.isSlider === true && !opts.nativeEvent);
    if (isSlider && typeof document !== 'undefined') {
      const activeEl = document.activeElement;
      const isEditableInput =
        activeEl &&
        typeof activeEl.blur === 'function' &&
        (activeEl.tagName === 'TEXTAREA' || (activeEl.tagName === 'INPUT' && activeEl.type !== 'range'));
      if (isEditableInput) {
        activeEl.blur();
      }
    }

    const socket = getSocket();
    if (!socket || !socket.connected) {
      if (isSlider) {
        isSliderDragRef.current = false;
      }
      return;
    }

    const targetTabId = activeTabIdRef.current;
    const currentEls = getCurrentElements(targetTabId);
    const allowedIds = Array.isArray(opts?.targetIds) ? new Set(opts.targetIds) : null;
    const unlockedIds = selectedElementIdsRef.current.filter((id) => {
      if (allowedIds && !allowedIds.has(id)) return false;
      const el = currentEls.find((item) => item.id === id);
      if (!el || el.properties?.locked) return false;
      const lockHolderId = locksRef.current[id];
      return !lockHolderId || lockHolderId === currentUserRef.current?.id;
    });

    if (unlockedIds.length === 0) {
      if (isSlider) {
        isSliderDragRef.current = false;
      }
      return;
    }

    if (isSlider) {
      isSliderDragRef.current = true;
    } else {
      isSliderDragRef.current = false;
      isInspectorFocusedRef.current = true;
      setIsInspectorFocused(true);
    }
    const reqId = ++lockRequestIdRef.current;
    hasPendingLockRef.current = true;
    inspectorWantedIdsRef.current = unlockedIds;
    inspectorLockTabIdRef.current = targetTabId;
    pendingGroupedUpdatesRef.current = [];

    originalInspectorElementsRef.current = unlockedIds
      .map((id) => currentEls.find((item) => item.id === id))
      .filter(Boolean)
      .map((el) => JSON.parse(JSON.stringify(el)));

    socket.emit(EVENTS.ELEMENT_LOCK, { elementIds: unlockedIds, tabId: targetTabId }, (res) => {
      if (lockRequestIdRef.current !== reqId) {
        if (res && res.success && res.lockedIds?.length > 0) {
          const hasActiveSessionOnTab =
            (hasPendingLockRef.current || inspectorLockRef.current || isInspectorFocusedRef.current || isSliderDragRef.current) &&
            inspectorLockTabIdRef.current === targetTabId;
          const protectedIds = hasActiveSessionOnTab
            ? new Set([...inspectorWantedIdsRef.current, ...inspectorLockedIdsRef.current])
            : new Set();
          const idsToUnlock = res.lockedIds.filter((id) => !protectedIds.has(id));
          if (idsToUnlock.length > 0 && socket.connected) {
            socket.emit(EVENTS.ELEMENT_UNLOCK, { elementIds: idsToUnlock, tabId: targetTabId });
          }
        }
        return;
      }
      hasPendingLockRef.current = false;
      if (res && res.success) {
        const acquiredIds = res.lockedIds && res.lockedIds.length > 0 ? res.lockedIds : unlockedIds;
        inspectorLockRef.current = true;
        inspectorWantedIdsRef.current = acquiredIds;
        inspectorLockedIdsRef.current = acquiredIds;
        if (acquiredIds.length < unlockedIds.length) {
          originalInspectorElementsRef.current = originalInspectorElementsRef.current.filter((el) =>
            acquiredIds.includes(el.id)
          );
          const skippedCount = unlockedIds.length - acquiredIds.length;
          notify({
            type: 'info',
            message: skippedCount === 1
              ? '1 item is being edited by someone else.'
              : `${skippedCount} items are being edited by someone else.`,
            duration: 2400,
          });
        }
        setLocks((prev) => {
          const next = { ...prev };
          acquiredIds.forEach((id) => {
            next[id] = currentUserRef.current?.id;
          });
          return next;
        });
      } else {
        isSliderDragRef.current = false;
        inspectorWantedIdsRef.current = [];
        inspectorLockedIdsRef.current = [];
        inspectorLockTabIdRef.current = null;
        isInspectorFocusedRef.current = false;
        setIsInspectorFocused(false);
      }
    });
  }, [setLocks, setIsInspectorFocused, inspectorLockRef, originalInspectorElementsRef, notify, getCurrentElements]);

  const handleEndInspectorTransform = useCallback((opts = null) => {
    const isFocusEnd = Boolean(
      opts && typeof opts === 'object' && (opts.source === 'focus' || opts.type === 'blur')
    );
    if (isFocusEnd && isSliderDragRef.current) {
      return;
    }

    isInspectorFocusedRef.current = false;
    setIsInspectorFocused(false);
    isSliderDragRef.current = false;
    lockRequestIdRef.current += 1;
    const hadPendingLock = hasPendingLockRef.current;
    const pendingUpdates = [...pendingGroupedUpdatesRef.current];
    hasPendingLockRef.current = false;
    if (!inspectorLockRef.current && !hadPendingLock && pendingUpdates.length === 0) {
      inspectorWantedIdsRef.current = [];
      inspectorLockTabIdRef.current = null;
      return;
    }

    const hadLock = inspectorLockRef.current;
    const activeIds = inspectorLockedIdsRef.current.length > 0
      ? inspectorLockedIdsRef.current
      : selectedElementIdsRef.current.filter((id) => locksRef.current[id] === currentUserRef.current?.id);
    const sessionTabId = inspectorLockTabIdRef.current || activeTabIdRef.current;
    const sessionOriginals = originalInspectorElementsRef.current;
    const currentElsAtEnd = getCurrentElements(sessionTabId);
    const sessionSnapshotAfter = sessionOriginals
      .map((orig) => currentElsAtEnd.find((item) => item.id === orig.id))
      .filter(Boolean)
      .map((el) => JSON.parse(JSON.stringify(el)));

    inspectorLockRef.current = false;
    inspectorWantedIdsRef.current = [];
    inspectorLockedIdsRef.current = [];
    inspectorLockTabIdRef.current = null;
    originalInspectorElementsRef.current = [];
    pendingGroupedUpdatesRef.current = [];

    const finalizeSession = (updateResults = null) => {
      const currentEls = getCurrentElements(sessionTabId);
      const isSameTab = activeTabIdRef.current === sessionTabId;
      const latestSocket = getSocket();
      const hasNewerSessionOnTab =
        (hasPendingLockRef.current || inspectorLockRef.current || isInspectorFocusedRef.current || isSliderDragRef.current) &&
        inspectorLockTabIdRef.current === sessionTabId;
      const canvasProtectedIds =
        canvasActiveLockIdsRef?.current?.tabId === sessionTabId ? canvasActiveLockIdsRef.current.ids : null;
      const hasCanvasDragOverlap = Boolean(
        canvasProtectedIds && activeIds.some((id) => canvasProtectedIds.has(id))
      );
      const protectedIds = new Set([
        ...(hasNewerSessionOnTab ? [...inspectorWantedIdsRef.current, ...inspectorLockedIdsRef.current] : []),
        ...(canvasProtectedIds ? [...canvasProtectedIds] : []),
      ]);
      const idsToUnlock = activeIds.filter((id) => !protectedIds.has(id));

      if (hadLock && isSameTab && idsToUnlock.length > 0) {
        setLocks((prev) => {
          const next = { ...prev };
          idsToUnlock.forEach((id) => {
            delete next[id];
          });
          return next;
        });
      }
      if (latestSocket && latestSocket.connected && hadLock && idsToUnlock.length > 0) {
        latestSocket.emit(EVENTS.ELEMENT_UNLOCK, { elementIds: idsToUnlock, tabId: sessionTabId });
      }

      const allUpdatesFailed =
        Array.isArray(updateResults) &&
        updateResults.length > 0 &&
        updateResults.every((ok) => ok === false);

      if (!allUpdatesFailed && isSameTab && sessionOriginals.length > 0) {
        const currentElements = (hasNewerSessionOnTab || hasCanvasDragOverlap)
          ? sessionSnapshotAfter.filter((el) => currentEls.some((item) => item.id === el.id))
          : sessionOriginals
              .map((orig) => currentEls.find((item) => item.id === orig.id))
              .filter(Boolean)
              .map((el) => JSON.parse(JSON.stringify(el)));

        const survivingBefore = sessionOriginals.filter((before) =>
          currentElements.some((after) => after.id === before.id)
        );

        const changed = survivingBefore.some((before) => {
          const after = currentElements.find((a) => a.id === before.id);
          if (!after) return false;
          return (
            before.x !== after.x ||
            before.y !== after.y ||
            before.width !== after.width ||
            before.height !== after.height ||
            (before.properties?.rotation || 0) !== (after.properties?.rotation || 0) ||
            before.type !== after.type ||
            JSON.stringify(before.properties) !== JSON.stringify(after.properties)
          );
        });

        if (survivingBefore.length > 0 && changed) {
          pushHistoryAction({
            type: 'transform',
            elementsBefore: survivingBefore,
            elementsAfter: currentElements,
            tabId: sessionTabId,
          });
        }
      }
    };

    if (pendingUpdates.length > 0) {
      Promise.all(pendingUpdates).then((results) => finalizeSession(results));
    } else {
      finalizeSession();
    }
  }, [pushHistoryAction, setLocks, setIsInspectorFocused, inspectorLockRef, originalInspectorElementsRef, canvasActiveLockIdsRef, getCurrentElements]);

  useEffect(() => {
    endTransformRef.current = handleEndInspectorTransform;
  }, [handleEndInspectorTransform]);

  const handleInspectorChange = useCallback(
    (updatesMap, opts = null) => {
      const socket = getSocket();
      if (!socket || !socket.connected) {
        notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
        return false;
      }

      const currentEls = getCurrentElements();
      const candidateIds = Array.isArray(opts?.targetIds)
        ? selectedElementIds.filter((id) => opts.targetIds.includes(id))
        : selectedElementIds;
      const activeIds = candidateIds.filter((id) => {
        const el = currentEls.find((item) => item.id === id);
        if (!el || el.properties?.locked) return false;
        return locks[id] === currentUser?.id || !locks[id];
      });

      if (activeIds.length === 0) {
        const hasBoardLocked = candidateIds.some(
          (id) => currentEls.find((item) => item.id === id)?.properties?.locked
        );
        notify({
          type: hasBoardLocked ? 'warning' : 'info',
          message: hasBoardLocked
            ? (candidateIds.length === 1
                ? 'This item is locked — unlock it in Layers first.'
                : 'Selected items are locked — unlock them in Layers first.')
            : (candidateIds.length === 1
                ? 'Someone else is editing this item.'
                : 'Someone else is editing those items.'),
        });
        return false;
      }

      const elementsSnapshot = JSON.parse(JSON.stringify(currentEls));
      const isGroupedSession = inspectorLockRef.current || hasPendingLockRef.current;
      const elementsBefore = !isGroupedSession
        ? activeIds
            .map((id) => currentEls.find((item) => item.id === id))
            .filter(Boolean)
            .map((el) => JSON.parse(JSON.stringify(el)))
        : null;

      const batch = activeIds
        .map((id) => {
          const el = currentEls.find((item) => item.id === id);
          const updates = typeof updatesMap === 'function' ? updatesMap(el) : updatesMap;
          return updates && Object.keys(updates).length > 0 ? { elementId: id, updates } : null;
        })
        .filter(Boolean);
      if (batch.length === 0) return false;

      const nextElements = currentEls.map((el) => {
        const match = batch.find((b) => b.elementId === el.id);
        return match ? mergeElement(el, match.updates) : el;
      });
      elementsRef.current = nextElements;

      setTabs((prev) =>
        prev.map((t) => (t.id === activeTabId ? { ...t, elements: nextElements } : t))
      );

      const ungroupedHistoryAction = !isGroupedSession && elementsBefore && elementsBefore.length > 0
        ? (() => {
            const elementsAfter = elementsBefore.map((before) => {
              const match = batch.find((b) => b.elementId === before.id);
              return match ? mergeElement(before, match.updates) : before;
            });
            const hasChanged = elementsBefore.some((before) => {
              const after = elementsAfter.find((a) => a.id === before.id);
              if (!after) return true;
              return (
                before.type !== after.type ||
                before.width !== after.width ||
                before.height !== after.height ||
                JSON.stringify(before.properties) !== JSON.stringify(after.properties)
              );
            });
            return hasChanged
              ? {
                  type: 'transform',
                  elementsBefore,
                  elementsAfter,
                  tabId: activeTabId,
                }
              : null;
          })()
        : null;

      const updatePromise = new Promise((resolve) => {
        let settled = false;
        let timerId = null;
        const rollbackBatchIds = (idSet) => {
          const snapshotById = new Map(elementsSnapshot.map((el) => [el.id, el]));
          setTabs((prev) =>
            prev.map((t) => {
              if (t.id !== activeTabId) return t;
              const reconciledElements = (t.elements || []).map((el) =>
                idSet.has(el.id) ? (snapshotById.get(el.id) || el) : el
              );
              if (activeTabIdRef.current === activeTabId) {
                elementsRef.current = reconciledElements;
              }
              return { ...t, elements: reconciledElements };
            })
          );
        };
        const abortUpdate = (reason) => {
          if (settled) return;
          settled = true;
          if (timerId) clearTimeout(timerId);
          socket.off?.(EVENTS.DISCONNECT, onDisconnect);
          rollbackBatchIds(new Set(batch.map((b) => b.elementId)));
          notify({
            type: reason === 'disconnect' ? 'warning' : 'error',
            message: reason === 'disconnect' ? 'Offline — waiting to reconnect.' : 'Update timed out. Please try again.',
          });
          resolve(false);
        };
        const onDisconnect = () => abortUpdate('disconnect');
        timerId = setTimeout(() => abortUpdate('timeout'), 8000);
        if (typeof socket.once === 'function') {
          socket.once(EVENTS.DISCONNECT, onDisconnect);
        } else {
          socket.on?.(EVENTS.DISCONNECT, onDisconnect);
        }

        socket.emit(EVENTS.ELEMENT_UPDATE, { batch, tabId: activeTabId }, (res) => {
          if (settled) return;
          settled = true;
          if (timerId) clearTimeout(timerId);
          socket.off?.(EVENTS.DISCONNECT, onDisconnect);

          if (res && res.success === false) {
            rollbackBatchIds(new Set(batch.map((b) => b.elementId)));
            notify({ type: 'error', message: res.error || "Couldn't update item." });
            resolve(false);
            return;
          }
          if (res && Array.isArray(res.elements) && res.elements.length < batch.length) {
            const updatedIdSet = new Set(res.elements.map((el) => el.id));
            const rejectedIdSet = new Set(batch.map((b) => b.elementId).filter((id) => !updatedIdSet.has(id)));
            if (rejectedIdSet.size > 0) {
              rollbackBatchIds(rejectedIdSet);
              notify({
                type: 'info',
                message: rejectedIdSet.size === 1
                  ? '1 item could not be updated because someone else is editing it.'
                  : `${rejectedIdSet.size} items could not be updated because someone else is editing them.`,
              });
            }
            if (ungroupedHistoryAction) {
              const filteredBefore = ungroupedHistoryAction.elementsBefore.filter((el) => updatedIdSet.has(el.id));
              const filteredAfter = ungroupedHistoryAction.elementsAfter.filter((el) => updatedIdSet.has(el.id));
              if (filteredBefore.length > 0 && filteredAfter.length > 0) {
                pushHistoryAction({
                  ...ungroupedHistoryAction,
                  elementsBefore: filteredBefore,
                  elementsAfter: filteredAfter,
                });
              }
            }
            resolve(true);
            return;
          }
          if (ungroupedHistoryAction) {
            pushHistoryAction(ungroupedHistoryAction);
          }
          resolve(true);
        });
      });
      if (isGroupedSession) {
        pendingGroupedUpdatesRef.current.push(updatePromise);
      }
      return true;
    },
    [selectedElementIds, locks, currentUser, setTabs, activeTabId, inspectorLockRef, pushHistoryAction, notify, getCurrentElements]
  );

  const handleToggleSelectionLock = useCallback((elementId) => {
    const socket = getSocket();
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return;
    }

    const lockHolderId = locks[elementId];
    if (lockHolderId && lockHolderId !== currentUser?.id) {
      notify({ type: 'info', message: 'Someone else is editing this item.' });
      return;
    }

    const currentEls = getCurrentElements();
    const el = currentEls.find((item) => item.id === elementId);
    if (!el) return;

    const currentlyLocked = !!el.properties?.locked;
    const nextLocked = !currentlyLocked;
    const targetTabId = activeTabId;

    elementsRef.current = currentEls.map((item) =>
      item.id === elementId ? mergeElement(item, { properties: { locked: nextLocked } }) : item
    );

    setTabs((prev) =>
      prev.map((t) => {
        if (t.id !== targetTabId) return t;
        return {
          ...t,
          elements: t.elements.map((item) =>
            item.id === elementId
              ? mergeElement(item, { properties: { locked: nextLocked } })
              : item
          )
        };
      })
    );

    if (nextLocked) {
      setSelectedElementIds((prev) => prev.filter((id) => id !== elementId));
    }

    const updates = {
      properties: {
        locked: nextLocked,
      },
    };
    emitSocketRequest(
      socket,
      EVENTS.ELEMENT_UPDATE,
      { batch: [{ elementId, updates }], tabId: targetTabId },
      (res) => {
        if (!res || res.success === false) {
          if (activeTabIdRef.current === targetTabId && Array.isArray(elementsRef.current)) {
            elementsRef.current = elementsRef.current.map((item) =>
              item.id === elementId
                ? mergeElement(item, { properties: { locked: currentlyLocked } })
                : item
            );
          }
          setTabs((prev) =>
            prev.map((t) => {
              if (t.id !== targetTabId) return t;
              return {
                ...t,
                elements: t.elements.map((item) =>
                  item.id === elementId
                    ? mergeElement(item, { properties: { locked: currentlyLocked } })
                    : item
                ),
              };
            })
          );
          notify(
            res?.disconnected
              ? { type: 'warning', message: 'Offline — waiting to reconnect.' }
              : { type: 'error', message: res?.error || "Couldn't update item lock." }
          );
        }
      }
    );
  }, [locks, currentUser, setSelectedElementIds, setTabs, activeTabId, notify, getCurrentElements]);

  const handleDeleteSelected = useCallback(() => {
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
      return !lockHolderId || lockHolderId === currentUser?.id;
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
        const el = elements.find((item) => item.id === id);
        if (!el) return null;
        const index = elements.findIndex((item) => item.id === id);
        return {
          ...JSON.parse(JSON.stringify(el)),
          _layerIndex: index !== -1 ? index : undefined,
        };
      })
      .filter(Boolean);

    emitSocketRequest(socket, EVENTS.ELEMENT_DELETE, { elementIds: unlockedIds, tabId: activeTabId }, (res) => {
      const actualDeletedIds = Array.isArray(res?.deletedIds)
        ? res.deletedIds
        : (res && res.success ? unlockedIds : []);
      const missingIds = Array.isArray(res?.missingIds) ? res.missingIds : [];
      const boardLockedIds = Array.isArray(res?.boardLockedIds) ? res.boardLockedIds : [];
      const deletedSet = new Set(actualDeletedIds);
      const removeLocalSet = new Set([...actualDeletedIds, ...missingIds]);

      if (removeLocalSet.size > 0) {
        setTabs((prev) =>
          prev.map((t) => {
            if (t.id !== activeTabId) return t;
            return {
              ...t,
              elements: t.elements.filter((el) => !removeLocalSet.has(el.id)),
            };
          })
        );
        setSelectedElementIds((prev) => prev.filter((id) => !removeLocalSet.has(id)));
      }

      if (res && res.success) {
        const actualElementsToDelete = elementsToDelete.filter((el) => deletedSet.has(el.id));
        if (actualDeletedIds.length > 0) {
          pushHistoryAction({
            type: 'delete',
            elements: actualElementsToDelete,
            tabId: activeTabId,
          });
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
  }, [selectedElementIds, elements, locks, currentUser, pushHistoryAction, setSelectedElementIds, setTabs, activeTabId, notify]);

  const handleClearDrawings = useCallback(async () => {
    const initialSocket = getSocket();
    if (!initialSocket || !initialSocket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return;
    }

    const unlockableDrawingElements = elements
      .filter((el) => el.type === 'path' && !el.properties?.locked)
      .filter((el) => {
        const lockHolderId = locks[el.id];
        return !lockHolderId || lockHolderId === currentUser?.id;
      });

    if (unlockableDrawingElements.length === 0) {
      notify({ type: 'info', message: 'No unlocked drawings on this board.' });
      return;
    }

    const count = unlockableDrawingElements.length;
    const confirmed = await confirm({
      title: 'Clear drawings?',
      message: `Clear ${count === 1 ? '1 unlocked drawing' : `all ${count} unlocked drawings`} on this board? You can undo this with Ctrl+Z.`,
      confirmLabel: 'Clear drawings',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!confirmed) return;

    const socket = getSocket();
    if (socket && socket.connected) {
      const unlockableDrawingIds = unlockableDrawingElements.map((el) => el.id);
      const elementsToDelete = unlockableDrawingElements.map((el) => {
        const index = elements.findIndex((item) => item.id === el.id);
        return {
          ...JSON.parse(JSON.stringify(el)),
          _layerIndex: index !== -1 ? index : undefined,
        };
      });

      emitSocketRequest(socket, EVENTS.ELEMENT_DELETE, { elementIds: unlockableDrawingIds, tabId: activeTabId }, (res) => {
        const actualDeletedIds = Array.isArray(res?.deletedIds)
          ? res.deletedIds
          : (res && res.success ? unlockableDrawingIds : []);
        const missingIds = Array.isArray(res?.missingIds) ? res.missingIds : [];
        const boardLockedIds = Array.isArray(res?.boardLockedIds) ? res.boardLockedIds : [];
        const deletedSet = new Set(actualDeletedIds);
        const removeLocalSet = new Set([...actualDeletedIds, ...missingIds]);

        if (removeLocalSet.size > 0) {
          setTabs((prev) =>
            prev.map((t) => {
              if (t.id !== activeTabId) return t;
              return {
                ...t,
                elements: t.elements.filter((el) => !removeLocalSet.has(el.id)),
              };
            })
          );
          setSelectedElementIds((prev) => prev.filter((id) => !removeLocalSet.has(id)));
        }

        if (res && res.success) {
          const actualElementsToDelete = elementsToDelete.filter((el) => deletedSet.has(el.id));
          if (actualDeletedIds.length > 0) {
            pushHistoryAction({
              type: 'delete',
              elements: actualElementsToDelete,
              tabId: activeTabId,
            });
            notify({
              type: 'info',
              message: actualDeletedIds.length === 1 ? 'Cleared 1 drawing.' : `Cleared ${actualDeletedIds.length} drawings.`,
              duration: 2500,
            });
          }
          const skippedLockedCount = Array.isArray(res.lockedByOtherIds)
            ? res.lockedByOtherIds.length
            : Math.max(0, unlockableDrawingIds.length - actualDeletedIds.length - missingIds.length - boardLockedIds.length);
          if (skippedLockedCount > 0) {
            notify({
              type: 'info',
              message: skippedLockedCount === 1
                ? '1 drawing could not be cleared because someone else is editing it.'
                : `${skippedLockedCount} drawings could not be cleared because someone else is editing them.`,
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
                ? 'Someone else is editing this drawing.'
                : 'Someone else is editing those drawings.',
            });
          } else if (boardLockedIds.length > 0) {
            notify({
              type: 'warning',
              message: 'Locked drawings were skipped.',
            });
          } else {
            notify({ type: 'error', message: "Couldn't clear drawings." });
          }
        }
      });
    } else {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
    }
  }, [elements, locks, currentUser, setSelectedElementIds, pushHistoryAction, setTabs, activeTabId, confirm, notify]);

  const resetInspectorSession = useCallback(() => {
    isInspectorFocusedRef.current = false;
    setIsInspectorFocused(false);
    isSliderDragRef.current = false;
    hasPendingLockRef.current = false;
    lockRequestIdRef.current += 1;
    inspectorLockRef.current = false;
    inspectorWantedIdsRef.current = [];
    inspectorLockedIdsRef.current = [];
    inspectorLockTabIdRef.current = null;
    originalInspectorElementsRef.current = [];
    pendingGroupedUpdatesRef.current = [];
  }, [setIsInspectorFocused, inspectorLockRef, originalInspectorElementsRef]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    socket.on?.(EVENTS.DISCONNECT, resetInspectorSession);
    socket.on?.(EVENTS.ROOM_STATE_LOADED, resetInspectorSession);
    return () => {
      socket.off?.(EVENTS.DISCONNECT, resetInspectorSession);
      socket.off?.(EVENTS.ROOM_STATE_LOADED, resetInspectorSession);
    };
  }, [resetInspectorSession]);

  // End orphaned inspector focus/locks when selected items disappear remotely
  useEffect(() => {
    if (!isInspectorFocusedRef.current && !inspectorLockRef.current && !hasPendingLockRef.current && !isSliderDragRef.current) {
      return;
    }
    const elementIdSet = new Set(elements.map((el) => el.id));
    const hasAnySelectedPresent = selectedElementIds.some((id) => elementIdSet.has(id));
    const hasLockedPresent =
      inspectorLockedIdsRef.current.length === 0 ||
      inspectorLockedIdsRef.current.some((id) => elementIdSet.has(id) && selectedElementIds.includes(id));
    if (!hasAnySelectedPresent || !hasLockedPresent) {
      handleEndInspectorTransform();
    }
  }, [selectedElementIds, elements, handleEndInspectorTransform, inspectorLockRef]);

  // Cleanup inspector locks on true unmount only
  useEffect(() => {
    return () => {
      if (inspectorLockRef.current || hasPendingLockRef.current || isSliderDragRef.current) {
        endTransformRef.current?.();
      }
    };
  }, [inspectorLockRef]);

  // Global pointerup to release slider drags if mouse leaves slider
  useEffect(() => {
    const handleGlobalPointerUp = () => {
      if ((inspectorLockRef.current || hasPendingLockRef.current || isSliderDragRef.current) && (isSliderDragRef.current || !isInspectorFocusedRef.current)) {
        handleEndInspectorTransform();
      }
    };
    window.addEventListener('pointerup', handleGlobalPointerUp);
    return () => window.removeEventListener('pointerup', handleGlobalPointerUp);
  }, [handleEndInspectorTransform, inspectorLockRef]);

  return {
    handleStartInspectorTransform,
    handleEndInspectorTransform,
    handleInspectorChange,
    handleToggleSelectionLock,
    handleDeleteSelected,
    handleClearDrawings
  };
}
