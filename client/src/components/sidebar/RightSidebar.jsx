import { useState, useRef, useLayoutEffect } from 'react';
import InspectorWidget from './InspectorWidget.jsx';
import Icon from '../common/Icon.jsx';
import { EVENTS } from '../../../../shared/protocol.js';
import { getFullUrl } from '../../lib/url.js';
import { useNotificationStore } from '../../state/notificationStore.js';
import { useCanvasStore } from '../../state/canvasStore.js';
import { useUiStore } from '../../state/uiStore.js';

const LAYER_REQUEST_TIMEOUT_MS = 10000;

/**
 * Emit a layer mutation socket event with disconnect and timeout recovery so
 * layer renames and deletions always settle across tab switches or drops.
 */
function emitLayerRequest(socket, eventName, payload, onResult, timeoutMs = LAYER_REQUEST_TIMEOUT_MS) {
  let settled = false;
  let timerId = null;

  const finish = (result) => {
    if (settled) return;
    settled = true;
    if (timerId) {
      clearTimeout(timerId);
    }
    socket.off?.(EVENTS.DISCONNECT, onDisconnect);
    onResult(result);
  };

  const onDisconnect = () => finish({ success: false, disconnected: true });
  timerId = setTimeout(() => finish({ success: false, timedOut: true }), timeoutMs);
  socket.once?.(EVENTS.DISCONNECT, onDisconnect);
  socket.emit(eventName, payload, (res) => finish(res || { success: false }));
}

const TYPE_LABEL_MAP = {
  path: 'Drawing',
  rectangle: 'Rectangle',
  circle: 'Circle',
  triangle: 'Triangle',
  star: 'Star',
  hexagon: 'Hexagon',
  image: 'Image',
  text: 'Text',
};

