import { EVENTS } from '../../../../shared/protocol.js';
import { useCallback, useEffect, useRef } from 'react';
import { getSocket } from '../../lib/socket.js';
import { emitSocketRequest } from '../../lib/socketRequest.js';
import { newElementId } from '../../lib/ids.js';
import { getFullUrl } from '../../lib/url.js';
import { useCanvasStore } from '../../state/canvasStore.js';
import { useHistoryStore } from '../../state/historyStore.js';
import { useSelectionStore } from '../../state/selectionStore.js';
import { useUploadStore } from '../../state/uploadStore.js';
import { useUiStore } from '../../state/uiStore.js';
import { useNotificationStore } from '../../state/notificationStore.js';

/**
 * Hook to manage element spawning, layer ordering, and drag-reordering.
 * @returns {object} The action handlers.
 */
export function useElementActions() {
  const { elements, setElements, setTabs, activeTabId, locks = {} } = useCanvasStore();
  const { pushHistoryAction } = useHistoryStore();
  const { selectedElementIds, setSelectedElementIds } = useSelectionStore();
  const { activeVirtualDimensions, viewportCenterRef, activeTool, setActiveTool } = useUiStore();
  const { notify } = useNotificationStore();
  const {
    draggedElementId,
    setDraggedElementId,
    setDragOverElementId,
    currentRoomId,
  } = useUploadStore();
  const isMountedRef = useRef(true);
  const currentRoomIdRef = useRef(currentRoomId);
  useEffect(() => {
    currentRoomIdRef.current = currentRoomId;
  }, [currentRoomId]);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);
  const activeTabIdRef = useRef(activeTabId);
  useEffect(() => {
    activeTabIdRef.current = activeTabId;
  }, [activeTabId]);

  const handleSpawnShape = useCallback(
    (type, fill, stroke, additionalProps = {}, customX, customY) => {
      const socket = getSocket();
      if (!socket || !socket.connected) {
        notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
        return;
      }

      const w = (type === 'circle' || type === 'star' || type === 'hexagon') ? 100 : 120;
      const h = 100;
      const viewportCenter = viewportCenterRef?.current;
      const defaultCenterX = Number.isFinite(viewportCenter?.x)
        ? viewportCenter.x
        : (activeVirtualDimensions?.width ? activeVirtualDimensions.width / 2 : 500);
      const defaultCenterY = Number.isFinite(viewportCenter?.y)
        ? viewportCenter.y
        : (activeVirtualDimensions?.height ? activeVirtualDimensions.height / 2 : 500);
      const spawnX = (customX !== undefined) ? customX - w / 2 : Math.round(defaultCenterX - w / 2 + (Math.random() - 0.5) * 60);
      const spawnY = (customY !== undefined) ? customY - h / 2 : Math.round(defaultCenterY - h / 2 + (Math.random() - 0.5) * 60);

      const id = newElementId();
      const element = {
        id,
        type,
        x: spawnX,
        y: spawnY,
        width: w,
        height: h,
        properties: {
          fill,
          stroke,
          strokeWidth: additionalProps.strokeWidth !== undefined ? additionalProps.strokeWidth : 2,
          fillOpacity: additionalProps.fillOpacity !== undefined ? additionalProps.fillOpacity : 1,
          strokeOpacity: additionalProps.strokeOpacity !== undefined ? additionalProps.strokeOpacity : 1,
          strokeEnabled: additionalProps.strokeEnabled !== undefined ? additionalProps.strokeEnabled : true,
          rotation: 0,
        },
      };

      const targetTabId = activeTabId;
      const updateTabElements = (updater) => {
        if (typeof setTabs === 'function') {
          setTabs((prev) =>
            prev.map((t) =>
              t.id === targetTabId ? { ...t, elements: updater(t.elements || []) } : t
            )
          );
        } else if (activeTabIdRef.current === targetTabId) {
          setElements(updater);
        }
      };

      updateTabElements((prev) => [...prev, element]);
      setSelectedElementIds([id]);
      if (activeTool === 'pen' || activeTool === 'eraser' || activeTool === 'measure') {
        setActiveTool('select');
      }

      emitSocketRequest(socket, EVENTS.ELEMENT_CREATE, { element, tabId: targetTabId }, (response) => {
        if (!response || !response.success) {
          updateTabElements((prev) => prev.filter((el) => el.id !== id));
          setSelectedElementIds((prev) => prev.filter((selId) => selId !== id));
          if (response?.error) {
            console.error('Failed to create shape element:', response.error);
          }
          notify(
            response?.disconnected
              ? { type: 'warning', message: 'Offline — waiting to reconnect.' }
              : { type: 'error', message: "Couldn't add shape to the board." }
          );
        } else {
          pushHistoryAction({
            type: 'create',
            elements: [element],
            tabId: targetTabId,
          });
        }
      });
    },
    [setElements, setTabs, setSelectedElementIds, activeTool, setActiveTool, pushHistoryAction, activeTabId, activeVirtualDimensions, viewportCenterRef, notify]
  );

  const handleSpawnImage = useCallback(
    (url, customX, customY) => {
      const socket = getSocket();
      if (!socket || !socket.connected) {
        notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
        return;
      }

      const targetTabId = activeTabId;
      const originRoomId = currentRoomIdRef.current;
      const updateTabElements = (updater) => {
        if (typeof setTabs === 'function') {
          setTabs((prev) =>
            prev.map((t) =>
              t.id === targetTabId ? { ...t, elements: updater(t.elements || []) } : t
            )
          );
        } else if (activeTabIdRef.current === targetTabId) {
          setElements(updater);
        }
      };

      const img = new Image();
      let settled = false;

      const spawnWithDimensions = (w, h) => {
        if (!isMountedRef.current || currentRoomIdRef.current !== originRoomId) {
          return;
        }
        const currentSocket = getSocket();
        if (!currentSocket || !currentSocket.connected) {
          notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
          return;
        }
        const id = newElementId();
        let spawnX, spawnY;

        if (customX !== undefined && customY !== undefined) {
          spawnX = customX - w / 2;
          spawnY = customY - h / 2;
        } else {
          const viewportCenter = viewportCenterRef?.current;
          const defaultCenterX = Number.isFinite(viewportCenter?.x)
            ? viewportCenter.x
            : (activeVirtualDimensions?.width ? activeVirtualDimensions.width / 2 : 500);
          const defaultCenterY = Number.isFinite(viewportCenter?.y)
            ? viewportCenter.y
            : (activeVirtualDimensions?.height ? activeVirtualDimensions.height / 2 : 500);
          spawnX = Math.round(defaultCenterX - w / 2 + (Math.random() - 0.5) * 60);
          spawnY = Math.round(defaultCenterY - h / 2 + (Math.random() - 0.5) * 60);
        }

        const element = {
          id,
          type: 'image',
          x: spawnX,
          y: spawnY,
          width: w,
          height: h,
          properties: {
            url,
          },
        };

        updateTabElements((prev) => [...prev, element]);
        if (activeTabIdRef.current === targetTabId) {
          setSelectedElementIds([id]);
          if (activeTool === 'pen' || activeTool === 'eraser' || activeTool === 'measure') {
            setActiveTool('select');
          }
        }

        emitSocketRequest(currentSocket, EVENTS.ELEMENT_CREATE, { element, tabId: targetTabId }, (response) => {
          if (!isMountedRef.current || currentRoomIdRef.current !== originRoomId) {
            return;
          }
          if (!response || !response.success) {
            updateTabElements((prev) => prev.filter((el) => el.id !== id));
            setSelectedElementIds((prev) => prev.filter((selId) => selId !== id));
            if (response?.error) {
              console.error('Failed to create image element:', response.error);
            }
            notify(
              response?.disconnected
                ? { type: 'warning', message: 'Offline — waiting to reconnect.' }
                : { type: 'error', message: "Couldn't add image to the board." }
            );
          } else {
            pushHistoryAction({
              type: 'create',
              elements: [element],
              tabId: targetTabId,
            });
          }
        });
      };

      const handleLoad = () => {
        if (settled) return;
        settled = true;
        if (!isMountedRef.current || currentRoomIdRef.current !== originRoomId) return;
        const w = img.naturalWidth || 160;
        const h = img.naturalHeight || 110;

        let targetW;
        let targetH;

        if (w <= h) {
          targetW = 150;
          targetH = Math.round(h * (150 / w));
        } else {
          targetH = 150;
          targetW = Math.round(w * (150 / h));
        }

        spawnWithDimensions(targetW, targetH);
      };

      const handleError = () => {
        if (settled) return;
        settled = true;
        if (!isMountedRef.current || currentRoomIdRef.current !== originRoomId) return;
        console.error('Failed to load image native dimensions:', url);
        spawnWithDimensions(Math.round(160 * (150 / 110)), 150);
      };

      img.onload = handleLoad;
      img.onerror = handleError;
      img.src = getFullUrl(url);
      if (img.complete && img.naturalWidth > 0) {
        handleLoad();
      }
    },
    [setElements, setTabs, setSelectedElementIds, activeTool, setActiveTool, pushHistoryAction, activeTabId, activeVirtualDimensions, viewportCenterRef, notify]
  );

  const isElementOrderLocked = useCallback((el, socket) => {
    if (!el) return true;
    if (el.properties?.locked) return true;
    const holder = locks[el.id];
    return Boolean(holder && holder !== socket?.id);
  }, [locks]);

  const commitLayerOrder = useCallback(
    (prev, next, socket) => {
      const targetTabId = activeTabId;
      const orderedIdsBefore = prev.map((el) => el.id);
      const orderedIdsAfter = next.map((el) => el.id);
      const writeTabElements = (value) => {
        if (typeof setTabs === 'function') {
          setTabs((tabsPrev) =>
            tabsPrev.map((t) => (t.id === targetTabId ? { ...t, elements: value } : t))
          );
        } else if (activeTabIdRef.current === targetTabId) {
          setElements(value);
        }
      };

      writeTabElements(next);
      emitSocketRequest(socket, EVENTS.ELEMENTS_REORDER, { orderedIds: orderedIdsAfter, tabId: targetTabId }, (res) => {
        if (!res || res.success === false) {
          writeTabElements(prev);
          notify(
            res?.disconnected
              ? { type: 'warning', message: 'Offline — waiting to reconnect.' }
              : { type: 'error', message: res?.error || "Couldn't update layer order." }
          );
          return;
        }
        pushHistoryAction({
          type: 'reorder',
          orderedIdsBefore,
          orderedIdsAfter,
          tabId: targetTabId,
        });
      });
    },
    [setElements, setTabs, activeTabId, pushHistoryAction, notify]
  );

  /**
   * Moves specified elements to the front (top) of the layer stack.
   * Preserves relative ordering among the selected elements.
   * Emits ELEMENTS_REORDER event and tracks reorder action in history.
   * @param {string|string[]} elementIds - Element ID or array of element IDs.
   */
  const adjustElementsToFront = useCallback(
    (elementIds) => {
      if (!elementIds) return;
      const targetIds = Array.isArray(elementIds) ? elementIds : [elementIds];
      if (targetIds.length === 0) return;

      const socket = getSocket();
      if (!socket || !socket.connected) return;

      const prev = elements || [];
      const selected = prev.filter((el) => targetIds.includes(el.id) && !isElementOrderLocked(el, socket));
      if (selected.length === 0) return;
      const movableIdSet = new Set(selected.map((el) => el.id));
      const unselected = prev.filter((el) => !movableIdSet.has(el.id));
      const next = [...unselected, ...selected];

      const isUnchanged = prev.length === next.length && prev.every((el, i) => el.id === next[i].id);
      if (isUnchanged) return;

      commitLayerOrder(prev, next, socket);
    },
    [elements, isElementOrderLocked, commitLayerOrder]
  );

  const adjustElementLayer = useCallback((elementId, direction) => {
    const socket = getSocket();
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return;
    }

    const prev = elements || [];
    const index = prev.findIndex((el) => el.id === elementId);
    if (index === -1) return;
    const targetEl = prev[index];
    if (isElementOrderLocked(targetEl, socket)) {
      notify({
        type: targetEl.properties?.locked ? 'warning' : 'info',
        message: targetEl.properties?.locked
          ? 'This item is locked — unlock it in Layers first.'
          : 'Someone else is editing this item.',
      });
      return;
    }

    if (direction === 'front') {
      adjustElementsToFront([elementId]);
      return;
    }

    const next = [...prev];

    if (direction === 'back') {
      const temp = next[index];
      next.splice(index, 1);
      next.unshift(temp);
    } else if (direction === 'forward' && index < next.length - 1) {
      const temp = next[index];
      next[index] = next[index + 1];
      next[index + 1] = temp;
    } else if (direction === 'backward' && index > 0) {
      const temp = next[index];
      next[index] = next[index - 1];
      next[index - 1] = temp;
    } else {
      return;
    }

    const isUnchanged = prev.length === next.length && prev.every((el, i) => el.id === next[i].id);
    if (isUnchanged) return;

    commitLayerOrder(prev, next, socket);
  }, [elements, adjustElementsToFront, notify, isElementOrderLocked, commitLayerOrder]);

  const adjustSelectedElementsLayer = useCallback((direction) => {
    if (selectedElementIds.length === 0) return;

    const socket = getSocket();
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return;
    }

    const prev = elements || [];
    const movableIds = selectedElementIds.filter((id) => {
      const el = prev.find((item) => item.id === id);
      return !isElementOrderLocked(el, socket);
    });

    if (movableIds.length === 0) {
      const hasBoardLocked = selectedElementIds.some(
        (id) => prev.find((item) => item.id === id)?.properties?.locked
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

    if (direction === 'front') {
      adjustElementsToFront(movableIds);
      return;
    }

    const next = [...prev];
    const selectedIndices = movableIds
      .map((id) => next.findIndex((el) => el.id === id))
      .filter((idx) => idx !== -1)
      .sort((a, b) => a - b);

    if (direction === 'back') {
      const unselected = next.filter((el) => !movableIds.includes(el.id));
      const selected = next.filter((el) => movableIds.includes(el.id));
      next.length = 0;
      next.push(...selected, ...unselected);
    } else if (direction === 'forward') {
      for (let i = selectedIndices.length - 1; i >= 0; i--) {
        const idx = selectedIndices[i];
        if (idx < next.length - 1 && !movableIds.includes(next[idx + 1].id)) {
          const temp = next[idx];
          next[idx] = next[idx + 1];
          next[idx + 1] = temp;
        }
      }
    } else if (direction === 'backward') {
      for (let i = 0; i < selectedIndices.length; i++) {
        const idx = selectedIndices[i];
        if (idx > 0 && !movableIds.includes(next[idx - 1].id)) {
          const temp = next[idx];
          next[idx] = next[idx - 1];
          next[idx - 1] = temp;
        }
      }
    } else {
      return;
    }

    const isUnchanged = prev.length === next.length && prev.every((el, i) => el.id === next[i].id);
    if (isUnchanged) return;

    commitLayerOrder(prev, next, socket);
  }, [elements, selectedElementIds, adjustElementsToFront, notify, isElementOrderLocked, commitLayerOrder]);

  const handleDragStart = useCallback((e, id) => {
    e.dataTransfer.setData('text/plain', id);
    setDraggedElementId(id);
  }, [setDraggedElementId]);

  const handleDragOver = useCallback((e, id) => {
    e.preventDefault();
    if (draggedElementId && draggedElementId !== id) {
      setDragOverElementId(id);
    }
  }, [draggedElementId, setDragOverElementId]);

  const handleDragLeave = useCallback((e) => {
    if (!e?.currentTarget || !e.currentTarget.contains(e.relatedTarget)) {
      setDragOverElementId(null);
    }
  }, [setDragOverElementId]);

  const handleDragEnd = useCallback(() => {
    setDraggedElementId(null);
    setDragOverElementId(null);
  }, [setDraggedElementId, setDragOverElementId]);

  const handleDrop = useCallback((e, targetId) => {
    e.preventDefault();
    const sourceId = e.dataTransfer.getData('text/plain') || draggedElementId;
    setDraggedElementId(null);
    setDragOverElementId(null);

    if (!sourceId || sourceId === targetId) return;

    const socket = getSocket();
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return;
    }

    const prev = elements || [];
    const next = [...prev];
    const sourceIndex = next.findIndex((el) => el.id === sourceId);
    const targetIndex = next.findIndex((el) => el.id === targetId);

    if (sourceIndex === -1 || targetIndex === -1) return;

    const sourceEl = next[sourceIndex];
    if (isElementOrderLocked(sourceEl, socket)) {
      notify({
        type: sourceEl?.properties?.locked ? 'warning' : 'info',
        message: sourceEl?.properties?.locked
          ? 'This item is locked — unlock it in Layers first.'
          : 'Someone else is editing this item.',
      });
      return;
    }

    const [removed] = next.splice(sourceIndex, 1);
    next.splice(targetIndex, 0, removed);

    commitLayerOrder(prev, next, socket);
  }, [elements, draggedElementId, setDraggedElementId, setDragOverElementId, notify, isElementOrderLocked, commitLayerOrder]);

  return {
    handleSpawnShape,
    handleSpawnImage,
    adjustElementLayer,
    adjustSelectedElementsLayer,
    adjustElementsToFront,
    handleDragStart,
    handleDragOver,
    handleDragLeave,
    handleDragEnd,
    handleDrop
  };
}
