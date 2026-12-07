import { useRef, useEffect, useState, useCallback } from 'react';
import { EVENTS } from '../../../../shared/protocol.js';
import Icon from '../common/Icon.jsx';
import { isEditableTarget, getContrastingTextColor } from '../../lib/dom.js';
import { getFullUrl } from '../../lib/url.js';
import { resolveCachedImage, clearFailedImages } from '../../lib/imageCache.js';
import { emitSocketRequest } from '../../lib/socketRequest.js';
import { useCanvasStore } from '../../state/canvasStore.js';
import { useSelectionStore } from '../../state/selectionStore.js';
import { useUiStore } from '../../state/uiStore.js';
import { useNotificationStore } from '../../state/notificationStore.js';
import {
  getHandleAtCoords,
  checkEraserIntersectsPath,
  splitPathElement,
  getElementAtCoords,
  getLockedElementAtCoords,
  getHoveredElement,
  getGroupBoundingBox,
  getGroupHandleAtCoords,
  checkElementIntersectsBox,
  calculateFocalZoomPan,
  scalePanOffsetForZoom,
  getPinchTargetElement,
  calculateTokenPinchResize,
  getSnappedCenter,
  canStartPointerTokenDrag,
  calculateSnappedDragPosition,
  calculateMultiplicativeZoom,
  formatZoomPercentage,
  calculateTooltipLayout,
  calculateViewportCenter,
} from './CanvasSelection.js';
import {
  drawBackground,
  drawGrid,
  drawElements,
  drawSelectionOutlines,
  drawActiveLocalStroke,
  drawEraserCursor,
  drawDragSelectBox,
  drawMeasurementRule
} from './CanvasRenderer.js';

const hasElementsChanged = (before, after) => {
  if (before.length !== after.length) return true;
  for (let i = 0; i < before.length; i++) {
    const b = before[i];
    const a = after.find((item) => item.id === b.id);
    if (!a) return true;
    if (
      b.x !== a.x ||
      b.y !== a.y ||
      b.width !== a.width ||
      b.height !== a.height ||
      (b.properties?.rotation || 0) !== (a.properties?.rotation || 0)
    ) {
      return true;
    }
  }
  return false;
};

const buildElementTransformUpdates = (el) => ({
  x: el.x,
  y: el.y,
  width: el.width,
  height: el.height,
  properties: el.properties,
});

const getCanvasCursorClass = (activeTool, isSpacePressed, activeDragMode, hoverCursor) => {
  if (activeTool === 'eraser') return 'cursor-none';
  if (activeTool === 'pen' || activeTool === 'measure') return 'cursor-crosshair';
  if (activeDragMode) {
    if (activeDragMode === 'pan' || activeDragMode === 'touch-gesture') return 'cursor-grabbing';
    if (activeDragMode === 'move' || activeDragMode === 'group-move' || activeDragMode === 'multi-touch-move') return 'cursor-move';
    if (activeDragMode === 'rotate' || activeDragMode === 'group-rotate') return 'cursor-grabbing';
    if (activeDragMode === 'token-pinch-resize') return 'cursor-nwse-resize';
    if (activeDragMode.includes('resize')) return 'cursor-crosshair';
    if (activeDragMode === 'select') return 'cursor-crosshair';
  }
  if (activeTool === 'pan' || isSpacePressed) return 'cursor-grab';
  if (hoverCursor) return hoverCursor;
  return 'cursor-default';
};