export default function RightSidebar({
  showRightSidebar,
  setShowRightSidebar,
  rightPanelCollapsed,
  setRightPanelCollapsed,
  selectedElementIds,
  setSelectedElementIds,
  elements,
  locks,
  currentUser,
  users,
  draggedElementId,
  dragOverElementId,
  inputWidth,
  setInputWidth,
  inputHeight,
  setInputHeight,
  inputRotation,
  setInputRotation,
  handleStartInspectorTransform,
  handleEndInspectorTransform,
  handleInspectorChange,
  adjustSelectedElementsLayer,
  handleDeleteSelected,
  adjustElementLayer,
  handleToggleSelectionLock,
  handleDragStart,
  handleDragOver,
  handleDragLeave,
  handleDragEnd,
  handleDrop,
  socketRef,
  pushHistoryAction,
  setLocateElementTrigger,
  activeTabId,
}) {
  const { setTabs } = useCanvasStore();
  const { notify } = useNotificationStore();
  const { showTabsBar } = useUiStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('all'); // 'all', 'selected', 'images', 'shapes'
  const [editingLayerId, setEditingLayerId] = useState(null);
  const [editingLayerTitle, setEditingLayerTitle] = useState('');
  const isSubmittingLayerNameRef = useRef(false);
  const layerButtonRefs = useRef(new Map());
  const closeButtonRef = useRef(null);
  const scrollContainerRef = useRef(null);
  const layersSectionRef = useRef(null);
  const layersScrollAnchorRef = useRef(null);

  const captureLayersScrollAnchor = () => {
    const layersEl = layersSectionRef.current;
    if (!layersEl) return;
    layersScrollAnchorRef.current = {
      top: layersEl.getBoundingClientRect().top,
    };
  };

  useLayoutEffect(() => {
    const anchor = layersScrollAnchorRef.current;
    if (!anchor) return;
    layersScrollAnchorRef.current = null;
    const container = scrollContainerRef.current;
    const layersEl = layersSectionRef.current;
    if (!container || !layersEl) return;
    const nextTop = layersEl.getBoundingClientRect().top;
    const delta = nextTop - anchor.top;
    if (delta !== 0) {
      container.scrollTop += delta;
    }
  }, [selectedElementIds, elements]);

  const restoreLayerFocus = (layerId) => {
    setTimeout(() => {
      layerButtonRefs.current.get(layerId)?.focus();
    }, 0);
  };

  const commitLayerRename = (el) => {
    if (isSubmittingLayerNameRef.current || editingLayerId !== el.id) return;
    isSubmittingLayerNameRef.current = true;
    const isRemotelyLocked = Boolean(locks[el.id] && locks[el.id] !== currentUser?.id);
    if (el.properties?.locked || isRemotelyLocked) {
      const trimmedDraft = editingLayerTitle.trim();
      const prevLayerTitle = el.properties?.tooltip?.title || '';
      setEditingLayerId(null);
      if (trimmedDraft !== prevLayerTitle) {
        const holder = isRemotelyLocked ? users.find((u) => u.id === locks[el.id]) : null;
        notify({
          type: isRemotelyLocked ? 'info' : 'warning',
          message: isRemotelyLocked
            ? `${holder?.name || 'Someone'} started editing this item — rename was not saved.`
            : 'This item is locked — rename was not saved.',
        });
      }
      setTimeout(() => {
        isSubmittingLayerNameRef.current = false;
      }, 0);
      return;
    }
    const trimmed = editingLayerTitle.trim();
    const prevTitle = el.properties?.tooltip?.title || '';
    setEditingLayerId(null);

    if (trimmed !== prevTitle) {
      const socket = socketRef.current;
      if (!socket || !socket.connected) {
        notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
        setTimeout(() => {
          isSubmittingLayerNameRef.current = false;
        }, 0);
        return;
      }

      const targetTabId = activeTabId || 'tab-default';
      const beforeSnapshot = JSON.parse(JSON.stringify(el));
      const nextTooltip = {
        enabled: el.properties?.tooltip?.enabled ?? false,
        trackers: el.properties?.tooltip?.trackers || [],
        stats: el.properties?.tooltip?.stats || [],
        ...(el.properties?.tooltip || {}),
        title: trimmed,
      };
      const nextProperties = {
        ...(el.properties || {}),
        tooltip: nextTooltip,
      };

      setTabs((prev) =>
        prev.map((tab) =>
          tab.id === targetTabId
            ? {
                ...tab,
                elements: (tab.elements || []).map((item) =>
                  item.id === el.id
                    ? {
                        ...item,
                        properties: {
                          ...(item.properties || {}),
                          tooltip: {
                            enabled: item.properties?.tooltip?.enabled ?? false,
                            trackers: item.properties?.tooltip?.trackers || [],
                            stats: item.properties?.tooltip?.stats || [],
                            ...(item.properties?.tooltip || {}),
                            title: trimmed,
                          },
                        },
                      }
                    : item
                ),
              }
            : tab
        )
      );

      emitLayerRequest(
        socket,
        EVENTS.ELEMENT_UPDATE,
        { batch: [{ elementId: el.id, updates: { properties: { tooltip: nextTooltip } } }], tabId: targetTabId },
        (res) => {
          const updatedOk = Boolean(
            res && res.success && (!Array.isArray(res.elements) || res.elements.length > 0)
          );
          if (updatedOk) {
            if (pushHistoryAction) {
              pushHistoryAction({
                type: 'transform',
                elementsBefore: [beforeSnapshot],
                elementsAfter: [{ ...beforeSnapshot, properties: nextProperties }],
                tabId: targetTabId,
              });
            }
          } else {
            setTabs((prev) =>
              prev.map((tab) =>
                tab.id === targetTabId
                  ? {
                      ...tab,
                      elements: (tab.elements || []).map((item) =>
                        item.id === el.id ? beforeSnapshot : item
                      ),
                    }
                  : tab
              )
            );
            notify(
              res?.disconnected
                ? { type: 'warning', message: 'Offline — waiting to reconnect.' }
                : { type: 'error', message: "Couldn't rename layer." }
            );
          }
        }
      );
    }

    setTimeout(() => {
      isSubmittingLayerNameRef.current = false;
    }, 0);
  };

  const handleDeleteSingleLayer = (el, originalIndex) => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return;
    }
    const targetTabId = activeTabId || 'tab-default';
    const elementToDelete = {
      ...JSON.parse(JSON.stringify(el)),
      _layerIndex: originalIndex !== -1 ? originalIndex : elements.length - 1,
    };
    emitLayerRequest(
      socket,
      EVENTS.ELEMENT_DELETE,
      { elementId: el.id, elementIds: [el.id], tabId: targetTabId },
      (response) => {
        const deletedOk = Boolean(
          response &&
            response.success &&
            (!Array.isArray(response.deletedIds) || response.deletedIds.includes(el.id))
        );
        if (deletedOk) {
          captureLayersScrollAnchor();
          setTabs((prev) =>
            prev.map((tab) =>
              tab.id === targetTabId
                ? { ...tab, elements: (tab.elements || []).filter((item) => item.id !== el.id) }
                : tab
            )
          );
          setSelectedElementIds((prev) => prev.filter((id) => id !== el.id));
          if (pushHistoryAction) {
            pushHistoryAction({
              type: 'delete',
              elements: [elementToDelete],
              tabId: targetTabId,
            });
          }
        } else {
          notify(
            response?.disconnected
              ? { type: 'warning', message: 'Offline — waiting to reconnect.' }
              : { type: 'error', message: "Couldn't delete that item." }
          );
        }
      }
    );
  };

  const renderElementsAndLocks = () => {
    const filteredElements = elements.filter((el) => {
      if (activeFilter === 'selected') {
        if (!selectedElementIds.includes(el.id)) return false;
      } else if (activeFilter === 'images') {
        if (el.type !== 'image') return false;
      } else if (activeFilter === 'shapes') {
        if (el.type === 'image' || el.type === 'path') return false;
      } else if (activeFilter === 'drawings') {
        if (el.type !== 'path') return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const typeMatch = el.type.toLowerCase().includes(q);
        const titleMatch = el.properties?.tooltip?.title?.toLowerCase().includes(q);
        const textMatch = el.properties?.text?.toLowerCase().includes(q);
        const labelName = (TYPE_LABEL_MAP[el.type] || el.type).toLowerCase();
        const shapeMatch = labelName.includes(q);

        if (!typeMatch && !titleMatch && !textMatch && !shapeMatch) {
          return false;
        }
      }

      return true;
    });

    const isFiltered = searchQuery.trim().length > 0 || activeFilter !== 'all';
    const countLabel = isFiltered
      ? `${filteredElements.length} / ${elements.length}`
      : `${elements.length} ${elements.length === 1 ? 'item' : 'items'}`;

    return (
      <div ref={layersSectionRef} className="space-y-4">
        {/* Title & Count */}
        <div className="flex items-center justify-between border-b border-slate-800/85 pb-2">
          <h2 className="text-xs font-bold text-slate-300 uppercase tracking-widest">
            Layers
          </h2>
          <span className="text-xs bg-slate-800 text-slate-200 border border-slate-700/50 font-bold px-2 py-0.5 rounded-full">
            {countLabel}
          </span>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Icon name="search" className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400 pointer-events-none" />
          <input
            type="text"
            aria-label="Search layers"
            placeholder="Search layers…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full px-3 py-2 pl-9 pr-8 bg-slate-950/80 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder-slate-400 focus-visible:ring-2 focus-visible:ring-sky-400 focus:border-sky-500 transition"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear layer search"
              className="absolute right-2 top-1.5 w-6 h-6 flex items-center justify-center rounded text-slate-300 hover:text-white cursor-pointer"
              title="Clear search"
            >
              <Icon name="x" className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Filter Chips */}
        <div className="flex flex-wrap gap-1.5 pb-1">
          {[
            { id: 'all', label: 'All' },
            { id: 'selected', label: 'Selected' },
            { id: 'images', label: 'Images' },
            { id: 'shapes', label: 'Shapes' },
            { id: 'drawings', label: 'Drawings' },
          ].map((f) => {
            const isActive = activeFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => setActiveFilter(f.id)}
                className={`px-3 py-1 rounded-full text-[11px] font-bold border transition duration-150 active:scale-95 cursor-pointer ${
                  isActive
                    ? 'bg-sky-500/15 border-sky-500/50 text-sky-300'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-850 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {filteredElements.length === 0 ? (
          <p className="text-xs text-slate-300 text-center py-6 px-3 bg-slate-900/20 rounded-xl border border-dashed border-slate-800">
            {elements.length === 0
              ? 'No items on this board yet. Add shapes or images from the Library.'
              : 'No items match your search or filter.'}
          </p>
        ) : (
          <div className="space-y-2">
            {[...filteredElements].reverse().map((el) => {
              const lockHolderId = locks[el.id];
              const isLocked = !!lockHolderId;
              const lockHolder = isLocked ? users.find((u) => u.id === lockHolderId) : null;
              const isLockedByOther = isLocked && lockHolderId !== currentUser?.id;
              const canRename = !el.properties?.locked && !isLockedByOther;
              const canReorder = canRename;
              const isSelected = selectedElementIds.includes(el.id);
              const typeLabel = TYPE_LABEL_MAP[el.type] || (el.type.charAt(0).toUpperCase() + el.type.slice(1));

              const originalIndex = elements.findIndex((item) => item.id === el.id);
              const isFirst = originalIndex === elements.length - 1;
              const isLast = originalIndex === 0;

              const isDragging = draggedElementId === el.id;
              const isDragOver = dragOverElementId === el.id;

              const tooltipTitle = el.properties?.tooltip?.title;
              const textSnippet = el.type === 'text' && el.properties?.text
                ? `"${el.properties.text.length > 15 ? el.properties.text.slice(0, 15) + '…' : el.properties.text}"`
                : '';

              const displayName = tooltipTitle
                ? tooltipTitle
                : el.type === 'text' && textSnippet
                ? `Text: ${textSnippet}`
                : typeLabel;

              const renderPreview = () => {
                if (el.type === 'image') {
                  return (
                    <img
                      src={getFullUrl(el.properties?.url)}
                      alt=""
                      className="w-6 h-6 rounded object-cover border border-slate-750 shrink-0"
                    />
                  );
                }

                const fill = el.type === 'path'
                  ? (el.properties?.stroke || '#3b82f6')
                  : (el.properties?.fill || '#3b82f6');

                return (
                  <div
                    className="w-5 h-5 border border-slate-700/50 shrink-0"
                    style={{
                      backgroundColor: fill,
                      borderRadius: el.type === 'circle' ? '50%' : '4px',
                    }}
                  />
                );
              };

              return (
                <div
                  key={el.id}
                  draggable={canReorder && editingLayerId !== el.id}
                  onDragStart={(e) => {
                    if (!canReorder || editingLayerId === el.id) return;
                    handleDragStart(e, el.id);
                  }}
                  onDragOver={(e) => handleDragOver(e, el.id)}
                  onDragLeave={handleDragLeave}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, el.id)}
                  className={`p-2.5 rounded-xl flex flex-col gap-2 transition select-none ${
                    canReorder ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
                  } ${
                    isSelected
                      ? 'bg-sky-500/10 border border-sky-500/80 shadow-md shadow-sky-500/5'
                      : 'bg-slate-900/40 border border-slate-800/50 hover:border-slate-700'
                  } ${isDragging ? 'opacity-40' : ''} ${
                    isDragOver ? 'border-dashed border-sky-400 bg-sky-500/5 scale-[1.02]' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    {editingLayerId === el.id ? (
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <div className="text-slate-400 select-none shrink-0">
                          <Icon name="grip-vertical" className="w-3.5 h-3.5" />
                        </div>
                        {renderPreview()}
                        <input
                          type="text"
                          aria-label="Layer name"
                          maxLength={40}
                          autoFocus
                          value={editingLayerTitle}
                          onChange={(e) => setEditingLayerTitle(e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          onBlur={() => commitLayerRename(el)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              commitLayerRename(el);
                              restoreLayerFocus(el.id);
                            } else if (e.key === 'Escape') {
                              e.preventDefault();
                              isSubmittingLayerNameRef.current = true;
                              setEditingLayerId(null);
                              setTimeout(() => {
                                isSubmittingLayerNameRef.current = false;
                              }, 0);
                              restoreLayerFocus(el.id);
                            }
                          }}
                          placeholder={typeLabel}
                          className="w-full min-w-0 px-1.5 py-0.5 rounded bg-slate-950 border border-sky-500 text-xs text-slate-100 focus-visible:ring-2 focus-visible:ring-sky-400"
                        />
                      </div>
                    ) : (
                      <button
                        ref={(node) => {
                          if (node) layerButtonRefs.current.set(el.id, node);
                          else layerButtonRefs.current.delete(el.id);
                        }}
                        type="button"
                        onClick={(e) => {
                          captureLayersScrollAnchor();
                          if (e.shiftKey || e.ctrlKey || e.metaKey) {
                            setSelectedElementIds((prev) =>
                              prev.includes(el.id)
                                ? prev.filter((id) => id !== el.id)
                                : [...prev, el.id]
                            );
                          } else {
                            setSelectedElementIds([el.id]);
                          }
                        }}
                        onDoubleClick={(e) => {
                          if (!canRename) return;
                          e.stopPropagation();
                          setEditingLayerId(el.id);
                          setEditingLayerTitle(el.properties?.tooltip?.title || '');
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'F2') {
                            if (!canRename) return;
                            e.preventDefault();
                            e.stopPropagation();
                            setEditingLayerId(el.id);
                            setEditingLayerTitle(el.properties?.tooltip?.title || '');
                          }
                        }}
                        aria-pressed={isSelected}
                        className="flex items-center gap-2 min-w-0 flex-1 text-left bg-transparent border-0 min-h-[24px] py-0.5 cursor-pointer rounded"
                      >
                        <span className="text-slate-400 hover:text-slate-200 select-none shrink-0">
                          <Icon name="grip-vertical" className="w-3.5 h-3.5" />
                        </span>
                        {renderPreview()}
                        <span
                          className="text-xs font-semibold text-slate-200 truncate"
                          title={canRename ? `${displayName} (double-click or press F2 to rename)` : displayName}
                        >
                          {displayName}
                        </span>
                      </button>
                    )}

                    <div className="flex items-center gap-1 shrink-0">
                      {editingLayerId !== el.id && (
                        <button
                          type="button"
                          disabled={!canRename}
                          onClick={(e) => {
                            if (!canRename) return;
                            e.stopPropagation();
                            setEditingLayerId(el.id);
                            setEditingLayerTitle(el.properties?.tooltip?.title || '');
                          }}
                          aria-label={`Rename ${displayName}`}
                          className="w-7 h-7 rounded-lg flex items-center justify-center border border-slate-800 bg-slate-900 text-slate-300 hover:text-white hover:border-slate-700 hover:bg-slate-800 transition active:scale-95 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          title={
                            isLockedByOther
                              ? `${lockHolder?.name || 'Someone'} is editing`
                              : el.properties?.locked
                              ? 'Unlock layer to rename'
                              : 'Rename layer'
                          }
                          draggable="false"
                        >
                          <Icon name="pencil" className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          captureLayersScrollAnchor();
                          setSelectedElementIds([el.id]);
                          if (setLocateElementTrigger) {
                            setLocateElementTrigger(el.id);
                          }
                          if (typeof window !== 'undefined' && window.innerWidth < 1024 && setShowRightSidebar) {
                            setShowRightSidebar(false);
                          }
                        }}
                        aria-label={`Locate ${displayName} on board`}
                        className="w-7 h-7 rounded-lg flex items-center justify-center border border-slate-800 bg-slate-900 text-slate-300 hover:text-white hover:border-slate-700 hover:bg-slate-800 transition active:scale-95 cursor-pointer"
                        title="Locate on board"
                        draggable="false"
                      >
                        <Icon name="locate" className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isLockedByOther}
                        onClick={(e) => {
                          e.stopPropagation();
                          captureLayersScrollAnchor();
                          handleToggleSelectionLock(el.id);
                        }}
                        aria-label={el.properties?.locked ? `Unlock ${displayName}` : `Lock ${displayName}`}
                        aria-pressed={!!el.properties?.locked}
                        className={`w-7 h-7 rounded-lg flex items-center justify-center border transition active:scale-95 cursor-pointer ${
                          isLockedByOther
                            ? 'border-slate-800/40 text-slate-600 cursor-not-allowed bg-slate-950/10'
                            : el.properties?.locked
                            ? 'border-amber-500/35 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 hover:border-amber-500/50'
                            : 'border-slate-800 bg-slate-900 text-slate-300 hover:text-white hover:border-slate-700 hover:bg-slate-800'
                        }`}
                        title={
                          isLockedByOther
                            ? `${lockHolder?.name || 'Someone'} is editing`
                            : el.properties?.locked
                            ? 'Unlock on board'
                            : 'Lock on board'
                        }
                        draggable="false"
                      >
                        <Icon name={el.properties?.locked ? 'lock' : 'unlock'} className="w-3.5 h-3.5" />
                      </button>
                      {!isLockedByOther && !el.properties?.locked && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteSingleLayer(el, originalIndex);
                          }}
                          aria-label={`Delete ${displayName}`}
                          className="w-7 h-7 rounded-lg flex items-center justify-center border border-slate-800 bg-slate-900 text-slate-400 hover:text-rose-400 hover:border-rose-500/30 hover:bg-rose-500/10 transition active:scale-95 cursor-pointer"
                          title="Delete item"
                          draggable="false"
                        >
                          <Icon name="trash" className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Layer ordering row when selected */}
                  {isSelected && (
                    <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-800/60">
                      <span className="text-[10px] text-slate-400 font-semibold">Order</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={!canReorder || isFirst}
                          onClick={(e) => {
                            e.stopPropagation();
                            adjustElementLayer(el.id, 'front');
                          }}
                          aria-label={`Bring ${displayName} to front`}
                          className={`w-7 h-7 rounded-lg flex items-center justify-center border transition active:scale-95 ${
                            !canReorder || isFirst
                              ? 'border-slate-800 text-slate-600 cursor-not-allowed bg-slate-950/20'
                              : 'border-slate-800 bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer'
                          }`}
                          title={
                            !canReorder
                              ? (el.properties?.locked ? 'Unlock in Layers to reorder' : `${lockHolder?.name || 'Someone'} is editing`)
                              : 'Bring to front'
                          }
                          draggable="false"
                        >
                          <Icon name="chevrons-up" className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={!canReorder || isFirst}
                          onClick={(e) => {
                            e.stopPropagation();
                            adjustElementLayer(el.id, 'forward');
                          }}
                          aria-label={`Bring ${displayName} forward`}
                          className={`w-7 h-7 rounded-lg flex items-center justify-center border transition active:scale-95 ${
                            !canReorder || isFirst
                              ? 'border-slate-800 text-slate-600 cursor-not-allowed bg-slate-950/20'
                              : 'border-slate-800 bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer'
                          }`}
                          title={
                            !canReorder
                              ? (el.properties?.locked ? 'Unlock in Layers to reorder' : `${lockHolder?.name || 'Someone'} is editing`)
                              : 'Bring forward'
                          }
                          draggable="false"
                        >
                          <Icon name="chevron-up" className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={!canReorder || isLast}
                          onClick={(e) => {
                            e.stopPropagation();
                            adjustElementLayer(el.id, 'backward');
                          }}
                          aria-label={`Send ${displayName} backward`}
                          className={`w-7 h-7 rounded-lg flex items-center justify-center border transition active:scale-95 ${
                            !canReorder || isLast
                              ? 'border-slate-800 text-slate-600 cursor-not-allowed bg-slate-950/20'
                              : 'border-slate-800 bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer'
                          }`}
                          title={
                            !canReorder
                              ? (el.properties?.locked ? 'Unlock in Layers to reorder' : `${lockHolder?.name || 'Someone'} is editing`)
                              : 'Send backward'
                          }
                          draggable="false"
                        >
                          <Icon name="chevron-down" className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={!canReorder || isLast}
                          onClick={(e) => {
                            e.stopPropagation();
                            adjustElementLayer(el.id, 'back');
                          }}
                          aria-label={`Send ${displayName} to back`}
                          className={`w-7 h-7 rounded-lg flex items-center justify-center border transition active:scale-95 ${
                            !canReorder || isLast
                              ? 'border-slate-800 text-slate-600 cursor-not-allowed bg-slate-950/20'
                              : 'border-slate-800 bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer'
                          }`}
                          title={
                            !canReorder
                              ? (el.properties?.locked ? 'Unlock in Layers to reorder' : `${lockHolder?.name || 'Someone'} is editing`)
                              : 'Send to back'
                          }
                          draggable="false"
                        >
                          <Icon name="chevrons-down" className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Lock Status Bar (only when locked or actively being edited) */}
                  {isLocked ? (
                    <div
                      style={{
                        borderColor: lockHolder?.color ? `${lockHolder.color}30` : '#38bdf830',
                        backgroundColor: lockHolder?.color ? `${lockHolder.color}10` : '#38bdf810',
                      }}
                      className="flex items-center justify-between border rounded-lg px-2.5 py-1 text-[11px]"
                    >
                      <span className="text-slate-300 flex items-center gap-1.5">
                        <Icon name="lock" className="w-3 h-3 text-slate-300" />
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: lockHolder?.color || '#38bdf8' }}
                        />
                        <span className="font-bold text-slate-100">
                          {lockHolder?.name || 'Someone'}
                        </span>
                        <span>is editing</span>
                      </span>
                    </div>
                  ) : el.properties?.locked ? (
                    <div className="flex items-center justify-between border border-amber-500/25 bg-amber-500/10 rounded-lg px-2.5 py-1 text-[11px] text-amber-300">
                      <span className="flex items-center gap-1.5">
                        <Icon name="lock" className="w-3 h-3 text-amber-300" />
                        <span>Locked on board</span>
                      </span>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const sidebarTopClass = showTabsBar
    ? 'top-[4.25rem] sm:top-[5.25rem]'
    : 'top-3 sm:top-5';

  return (
    <aside
      inert={!showRightSidebar}
      aria-hidden={!showRightSidebar}
      aria-label="Inspector and Layers"
      className={`group absolute left-3 right-3 sm:left-auto sm:right-6 sm:w-80 ${sidebarTopClass} bottom-24 sm:bottom-28 z-30 flex flex-col bg-slate-950/85 backdrop-blur-md border border-slate-850 rounded-2xl p-4 sm:p-5 shadow-2xl overflow-hidden transition-all duration-300 ease-in-out select-none ${
        showRightSidebar
          ? 'opacity-100 scale-100 pointer-events-auto'
          : 'opacity-0 translate-x-10 scale-95 pointer-events-none invisible'
      } ${
        rightPanelCollapsed ? 'translate-x-[calc(100%-24px)] opacity-80 hover:opacity-100 hover:border-sky-500/50' : 'translate-x-0'
      }`}
      onMouseEnter={rightPanelCollapsed ? () => setRightPanelCollapsed(false) : undefined}
    >
      {/* Collapsed Expand Button */}
      {rightPanelCollapsed && (
        <button
          type="button"
          onClick={() => {
            setRightPanelCollapsed(false);
            setTimeout(() => {
              closeButtonRef.current?.focus();
            }, 0);
          }}
          aria-expanded="false"
          aria-label="Expand Inspector"
          title="Expand Inspector"
          className="absolute left-0 top-0 bottom-0 w-6 bg-slate-900/90 hover:bg-sky-500/20 border-r border-slate-800 flex items-center justify-center text-sky-400 cursor-pointer z-20 transition-colors"
        >
          <Icon name="chevron-left" className="w-4 h-4" />
        </button>
      )}

      <div
        inert={rightPanelCollapsed}
        aria-hidden={rightPanelCollapsed}
        className="flex flex-col flex-1 min-h-0"
      >
      {/* Header */}
      <div className="flex items-center justify-between mb-4 shrink-0 border-b border-slate-800/85 pb-2">
        <h2 className="text-sm font-bold text-slate-200 uppercase tracking-widest">
          Inspector
        </h2>
        <button
          ref={closeButtonRef}
          type="button"
          onClick={() => {
            setShowRightSidebar(false);
            setRightPanelCollapsed(false);
            setTimeout(() => {
              document.querySelector('[data-inspector-toggle="true"]')?.focus();
            }, 0);
          }}
          aria-label="Close Inspector"
          className="text-slate-300 hover:text-white p-1.5 rounded-lg bg-slate-900 border border-slate-800 transition cursor-pointer active:scale-95 flex items-center justify-center"
          title="Close"
        >
          <Icon name="x" className="w-4 h-4" />
        </button>
      </div>

      {/* Content */}
      <div ref={scrollContainerRef} className="flex-1 min-h-0 overflow-y-auto pr-0.5 space-y-5 custom-scrollbar">
        {selectedElementIds.length > 0 ? (
          <div className="space-y-5 animate-in fade-in duration-200">
            <InspectorWidget
              selectedElementIds={selectedElementIds}
              elements={elements}
              locks={locks}
              currentUser={currentUser}
              users={users}
              inputWidth={inputWidth}
              setInputWidth={setInputWidth}
              inputHeight={inputHeight}
              setInputHeight={setInputHeight}
              inputRotation={inputRotation}
              setInputRotation={setInputRotation}
              handleStartInspectorTransform={handleStartInspectorTransform}
              handleEndInspectorTransform={handleEndInspectorTransform}
              handleInspectorChange={handleInspectorChange}
              adjustSelectedElementsLayer={adjustSelectedElementsLayer}
              handleDeleteSelected={handleDeleteSelected}
            />
            <hr className="border-slate-850" />
            {renderElementsAndLocks()}
          </div>
        ) : (
          <div className="space-y-4 animate-in fade-in duration-200">
            <div className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-slate-900/40 border border-slate-800/70 text-slate-300">
              <Icon name="mouse-pointer-click" className="w-4 h-4 text-sky-400 shrink-0" />
              <p className="text-xs leading-snug">
                Select an item on the board or in Layers below to inspect.
              </p>
            </div>
            {renderElementsAndLocks()}
          </div>
        )}
      </div>
      </div>
    </aside>
  );
}
