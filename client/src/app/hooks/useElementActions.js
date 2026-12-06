import { EVENTS } from '../../../../shared/protocol.js';
import { useCallback } from 'react';
import { getSocket } from '../../lib/socket.js';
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
  const { elements, setElements, activeTabId, locks = {} } = useCanvasStore();
  const { pushHistoryAction } = useHistoryStore();
  const { selectedElementIds, setSelectedElementIds } = useSelectionStore();
  const { activeVirtualDimensions, activeTool, setActiveTool } = useUiStore();
  const { notify } = useNotificationStore();
  const {
    draggedElementId,
    setDraggedElementId,
    setDragOverElementId
  } = useUploadStore();

  const handleSpawnShape = useCallback(
    (type, fill, stroke, additionalProps = {}, customX, customY) => {
      const socket = getSocket();
      if (!socket || !socket.connected) {
        notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
        return;
      }

      const w = (type === 'circle' || type === 'star' || type === 'hexagon') ? 100 : 120;
      const h = 100;
      const defaultCenterX = activeVirtualDimensions?.width ? activeVirtualDimensions.width / 2 : 500;
      const defaultCenterY = activeVirtualDimensions?.height ? activeVirtualDimensions.height / 2 : 500;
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

      setElements((prev) => [...prev, element]);
      setSelectedElementIds([id]);
      if (activeTool === 'pen' || activeTool === 'eraser' || activeTool === 'measure') {
        setActiveTool('select');
      }

      socket.emit(EVENTS.ELEMENT_CREATE, { element, tabId: activeTabId }, (response) => {
        if (!response || !response.success) {
          // Rollback
          setElements((prev) => prev.filter((el) => el.id !== id));
          setSelectedElementIds((prev) => prev.filter((selId) => selId !== id));
          console.error('Failed to create shape element:', response?.error);
          notify({ type: 'error', message: "Couldn't add shape to the board." });
        } else {
          pushHistoryAction({
            type: 'create',
            elements: [element],
            tabId: activeTabId,
          });
        }
      });
    },
    [setElements, setSelectedElementIds, activeTool, setActiveTool, pushHistoryAction, activeTabId, activeVirtualDimensions, notify]
  );

  const handleSpawnImage = useCallback(
    (url, customX, customY) => {
      const socket = getSocket();
      if (!socket || !socket.connected) {
        notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
        return;
      }

      const img = new Image();
      img.src = getFullUrl(url);

      const spawnWithDimensions = (w, h) => {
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
          const defaultCenterX = activeVirtualDimensions?.width ? activeVirtualDimensions.width / 2 : 500;
          const defaultCenterY = activeVirtualDimensions?.height ? activeVirtualDimensions.height / 2 : 500;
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

        setElements((prev) => [...prev, element]);
        setSelectedElementIds([id]);
        if (activeTool === 'pen' || activeTool === 'eraser' || activeTool === 'measure') {
          setActiveTool('select');
        }

        socket.emit(EVENTS.ELEMENT_CREATE, { element, tabId: activeTabId }, (response) => {
          if (!response || !response.success) {
            // Rollback
            setElements((prev) => prev.filter((el) => el.id !== id));
            setSelectedElementIds((prev) => prev.filter((selId) => selId !== id));
            console.error('Failed to create image element:', response?.error);
            notify({ type: 'error', message: "Couldn't add image to the board." });
          } else {
            pushHistoryAction({
              type: 'create',
              elements: [element],
              tabId: activeTabId,
            });
          }
        });
      };

      img.onload = () => {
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

      img.onerror = () => {
        console.error('Failed to load image native dimensions:', url);
        spawnWithDimensions(Math.round(160 * (150 / 110)), 150);
      };
    },
    [setElements, setSelectedElementIds, activeTool, setActiveTool, pushHistoryAction, activeTabId, activeVirtualDimensions, notify]
  );

  const isElementOrderLocked = useCallback((el, socket) => {
    if (!el) return true;
    if (el.properties?.locked) return true;
    const holder = locks[el.id];
    return Boolean(holder && holder !== socket?.id);
  }, [locks]);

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

      setElements(next);
      socket.emit(EVENTS.ELEMENTS_REORDER, { orderedIds: next.map((el) => el.id), tabId: activeTabId });

      pushHistoryAction({
        type: 'reorder',
        orderedIdsBefore: prev.map((el) => el.id),
        orderedIdsAfter: next.map((el) => el.id),
        tabId: activeTabId,
      });
    },
    [elements, setElements, pushHistoryAction, activeTabId, isElementOrderLocked]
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

    setElements(next);
    socket.emit(EVENTS.ELEMENTS_REORDER, { orderedIds: next.map((el) => el.id), tabId: activeTabId });

    pushHistoryAction({
      type: 'reorder',
      orderedIdsBefore: prev.map((el) => el.id),
      orderedIdsAfter: next.map((el) => el.id),
      tabId: activeTabId,
    });
  }, [elements, setElements, pushHistoryAction, activeTabId, adjustElementsToFront, notify, isElementOrderLocked]);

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

    setElements(next);
    socket.emit(EVENTS.ELEMENTS_REORDER, { orderedIds: next.map((el) => el.id), tabId: activeTabId });

    pushHistoryAction({
      type: 'reorder',
      orderedIdsBefore: prev.map((el) => el.id),
      orderedIdsAfter: next.map((el) => el.id),
      tabId: activeTabId,
    });
  }, [elements, selectedElementIds, setElements, pushHistoryAction, activeTabId, adjustElementsToFront, notify, isElementOrderLocked]);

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

  const handleDragLeave = useCallback(() => {
    setDragOverElementId(null);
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

    setElements(next);
    socket.emit(EVENTS.ELEMENTS_REORDER, { orderedIds: next.map((el) => el.id), tabId: activeTabId });

    pushHistoryAction({
      type: 'reorder',
      orderedIdsBefore: prev.map((el) => el.id),
      orderedIdsAfter: next.map((el) => el.id),
      tabId: activeTabId,
    });
  }, [elements, draggedElementId, setElements, pushHistoryAction, activeTabId, setDraggedElementId, setDragOverElementId, notify, isElementOrderLocked]);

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