export default function Canvas({
  socketRef,
  elements,
  setElements,
  locks,
  setLocks,
  users,
  currentUser,
  selectedElementIds,
  setSelectedElementIds,
  activeTool,
  penColor,
  penSize,
  eraserSize = 20,
  roomSettings,
  tabId = 'tab-default',
  onVirtualDimensionsChange,
  showCursorNames = true,
  onCanvasInteraction,
  pushHistoryAction,
  locateElementTrigger,
  setLocateElementTrigger,
  handleSpawnImage,
  adjustElementsToFront,
  isTabletopMode = false,
  onToggleTabletopMode,
  roomId = 'canvas-default',
}) {
  const {
    viewportActionTrigger,
    setViewportActionTrigger,
    showRightSidebar,
    rightPanelCollapsed,
    showShortcutsModal,
    showSavesModal,
    showDiceRoller,
    showUsersPopover,
    viewportCenterRef,
  } = useUiStore();
  const zoomBarRightClass = showRightSidebar
    ? (rightPanelCollapsed ? 'right-3 sm:right-10 xl:right-4' : 'right-3 sm:right-[21rem] xl:right-4')
    : 'right-3 xl:right-4';
  const { notify, confirmDialog } = useNotificationStore();
  const { tabs, tabsRef: storeTabsRef, setTabs } = useCanvasStore();
  const { canvasActiveLockIdsRef } = useSelectionStore();
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const dragStateRef = useRef(null);
  const multiTouchDragsRef = useRef({}); // maps pointerId -> { pointerId, elementId, offsetX, offsetY, hasLock, originalElement }
  const lastCursorEmitRef = useRef(0);
  const imageCache = useRef({});
  const tempDrawingPathRef = useRef(null); // Ref for local drawing stroke: { points, stroke, strokeWidth }
  const eraserHoverRef = useRef(null); // Ref for tracking eraser mouse cursor hover coordinate: { x, y }
  const [canvasSize, setCanvasSize] = useState({ width: 800, height: 600 });
  const [redrawTrigger, setRedrawTrigger] = useState(0);
  const [virtualDimensions, setVirtualDimensions] = useState({ width: 1920, height: 1080 });
  const [hoveredElementId, setHoveredElementId] = useState(null);
  const [measurePoints, setMeasurePoints] = useState(null); // { start: {x,y}, current: {x,y}, isEstablished: boolean }

  const [prevActiveTool, setPrevActiveTool] = useState(activeTool);
  if (activeTool !== prevActiveTool) {
    setPrevActiveTool(activeTool);
    if (activeTool !== 'measure') {
      setMeasurePoints(null);
    }
    if (activeTool !== 'select' && activeTool !== 'pan') {
      setHoveredElementId(null);
    }
  }

  const [userZoom, setUserZoom] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [hoverCursor, setHoverCursor] = useState(null);
  const [activeDragMode, setActiveDragMode] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const activePointersRef = useRef({}); // maps pointerId -> { clientX, clientY }
  const userZoomRef = useRef(userZoom);
  const panOffsetRef = useRef(panOffset);
  const tabViewportsRef = useRef(new Map());
  const prevTabIdRef = useRef(tabId);
  const tabIdRef = useRef(tabId);
  const tabsRef = useRef(tabs);
  const pushHistoryActionRef = useRef(pushHistoryAction);
  const setTabsRef = useRef(setTabs);
  const finalizeEraseSessionRef = useRef(null);
  const prevRoomIdRef = useRef(roomId);
  const finishActiveInteractionsRef = useRef(null);
  const handleDisconnectPendingRef = useRef(null);
  const abortActiveInteractionsOnLoadRef = useRef(null);
  const canvasMutationChainRef = useRef(Promise.resolve());

  useEffect(() => {
    tabIdRef.current = tabId;
    tabsRef.current = tabs;
    pushHistoryActionRef.current = pushHistoryAction;
    setTabsRef.current = setTabs;
  }, [tabId, tabs, pushHistoryAction, setTabs]);

  useEffect(() => {
    userZoomRef.current = userZoom;
    panOffsetRef.current = panOffset;
  }, [userZoom, panOffset]);

  useEffect(() => {
    if (viewportCenterRef) {
      viewportCenterRef.current = calculateViewportCenter(virtualDimensions, canvasSize, userZoom, panOffset);
    }
  }, [viewportCenterRef, virtualDimensions, canvasSize, userZoom, panOffset]);

  useEffect(() => {
    return () => {
      if (viewportCenterRef) {
        viewportCenterRef.current = null;
      }
    };
  }, [viewportCenterRef]);

  // Reset viewport memory on room change
  useEffect(() => {
    if (prevRoomIdRef.current !== roomId) {
      prevRoomIdRef.current = roomId;
      tabViewportsRef.current.clear();
      canvasMutationChainRef.current = Promise.resolve();
      setTimeout(() => {
        setUserZoom(1);
        setPanOffset({ x: 0, y: 0 });
        setMeasurePoints(null);
      }, 0);
    }
  }, [roomId]);

  // Save and restore per-board viewport zoom/pan on board tab switch
  useEffect(() => {
    const prevTab = prevTabIdRef.current;
    if (prevTab !== tabId) {
      tabViewportsRef.current.set(prevTab, {
        userZoom: userZoomRef.current,
        panOffset: panOffsetRef.current,
      });
      prevTabIdRef.current = tabId;
      const saved = tabViewportsRef.current.get(tabId) || { userZoom: 1, panOffset: { x: 0, y: 0 } };
      setTimeout(() => {
        setUserZoom(saved.userZoom);
        setPanOffset(saved.panOffset);
        setMeasurePoints(null);
        setHoveredElementId(null);
        setActiveDragMode(null);
        setIsDragging(false);
        setHoverCursor(null);
      }, 0);
    }
  }, [tabId]);

  const applyStepZoom = useCallback((direction) => {
    const prev = userZoomRef.current;
    const next = calculateMultiplicativeZoom(prev, direction);
    userZoomRef.current = next;
    setUserZoom(next);
    setPanOffset((pan) => scalePanOffsetForZoom(pan, prev, next));
  }, []);

  // Handle keyboard-triggered viewport actions (reset, zoom, clear-ruler)
  useEffect(() => {
    if (!viewportActionTrigger) return;
    setTimeout(() => {
      if (viewportActionTrigger.type === 'reset') {
        userZoomRef.current = 1;
        setUserZoom(1);
        setPanOffset({ x: 0, y: 0 });
      } else if (viewportActionTrigger.type === 'zoom-in') {
        applyStepZoom('in');
      } else if (viewportActionTrigger.type === 'zoom-out') {
        applyStepZoom('out');
      } else if (viewportActionTrigger.type === 'clear-ruler') {
        setMeasurePoints(null);
      }
      setViewportActionTrigger(null);
    }, 0);
  }, [viewportActionTrigger, setViewportActionTrigger, applyStepZoom]);

  // Handle locate element trigger
  useEffect(() => {
    if (!locateElementTrigger) return;

    const targetEl = elements.find((el) => el.id === locateElementTrigger);
    if (targetEl) {
      // Calculate element center in virtual space
      const vx = targetEl.x + targetEl.width / 2;
      const vy = targetEl.y + targetEl.height / 2;

      // Calculate current scale
      const { width: virtualWidth, height: virtualHeight } = virtualDimensions;
      const baseScale = Math.min(canvasSize.width / virtualWidth, canvasSize.height / virtualHeight) || 1;
      const scale = baseScale * userZoom;

      // Compute new pan offset to center viewport on the element
      const newPanX = (virtualWidth / 2 - vx) * scale;
      const newPanY = (virtualHeight / 2 - vy) * scale;

      setTimeout(() => {
        setPanOffset({ x: newPanX, y: newPanY });
        setLocateElementTrigger(null);
      }, 0);
    } else {
      setTimeout(() => {
        setLocateElementTrigger(null);
      }, 0);
    }
  }, [locateElementTrigger, elements, canvasSize, virtualDimensions, userZoom, setLocateElementTrigger]);
  const touchStartRef = useRef(null); // { distance, midpoint, userZoom, panOffset }
  const isSpacePressedRef = useRef(false);
  const [isSpacePressed, setIsSpacePressed] = useState(false);

  const syncCanvasDragLocks = useCallback(() => {
    if (!canvasActiveLockIdsRef) return;
    const activeIds = new Set();
    const drag = dragStateRef.current;
    if (drag) {
      if (drag.elementId) activeIds.add(drag.elementId);
      if (Array.isArray(drag.lockedIds)) {
        drag.lockedIds.forEach((id) => activeIds.add(id));
      }
      if (Array.isArray(drag.originalElements)) {
        drag.originalElements.forEach((el) => {
          if (el?.id) activeIds.add(el.id);
        });
      }
    }
    Object.values(multiTouchDragsRef.current).forEach((session) => {
      if (session?.elementId) activeIds.add(session.elementId);
    });
    canvasActiveLockIdsRef.current = {
      tabId: tabIdRef.current,
      ids: activeIds,
    };
  }, [canvasActiveLockIdsRef]);

  const setDragState = useCallback((state) => {
    dragStateRef.current = state;
    setActiveDragMode(state ? state.mode : null);
    setIsDragging(Boolean(state));
    syncCanvasDragLocks();
  }, [syncCanvasDragLocks]);

  const elementsRef = useRef(elements);
  useEffect(() => {
    elementsRef.current = elements;
  }, [elements]);

  const getTabElements = useCallback((targetTabId) => {
    const authoritativeTabs = storeTabsRef?.current || tabsRef.current;
    const matchedTab = (authoritativeTabs || []).find((t) => t.id === targetTabId);
    if (matchedTab && Array.isArray(matchedTab.elements)) {
      return matchedTab.elements;
    }
    if (tabIdRef.current === targetTabId) {
      return elementsRef.current || [];
    }
    return [];
  }, [storeTabsRef]);

  const restoreElementsSnapshot = useCallback((snapshotList, targetTabId = tabIdRef.current) => {
    if (!snapshotList || snapshotList.length === 0) return;
    const byId = new Map(snapshotList.map((item) => [item.id, item]));
    if (tabIdRef.current === targetTabId && Array.isArray(elementsRef.current)) {
      elementsRef.current = elementsRef.current.map((el) => byId.get(el.id) || el);
    }
    if (setTabsRef.current) {
      setTabsRef.current((prev) =>
        prev.map((t) =>
          t.id === targetTabId
            ? { ...t, elements: (t.elements || []).map((el) => byId.get(el.id) || el) }
            : t
        )
      );
    } else if (tabIdRef.current === targetTabId) {
      setElements((prev) => prev.map((el) => byId.get(el.id) || el));
    }
  }, [setElements]);

  const finishMultiTouchDrag = useCallback((pointerId) => {
    const session = multiTouchDragsRef.current[pointerId];
    if (!session) return false;

    delete multiTouchDragsRef.current[pointerId];
    syncCanvasDragLocks();
    if (
      Object.keys(multiTouchDragsRef.current).length === 0 &&
      dragStateRef.current?.mode === 'multi-touch-move'
    ) {
      setDragState(null);
    }

    const currentElement =
      elementsRef.current.find((el) => el.id === session.elementId) ||
      elements.find((el) => el.id === session.elementId);

    const socket = socketRef.current;
    const connectedNow = Boolean(socket && socket.connected);
    if (connectedNow && session.hasLock) {
      if (currentElement) {
        socket.emit(EVENTS.ELEMENT_UPDATE, {
          elementId: currentElement.id,
          updates: buildElementTransformUpdates(currentElement),
          tabId,
        });
      }
      socket.emit(EVENTS.ELEMENT_UNLOCK, { elementId: session.elementId, tabId });
    }

    setLocks((prev) => {
      const next = { ...prev };
      delete next[session.elementId];
      return next;
    });

    if (connectedNow && session.hasLock && pushHistoryAction && session.originalElement && currentElement) {
      const elCopy = JSON.parse(JSON.stringify(currentElement));
      if (hasElementsChanged([session.originalElement], [elCopy])) {
        pushHistoryAction({
          type: 'transform',
          elementsBefore: [session.originalElement],
          elementsAfter: [elCopy],
          tabId,
        });
      }
    }

    if (!connectedNow && session.originalElement) {
      restoreElementsSnapshot([session.originalElement]);
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
    }

    return true;
  }, [elements, pushHistoryAction, setDragState, setLocks, socketRef, tabId, restoreElementsSnapshot, notify, syncCanvasDragLocks]);

  // Clean up any active multi-touch locks if Tabletop Mode is turned off or on unmount
  useEffect(() => {
    if (!isTabletopMode) {
      const activeIds = Object.keys(multiTouchDragsRef.current);
      if (activeIds.length > 0) {
        activeIds.forEach((pId) => finishMultiTouchDrag(pId));
      }
    }
  }, [isTabletopMode, finishMultiTouchDrag]);

  useEffect(() => {
    const multiDrags = multiTouchDragsRef;
    const sockRef = socketRef;
    const canvasLocksRef = canvasActiveLockIdsRef;
    return () => {
      const socket = sockRef.current;
      const connectedNow = Boolean(socket && socket.connected);
      const originTab = (tabsRef.current || []).find((t) => t.id === tabId);
      const tabElements = originTab?.elements || [];

      const restoreOriginTabSnapshots = (snapshots) => {
        if (!originTab || !snapshots || snapshots.length === 0 || !setTabsRef.current) return;
        const byId = new Map(snapshots.map((item) => [item.id, item]));
        setTabsRef.current((prev) =>
          prev.map((t) =>
            t.id === tabId
              ? { ...t, elements: (t.elements || []).map((el) => byId.get(el.id) || el) }
              : t
          )
        );
      };

      const sessions = Object.values(multiDrags.current);
      if (sessions.length > 0) {
        const snapshotsToRestore = [];
        sessions.forEach((session) => {
          if (originTab && connectedNow && session.hasLock) {
            const currentElement = tabElements.find((el) => el.id === session.elementId);
            if (currentElement) {
              const elCopy = JSON.parse(JSON.stringify(currentElement));
              socket.emit(
                EVENTS.ELEMENT_UPDATE,
                {
                  elementId: currentElement.id,
                  updates: buildElementTransformUpdates(currentElement),
                  tabId,
                },
                (res) => {
                  if (
                    res &&
                    res.success &&
                    pushHistoryActionRef.current &&
                    session.originalElement &&
                    hasElementsChanged([session.originalElement], [elCopy])
                  ) {
                    pushHistoryActionRef.current({
                      type: 'transform',
                      elementsBefore: [session.originalElement],
                      elementsAfter: [elCopy],
                      tabId,
                    });
                  }
                }
              );
            }
            socket.emit(EVENTS.ELEMENT_UNLOCK, { elementId: session.elementId, tabId });
          } else if (session.originalElement) {
            snapshotsToRestore.push(session.originalElement);
          }
        });
        restoreOriginTabSnapshots(snapshotsToRestore);
        multiDrags.current = {};
      }

      const activeDrag = dragStateRef.current;
      if (activeDrag) {
        const isSingleTransform = ['move', 'resize', 'rotate', 'token-pinch-resize'].includes(activeDrag.mode);
        const isGroupTransform = Boolean(activeDrag.mode?.startsWith('group-'));
        if (isSingleTransform && activeDrag.elementId) {
          if (originTab && connectedNow && activeDrag.hasLock) {
            const currentElement = tabElements.find((el) => el.id === activeDrag.elementId);
            if (currentElement) {
              const elCopy = JSON.parse(JSON.stringify(currentElement));
              socket.emit(
                EVENTS.ELEMENT_UPDATE,
                {
                  elementId: currentElement.id,
                  updates: buildElementTransformUpdates(currentElement),
                  tabId,
                },
                (res) => {
                  if (
                    res &&
                    res.success &&
                    pushHistoryActionRef.current &&
                    activeDrag.originalElements &&
                    hasElementsChanged(activeDrag.originalElements, [elCopy])
                  ) {
                    pushHistoryActionRef.current({
                      type: 'transform',
                      elementsBefore: activeDrag.originalElements,
                      elementsAfter: [elCopy],
                      tabId,
                    });
                  }
                }
              );
            }
            socket.emit(EVENTS.ELEMENT_UNLOCK, { elementId: activeDrag.elementId, tabId });
          } else if (activeDrag.originalElements) {
            restoreOriginTabSnapshots(activeDrag.originalElements);
          }
        } else if (isGroupTransform) {
          const lockedIds = Array.isArray(activeDrag.lockedIds) ? activeDrag.lockedIds : [];
          if (originTab && connectedNow && activeDrag.hasLock && lockedIds.length > 0) {
            const updatedLocked = lockedIds
              .map((id) => tabElements.find((el) => el.id === id))
              .filter(Boolean)
              .map((el) => JSON.parse(JSON.stringify(el)));
            if (updatedLocked.length > 0) {
              const batch = updatedLocked.map((el) => ({
                elementId: el.id,
                updates: buildElementTransformUpdates(el),
              }));
              const originalLocked = (activeDrag.originalElements || []).filter((el) =>
                lockedIds.includes(el.id)
              );
              socket.emit(EVENTS.ELEMENT_UPDATE, { batch, tabId }, (res) => {
                if (
                  res &&
                  res.success &&
                  pushHistoryActionRef.current &&
                  originalLocked.length > 0 &&
                  hasElementsChanged(originalLocked, updatedLocked)
                ) {
                  pushHistoryActionRef.current({
                    type: 'transform',
                    elementsBefore: originalLocked,
                    elementsAfter: updatedLocked,
                    tabId,
                  });
                }
              });
            }
            socket.emit(EVENTS.ELEMENT_UNLOCK, { elementIds: lockedIds, tabId });
          } else if (activeDrag.originalElements) {
            restoreOriginTabSnapshots(activeDrag.originalElements);
          }
        } else if (activeDrag.mode === 'erase') {
          finalizeEraseSessionRef.current?.(activeDrag, tabId);
        }
        dragStateRef.current = null;
      }

      tempDrawingPathRef.current = null;
      eraserHoverRef.current = null;
      touchStartRef.current = null;
      activePointersRef.current = {};

      if (canvasLocksRef) {
        canvasLocksRef.current = { tabId: null, ids: new Set() };
      }
    };
  }, [socketRef, tabId, canvasActiveLockIdsRef]);

  // Load background image to set virtual dimensions state
  useEffect(() => {
    const {
      backgroundImageUrl,
      showBackground,
      customBackgroundWidth,
      customBackgroundHeight,
    } = roomSettings || {};

    const fallbackWidth = 1920;
    const fallbackHeight = 1080;

    const getFittedDimensions = (imgW, imgH) => {
      const maxW = 1920;
      const maxH = 1080;
      const imgRatio = imgW / imgH;
      const boxRatio = maxW / maxH;
      if (imgRatio > boxRatio) {
        return { width: maxW, height: Math.round(maxW / imgRatio) };
      } else {
        return { width: Math.round(maxH * imgRatio), height: maxH };
      }
    };

    const getOverriddenDimensions = (imgRatio, defaultW, defaultH) => {
      const w = parseInt(customBackgroundWidth, 10);
      const h = parseInt(customBackgroundHeight, 10);
      const wValid = !isNaN(w) && w > 0;
      const hValid = !isNaN(h) && h > 0;

      if (wValid && hValid) {
        return { width: w, height: h };
      } else if (wValid) {
        return { width: w, height: Math.round(w / imgRatio) };
      } else if (hValid) {
        return { width: Math.round(h * imgRatio), height: h };
      } else {
        return { width: defaultW, height: defaultH };
      }
    };

    if (showBackground && backgroundImageUrl) {
      let cancelled = false;
      let handled = false;
      const img = new Image();
      const handleBgLoad = () => {
        if (cancelled || handled) return;
        handled = true;
        const wNatural = img.naturalWidth || img.width || fallbackWidth;
        const hNatural = img.naturalHeight || img.height || fallbackHeight;
        const fitted = getFittedDimensions(wNatural, hNatural);
        const imgRatio = wNatural / hNatural;
        const final = getOverriddenDimensions(imgRatio, fitted.width, fitted.height);
        setVirtualDimensions((prev) => {
          if (prev.width === final.width && prev.height === final.height) return prev;
          return final;
        });
      };
      const handleBgError = () => {
        if (cancelled || handled) return;
        handled = true;
        setTimeout(() => {
          if (cancelled) return;
          const final = getOverriddenDimensions(fallbackWidth / fallbackHeight, fallbackWidth, fallbackHeight);
          setVirtualDimensions((prev) => {
            if (prev.width === final.width && prev.height === final.height) return prev;
            return final;
          });
        }, 0);
      };
      img.onload = handleBgLoad;
      img.onerror = handleBgError;
      img.src = getFullUrl(backgroundImageUrl);
      if (img.complete && img.naturalWidth > 0) {
        handleBgLoad();
      }
      return () => {
        cancelled = true;
      };
    } else {
      let cancelled = false;
      setTimeout(() => {
        if (cancelled) return;
        const final = getOverriddenDimensions(fallbackWidth / fallbackHeight, fallbackWidth, fallbackHeight);
        setVirtualDimensions((prev) => {
          if (prev.width === final.width && prev.height === final.height) return prev;
          return final;
        });
      }, 0);
      return () => {
        cancelled = true;
      };
    }
  }, [roomSettings]);

  // Sync virtualDimensions with parent callback if provided
  useEffect(() => {
    if (onVirtualDimensionsChange) {
      onVirtualDimensionsChange(virtualDimensions);
    }
  }, [virtualDimensions, onVirtualDimensionsChange]);

  // Trigger state update to force re-render/redraw on asynchronous assets loading
  const triggerRedraw = useCallback(() => {
    setRedrawTrigger((prev) => prev + 1);
  }, []);

  // Get image from cache or load it (dedupes in-flight loads and retries failed loads after 10s)
  const getOrLoadImage = useCallback((rawUrl) => {
    return resolveCachedImage(imageCache.current, rawUrl, getFullUrl, triggerRedraw);
  }, [triggerRedraw]);

  // Set up resize observer to keep canvas sized correctly
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const resizeObserver = new ResizeObserver((entries) => {
      for (let entry of entries) {
        const { width, height } = entry.contentRect;
        setCanvasSize({ width: Math.max(width, 100), height: Math.max(height, 100) });
      }
    });

    resizeObserver.observe(container);
    return () => resizeObserver.disconnect();
  }, []);

  // Compute scale and translation offsets for mapping client to virtual coords
  const getViewportTransform = useCallback(() => {
    const { width: virtualWidth, height: virtualHeight } = virtualDimensions;
    const baseScale = Math.min(canvasSize.width / virtualWidth, canvasSize.height / virtualHeight) || 1;
    const scale = baseScale * userZoom;
    const baseOffsetX = (canvasSize.width - virtualWidth * scale) / 2;
    const baseOffsetY = (canvasSize.height - virtualHeight * scale) / 2;
    const offsetX = baseOffsetX + panOffset.x;
    const offsetY = baseOffsetY + panOffset.y;
    return { scale, offsetX, offsetY, virtualWidth, virtualHeight };
  }, [canvasSize, virtualDimensions, userZoom, panOffset]);

  // Convert client screen coordinates to virtual canvas coordinates
  const clientToCanvasCoords = useCallback((clientX, clientY) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const screenX = clientX - rect.left;
    const screenY = clientY - rect.top;

    const { scale, offsetX, offsetY } = getViewportTransform();
    return {
      x: Math.round((screenX - offsetX) / scale),
      y: Math.round((screenY - offsetY) / scale),
    };
  }, [getViewportTransform]);

  const getCanvasCoords = useCallback((e) => {
    return clientToCanvasCoords(e.clientX, e.clientY);
  }, [clientToCanvasCoords]);

  // Drawing loop
  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const {
      showBackground = true,
      backgroundImageUrl = null,
      showGrid = true,
      gridType = 'square',
      gridSize = 40,
      gridColor = null,
      gridLineWidth = 1,
    } = roomSettings || {};

    const { scale, offsetX, offsetY, virtualWidth, virtualHeight } = getViewportTransform();

    ctx.clearRect(0, 0, canvasSize.width, canvasSize.height);

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    const isBackgroundDrawn = drawBackground(ctx, showBackground, backgroundImageUrl, getOrLoadImage, virtualWidth, virtualHeight);

    drawGrid(ctx, showGrid, gridType, gridSize, isBackgroundDrawn, virtualWidth, virtualHeight, scale, gridColor, gridLineWidth);

    drawElements(ctx, elements, locks, users, currentUser, getOrLoadImage, scale);

    drawSelectionOutlines(ctx, selectedElementIds, elements, getGroupBoundingBox, scale, locks, currentUser?.id);

    drawActiveLocalStroke(ctx, tempDrawingPathRef);

    drawEraserCursor(ctx, activeTool, eraserHoverRef, eraserSize, scale);

    drawDragSelectBox(ctx, dragStateRef, scale);

    if (measurePoints) {
      drawMeasurementRule(ctx, measurePoints, roomSettings, scale);
    }

    ctx.restore();
  }, [canvasSize, elements, locks, users, currentUser, getOrLoadImage, selectedElementIds, activeTool, eraserSize, roomSettings, getViewportTransform, measurePoints]);

  // Adjust high DPI canvas scaling and trigger redraws
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = canvasSize.width * dpr;
    canvas.height = canvasSize.height * dpr;
    canvas.style.width = `${canvasSize.width}px`;
    canvas.style.height = `${canvasSize.height}px`;

    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(dpr, dpr);
    }
    drawCanvas();
  }, [canvasSize, drawCanvas, redrawTrigger]);

  const throttleCursorMove = (x, y) => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) return;
    const now = Date.now();
    if (now - lastCursorEmitRef.current > 30) {
      socket.emit(EVENTS.CURSOR_MOVE, { x, y });
      lastCursorEmitRef.current = now;
    }
  };

  const finishFastFlickSingleElement = useCallback((elementId, originalSnapshotList, originTabId = tabId) => {
    const socket = socketRef.current;
    const originTab = (tabsRef.current || []).find((t) => t.id === originTabId);
    if (!originTab && tabIdRef.current !== originTabId) {
      return;
    }
    const currentElement = getTabElements(originTabId).find((el) => el.id === elementId);
    if (socket && socket.connected) {
      if (currentElement) {
        socket.emit(EVENTS.ELEMENT_UPDATE, {
          elementId: currentElement.id,
          updates: buildElementTransformUpdates(currentElement),
          tabId: originTabId,
        });
      }
      socket.emit(EVENTS.ELEMENT_UNLOCK, { elementId, tabId: originTabId });
    }
    if (pushHistoryActionRef.current && originalSnapshotList && currentElement) {
      const elCopy = JSON.parse(JSON.stringify(currentElement));
      if (hasElementsChanged(originalSnapshotList, [elCopy])) {
        pushHistoryActionRef.current({
          type: 'transform',
          elementsBefore: originalSnapshotList,
          elementsAfter: [elCopy],
          tabId: originTabId,
        });
      }
    }
  }, [socketRef, tabId, getTabElements]);

  const handleGroupLockAck = useCallback((response, targetIds, originalGroupElements, originTabId = tabId) => {
    const socket = socketRef.current;
    const originTab = (tabsRef.current || []).find((t) => t.id === originTabId);
    const tabExists = Boolean(originTab || tabIdRef.current === originTabId);
    if (response && response.success && response.lockedIds && response.lockedIds.length > 0) {
      if (!tabExists) return;
      const tabEls = getTabElements(originTabId);
      const rejectedIds = targetIds.filter((id) => !response.lockedIds.includes(id));
      if (rejectedIds.length > 0) {
        restoreElementsSnapshot(originalGroupElements.filter((el) => rejectedIds.includes(el.id)), originTabId);
        if (tabIdRef.current === originTabId) {
          triggerRedraw();
        }
        notify({
          type: 'info',
          message: rejectedIds.length === 1
            ? '1 item is being edited by someone else.'
            : `${rejectedIds.length} items are being edited by someone else.`,
          duration: 2400,
        });
      }
      if (
        tabIdRef.current === originTabId &&
        dragStateRef.current &&
        dragStateRef.current.mode.startsWith('group-')
      ) {
        dragStateRef.current.lockedIds = response.lockedIds;
        dragStateRef.current.originalElements = dragStateRef.current.originalElements.filter((el) =>
          response.lockedIds.includes(el.id)
        );
        setLocks((prev) => {
          const next = { ...prev };
          response.lockedIds.forEach((id) => {
            next[id] = currentUser?.id;
          });
          return next;
        });
        if (socket && socket.connected) {
          const batch = response.lockedIds
            .map((id) => tabEls.find((el) => el.id === id))
            .filter(Boolean)
            .map((el) => ({
              elementId: el.id,
              updates: buildElementTransformUpdates(el),
            }));
          if (batch.length > 0) {
            socket.emit(EVENTS.ELEMENT_UPDATE, { batch, tabId: originTabId });
          }
        }
      } else {
        const batch = response.lockedIds
          .map((id) => tabEls.find((el) => el.id === id))
          .filter(Boolean)
          .map((el) => ({
            elementId: el.id,
            updates: buildElementTransformUpdates(el),
          }));
        if (socket && socket.connected) {
          if (batch.length > 0) {
            socket.emit(EVENTS.ELEMENT_UPDATE, { batch, tabId: originTabId });
          }
          socket.emit(EVENTS.ELEMENT_UNLOCK, { elementIds: response.lockedIds, tabId: originTabId });
        }
        if (pushHistoryActionRef.current) {
          const elementsBefore = originalGroupElements.filter((el) => response.lockedIds.includes(el.id));
          const elementsAfter = response.lockedIds
            .map((id) => tabEls.find((el) => el.id === id))
            .filter(Boolean)
            .map((el) => JSON.parse(JSON.stringify(el)));
          if (hasElementsChanged(elementsBefore, elementsAfter)) {
            pushHistoryActionRef.current({
              type: 'transform',
              elementsBefore,
              elementsAfter,
              tabId: originTabId,
            });
          }
        }
      }
    } else {
      if (
        tabIdRef.current === originTabId &&
        dragStateRef.current &&
        dragStateRef.current.mode.startsWith('group-')
      ) {
        setDragState(null);
      }
      if (tabExists) {
        restoreElementsSnapshot(originalGroupElements, originTabId);
      }
      triggerRedraw();
      notify({
        type: 'info',
        message: targetIds.length === 1 ? 'Someone else is editing this item.' : 'Someone else is editing those items.',
        duration: 2400,
      });
    }
  }, [socketRef, restoreElementsSnapshot, triggerRedraw, notify, setLocks, currentUser?.id, tabId, setDragState, getTabElements]);

  const finalizeEraseSession = useCallback((session, targetTabId) => {
    if (!session || session._finalized) return;
    session._finalized = true;
    if (!pushHistoryActionRef.current || !session.pendingPromises || session.pendingPromises.length === 0) {
      return;
    }
    Promise.all(session.pendingPromises).then(() => {
      if (!session.confirmedDeletedIds || session.confirmedDeletedIds.size === 0) return;
      const targetTab = (tabsRef.current || []).find((t) => t.id === targetTabId);
      if (!targetTab && tabIdRef.current !== targetTabId) return;
      const latestEls = getTabElements(targetTabId);
      const elementsBefore = Array.from(session.confirmedDeletedIds)
        .map((id) => session.originalElementsMap.get(id))
        .filter(Boolean);
      if (elementsBefore.length === 0) return;
      const elementsAfter = Array.from(session.confirmedCreatedMap.values()).filter((el) =>
        latestEls.some((currentEl) => currentEl.id === el.id)
      );
      pushHistoryActionRef.current?.({
        type: 'erase',
        elementsBefore,
        elementsAfter,
        tabId: targetTabId,
      });
    });
  }, [getTabElements]);

  useEffect(() => {
    finalizeEraseSessionRef.current = finalizeEraseSession;
  }, [finalizeEraseSession]);

  // Spacebar panning key listeners (Delete/Backspace is handled centrally in useKeyboardShortcuts)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.code === 'Space') {
        if (
          e.defaultPrevented ||
          confirmDialog ||
          showShortcutsModal ||
          showSavesModal ||
          showDiceRoller ||
          showUsersPopover
        ) {
          return;
        }
        const activeEl = document.activeElement;
        const activeRole = activeEl?.getAttribute?.('role');
        if (
          isEditableTarget(e.target) ||
          isEditableTarget(activeEl) ||
          e.target?.tagName === 'INPUT' ||
          activeEl?.tagName === 'INPUT' ||
          activeEl?.tagName === 'BUTTON' ||
          activeEl?.tagName === 'A' ||
          ['button', 'tab', 'switch', 'checkbox', 'menuitem'].includes(activeRole)
        ) {
          return;
        }
        e.preventDefault();
        isSpacePressedRef.current = true;
        setIsSpacePressed(true);
      }
    };
    const handleKeyUp = (e) => {
      if (e.code === 'Space') {
        isSpacePressedRef.current = false;
        setIsSpacePressed(false);
      }
    };
    const handleBlur = () => {
      isSpacePressedRef.current = false;
      setIsSpacePressed(false);
      finishActiveInteractionsRef.current?.();
    };
    const handleSocketConnect = () => {
      if (clearFailedImages(imageCache.current)) {
        triggerRedraw();
      }
    };
    const handleSocketDisconnect = () => {
      handleDisconnectPendingRef.current?.();
    };
    const handleRoomStateLoaded = () => {
      abortActiveInteractionsOnLoadRef.current?.();
    };
    const socket = socketRef.current;
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    socket?.on?.(EVENTS.CONNECT, handleSocketConnect);
    socket?.on?.(EVENTS.DISCONNECT, handleSocketDisconnect);
    socket?.on?.(EVENTS.ROOM_STATE_LOADED, handleRoomStateLoaded);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      socket?.off?.(EVENTS.CONNECT, handleSocketConnect);
      socket?.off?.(EVENTS.DISCONNECT, handleSocketDisconnect);
      socket?.off?.(EVENTS.ROOM_STATE_LOADED, handleRoomStateLoaded);
    };
  }, [confirmDialog, showShortcutsModal, showSavesModal, showDiceRoller, showUsersPopover, socketRef, triggerRedraw]);

  const commitAndUnlockActiveDrag = (excludeElementId = null) => {
    const drag = dragStateRef.current;
    if (!drag) return;
    const socket = socketRef.current;
    const connectedNow = Boolean(socket && socket.connected);

    if (drag.mode.startsWith('group-')) {
      const activeIds = drag.lockedIds?.length > 0
        ? drag.lockedIds
        : selectedElementIds.filter((id) => locks[id] === currentUser?.id);
      if (activeIds.length > 0) {
        if (connectedNow) {
          const batch = activeIds
            .map((id) => elementsRef.current.find((el) => el.id === id) || elements.find((el) => el.id === id))
            .filter(Boolean)
            .map((el) => ({
              elementId: el.id,
              updates: buildElementTransformUpdates(el),
            }));
          if (batch.length > 0) {
            socket.emit(EVENTS.ELEMENT_UPDATE, { batch, tabId });
          }
          socket.emit(EVENTS.ELEMENT_UNLOCK, { elementIds: activeIds, tabId });
        }
        setLocks((prev) => {
          const next = { ...prev };
          activeIds.forEach((id) => delete next[id]);
          return next;
        });
      }
      if (connectedNow && activeIds.length > 0 && pushHistoryAction && drag.originalElements) {
        const affectedIds = drag.originalElements.map((el) => el.id);
        const currentElements = affectedIds
          .map((id) => elementsRef.current.find((el) => el.id === id) || elements.find((el) => el.id === id))
          .filter(Boolean)
          .map((el) => JSON.parse(JSON.stringify(el)));
        if (hasElementsChanged(drag.originalElements, currentElements)) {
          pushHistoryAction({
            type: 'transform',
            elementsBefore: drag.originalElements,
            elementsAfter: currentElements,
            tabId,
          });
        }
      } else if (!connectedNow && drag.originalElements) {
        restoreElementsSnapshot(drag.originalElements);
        notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      }
    } else if (['move', 'resize', 'rotate', 'token-pinch-resize'].includes(drag.mode) && drag.elementId && drag.elementId !== excludeElementId) {
      const currentElement =
        elementsRef.current.find((el) => el.id === drag.elementId) ||
        elements.find((el) => el.id === drag.elementId);
      if (connectedNow && drag.hasLock) {
        if (currentElement) {
          socket.emit(EVENTS.ELEMENT_UPDATE, {
            elementId: currentElement.id,
            updates: buildElementTransformUpdates(currentElement),
            tabId,
          });
        }
        socket.emit(EVENTS.ELEMENT_UNLOCK, { elementId: drag.elementId, tabId });
      }
      setLocks((prev) => {
        const next = { ...prev };
        delete next[drag.elementId];
        return next;
      });
      if (connectedNow && drag.hasLock && pushHistoryAction && drag.originalElements && currentElement) {
        const elCopy = JSON.parse(JSON.stringify(currentElement));
        if (hasElementsChanged(drag.originalElements, [elCopy])) {
          pushHistoryAction({
            type: 'transform',
            elementsBefore: drag.originalElements,
            elementsAfter: [elCopy],
            tabId,
          });
        }
      } else if (!connectedNow && drag.originalElements) {
        restoreElementsSnapshot(drag.originalElements);
        notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      }
    } else if (drag.mode === 'erase') {
      finalizeEraseSession(drag, tabId);
    }
  };

  const handlePointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1 && e.button !== 4) {
      return;
    }

    if (
      e.target.closest('button') ||
      e.target.closest('input') ||
      e.target.closest('select') ||
      e.target.closest('textarea')
    ) {
      return;
    }

    const activeEl = document.activeElement;
    if (
      (isEditableTarget(activeEl) || activeEl?.tagName === 'INPUT') &&
      !containerRef.current?.contains(activeEl) &&
      typeof activeEl.blur === 'function'
    ) {
      activeEl.blur();
    }

    if (onCanvasInteraction) {
      const coords = getCanvasCoords(e);
      const clickedElement = getElementAtCoords(coords.x, coords.y, elements);
      onCanvasInteraction(!clickedElement);
    }

    setHoveredElementId(null);
    const socket = socketRef.current;
    const isConnected = Boolean(socket && socket.connected);

    if (e.cancelable && e.pointerType === 'touch') {
      e.preventDefault();
    }

    try {
      containerRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // In case pointerId is invalid or synthetic
    }

    activePointersRef.current[e.pointerId] = { clientX: e.clientX, clientY: e.clientY };

    const activePointerIds = Object.keys(activePointersRef.current);

    if (isTabletopMode) {
      if (activeTool === 'pan' || isSpacePressedRef.current || e.button === 1 || e.button === 4) {
        if (!dragStateRef.current) {
          setDragState({
            mode: 'pan',
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            startPanOffset: { ...panOffset },
          });
        }
        return;
      }

      if (activeTool === 'select') {
        const coords = getCanvasCoords(e);
        const { scale } = getViewportTransform();
        if (!isConnected) {
          if (selectedElementIds.length > 1) {
            const bbox = getGroupBoundingBox(selectedElementIds, elements);
            if (bbox && getGroupHandleAtCoords(coords.x, coords.y, bbox, scale)) {
              notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
              return;
            }
          } else if (selectedElementIds.length === 1) {
            const activeElement = elements.find((el) => el.id === selectedElementIds[0]);
            if (activeElement && !activeElement.properties?.locked && getHandleAtCoords(coords.x, coords.y, activeElement, scale)) {
              notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
              return;
            }
          }

          const hitElement =
            getElementAtCoords(coords.x, coords.y, elements) ||
            getLockedElementAtCoords(coords.x, coords.y, elements);
          if (hitElement) {
            if (e.shiftKey) {
              const isSelected = selectedElementIds.includes(hitElement.id);
              setSelectedElementIds(
                isSelected
                  ? selectedElementIds.filter((id) => id !== hitElement.id)
                  : [...selectedElementIds, hitElement.id]
              );
            } else {
              setSelectedElementIds([hitElement.id]);
            }
          } else if (!e.shiftKey) {
            setSelectedElementIds([]);
          }
          triggerRedraw();
          return;
        }

        // Allow single-element or group resize/rotate handles when no conflicting drag is active
        if (
          (!dragStateRef.current || dragStateRef.current.mode === 'multi-touch-move') &&
          Object.keys(multiTouchDragsRef.current).length === 0
        ) {
          if (selectedElementIds.length > 1) {
            const anyUnlocked = selectedElementIds.some((id) => {
              const el = elements.find((item) => item.id === id);
              return el && !el.properties?.locked && (!locks[el.id] || locks[el.id] === currentUser?.id);
            });
            if (anyUnlocked) {
              const bbox = getGroupBoundingBox(selectedElementIds, elements);
              if (bbox && getGroupHandleAtCoords(coords.x, coords.y, bbox, scale)) {
                handleMouseDown(e);
                if (dragStateRef.current) {
                  dragStateRef.current.pointerId = e.pointerId;
                }
                return;
              }
            }
          } else if (selectedElementIds.length === 1) {
            const activeElement = elements.find((el) => el.id === selectedElementIds[0]);
            if (activeElement && !activeElement.properties?.locked) {
              const lockHolderId = locks[activeElement.id];
              const isLockedBySomeoneElse = lockHolderId && lockHolderId !== currentUser?.id;
              if (!activeElement.properties?.locked && !isLockedBySomeoneElse) {
                const handle = getHandleAtCoords(coords.x, coords.y, activeElement, scale);
                if (handle) {
                  handleMouseDown(e);
                  if (dragStateRef.current) {
                    dragStateRef.current.pointerId = e.pointerId;
                  }
                  return;
                }
              }
            }
          }
        }

        if (dragStateRef.current && dragStateRef.current.mode !== 'multi-touch-move') {
          return;
        }

        const dragCandidate = canStartPointerTokenDrag(
          coords,
          elements,
          locks,
          currentUser?.id,
          multiTouchDragsRef.current
        );

        if (dragCandidate) {
          const { element, offsetX, offsetY } = dragCandidate;
          const pId = e.pointerId;
          const targetId = element.id;
          const originalSnapshot = JSON.parse(JSON.stringify(element));

          multiTouchDragsRef.current[pId] = {
            pointerId: pId,
            elementId: targetId,
            offsetX,
            offsetY,
            hasLock: false,
            originalElement: originalSnapshot,
          };
          syncCanvasDragLocks();

          const activeDraggedIds = Object.values(multiTouchDragsRef.current).map((s) => s.elementId);
          setSelectedElementIds(activeDraggedIds);
          adjustElementsToFront?.([targetId]);

          if (!dragStateRef.current) {
            setDragState({ mode: 'multi-touch-move' });
          }

          const originTabId = tabId;
          socket.emit(EVENTS.ELEMENT_LOCK, { elementId: targetId, tabId: originTabId }, (response) => {
            const isSameTab = tabIdRef.current === originTabId;
            const matchingSession = isSameTab
              ? Object.values(multiTouchDragsRef.current).find(
                  (session) => session && session.elementId === targetId
                )
              : null;
            const activeSingleDrag = isSameTab && dragStateRef.current?.elementId === targetId
              ? dragStateRef.current
              : null;
            if (response && response.success) {
              const activeSession = isSameTab ? multiTouchDragsRef.current[pId] : null;
              if (activeSession && activeSession.elementId === targetId) {
                activeSession.hasLock = true;
                setLocks((prev) => ({ ...prev, [targetId]: currentUser.id }));
              } else if (matchingSession) {
                matchingSession.hasLock = true;
                setLocks((prev) => ({ ...prev, [targetId]: currentUser.id }));
              } else if (activeSingleDrag) {
                activeSingleDrag.hasLock = true;
                setLocks((prev) => ({ ...prev, [targetId]: currentUser.id }));
              } else {
                finishFastFlickSingleElement(targetId, [originalSnapshot], originTabId);
              }
            } else {
              if (isSameTab && multiTouchDragsRef.current[pId]?.elementId === targetId) {
                delete multiTouchDragsRef.current[pId];
                syncCanvasDragLocks();
                if (
                  Object.keys(multiTouchDragsRef.current).length === 0 &&
                  dragStateRef.current?.mode === 'multi-touch-move'
                ) {
                  setDragState(null);
                }
              }
              const stillDraggedElsewhere = isSameTab && (
                Object.values(multiTouchDragsRef.current).some(
                  (session) => session && session.elementId === targetId
                ) || dragStateRef.current?.elementId === targetId
              );
              if (!stillDraggedElsewhere) {
                restoreElementsSnapshot([originalSnapshot], originTabId);
              }
              triggerRedraw();
              notify({ type: 'info', message: 'Someone else is editing this item.', duration: 2400 });
            }
          });

          triggerRedraw();
          return;
        }

        // Empty canvas or locked element touched in Tabletop Mode:
        // Do NOT start marquee drag-selection box ('select' mode).
        const hitElement = getElementAtCoords(coords.x, coords.y, elements);
        if (hitElement) {
          if (Object.keys(multiTouchDragsRef.current).length === 0) {
            setSelectedElementIds([hitElement.id]);
            const lockHolderId = locks[hitElement.id];
            if (lockHolderId && lockHolderId !== currentUser?.id) {
              const lockHolder = users.find((u) => u.id === lockHolderId);
              notify({
                type: 'info',
                message: `${lockHolder?.name || 'Someone'} is editing this item.`,
                duration: 2400,
              });
            }
          }
        } else {
          const lockedEl = getLockedElementAtCoords(coords.x, coords.y, elements);
          if (lockedEl && Object.keys(multiTouchDragsRef.current).length === 0) {
            setSelectedElementIds([lockedEl.id]);
            notify({
              type: 'info',
              message: 'Item is locked — unlock it in Layers to edit.',
              duration: 2800,
            });
          } else if (Object.keys(multiTouchDragsRef.current).length === 0 && !e.shiftKey) {
            setSelectedElementIds([]);
          }
        }
        triggerRedraw();
        return;
      }

      // Other tools ('pen', 'eraser', 'measure') in Tabletop Mode:
      if (!dragStateRef.current) {
        handleMouseDown(e);
        if (dragStateRef.current) {
          dragStateRef.current.pointerId = e.pointerId;
        }
      }
      return;
    }

    if (activePointerIds.length === 2) {
      if (dragStateRef.current && dragStateRef.current.mode === 'draw') {
        tempDrawingPathRef.current = null;
      }
      if (dragStateRef.current && dragStateRef.current.mode === 'measure') {
        setMeasurePoints(null);
      }

      const [p1, p2] = activePointerIds.map((id) => activePointersRef.current[id]);
      const coords1 = clientToCanvasCoords(p1.clientX, p1.clientY);
      const coords2 = clientToCanvasCoords(p2.clientX, p2.clientY);
      const pinchTarget = isConnected && activeTool === 'select'
        ? getPinchTargetElement(coords1, coords2, elements, locks, currentUser?.id)
        : null;

      if (pinchTarget) {
        // Commit & unlock any other elements previously locked by single touch
        commitAndUnlockActiveDrag(pinchTarget.id);

        const distance = Math.hypot(p1.clientX - p2.clientX, p1.clientY - p2.clientY);
        const startMidpoint = { x: (coords1.x + coords2.x) / 2, y: (coords1.y + coords2.y) / 2 };

        const hasExistingLock = Boolean(
          dragStateRef.current &&
          dragStateRef.current.elementId === pinchTarget.id &&
          dragStateRef.current.hasLock
        );

        const originalElements = (
          dragStateRef.current &&
          dragStateRef.current.elementId === pinchTarget.id &&
          dragStateRef.current.originalElements
        ) || [JSON.parse(JSON.stringify(pinchTarget))];

        touchStartRef.current = {
          distance,
          startMidpoint,
          token: {
            id: pinchTarget.id,
            x: pinchTarget.x,
            y: pinchTarget.y,
            width: pinchTarget.width,
            height: pinchTarget.height,
            initialCx: pinchTarget.x + pinchTarget.width / 2,
            initialCy: pinchTarget.y + pinchTarget.height / 2,
            aspectRatio: pinchTarget.width / pinchTarget.height,
            type: pinchTarget.type,
            properties: pinchTarget.properties,
          },
        };

        setSelectedElementIds([pinchTarget.id]);
        adjustElementsToFront?.([pinchTarget.id]);

        setDragState({
          mode: 'token-pinch-resize',
          elementId: pinchTarget.id,
          hasLock: hasExistingLock,
          originalElements,
        });

        if (!hasExistingLock) {
          const originTabId = tabId;
          socket.emit(EVENTS.ELEMENT_LOCK, { elementId: pinchTarget.id, tabId: originTabId }, (response) => {
            const isSameTab = tabIdRef.current === originTabId;
            if (response && response.success) {
              if (isSameTab && dragStateRef.current && dragStateRef.current.elementId === pinchTarget.id) {
                dragStateRef.current.hasLock = true;
                setLocks((prev) => ({ ...prev, [pinchTarget.id]: currentUser.id }));
              } else {
                finishFastFlickSingleElement(pinchTarget.id, originalElements, originTabId);
              }
            } else {
              if (isSameTab && dragStateRef.current && dragStateRef.current.mode === 'token-pinch-resize' && dragStateRef.current.elementId === pinchTarget.id) {
                setDragState(null);
              }
              restoreElementsSnapshot(originalElements, originTabId);
              triggerRedraw();
              notify({ type: 'info', message: 'Someone else is editing this item.', duration: 2400 });
            }
          });
        }

        triggerRedraw();
        return;
      }

      // Fall back to viewport pinch-to-zoom / pan
      commitAndUnlockActiveDrag();

      const distance = Math.hypot(p1.clientX - p2.clientX, p1.clientY - p2.clientY);
      const rect = canvasRef.current?.getBoundingClientRect();
      const offsetLeft = rect ? rect.left : 0;
      const offsetTop = rect ? rect.top : 0;
      const midpoint = {
        x: (p1.clientX + p2.clientX) / 2 - offsetLeft,
        y: (p1.clientY + p2.clientY) / 2 - offsetTop,
      };

      touchStartRef.current = {
        distance,
        midpoint,
        userZoom,
        panOffset: { ...panOffset },
      };
      setDragState({ mode: 'touch-gesture' });
      triggerRedraw();
      return;
    }

    if (activePointerIds.length === 1) {
      if (activeTool === 'pan' || isSpacePressedRef.current || e.button === 1 || e.button === 4) {
        setDragState({
          mode: 'pan',
          startX: e.clientX,
          startY: e.clientY,
          startPanOffset: { ...panOffset }
        });
        return;
      }

      handleMouseDown(e);
    }
  };

  const handlePointerMove = (e) => {
    if (activePointersRef.current[e.pointerId]) {
      activePointersRef.current[e.pointerId] = { clientX: e.clientX, clientY: e.clientY };
    }

    const activePointerIds = Object.keys(activePointersRef.current);
    const drag = dragStateRef.current;

    if (multiTouchDragsRef.current[e.pointerId]) {
      const session = multiTouchDragsRef.current[e.pointerId];
      const coords = getCanvasCoords(e);
      throttleCursorMove(coords.x, coords.y);

      if (hoveredElementId !== null) {
        setHoveredElementId(null);
      }

      const element =
        elementsRef.current.find((el) => el.id === session.elementId) ||
        elements.find((el) => el.id === session.elementId);
      if (!element) return;

      const { x: newX, y: newY } = calculateSnappedDragPosition(
        element,
        coords,
        session.offsetX,
        session.offsetY,
        roomSettings
      );

      if (element.x !== newX || element.y !== newY) {
        if (Array.isArray(elementsRef.current)) {
          elementsRef.current = elementsRef.current.map((el) =>
            el.id === session.elementId ? { ...el, x: newX, y: newY } : el
          );
        }
        setElements((prev) =>
          prev.map((el) => (el.id === session.elementId ? { ...el, x: newX, y: newY } : el))
        );

        const socket = socketRef.current;
        if (session.hasLock && socket && socket.connected) {
          socket.emit(EVENTS.ELEMENT_UPDATE, {
            elementId: session.elementId,
            updates: { x: newX, y: newY },
            tabId,
          });
        }
        triggerRedraw();
      }
      return;
    }

    if (drag) {
      if (drag.mode === 'multi-touch-move') {
        return;
      }
      if (drag.pointerId !== undefined && drag.pointerId !== e.pointerId) {
        return;
      }
      if (drag.mode === 'token-pinch-resize' && activePointerIds.length === 2) {
        const [p1, p2] = activePointerIds.map((id) => activePointersRef.current[id]);
        const newDistance = Math.hypot(p1.clientX - p2.clientX, p1.clientY - p2.clientY);
        const c1 = clientToCanvasCoords(p1.clientX, p1.clientY);
        const c2 = clientToCanvasCoords(p2.clientX, p2.clientY);
        const newMidpoint = { x: (c1.x + c2.x) / 2, y: (c1.y + c2.y) / 2 };

        const start = touchStartRef.current;
        if (start && start.token) {
          const resized = calculateTokenPinchResize(
            start.token,
            start.distance,
            newDistance,
            start.startMidpoint,
            newMidpoint
          );

          const el = elementsRef.current.find((item) => item.id === drag.elementId);
          if (el) {
            const updated = {
              ...el,
              x: resized.x,
              y: resized.y,
              width: resized.width,
              height: resized.height,
            };

            if (Array.isArray(elementsRef.current)) {
              elementsRef.current = elementsRef.current.map((item) => (item.id === drag.elementId ? updated : item));
            }
            setElements((prev) =>
              prev.map((item) => (item.id === drag.elementId ? updated : item))
            );

            const socket = socketRef.current;
            if (drag.hasLock && socket && socket.connected) {
              socket.emit(EVENTS.ELEMENT_UPDATE, {
                elementId: updated.id,
                updates: {
                  x: resized.x,
                  y: resized.y,
                  width: resized.width,
                  height: resized.height,
                },
                tabId,
              });
            }

            triggerRedraw();
          }
        }
        return;
      }

      if (drag.mode === 'touch-gesture' && activePointerIds.length === 2) {
        const [p1, p2] = activePointerIds.map(id => activePointersRef.current[id]);
        const newDistance = Math.hypot(p1.clientX - p2.clientX, p1.clientY - p2.clientY);
        const rect = canvasRef.current?.getBoundingClientRect();
        const offsetLeft = rect ? rect.left : 0;
        const offsetTop = rect ? rect.top : 0;
        const newMidpoint = {
          x: (p1.clientX + p2.clientX) / 2 - offsetLeft,
          y: (p1.clientY + p2.clientY) / 2 - offsetTop,
        };

        const start = touchStartRef.current;
        if (start && start.distance > 0) {
          const zoomFactor = newDistance / start.distance;
          const nextZoom = Math.min(8.0, Math.max(0.25, start.userZoom * zoomFactor));

          const newPan = calculateFocalZoomPan(
            start.panOffset,
            start.userZoom,
            nextZoom,
            start.midpoint,
            newMidpoint,
            canvasSize
          );

          setUserZoom(nextZoom);
          setPanOffset(newPan);
          triggerRedraw();
        }
        return;
      }

      if (drag.mode === 'pan') {
        const dx = e.clientX - drag.startX;
        const dy = e.clientY - drag.startY;
        setPanOffset({
          x: drag.startPanOffset.x + dx,
          y: drag.startPanOffset.y + dy
        });
        triggerRedraw();
        return;
      }

      if (drag.mode === 'measure') {
        const coords = getCanvasCoords(e);
        const dx = coords.x - drag.startX;
        const dy = coords.y - drag.startY;
        if (Math.hypot(dx, dy) > 5) {
          drag.hasMoved = true;
        }
        const globalGridSnapping = roomSettings?.gridSnapping === true;
        const showGrid = roomSettings?.showGrid === true;
        const snappedCoords = (globalGridSnapping && showGrid)
          ? getSnappedCenter(coords.x, coords.y, roomSettings?.gridType || 'square', roomSettings?.gridSize || 40)
          : coords;

        setMeasurePoints((prev) => {
          if (!prev) return prev;
          if (prev.current.x === snappedCoords.x && prev.current.y === snappedCoords.y) return prev;
          return { ...prev, current: snappedCoords };
        });
        triggerRedraw();
        return;
      }

      handleMouseMove(e);
    } else {
      const coords = getCanvasCoords(e);
      throttleCursorMove(coords.x, coords.y);

      if (activeTool === 'eraser') {
        eraserHoverRef.current = coords;
        triggerRedraw();
      }

      let nextCursor = null;
      const { scale } = getViewportTransform();

      if (activeTool === 'select') {
        if (selectedElementIds.length === 1) {
          const activeElement = elements.find((el) => el.id === selectedElementIds[0]);
          if (
            activeElement &&
            !activeElement.properties?.locked &&
            (!locks[activeElement.id] || locks[activeElement.id] === currentUser?.id)
          ) {
            const handle = getHandleAtCoords(coords.x, coords.y, activeElement, scale);
            if (handle === 'nw' || handle === 'se') nextCursor = 'cursor-nwse-resize';
            else if (handle === 'ne' || handle === 'sw') nextCursor = 'cursor-nesw-resize';
            else if (handle === 'rotate') nextCursor = 'cursor-grab';
          }
        } else if (selectedElementIds.length > 1) {
          const anyUnlocked = selectedElementIds.some((id) => {
            const el = elements.find((item) => item.id === id);
            return el && !el.properties?.locked && (!locks[el.id] || locks[el.id] === currentUser?.id);
          });
          if (anyUnlocked) {
            const bbox = getGroupBoundingBox(selectedElementIds, elements);
            if (bbox) {
              const handle = getGroupHandleAtCoords(coords.x, coords.y, bbox, scale);
              if (handle === 'nw' || handle === 'se') nextCursor = 'cursor-nwse-resize';
              else if (handle === 'ne' || handle === 'sw') nextCursor = 'cursor-nesw-resize';
              else if (handle === 'rotate') nextCursor = 'cursor-grab';
            }
          }
        }

        const hovered = getHoveredElement(coords.x, coords.y, elements);
        if (hovered) {
          if (hovered.properties?.tooltip?.enabled) {
            setHoveredElementId(hovered.id);
          } else {
            setHoveredElementId(null);
          }
          if (!nextCursor) {
            if (
              selectedElementIds.includes(hovered.id) &&
              !hovered.properties?.locked &&
              (!locks[hovered.id] || locks[hovered.id] === currentUser?.id)
            ) {
              nextCursor = 'cursor-move';
            } else {
              nextCursor = 'cursor-pointer';
            }
          }
        } else {
          setHoveredElementId(null);
        }
      } else if (activeTool === 'pan') {
        const hovered = getHoveredElement(coords.x, coords.y, elements);
        if (hovered && hovered.properties?.tooltip?.enabled) {
          setHoveredElementId(hovered.id);
        } else {
          setHoveredElementId(null);
        }
      }

      setHoverCursor((prev) => (prev !== nextCursor ? nextCursor : prev));

      if (activeTool === 'measure' && measurePoints && !measurePoints.isEstablished) {
        const globalGridSnapping = roomSettings?.gridSnapping === true;
        const showGrid = roomSettings?.showGrid === true;
        const snappedCoords = (globalGridSnapping && showGrid)
          ? getSnappedCenter(coords.x, coords.y, roomSettings?.gridType || 'square', roomSettings?.gridSize || 40)
          : coords;

        setMeasurePoints((prev) => {
          if (!prev) return prev;
          if (prev.current.x === snappedCoords.x && prev.current.y === snappedCoords.y) return prev;
          return { ...prev, current: snappedCoords };
        });
        triggerRedraw();
      }
    }
  };

  const finishPointerDragSession = (pointerId) => {
    const drag = dragStateRef.current;
    if (!drag) return false;
    if (drag.pointerId !== undefined && drag.pointerId !== pointerId) {
      return true;
    }
    if (drag.mode === 'multi-touch-move') {
      if (Object.keys(multiTouchDragsRef.current).length === 0) {
        setDragState(null);
        triggerRedraw();
      }
      return true;
    }
    if (drag.mode === 'touch-gesture' || drag.mode === 'pan') {
      setDragState(null);
      triggerRedraw();
      return true;
    }
    return false;
  };

  const handlePointerUp = (e) => {
    try {
      if (containerRef.current?.hasPointerCapture?.(e.pointerId)) {
        containerRef.current?.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release capture errors
    }
    delete activePointersRef.current[e.pointerId];

    if (finishMultiTouchDrag(e.pointerId)) {
      triggerRedraw();
      return;
    }

    if (finishPointerDragSession(e.pointerId)) {
      return;
    }

    if (dragStateRef.current) {
      handleMouseUp();
    }
  };

  const handlePointerCancel = (e) => {
    try {
      if (containerRef.current?.hasPointerCapture?.(e.pointerId)) {
        containerRef.current?.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release capture errors
    }
    delete activePointersRef.current[e.pointerId];
    setHoverCursor(null);

    if (finishMultiTouchDrag(e.pointerId)) {
      triggerRedraw();
      return;
    }

    if (finishPointerDragSession(e.pointerId)) {
      return;
    }

    if (dragStateRef.current) {
      handleMouseUp();
    }
  };

  const handlePointerLeave = (e) => {
    // If the pointer is captured, the user is actively dragging; do not abort the drag
    if (containerRef.current?.hasPointerCapture?.(e.pointerId)) {
      return;
    }

    delete activePointersRef.current[e.pointerId];
    setHoverCursor(null);

    if (finishMultiTouchDrag(e.pointerId)) {
      triggerRedraw();
      return;
    }

    if (finishPointerDragSession(e.pointerId)) {
      return;
    }

    setHoveredElementId(null);
    const hadEraserHover = Boolean(eraserHoverRef.current);
    eraserHoverRef.current = null;
    handleMouseUp();
    if (hadEraserHover) {
      triggerRedraw();
    }
  };

  const handleWheel = (e) => {
    if (!e.deltaY) return;
    const nextZoom = calculateMultiplicativeZoom(userZoom, e.deltaY < 0 ? 'in' : 'out', 1.08, 0.25, 8.0);

    const canvas = canvasRef.current;
    if (canvas) {
      const rect = canvas.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      const newPan = calculateFocalZoomPan(
        panOffset,
        userZoom,
        nextZoom,
        { x: mouseX, y: mouseY },
        { x: mouseX, y: mouseY },
        canvasSize
      );

      setUserZoom(nextZoom);
      setPanOffset(newPan);
    }

    triggerRedraw();
  };

  const notifyLockedErase = (elementsToErase) => {
    const hasBoardLocked = elementsToErase.some((el) => el.properties?.locked);
    notify({
      type: hasBoardLocked ? 'warning' : 'info',
      message: hasBoardLocked
        ? 'This drawing is locked — unlock it in Layers first.'
        : 'Someone else is editing this drawing.',
      duration: 2400,
    });
  };

  const runEraserStep = (dragSession, targetX, targetY) => {
    if (!dragSession) return;
    const socket = socketRef.current;
    const targetTabId = tabId;
    const eraserRad = eraserSize / 2;
    const currentEls = getTabElements(targetTabId);
    const elementsToErase = currentEls.filter(
      (el) => el.type === 'path' && checkEraserIntersectsPath(targetX, targetY, eraserRad, el)
    );
    if (elementsToErase.length === 0) return;

    const unlockableElements = elementsToErase.filter((el) => {
      if (el.properties?.locked) return false;
      const lockHolderId = locks[el.id];
      return !lockHolderId || lockHolderId === currentUser?.id;
    });

    if (unlockableElements.length === 0) {
      if (!dragSession.lockWarned) {
        dragSession.lockWarned = true;
        notifyLockedErase(elementsToErase);
      }
      return;
    }

    if (!socket || !socket.connected) {
      if (!dragSession.offlineWarned) {
        dragSession.offlineWarned = true;
        notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      }
      return;
    }

    const splitEntries = unlockableElements.map((el) => ({
      original: el,
      subPaths: splitPathElement(targetX, targetY, eraserRad, el),
    }));
    if (splitEntries.length === 0) return;

    const updateTargetTabElements = (transformFn) => {
      if (setTabsRef.current) {
        setTabsRef.current((prev) => {
          const nextTabs = prev.map((t) =>
            t.id === targetTabId
              ? { ...t, elements: transformFn(t.elements || []) }
              : t
          );
          if (tabIdRef.current === targetTabId) {
            const target = nextTabs.find((t) => t.id === targetTabId);
            if (target) {
              elementsRef.current = target.elements;
            }
          }
          return nextTabs;
        });
      } else if (tabIdRef.current === targetTabId && Array.isArray(elementsRef.current)) {
        const nextList = transformFn(elementsRef.current);
        elementsRef.current = nextList;
        setElements(nextList);
      }
    };

    const liveSplitEntries = [];
    let updaterExecuted = false;
    updateTargetTabElements((list) => {
      if (!updaterExecuted) {
        updaterExecuted = true;
        const presentIdSet = new Set(list.map((el) => el.id));
        const stepEntries = splitEntries.filter((entry) => presentIdSet.has(entry.original.id));
        liveSplitEntries.push(...stepEntries);
      }
      const stepDeleteSet = new Set(liveSplitEntries.map((entry) => entry.original.id));
      if (stepDeleteSet.size === 0) return list;
      const stepCreateEls = liveSplitEntries.flatMap((entry) => entry.subPaths);
      return [
        ...list.filter((el) => !stepDeleteSet.has(el.id)),
        ...stepCreateEls,
      ];
    });
    if (!updaterExecuted) {
      liveSplitEntries.push(...splitEntries);
    }
    if (liveSplitEntries.length === 0) return;

    const toDeleteIds = liveSplitEntries.map((entry) => entry.original.id);
    const toCreateElements = liveSplitEntries.flatMap((entry) => entry.subPaths);
    const deleteIdSet = new Set(toDeleteIds);

    setSelectedElementIds((prev) => prev.filter((id) => !deleteIdSet.has(id)));
    dragSession.deletedIds.push(...toDeleteIds);
    dragSession.createdElements.push(...toCreateElements);

    const emitWithTimeout = (eventName, payload) =>
      new Promise((resolve) => {
        if (!socket.connected) {
          resolve({ success: false, error: 'Offline — waiting to reconnect.' });
          return;
        }
        let settled = false;
        let timerId = null;
        const finish = (res) => {
          if (settled) return;
          settled = true;
          if (timerId) clearTimeout(timerId);
          socket.off?.(EVENTS.DISCONNECT, onDisconnect);
          resolve(res);
        };
        const onDisconnect = () => finish({ success: false, disconnected: true });
        timerId = setTimeout(() => finish({ success: false, timedOut: true }), 8000);
        socket.once?.(EVENTS.DISCONNECT, onDisconnect);
        socket.emit(eventName, payload, (res) => finish(res || { success: false }));
      });

    const chained = canvasMutationChainRef.current.then(async () => {
      const liveEntries = liveSplitEntries.filter((entry) => !dragSession.abortedFragmentIds.has(entry.original.id));
      const droppedEntries = liveSplitEntries.filter((entry) => dragSession.abortedFragmentIds.has(entry.original.id));
      if (droppedEntries.length > 0) {
        const droppedSubIds = new Set();
        droppedEntries.forEach((entry) => {
          entry.subPaths.forEach((sp) => {
            droppedSubIds.add(sp.id);
            dragSession.abortedFragmentIds.add(sp.id);
          });
        });
        if (droppedSubIds.size > 0) {
          updateTargetTabElements((list) => list.filter((el) => !droppedSubIds.has(el.id)));
          triggerRedraw();
        }
      }
      if (liveEntries.length === 0) return;

      const serverDeleteIds = liveEntries.map((entry) => entry.original.id);
      const delRes = await emitWithTimeout(EVENTS.ELEMENT_DELETE, { elementIds: serverDeleteIds, tabId: targetTabId });
      const confirmedDeleteSet =
        delRes && delRes.success !== false
          ? new Set(Array.isArray(delRes.deletedIds) ? delRes.deletedIds : serverDeleteIds)
          : new Set();

      const missingSet = new Set(Array.isArray(delRes?.missingIds) ? delRes.missingIds : []);
      const boardLockedSet = new Set(Array.isArray(delRes?.boardLockedIds) ? delRes.boardLockedIds : []);
      const lockedByOtherSet = new Set(Array.isArray(delRes?.lockedByOtherIds) ? delRes.lockedByOtherIds : []);

      const rejectedEntries = liveEntries.filter((entry) => !confirmedDeleteSet.has(entry.original.id));
      if (rejectedEntries.length > 0) {
        const subIdsToRemove = new Set();
        const originalsToRestore = [];
        rejectedEntries.forEach((entry) => {
          entry.subPaths.forEach((sp) => {
            subIdsToRemove.add(sp.id);
            dragSession.abortedFragmentIds.add(sp.id);
          });
          if (!missingSet.has(entry.original.id)) {
            originalsToRestore.push(entry.original);
          }
        });

        const reconcileRejections = (list) => {
          const withoutSplitOrMissing = list.filter(
            (el) => !subIdsToRemove.has(el.id) && !missingSet.has(el.id)
          );
          if (originalsToRestore.length === 0) {
            return withoutSplitOrMissing;
          }
          const present = new Set(withoutSplitOrMissing.map((el) => el.id));
          const missingOriginals = originalsToRestore.filter((orig) => !present.has(orig.id));
          return [...withoutSplitOrMissing, ...missingOriginals];
        };

        updateTargetTabElements(reconcileRejections);
        triggerRedraw();

        if ((delRes?.disconnected || delRes?.timedOut) && !dragSession.offlineWarned) {
          dragSession.offlineWarned = true;
          notify({ type: 'warning', message: 'Connection interrupted while erasing.' });
        } else if (originalsToRestore.length > 0 && !dragSession.lockWarned) {
          if (boardLockedSet.size > 0) {
            dragSession.lockWarned = true;
            notify({ type: 'warning', message: 'This drawing is locked — unlock it in Layers first.' });
          } else if (lockedByOtherSet.size > 0) {
            dragSession.lockWarned = true;
            notify({ type: 'info', message: 'Someone else is editing this drawing.', duration: 2400 });
          } else if (!delRes?.disconnected && !delRes?.timedOut && missingSet.size === 0) {
            dragSession.lockWarned = true;
            notify({ type: 'error', message: "Couldn't erase that drawing." });
          }
        }
      }

      const confirmedEntries = liveEntries.filter((entry) => confirmedDeleteSet.has(entry.original.id));
      for (const entry of confirmedEntries) {
        dragSession.confirmedDeletedIds.add(entry.original.id);
        for (const newEl of entry.subPaths) {
          const createRes = await emitWithTimeout(EVENTS.ELEMENT_CREATE, { element: newEl, tabId: targetTabId });
          if (createRes && createRes.success !== false) {
            const savedEl = createRes.element || newEl;
            dragSession.confirmedCreatedMap.set(savedEl.id, savedEl);
          } else {
            dragSession.abortedFragmentIds.add(newEl.id);
            updateTargetTabElements((list) => list.filter((el) => el.id !== newEl.id));
            triggerRedraw();
            if (!dragSession.offlineWarned) {
              dragSession.offlineWarned = true;
              notify({ type: 'error', message: createRes?.error || "Couldn't finish erasing that drawing." });
            }
          }
        }
      }
    });

    canvasMutationChainRef.current = chained;
    dragSession.emitChain = chained;
    dragSession.pendingPromises.push(chained);
  };

  const handleMouseDown = (e) => {
    setHoveredElementId(null);
    const coords = getCanvasCoords(e);

    if (activeTool === 'measure') {
      const globalGridSnapping = roomSettings?.gridSnapping === true;
      const showGrid = roomSettings?.showGrid === true;
      const snappedCoords = (globalGridSnapping && showGrid)
        ? getSnappedCenter(coords.x, coords.y, roomSettings?.gridType || 'square', roomSettings?.gridSize || 40)
        : coords;

      setDragState({
        mode: 'measure',
        startX: coords.x,
        startY: coords.y,
        hasMoved: false,
      });

      if (!measurePoints || measurePoints.isEstablished) {
        setMeasurePoints({
          start: snappedCoords,
          current: snappedCoords,
          isEstablished: false
        });
      } else {
        setMeasurePoints((prev) => ({
          ...prev,
          current: snappedCoords,
          isEstablished: true
        }));
      }
      triggerRedraw();
      return;
    }

    const socket = socketRef.current;
    const isConnected = Boolean(socket && socket.connected);
    const { scale } = getViewportTransform();

    if (!isConnected) {
      if (activeTool === 'pen' || activeTool === 'eraser') {
        notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
        return;
      }

      if (selectedElementIds.length > 1) {
        const bbox = getGroupBoundingBox(selectedElementIds, elements);
        if (bbox && getGroupHandleAtCoords(coords.x, coords.y, bbox, scale)) {
          notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
          return;
        }
      } else if (selectedElementIds.length === 1) {
        const activeElement = elements.find((el) => el.id === selectedElementIds[0]);
        if (activeElement && !activeElement.properties?.locked && getHandleAtCoords(coords.x, coords.y, activeElement, scale)) {
          notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
          return;
        }
      }

      const hitElement =
        getElementAtCoords(coords.x, coords.y, elements) ||
        getLockedElementAtCoords(coords.x, coords.y, elements);
      if (hitElement) {
        if (e.shiftKey) {
          const isSelected = selectedElementIds.includes(hitElement.id);
          setSelectedElementIds(
            isSelected
              ? selectedElementIds.filter((id) => id !== hitElement.id)
              : [...selectedElementIds, hitElement.id]
          );
        } else {
          setSelectedElementIds([hitElement.id]);
        }
        triggerRedraw();
        return;
      }

      if (!e.shiftKey) {
        setSelectedElementIds([]);
      }
      setDragState({
        mode: 'select',
        startX: coords.x,
        startY: coords.y,
        currentX: coords.x,
        currentY: coords.y,
        isAddingSelection: e.shiftKey,
        initialSelection: [...selectedElementIds],
      });
      return;
    }

    if (activeTool === 'pen') {
      tempDrawingPathRef.current = {
        points: [coords],
        stroke: penColor,
        strokeWidth: penSize,
      };
      setDragState({
        mode: 'draw',
        originTabId: tabId,
      });
      triggerRedraw();
      return;
    }

    if (activeTool === 'eraser') {
      const eraseSession = {
        mode: 'erase',
        deletedIds: [],
        createdElements: [],
        confirmedDeletedIds: new Set(),
        confirmedCreatedMap: new Map(),
        abortedFragmentIds: new Set(),
        emitChain: Promise.resolve(),
        pendingPromises: [],
        startX: coords.x,
        startY: coords.y,
        isTouch: e.pointerType === 'touch',
        originalElementsMap: new Map(
          getTabElements(tabId)
            .map((el, idx) => ({ el, idx }))
            .filter(({ el }) => el.type === 'path')
            .map(({ el, idx }) => [el.id, { ...JSON.parse(JSON.stringify(el)), _layerIndex: idx }])
        ),
      };

      setDragState(eraseSession);
      eraserHoverRef.current = coords;

      // On touch devices, defer destructive path deletions until movement or tap-up
      // so the first finger of a 2-finger pinch gesture does not accidentally delete paths.
      if (e.pointerType === 'touch') {
        triggerRedraw();
        return;
      }

      runEraserStep(eraseSession, coords.x, coords.y);
      triggerRedraw();
      return;
    }

    if (selectedElementIds.length > 1) {
      const bbox = getGroupBoundingBox(selectedElementIds, elements);
      if (bbox) {
        const handle = getGroupHandleAtCoords(coords.x, coords.y, bbox, scale);
        if (handle) {
          const targetIds = selectedElementIds.filter((id) => {
            const item = elements.find((el) => el.id === id);
            return item && !item.properties?.locked && (!locks[id] || locks[id] === currentUser?.id);
          });
          if (targetIds.length === 0) {
            const hasBoardLocked = selectedElementIds.some(
              (id) => elements.find((el) => el.id === id)?.properties?.locked
            );
            notify({
              type: hasBoardLocked ? 'warning' : 'info',
              message: hasBoardLocked
                ? 'Selected items are locked — unlock them in Layers first.'
                : 'Someone else is editing those items.',
            });
            return;
          }

          const originalGroupElements = targetIds
            .map((id) => elements.find((el) => el.id === id))
            .filter(Boolean)
            .map((el) => JSON.parse(JSON.stringify(el)));

          setDragState({
            mode: handle === 'rotate' ? 'group-rotate' : 'group-resize',
            handleType: handle,
            bbox,
            initialMouseX: coords.x,
            initialMouseY: coords.y,
            initialElements: elements.map(el => ({ ...el, properties: { ...el.properties } })),
            lockedIds: [],
            originalElements: originalGroupElements,
          });

          const originTabId = tabId;
          socket.emit(EVENTS.ELEMENT_LOCK, { elementIds: targetIds, tabId: originTabId }, (response) => {
            handleGroupLockAck(response, targetIds, originalGroupElements, originTabId);
          });
          return;
        }
      }
    }

    if (selectedElementIds.length === 1) {
      const activeElement = elements.find((el) => el.id === selectedElementIds[0]);
      if (activeElement) {
        const lockHolderId = locks[activeElement.id];
        const isLockedBySomeoneElse = lockHolderId && lockHolderId !== currentUser?.id;

        if (!activeElement.properties?.locked && !isLockedBySomeoneElse) {
          const handle = getHandleAtCoords(coords.x, coords.y, activeElement, scale);
          if (handle) {
            const originalResizeSnapshot = [JSON.parse(JSON.stringify(activeElement))];
            setDragState({
              elementId: activeElement.id,
              mode: handle === 'rotate' ? 'rotate' : 'resize',
              handleType: handle,
              initialWidth: activeElement.width,
              initialHeight: activeElement.height,
              initialX: activeElement.x,
              initialY: activeElement.y,
              initialRotation: activeElement.properties?.rotation || 0,
              initialMouseX: coords.x,
              initialMouseY: coords.y,
              aspectRatio: activeElement.width / activeElement.height,
              hasLock: false,
              originalElements: originalResizeSnapshot,
            });

            const activeId = activeElement.id;
            const originTabId = tabId;
            socket.emit(EVENTS.ELEMENT_LOCK, { elementId: activeId, tabId: originTabId }, (response) => {
              const isSameTab = tabIdRef.current === originTabId;
              if (response && response.success) {
                if (isSameTab && dragStateRef.current && dragStateRef.current.elementId === activeId) {
                  dragStateRef.current.hasLock = true;
                  setLocks((prev) => ({ ...prev, [activeId]: currentUser.id }));
                } else {
                  finishFastFlickSingleElement(activeId, originalResizeSnapshot, originTabId);
                }
              } else {
                if (isSameTab && dragStateRef.current && dragStateRef.current.elementId === activeId) {
                  setDragState(null);
                }
                restoreElementsSnapshot(originalResizeSnapshot, originTabId);
                triggerRedraw();
                notify({ type: 'info', message: 'Someone else is editing this item.', duration: 2400 });
              }
            });
            return;
          }
        }
      }
    }

    const element = getElementAtCoords(coords.x, coords.y, elements);
    if (element) {
      const lockHolderId = locks[element.id];
      if (lockHolderId && lockHolderId !== currentUser?.id) {
        setSelectedElementIds([element.id]);
        const lockHolder = users.find((u) => u.id === lockHolderId);
        notify({
          type: 'info',
          message: `${lockHolder?.name || 'Someone'} is editing this item.`,
          duration: 2400,
        });
        return;
      }

      if (e.shiftKey) {
        const isSelected = selectedElementIds.includes(element.id);
        const newSelection = isSelected
          ? selectedElementIds.filter(id => id !== element.id)
          : [...selectedElementIds, element.id];
        setSelectedElementIds(newSelection);
        if (!isSelected) {
          adjustElementsToFront?.([element.id]);
        }
        return;
      }

      if (selectedElementIds.includes(element.id) && selectedElementIds.length > 1) {
        const targetIds = selectedElementIds.filter((id) => {
          const item = elements.find((el) => el.id === id);
          return item && !item.properties?.locked && (!locks[id] || locks[id] === currentUser?.id);
        });
        if (targetIds.length === 0) {
          const hasBoardLocked = selectedElementIds.some(
            (id) => elements.find((el) => el.id === id)?.properties?.locked
          );
          notify({
            type: hasBoardLocked ? 'warning' : 'info',
            message: hasBoardLocked
              ? 'Selected items are locked — unlock them in Layers first.'
              : 'Someone else is editing those items.',
          });
          return;
        }
        adjustElementsToFront?.(selectedElementIds);
        const bbox = getGroupBoundingBox(selectedElementIds, elements);
        if (bbox) {
          const originalGroupMoveElements = targetIds
            .map((id) => elements.find((el) => el.id === id))
            .filter(Boolean)
            .map((el) => JSON.parse(JSON.stringify(el)));

          setDragState({
            mode: 'group-move',
            bbox,
            elementId: element.id,
            offsetX: coords.x,
            offsetY: coords.y,
            initialElements: elements.map(el => ({ ...el, properties: { ...el.properties } })),
            lockedIds: [],
            originalElements: originalGroupMoveElements,
          });

          const originTabId = tabId;
          socket.emit(EVENTS.ELEMENT_LOCK, { elementIds: targetIds, tabId: originTabId }, (response) => {
            handleGroupLockAck(response, targetIds, originalGroupMoveElements, originTabId);
          });
          return;
        }
      }

      setSelectedElementIds([element.id]);
      adjustElementsToFront?.([element.id]);

      const originalMoveSnapshot = [JSON.parse(JSON.stringify(element))];
      setDragState({
        elementId: element.id,
        mode: 'move',
        offsetX: coords.x - element.x,
        offsetY: coords.y - element.y,
        hasLock: false,
        originalElements: originalMoveSnapshot,
      });

      const targetId = element.id;
      const originTabId = tabId;
      socket.emit(EVENTS.ELEMENT_LOCK, { elementId: targetId, tabId: originTabId }, (response) => {
        const isSameTab = tabIdRef.current === originTabId;
        const matchingMultiSession = isSameTab
          ? Object.values(multiTouchDragsRef.current).find(
              (session) => session && session.elementId === targetId
            )
          : null;
        const isInGroupDrag =
          isSameTab &&
          dragStateRef.current?.mode?.startsWith('group-') &&
          Array.isArray(dragStateRef.current?.originalElements) &&
          dragStateRef.current.originalElements.some((el) => el?.id === targetId);
        if (response && response.success) {
          if (isSameTab && dragStateRef.current && dragStateRef.current.elementId === targetId) {
            dragStateRef.current.hasLock = true;
            setLocks((prev) => ({ ...prev, [targetId]: currentUser.id }));
          } else if (matchingMultiSession) {
            matchingMultiSession.hasLock = true;
            setLocks((prev) => ({ ...prev, [targetId]: currentUser.id }));
          } else if (isInGroupDrag) {
            if (!dragStateRef.current.lockedIds) dragStateRef.current.lockedIds = [];
            if (!dragStateRef.current.lockedIds.includes(targetId)) {
              dragStateRef.current.lockedIds.push(targetId);
            }
            setLocks((prev) => ({ ...prev, [targetId]: currentUser.id }));
          } else {
            finishFastFlickSingleElement(targetId, originalMoveSnapshot, originTabId);
          }
        } else {
          if (isSameTab && dragStateRef.current && dragStateRef.current.elementId === targetId) {
            setDragState(null);
          }
          if (!matchingMultiSession && !isInGroupDrag) {
            restoreElementsSnapshot(originalMoveSnapshot, originTabId);
          }
          triggerRedraw();
          notify({ type: 'info', message: 'Someone else is editing this item.', duration: 2400 });
        }
      });
    } else {
      const lockedEl = getLockedElementAtCoords(coords.x, coords.y, elements);
      if (lockedEl && !e.shiftKey) {
        setSelectedElementIds([lockedEl.id]);
        notify({
          type: 'info',
          message: 'Item is locked — unlock it in Layers to edit.',
          duration: 2800,
        });
        return;
      }

      if (!e.shiftKey) {
        setSelectedElementIds([]);
      }

      setDragState({
        mode: 'select',
        startX: coords.x,
        startY: coords.y,
        currentX: coords.x,
        currentY: coords.y,
        isAddingSelection: e.shiftKey,
        initialSelection: [...selectedElementIds],
      });
    }
  };

  const handleMouseMove = (e) => {
    const coords = getCanvasCoords(e);
    throttleCursorMove(coords.x, coords.y);

    if (activeTool === 'eraser') {
      eraserHoverRef.current = coords;
      triggerRedraw();
    }

    const drag = dragStateRef.current;
    if (drag) {
      if (hoveredElementId !== null) {
        setHoveredElementId(null);
      }
      if (drag.mode === 'draw') {
        if (tempDrawingPathRef.current) {
          tempDrawingPathRef.current.points.push(coords);
          triggerRedraw();
        }
        return;
      }

      if (drag.mode === 'erase') {
        runEraserStep(drag, coords.x, coords.y);
        return;
      }

      if (drag.mode === 'select') {
        drag.currentX = coords.x;
        drag.currentY = coords.y;
        triggerRedraw();
        return;
      }

      let updatesBatch = [];

      if (drag.mode === 'group-move') {
        const dx = Math.round(coords.x - drag.offsetX);
        const dy = Math.round(coords.y - drag.offsetY);

        let finalDx = dx;
        let finalDy = dy;

        const globalGridSnapping = roomSettings?.gridSnapping === true;
        const showGrid = roomSettings?.showGrid === true;
        
        const primaryEl = drag.initialElements.find(item => item.id === drag.elementId);
        if (primaryEl && globalGridSnapping && primaryEl.properties?.snapToGrid !== false && showGrid) {
          const w = primaryEl.width;
          const h = primaryEl.height;
          const cx = primaryEl.x + dx + w / 2;
          const cy = primaryEl.y + dy + h / 2;
          const snapped = getSnappedCenter(cx, cy, roomSettings?.gridType || 'square', roomSettings?.gridSize || 40);
          
          finalDx = Math.round(snapped.x - w / 2 - primaryEl.x);
          finalDy = Math.round(snapped.y - h / 2 - primaryEl.y);
        }

        const activeIds = drag.lockedIds.length > 0
          ? drag.lockedIds
          : selectedElementIds.filter((id) => {
              const item = drag.initialElements.find((el) => el.id === id);
              return item && !item.properties?.locked && (!locks[id] || locks[id] === currentUser?.id);
            });

        updatesBatch = activeIds.map((id) => {
          const initEl = drag.initialElements.find(item => item.id === id);
          if (!initEl) return null;
          return {
            elementId: id,
            updates: {
              x: initEl.x + finalDx,
              y: initEl.y + finalDy,
            }
          };
        }).filter(Boolean);
      }
      else if (drag.mode === 'group-rotate') {
        const cx = drag.bbox.cx;
        const cy = drag.bbox.cy;
        const initialAngle = Math.atan2(drag.initialMouseY - cy, drag.initialMouseX - cx);
        const currentAngle = Math.atan2(coords.y - cy, coords.x - cx);
        const deltaAngle = currentAngle - initialAngle;

        const activeIds = drag.lockedIds.length > 0
          ? drag.lockedIds
          : selectedElementIds.filter((id) => {
              const item = drag.initialElements.find((el) => el.id === id);
              return item && !item.properties?.locked && (!locks[id] || locks[id] === currentUser?.id);
            });

        updatesBatch = activeIds.map((id) => {
          const initEl = drag.initialElements.find(item => item.id === id);
          if (!initEl) return null;

          const elW = initEl.width;
          const elH = initEl.height;
          const elCx = initEl.x + elW / 2;
          const elCy = initEl.y + elH / 2;

          const rx = elCx - cx;
          const ry = elCy - cy;
          const newCx = cx + rx * Math.cos(deltaAngle) - ry * Math.sin(deltaAngle);
          const newCy = cy + rx * Math.sin(deltaAngle) + ry * Math.cos(deltaAngle);

          const newRotation = (initEl.properties?.rotation || 0) + deltaAngle;

          return {
            elementId: id,
            updates: {
              x: Math.round(newCx - elW / 2),
              y: Math.round(newCy - elH / 2),
              properties: {
                ...initEl.properties,
                rotation: newRotation,
              }
            }
          };
        }).filter(Boolean);
      }
      else if (drag.mode === 'group-resize') {
        const dx = coords.x - drag.initialMouseX;
        const dy = coords.y - drag.initialMouseY;
        const bbox = drag.bbox;

        let scaleX = 1;
        let scaleY = 1;

        if (drag.handleType === 'nw') {
          scaleX = (bbox.width - dx) / bbox.width;
          scaleY = (bbox.height - dy) / bbox.height;
        } else if (drag.handleType === 'ne') {
          scaleX = (bbox.width + dx) / bbox.width;
          scaleY = (bbox.height - dy) / bbox.height;
        } else if (drag.handleType === 'se') {
          scaleX = (bbox.width + dx) / bbox.width;
          scaleY = (bbox.height + dy) / bbox.height;
        } else if (drag.handleType === 'sw') {
          scaleX = (bbox.width - dx) / bbox.width;
          scaleY = (bbox.height + dy) / bbox.height;
        }

        scaleX = Math.max(scaleX, 0.05);
        scaleY = Math.max(scaleY, 0.05);

        const activeIds = drag.lockedIds.length > 0
          ? drag.lockedIds
          : selectedElementIds.filter((id) => {
              const item = drag.initialElements.find((el) => el.id === id);
              return item && !item.properties?.locked && (!locks[id] || locks[id] === currentUser?.id);
            });

        updatesBatch = activeIds.map((id) => {
          const initEl = drag.initialElements.find(item => item.id === id);
          if (!initEl) return null;

          const elW = initEl.width;
          const elH = initEl.height;
          const elCx = initEl.x + elW / 2;
          const elCy = initEl.y + elH / 2;

          let newW = Math.round(elW * scaleX);
          let newH = Math.round(elH * scaleY);
          newW = Math.max(newW, 10);
          newH = Math.max(newH, 10);

          const rx = elCx - bbox.cx;
          const ry = elCy - bbox.cy;
          const newCx = bbox.cx + rx * scaleX;
          const newCy = bbox.cy + ry * scaleY;

          return {
            elementId: id,
            updates: {
              x: Math.round(newCx - newW / 2),
              y: Math.round(newCy - newH / 2),
              width: newW,
              height: newH,
            }
          };
        }).filter(Boolean);
      }
      else {
        const element = elements.find((el) => el.id === drag.elementId);
        if (!element) return;

        let updates = {};

        if (drag.mode === 'move') {
          updates = calculateSnappedDragPosition(
            element,
            coords,
            drag.offsetX,
            drag.offsetY,
            roomSettings
          );
        } else if (drag.mode === 'rotate') {
          const cx = drag.initialX + drag.initialWidth / 2;
          const cy = drag.initialY + drag.initialHeight / 2;
          const currentAngle = Math.atan2(coords.y - cy, coords.x - cx) + Math.PI / 2;
          updates = {
            properties: {
              ...element.properties,
              rotation: currentAngle,
            },
          };
        } else if (drag.mode === 'resize') {
          const cx = drag.initialX + drag.initialWidth / 2;
          const cy = drag.initialY + drag.initialHeight / 2;
          const dx = coords.x - cx;
          const dy = coords.y - cy;
          const rad = drag.initialRotation;
          const cos = Math.cos(rad);
          const sin = Math.sin(rad);

          const lx = dx * cos + dy * sin;
          const ly = -dx * sin + dy * cos;

          let signX = 1;
          let signY = 1;
          if (drag.handleType === 'nw') { signX = -1; signY = -1; }
          else if (drag.handleType === 'ne') { signX = 1; signY = -1; }
          else if (drag.handleType === 'sw') { signX = -1; signY = 1; }
          else if (drag.handleType === 'se') { signX = 1; signY = 1; }

          let newWidth = Math.max(Math.round(2 * lx * signX), 24);
          let newHeight = Math.max(Math.round(2 * ly * signY), 24);

          if (element.type === 'image') {
            const scale = Math.max(newWidth / drag.initialWidth, newHeight / drag.initialHeight);
            newWidth = Math.round(drag.initialWidth * scale);
            newHeight = Math.round(drag.initialHeight * scale);
          }

          const newX = Math.round(cx - newWidth / 2);
          const newY = Math.round(cy - newHeight / 2);

          updates = {
            x: newX,
            y: newY,
            width: newWidth,
            height: newHeight,
          };
        }

        updatesBatch = [{ elementId: drag.elementId, updates }];
      }

      if (updatesBatch.length > 0) {
        const applyUpdates = (list) =>
          list.map((el) => {
            const match = updatesBatch.find((u) => u.elementId === el.id);
            if (match) {
              return {
                ...el,
                ...match.updates,
                properties: {
                  ...(el.properties || {}),
                  ...(match.updates.properties || {}),
                },
              };
            }
            return el;
          });
        if (Array.isArray(elementsRef.current)) {
          elementsRef.current = applyUpdates(elementsRef.current);
        }
        setElements((prev) => applyUpdates(prev));

        const socket = socketRef.current;
        if (socket && socket.connected) {
          if (drag.mode.startsWith('group-')) {
            const lockedBatch = updatesBatch.filter((item) =>
              drag.lockedIds.includes(item.elementId)
            );
            if (lockedBatch.length > 0) {
              socket.emit(EVENTS.ELEMENT_UPDATE, { batch: lockedBatch, tabId });
            }
          } else if (drag.hasLock) {
            socket.emit(EVENTS.ELEMENT_UPDATE, {
              elementId: drag.elementId,
              updates: updatesBatch[0].updates,
              tabId,
            });
          }
        }
      }
    } else {
      const hovered = getHoveredElement(coords.x, coords.y, elements);
      if (hovered && hovered.properties?.tooltip?.enabled) {
        if (hoveredElementId !== hovered.id) {
          setHoveredElementId(hovered.id);
        }
      } else {
        if (hoveredElementId !== null) {
          setHoveredElementId(null);
        }
      }
    }
  };

  const handleMouseUp = () => {
    const drag = dragStateRef.current;
    if (drag) {
      if (drag.mode === 'measure') {
        if (drag.hasMoved) {
          setMeasurePoints((prev) => {
            if (!prev) return prev;
            return { ...prev, isEstablished: true };
          });
        }
        setDragState(null);
        triggerRedraw();
        return;
      }

      if (drag.mode === 'draw') {
        if (drag.originTabId && drag.originTabId !== tabId) {
          tempDrawingPathRef.current = null;
          setDragState(null);
          triggerRedraw();
          return;
        }
        const strokePath = tempDrawingPathRef.current;
        if (strokePath && strokePath.points && strokePath.points.length >= 1) {
          const rawPoints = strokePath.points.length === 1
            ? [strokePath.points[0], { x: strokePath.points[0].x + 0.1, y: strokePath.points[0].y + 0.1 }]
            : strokePath.points;

          let minX = Infinity;
          let maxX = -Infinity;
          let minY = Infinity;
          let maxY = -Infinity;

          rawPoints.forEach((p) => {
            if (p.x < minX) minX = p.x;
            if (p.x > maxX) maxX = p.x;
            if (p.y < minY) minY = p.y;
            if (p.y > maxY) maxY = p.y;
          });

          const w = Math.max(maxX - minX, 4);
          const h = Math.max(maxY - minY, 4);

          const normalizedPoints = rawPoints.map((p) => ({
            x: (p.x - minX) / w,
            y: (p.y - minY) / h,
          }));

          const id = `el_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
          const element = {
            id,
            type: 'path',
            x: minX,
            y: minY,
            width: w,
            height: h,
            properties: {
              points: normalizedPoints,
              stroke: strokePath.stroke,
              strokeWidth: strokePath.strokeWidth,
              rotation: 0,
            },
          };

          const socket = socketRef.current;
          if (!socket || !socket.connected) {
            notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
            tempDrawingPathRef.current = null;
            setDragState(null);
            triggerRedraw();
            return;
          }

          const targetTabId = tabId;
          if (Array.isArray(elementsRef.current)) {
            elementsRef.current = [...elementsRef.current, element];
          }
          setTabs((prev) =>
            prev.map((t) =>
              t.id === targetTabId
                ? { ...t, elements: [...(t.elements || []), element] }
                : t
            )
          );
          const queuedCreate = canvasMutationChainRef.current.then(
            () =>
              new Promise((resolve) => {
                emitSocketRequest(socket, EVENTS.ELEMENT_CREATE, { element, tabId: targetTabId }, (res) => {
                  if (!res || res.success === false) {
                    if (tabIdRef.current === targetTabId && Array.isArray(elementsRef.current)) {
                      elementsRef.current = elementsRef.current.filter((el) => el.id !== element.id);
                    }
                    setTabs((prev) =>
                      prev.map((t) =>
                        t.id === targetTabId
                          ? { ...t, elements: (t.elements || []).filter((el) => el.id !== element.id) }
                          : t
                      )
                    );
                    triggerRedraw();
                    notify(
                      res?.disconnected
                        ? { type: 'warning', message: 'Offline — waiting to reconnect.' }
                        : { type: 'error', message: res?.error || "Couldn't save that drawing." }
                    );
                    resolve();
                    return;
                  }
                  if (pushHistoryAction) {
                    pushHistoryAction({
                      type: 'create',
                      elements: [element],
                      tabId: targetTabId,
                    });
                  }
                  resolve();
                });
              })
          );
          canvasMutationChainRef.current = queuedCreate;
        }
        tempDrawingPathRef.current = null;
        setDragState(null);
        triggerRedraw();
        return;
      }

      if (drag.mode === 'erase') {
        if (drag.isTouch && drag.deletedIds && drag.deletedIds.length === 0 && drag.startX !== undefined) {
          runEraserStep(drag, drag.startX, drag.startY);
        }

        const session = drag;
        const targetTabId = tabId;
        setDragState(null);
        triggerRedraw();
        finalizeEraseSession(session, targetTabId);
        return;
      }

      if (drag.mode === 'select') {
        const minX = Math.min(drag.startX, drag.currentX);
        const maxX = Math.max(drag.startX, drag.currentX);
        const minY = Math.min(drag.startY, drag.currentY);
        const maxY = Math.max(drag.startY, drag.currentY);

        const width = maxX - minX;
        const height = maxY - minY;

        if (width > 3 || height > 3) {
          const intersectingIds = [];
          elements.forEach((el) => {
            if (el.properties?.locked) return;
            if (checkElementIntersectsBox(el, minX, maxX, minY, maxY)) {
              intersectingIds.push(el.id);
            }
          });

          if (drag.isAddingSelection) {
            setSelectedElementIds((prev) => {
              const next = [...prev];
              intersectingIds.forEach((id) => {
                if (!next.includes(id)) {
                  next.push(id);
                }
              });
              return next;
            });
            if (intersectingIds.length > 0 && socketRef.current?.connected) {
              adjustElementsToFront?.(intersectingIds);
            }
          } else {
            setSelectedElementIds(intersectingIds);
            if (intersectingIds.length > 0 && socketRef.current?.connected) {
              adjustElementsToFront?.(intersectingIds);
            }
          }
        } else {
          if (!drag.isAddingSelection) {
            setSelectedElementIds([]);
          }
        }
      } else if (drag.mode.startsWith('group-')) {
        const activeIds = drag.lockedIds.length > 0
          ? drag.lockedIds
          : selectedElementIds.filter(id => locks[id] === currentUser?.id);
        const socket = socketRef.current;
        const connectedNow = Boolean(socket && socket.connected);

        if (activeIds.length > 0) {
          if (connectedNow) {
            const batch = activeIds
              .map((id) => elementsRef.current.find((el) => el.id === id) || elements.find((el) => el.id === id))
              .filter(Boolean)
              .map((el) => ({
                elementId: el.id,
                updates: buildElementTransformUpdates(el),
              }));
            if (batch.length > 0) {
              socket.emit(EVENTS.ELEMENT_UPDATE, { batch, tabId });
            }
            socket.emit(EVENTS.ELEMENT_UNLOCK, { elementIds: activeIds, tabId });
          }
          setLocks((prev) => {
            const next = { ...prev };
            activeIds.forEach((id) => {
              delete next[id];
            });
            return next;
          });
        }

        if (!connectedNow && drag.originalElements) {
          restoreElementsSnapshot(drag.originalElements);
          notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
        } else if (connectedNow && activeIds.length > 0 && pushHistoryAction && drag.originalElements) {
          const affectedIds = drag.originalElements.map((el) => el.id);
          const currentElements = affectedIds
            .map((id) => elementsRef.current.find((el) => el.id === id) || elements.find((el) => el.id === id))
            .filter(Boolean)
            .map((el) => JSON.parse(JSON.stringify(el)));

          if (hasElementsChanged(drag.originalElements, currentElements)) {
            pushHistoryAction({
              type: 'transform',
              elementsBefore: drag.originalElements,
              elementsAfter: currentElements,
              tabId,
            });
          }
        }
      } else if (drag.hasLock || drag.mode === 'move' || drag.mode === 'resize' || drag.mode === 'rotate' || drag.mode === 'token-pinch-resize') {
        const socket = socketRef.current;
        const connectedNow = Boolean(socket && socket.connected);
        if (connectedNow && drag.hasLock) {
          const currentElement = elementsRef.current.find((el) => el.id === drag.elementId) || elements.find((el) => el.id === drag.elementId);
          if (currentElement) {
            socket.emit(EVENTS.ELEMENT_UPDATE, {
              elementId: currentElement.id,
              updates: buildElementTransformUpdates(currentElement),
              tabId,
            });
          }
          socket.emit(EVENTS.ELEMENT_UNLOCK, { elementId: drag.elementId, tabId });
        }
        if (drag.elementId) {
          setLocks((prev) => {
            const next = { ...prev };
            delete next[drag.elementId];
            return next;
          });
        }

        if (!connectedNow && drag.originalElements) {
          restoreElementsSnapshot(drag.originalElements);
          notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
        } else if (connectedNow && drag.hasLock && pushHistoryAction && drag.originalElements) {
          const currentElement = elementsRef.current.find((el) => el.id === drag.elementId) || elements.find((el) => el.id === drag.elementId);
          if (currentElement) {
            const elCopy = JSON.parse(JSON.stringify(currentElement));
            if (hasElementsChanged(drag.originalElements, [elCopy])) {
              pushHistoryAction({
                type: 'transform',
                elementsBefore: drag.originalElements,
                elementsAfter: [elCopy],
                tabId,
              });
            }
          }
        }
      }
      setDragState(null);
      triggerRedraw();
    }
  };

  const handleAssetDrop = (e) => {
    e.preventDefault();
    try {
      const textData = e.dataTransfer.getData('text/plain');
      if (!textData) return;
      const data = JSON.parse(textData);
      if (data && data.type === 'image' && data.url) {
        const coords = getCanvasCoords(e);
        if (handleSpawnImage) {
          handleSpawnImage(data.url, coords.x, coords.y);
        }
      }
    } catch (err) {
      console.error('Failed to handle asset drop:', err);
    }
  };

  useEffect(() => {
    finishActiveInteractionsRef.current = () => {
      activePointersRef.current = {};
      setHoverCursor(null);

      Object.keys(multiTouchDragsRef.current).forEach((pId) => {
        finishMultiTouchDrag(pId);
      });

      const drag = dragStateRef.current;
      if (drag) {
        if (drag.mode === 'touch-gesture' || drag.mode === 'pan' || drag.mode === 'multi-touch-move') {
          setDragState(null);
        } else {
          handleMouseUp();
        }
      }
      triggerRedraw();
    };
  });

  useEffect(() => {
    handleDisconnectPendingRef.current = () => {
      let didAbortActiveTransform = false;
      const clearedLockIds = new Set();

      Object.values(multiTouchDragsRef.current).forEach((session) => {
        delete multiTouchDragsRef.current[session.pointerId];
        if (session.elementId) {
          clearedLockIds.add(session.elementId);
        }
        if (session.originalElement) {
          restoreElementsSnapshot([session.originalElement]);
        }
        didAbortActiveTransform = true;
      });
      syncCanvasDragLocks();
      if (
        Object.keys(multiTouchDragsRef.current).length === 0 &&
        dragStateRef.current?.mode === 'multi-touch-move'
      ) {
        setDragState(null);
      }

      const drag = dragStateRef.current;
      if (drag) {
        const isGroupTransform = drag.mode.startsWith('group-');
        const isSingleTransform = ['move', 'resize', 'rotate', 'token-pinch-resize'].includes(drag.mode);
        if (isGroupTransform || isSingleTransform) {
          if (isGroupTransform) {
            (drag.lockedIds || []).forEach((id) => clearedLockIds.add(id));
            selectedElementIds
              .filter((id) => locks[id] === currentUser?.id)
              .forEach((id) => clearedLockIds.add(id));
          } else if (drag.elementId) {
            clearedLockIds.add(drag.elementId);
          }
          if (drag.originalElements) {
            restoreElementsSnapshot(drag.originalElements);
          }
          setDragState(null);
          didAbortActiveTransform = true;
        }
      }

      if (clearedLockIds.size > 0) {
        setLocks((prev) => {
          let changed = false;
          const next = { ...prev };
          clearedLockIds.forEach((id) => {
            if (id in next) {
              delete next[id];
              changed = true;
            }
          });
          return changed ? next : prev;
        });
      }

      if (didAbortActiveTransform) {
        activePointersRef.current = {};
        setHoverCursor(null);
        triggerRedraw();
        notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      }
    };
  });

  useEffect(() => {
    abortActiveInteractionsOnLoadRef.current = () => {
      canvasMutationChainRef.current = Promise.resolve();
      multiTouchDragsRef.current = {};
      activePointersRef.current = {};
      tempDrawingPathRef.current = null;
      eraserHoverRef.current = null;
      touchStartRef.current = null;
      setDragState(null);
      syncCanvasDragLocks();
      setHoverCursor(null);
      setHoveredElementId(null);
      setMeasurePoints(null);
      triggerRedraw();
    };
  });

  const { scale, offsetX, offsetY } = getViewportTransform();

  const canShowTooltipForTool = activeTool === 'select' || activeTool === 'pan';
  const activeTooltipElId = canShowTooltipForTool
    ? (hoveredElementId || (selectedElementIds.length === 1 && !isDragging ? selectedElementIds[0] : null))
    : null;
  const activeTooltipElement = activeTooltipElId ? elements.find((el) => el.id === activeTooltipElId) : null;
  const showTooltip = Boolean(activeTooltipElement && activeTooltipElement.properties?.tooltip?.enabled);

  const tooltipLayout = showTooltip
    ? calculateTooltipLayout(activeTooltipElement, offsetX, offsetY, scale, canvasSize.width)
    : { left: 0, top: 0, isFlipped: false };
  const tooltipLeft = tooltipLayout.left;
  const tooltipTop = tooltipLayout.top;
  const isFlipped = tooltipLayout.isFlipped;

  const isViewportModified = userZoom !== 1 || panOffset.x !== 0 || panOffset.y !== 0;

  return (
    <div
      ref={containerRef}
      style={{ touchAction: 'none' }}
      className={`touch-none relative isolate z-0 w-full h-full bg-[#0b0f19] select-none overflow-hidden border border-slate-800/80 rounded-xl shadow-inner shadow-black/50 ${getCanvasCursorClass(activeTool, isSpacePressed, activeDragMode, hoverCursor)}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onPointerLeave={handlePointerLeave}
      onLostPointerCapture={(e) => {
        const drag = dragStateRef.current;
        const isTracked =
          Boolean(activePointersRef.current[e.pointerId]) ||
          Boolean(multiTouchDragsRef.current[e.pointerId]) ||
          Boolean(drag && (drag.pointerId === undefined || drag.pointerId === e.pointerId));
        if (isTracked) {
          handlePointerCancel(e);
        } else {
          delete activePointersRef.current[e.pointerId];
        }
      }}
      onWheel={handleWheel}
      onContextMenu={(e) => e.preventDefault()}
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleAssetDrop}
    >
      <canvas ref={canvasRef} style={{ touchAction: 'none' }} className="touch-none absolute inset-0" />

      {/* Subtle empty-board onboarding state */}
      {elements.length === 0 && !roomSettings?.backgroundImageUrl && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
          <div className="max-w-xs text-center bg-slate-950/60 border border-slate-800/70 backdrop-blur-sm rounded-2xl px-5 py-4 shadow-lg">
            <p className="text-xs font-semibold text-slate-200">Empty board</p>
            <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
              Add shapes or images from the Library, or start drawing with Pen (P).
            </p>
          </div>
        </div>
      )}

      {/* Floating Info Card */}
      {showTooltip && (
        <div
          style={{
            position: 'absolute',
            left: tooltipLeft,
            top: tooltipTop,
            transform: isFlipped ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
            zIndex: 40,
            pointerEvents: 'none',
          }}
          className="w-64 p-4 rounded-xl bg-slate-950/90 backdrop-blur-md border border-slate-800/80 text-left shadow-2xl flex flex-col gap-3 transition-all duration-150 select-none"
        >
          <div className="border-b border-slate-800/85 pb-1.5 flex items-center justify-between">
            <span className="font-bold text-slate-100 text-sm truncate max-w-[210px]">
              {activeTooltipElement.properties.tooltip.title || 'Info card'}
            </span>
          </div>

          {activeTooltipElement.properties.tooltip.trackers && activeTooltipElement.properties.tooltip.trackers.length > 0 && (
            <div className="space-y-2.5">
              {activeTooltipElement.properties.tooltip.trackers.map((tracker) => {
                const val = Number(tracker.value) || 0;
                const max = Number(tracker.max) || 10;
                const pct = max > 0 ? Math.min(Math.max(val / max, 0), 1) : 0;
                
                const bgMap = {
                  red: 'bg-red-500',
                  green: 'bg-emerald-500',
                  blue: 'bg-blue-500',
                  amber: 'bg-amber-500',
                  purple: 'bg-purple-500',
                  rose: 'bg-rose-500',
                };
                
                return (
                  <div key={tracker.id} className="space-y-1">
                    <div className="flex justify-between items-center text-[10px] font-bold text-slate-300">
                      <span className="uppercase tracking-wider truncate max-w-[120px]">{tracker.label}</span>
                      <span className="font-mono text-slate-200">
                        {val} <span className="text-slate-400">/</span> {max}
                      </span>
                    </div>
                    <div className="w-full h-2 rounded bg-slate-900 overflow-hidden border border-slate-800/40">
                      <div
                        style={{ width: `${pct * 100}%` }}
                        className={`h-full rounded transition-all duration-300 ${bgMap[tracker.color] || 'bg-red-500'}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeTooltipElement.properties.tooltip.stats && activeTooltipElement.properties.tooltip.stats.length > 0 && (
            <div className="grid grid-cols-2 gap-1.5 pt-1.5 border-t border-slate-800/50">
              {activeTooltipElement.properties.tooltip.stats.map((stat) => (
                <div
                  key={stat.id}
                  className="px-2 py-1.5 rounded-lg bg-slate-900/50 border border-slate-800/60 flex flex-col min-w-0"
                >
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider truncate">
                    {stat.label}
                  </span>
                  <span className="text-xs font-bold text-slate-200 truncate mt-0.5">
                    {stat.value}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Render active cursors with names */}
      {users
        .filter((u) => u.id !== currentUser?.id && (u.activeTabId || 'tab-default') === tabId)
        .map((user) => {
          if (user.x === undefined || user.y === undefined) return null;

          const screenX = offsetX + user.x * scale;
          const screenY = offsetY + user.y * scale;

          return (
            <div
              key={user.id}
              style={{
                position: 'absolute',
                left: screenX,
                top: screenY,
                pointerEvents: 'none',
                transform: 'translate(-2px, -2px)',
                zIndex: 50,
              }}
              className="transition-all duration-75 ease-out select-none"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 16 16"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="filter drop-shadow-md"
              >
                <path
                  d="M1 1V11.5L4.5 8L7.5 13.5L9.5 12.5L6.5 7L11 6.5L1 1Z"
                  fill={user.color || '#f43f5e'}
                  stroke="#ffffff"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
              </svg>
              {showCursorNames && (() => {
                const bg = user.color || '#f43f5e';
                const fg = getContrastingTextColor(bg);
                return (
                  <div
                    style={{ backgroundColor: bg, color: fg }}
                    className="ml-4 mt-1 px-2 py-0.5 rounded-md text-[10px] font-bold whitespace-nowrap shadow-md border border-white/20 flex items-center gap-1"
                  >
                    <span style={{ backgroundColor: fg }} className="w-1.5 h-1.5 rounded-full animate-pulse"></span>
                    <span>{user.name}</span>
                  </div>
                );
              })()}
            </div>
          );
        })}

      {/* Floating Zoom & Tabletop Controls */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className={`absolute top-3 ${zoomBarRightClass} xl:top-auto xl:bottom-4 z-20 flex items-center gap-1 sm:gap-1.5 bg-slate-900/85 backdrop-blur-md border border-slate-800 rounded-xl p-1 sm:p-1.5 shadow-lg select-none`}
      >
        {onToggleTabletopMode && (
          <>
            <button
              type="button"
              onClick={onToggleTabletopMode}
              aria-label="Tabletop mode"
              aria-pressed={isTabletopMode}
              className={`h-9 px-2.5 rounded-lg transition flex items-center gap-1.5 text-xs font-semibold select-none cursor-pointer active:scale-95 border ${
                isTabletopMode
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'text-slate-300 border-transparent hover:bg-slate-800 hover:text-white'
              }`}
              title={
                isTabletopMode
                  ? 'Tabletop mode: On — drag multiple items with touch (pinch zoom off)'
                  : 'Tabletop mode — enable multi-touch item dragging'
              }
            >
              <Icon name="touchscreen" className="w-4 h-4" />
              <span className="hidden xl:inline">{isTabletopMode ? 'Tabletop: On' : 'Tabletop'}</span>
            </button>
            <div className="w-px h-5 bg-slate-800 shrink-0" />
          </>
        )}
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => {
            applyStepZoom('out');
            triggerRedraw();
          }}
          className="w-9 h-9 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition flex items-center justify-center font-bold text-lg select-none cursor-pointer active:scale-95"
          title="Zoom out (-)"
        >
          <Icon name="minus" className="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label="Reset view"
          onClick={() => {
            userZoomRef.current = 1;
            setUserZoom(1);
            setPanOffset({ x: 0, y: 0 });
            triggerRedraw();
          }}
          className={`h-9 px-2.5 rounded-lg transition flex items-center justify-center gap-1.5 text-xs font-semibold select-none cursor-pointer active:scale-95 border ${
            isViewportModified
              ? 'bg-sky-500/15 border-sky-500/30 text-sky-300 hover:bg-sky-500/25'
              : 'border-slate-800/80 text-slate-200 hover:bg-slate-800 hover:text-white'
          }`}
          title="Reset view (0)"
        >
          {isViewportModified && <Icon name="rotate-ccw" className="w-3 h-3" />}
          <span>{formatZoomPercentage(userZoom)}</span>
        </button>
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => {
            applyStepZoom('in');
            triggerRedraw();
          }}
          className="w-9 h-9 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition flex items-center justify-center font-bold text-lg select-none cursor-pointer active:scale-95"
          title="Zoom in (+)"
        >
          <Icon name="plus" className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
