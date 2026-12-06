import { useState, useMemo, useRef, useEffect } from 'react';
import { SAMPLE_IMAGES } from '../../constants.js';
import ActiveUsersWidget from './ActiveUsersWidget.jsx';
import Icon from '../common/Icon.jsx';
import { getSocket } from '../../lib/socket.js';
import { useUploadStore } from '../../state/uploadStore.js';
import { useUiStore } from '../../state/uiStore.js';
import { useNotificationStore } from '../../state/notificationStore.js';
import { formatPercent, clampIntRange } from '../../lib/dom.js';
import {
  MAX_FOLDER_DEPTH,
  buildFolderTree,
  flattenFolderTree,
  canMoveFolder,
  getSubtreeAssetIds
} from '../../lib/folderTree.js';

export default function LeftSidebar({
  showLeftSidebar,
  setShowLeftSidebar,
  leftPanelCollapsed,
  setLeftPanelCollapsed,
  leftPanelTab,
  setLeftPanelTab,
  visibleAssets,
  hiddenAssets,
  showHiddenMode,
  setShowHiddenMode,
  roomSettings,
  allImageAssets,
  activeVirtualDimensions,
  showCursorNames,
  setShowCursorNames,
  users,
  currentUser,
  tabs,
  isUploading,
  uploadError,
  handleSpawnShape,
  handleSpawnImage,
  handleUpdateRoomSettings,
  handleImageUpload,
  toggleHideAsset,
  setHiddenAssetUrls,
  handleRecolorUser,
  getFullUrl,
}) {
  const {
    assets,
    currentRoomId,
    searchQuery,
    setSearchQuery,
    activeFilter,
    setActiveFilter,
    setUploadError,
    restoreAllHiddenAssets,
    handleRenameAsset,
    handleDeleteAsset,
    folders,
    handleCreateFolder,
    handleRenameFolder,
    handleMoveFolder,
    handleDeleteFolder,
    handleMoveAsset
  } = useUploadStore();
  const { isLeftPanelPinned, setIsLeftPanelPinned, showTabsBar } = useUiStore();
  const { notify, confirm } = useNotificationStore();

  const [showNewFolderForm, setShowNewFolderForm] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [rootFolderError, setRootFolderError] = useState('');
  const [creatingSubfolderParentId, setCreatingSubfolderParentId] = useState(null);
  const [subfolderName, setSubfolderName] = useState('');
  const [subfolderError, setSubfolderError] = useState('');

  const folderTreeNodes = useMemo(() => buildFolderTree(folders), [folders]);
  const flattenedFolders = useMemo(() => flattenFolderTree(folders), [folders]);

  const [collapsedFolderIds, setCollapsedFolderIds] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('canvas_collapsed_folders') || '[]');
    } catch {
      return [];
    }
  });
  const [editingFolderId, setEditingFolderId] = useState(null);
  const [editingFolderName, setEditingFolderName] = useState('');
  const [dragOverFolderId, setDragOverFolderId] = useState(null);
  const [isOverRootDropzone, setIsOverRootDropzone] = useState(false);
  const [isOverUploadDropzone, setIsOverUploadDropzone] = useState(false);

  const [editingAssetId, setEditingAssetId] = useState(null);
  const [editingAssetName, setEditingAssetName] = useState('');

  // Local draft state for Board Size inputs (prevent keystroke resizing)
  const [boardWidthDraft, setBoardWidthDraft] = useState(
    roomSettings?.customBackgroundWidth ? String(roomSettings.customBackgroundWidth) : ''
  );
  const [boardHeightDraft, setBoardHeightDraft] = useState(
    roomSettings?.customBackgroundHeight ? String(roomSettings.customBackgroundHeight) : ''
  );
  const [prevCustomWidth, setPrevCustomWidth] = useState(roomSettings?.customBackgroundWidth);
  const [prevCustomHeight, setPrevCustomHeight] = useState(roomSettings?.customBackgroundHeight);

  if (roomSettings?.customBackgroundWidth !== prevCustomWidth) {
    setPrevCustomWidth(roomSettings?.customBackgroundWidth);
    setBoardWidthDraft(roomSettings?.customBackgroundWidth ? String(roomSettings.customBackgroundWidth) : '');
  }
  if (roomSettings?.customBackgroundHeight !== prevCustomHeight) {
    setPrevCustomHeight(roomSettings?.customBackgroundHeight);
    setBoardHeightDraft(roomSettings?.customBackgroundHeight ? String(roomSettings.customBackgroundHeight) : '');
  }

  // Local draft state & throttle ref for Grid Spacing and Line Weight sliders
  const [gridSizeDraft, setGridSizeDraft] = useState(roomSettings?.gridSize ?? 40);
  const [gridLineWidthDraft, setGridLineWidthDraft] = useState(roomSettings?.gridLineWidth ?? 1);
  const [prevGridSize, setPrevGridSize] = useState(roomSettings?.gridSize);
  const [prevGridLineWidth, setPrevGridLineWidth] = useState(roomSettings?.gridLineWidth);
  const sliderThrottleRef = useRef(0);
  const pendingSliderTimeoutRef = useRef(null);
  const boardDimensionEscapeRef = useRef(false);
  const folderButtonRefs = useRef(new Map());
  const addSubfolderButtonRefs = useRef(new Map());
  const assetButtonRefs = useRef(new Map());
  const newFolderButtonRef = useRef(null);
  const folderNameEscapeRef = useRef(false);
  const scaleUnitEscapeRef = useRef(false);
  const scaleNumberEscapeRef = useRef(false);
  const isSubmittingAssetRef = useRef(false);
  const isSubmittingFolderRef = useRef(false);
  const closeButtonRef = useRef(null);
  const draggingPresetRef = useRef(false);
  const collapsedFolderIdsRef = useRef(collapsedFolderIds);
  useEffect(() => {
    collapsedFolderIdsRef.current = collapsedFolderIds;
  }, [collapsedFolderIds]);

  const restoreAssetFocus = (assetId) => {
    setTimeout(() => {
      assetButtonRefs.current.get(assetId)?.focus();
    }, 0);
  };

  const restoreNewFolderFocus = () => {
    setTimeout(() => {
      newFolderButtonRef.current?.focus();
    }, 0);
  };

  const restoreAddSubfolderFocus = (folderId) => {
    setTimeout(() => {
      addSubfolderButtonRefs.current.get(folderId)?.focus();
    }, 0);
  };

  const [scaleNumberDraft, setScaleNumberDraft] = useState(
    roomSettings?.gridScaleNumber !== undefined ? String(roomSettings.gridScaleNumber) : '5'
  );
  const [prevScaleNumber, setPrevScaleNumber] = useState(roomSettings?.gridScaleNumber);
  if (roomSettings?.gridScaleNumber !== prevScaleNumber) {
    setPrevScaleNumber(roomSettings?.gridScaleNumber);
    setScaleNumberDraft(roomSettings?.gridScaleNumber !== undefined ? String(roomSettings.gridScaleNumber) : '5');
  }

  const [scaleUnitDraft, setScaleUnitDraft] = useState(roomSettings?.gridScaleUnit ?? 'ft');
  const [prevScaleUnit, setPrevScaleUnit] = useState(roomSettings?.gridScaleUnit);
  if (roomSettings?.gridScaleUnit !== prevScaleUnit) {
    setPrevScaleUnit(roomSettings?.gridScaleUnit);
    setScaleUnitDraft(roomSettings?.gridScaleUnit ?? 'ft');
  }

  const restoreFolderFocus = (folderId) => {
    setTimeout(() => {
      folderButtonRefs.current.get(folderId)?.focus();
    }, 0);
  };

  if (roomSettings?.gridSize !== prevGridSize) {
    setPrevGridSize(roomSettings?.gridSize);
    setGridSizeDraft(roomSettings?.gridSize ?? 40);
  }
  if (roomSettings?.gridLineWidth !== prevGridLineWidth) {
    setPrevGridLineWidth(roomSettings?.gridLineWidth);
    setGridLineWidthDraft(roomSettings?.gridLineWidth ?? 1);
  }

  useEffect(() => {
    return () => {
      if (pendingSliderTimeoutRef.current) {
        clearTimeout(pendingSliderTimeoutRef.current);
      }
    };
  }, []);

  const revertSliderDraft = (updates) => {
    if ('gridSize' in updates) {
      setGridSizeDraft(roomSettings?.gridSize ?? 40);
    }
    if ('gridLineWidth' in updates) {
      setGridLineWidthDraft(roomSettings?.gridLineWidth ?? 1);
    }
  };

  const emitThrottledSetting = (updates) => {
    const now = Date.now();
    if (now - sliderThrottleRef.current >= 50) {
      sliderThrottleRef.current = now;
      if (handleUpdateRoomSettings(updates) === false) {
        revertSliderDraft(updates);
      }
    } else {
      if (pendingSliderTimeoutRef.current) {
        clearTimeout(pendingSliderTimeoutRef.current);
      }
      pendingSliderTimeoutRef.current = setTimeout(() => {
        pendingSliderTimeoutRef.current = null;
        sliderThrottleRef.current = Date.now();
        if (handleUpdateRoomSettings(updates) === false) {
          revertSliderDraft(updates);
        }
      }, 50);
    }
  };

  const commitSliderSetting = (updates) => {
    if (pendingSliderTimeoutRef.current) {
      clearTimeout(pendingSliderTimeoutRef.current);
      pendingSliderTimeoutRef.current = null;
    }
    if (handleUpdateRoomSettings(updates) === false) {
      revertSliderDraft(updates);
    }
  };

  const commitBoardDimension = (field, rawValue) => {
    const trimmed = rawValue.trim();
    const currentValue = roomSettings?.[field] ?? null;
    if (!trimmed) {
      if (currentValue !== null) {
        const ok = handleUpdateRoomSettings({ [field]: null });
        if (ok === false) {
          if (field === 'customBackgroundWidth') {
            setBoardWidthDraft(roomSettings?.customBackgroundWidth ? String(roomSettings.customBackgroundWidth) : '');
          } else {
            setBoardHeightDraft(roomSettings?.customBackgroundHeight ? String(roomSettings.customBackgroundHeight) : '');
          }
        }
      }
      return;
    }
    const clamped = clampIntRange(trimmed, 100, 10000);
    if (clamped !== null) {
      let ok = true;
      if (clamped !== currentValue) {
        ok = handleUpdateRoomSettings({ [field]: clamped });
      }
      if (ok === false) {
        if (field === 'customBackgroundWidth') {
          setBoardWidthDraft(roomSettings?.customBackgroundWidth ? String(roomSettings.customBackgroundWidth) : '');
        } else {
          setBoardHeightDraft(roomSettings?.customBackgroundHeight ? String(roomSettings.customBackgroundHeight) : '');
        }
      } else {
        if (field === 'customBackgroundWidth') setBoardWidthDraft(String(clamped));
        else setBoardHeightDraft(String(clamped));
      }
    } else {
      if (field === 'customBackgroundWidth') {
        setBoardWidthDraft(roomSettings?.customBackgroundWidth ? String(roomSettings.customBackgroundWidth) : '');
      } else {
        setBoardHeightDraft(roomSettings?.customBackgroundHeight ? String(roomSettings.customBackgroundHeight) : '');
      }
    }
  };

  const startEditingAsset = (e, img) => {
    e.stopPropagation();
    e.preventDefault();
    setEditingAssetId(img.id);
    setEditingAssetName(img.name);
  };

  const saveAssetRename = (assetId, restoreFocus = false) => {
    if (isSubmittingAssetRef.current || editingAssetId !== assetId) return;
    isSubmittingAssetRef.current = true;
    const trimmed = editingAssetName.trim();
    const current = (allImageAssets || []).find((a) => a.id === assetId);
    if (trimmed && current && trimmed !== current.name) {
      handleRenameAsset(assetId, trimmed);
    }
    setEditingAssetId(null);
    setEditingAssetName('');
    setTimeout(() => {
      isSubmittingAssetRef.current = false;
      if (restoreFocus) {
        assetButtonRefs.current.get(assetId)?.focus();
      }
    }, 0);
  };

  const startEditingFolder = (e, folder) => {
    e.stopPropagation();
    e.preventDefault();
    setEditingFolderId(folder.id);
    setEditingFolderName(folder.name);
  };

  const saveFolderRename = (folderId) => {
    if (isSubmittingFolderRef.current) return;
    isSubmittingFolderRef.current = true;
    if (folderNameEscapeRef.current) {
      folderNameEscapeRef.current = false;
      setEditingFolderId(null);
      setEditingFolderName('');
      setTimeout(() => {
        isSubmittingFolderRef.current = false;
      }, 0);
      return;
    }
    if (editingFolderId !== folderId) {
      isSubmittingFolderRef.current = false;
      return;
    }
    const trimmed = editingFolderName.trim();
    const current = (folders || []).find((f) => f.id === folderId);
    if (trimmed && current && trimmed !== current.name) {
      handleRenameFolder(folderId, trimmed);
    }
    setEditingFolderId(null);
    setEditingFolderName('');
    setTimeout(() => {
      isSubmittingFolderRef.current = false;
    }, 0);
  };

  const toggleFolderCollapsed = (folderId) => {
    const prev = collapsedFolderIdsRef.current;
    const next = prev.includes(folderId) ? prev.filter((id) => id !== folderId) : [...prev, folderId];
    collapsedFolderIdsRef.current = next;
    setCollapsedFolderIds(next);
    try {
      localStorage.setItem('canvas_collapsed_folders', JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const submitRootFolder = () => {
    const trimmed = newFolderName.trim();
    if (!trimmed) {
      setRootFolderError('Enter a folder name.');
      return;
    }
    const siblingConflict = folders
      .filter((f) => !f.parentId)
      .some((f) => f.name.toLowerCase() === trimmed.toLowerCase());
    if (siblingConflict) {
      setRootFolderError('A folder with that name already exists here.');
      return;
    }
    setRootFolderError('');
    if (handleCreateFolder(trimmed, null) === false) return;
    setNewFolderName('');
    setShowNewFolderForm(false);
    restoreNewFolderFocus();
  };

  const submitSubfolder = (folder) => {
    const trimmed = subfolderName.trim();
    if (!trimmed) {
      setSubfolderError('Enter a subfolder name.');
      return;
    }
    const siblingConflict = (folder.children || []).some(
      (c) => c.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (siblingConflict) {
      setSubfolderError('A folder with that name already exists here.');
      return;
    }
    setSubfolderError('');
    if (handleCreateFolder(trimmed, folder.id) === false) return;
    setSubfolderName('');
    setCreatingSubfolderParentId(null);
    restoreAddSubfolderFocus(folder.id);
  };

  const confirmPermanentAssetDelete = async (img) => {
    const socket = getSocket();
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return;
    }
    const confirmed = await confirm({
      title: 'Delete image?',
      message: `Delete "${img.name}" permanently? This removes it for everyone in this room and can't be undone.`,
      confirmLabel: 'Delete image',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (confirmed) {
      handleDeleteAsset(img.id);
    }
  };

  const handleDragOverFolder = (e, folderId) => {
    if (draggingPresetRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    if (dragOverFolderId !== folderId) {
      setDragOverFolderId(folderId);
    }
  };

  const handleDragLeaveFolder = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!e.currentTarget.contains(e.relatedTarget)) {
      setDragOverFolderId(null);
    }
  };

  const expandFolderPath = (targetFolderId) => {
    if (!targetFolderId) return;
    const toExpand = new Set();
    let cursor = targetFolderId;
    while (cursor && !toExpand.has(cursor)) {
      toExpand.add(cursor);
      const match = (folders || []).find((f) => f.id === cursor);
      cursor = match?.parentId || null;
    }
    setCollapsedFolderIds((prev) => prev.filter((id) => !toExpand.has(id)));
  };

  const handleDropOnFolder = (e, folderId) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverFolderId(null);
    draggingPresetRef.current = false;

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleImageUpload(e.dataTransfer.files, currentRoomId, folderId);
      expandFolderPath(folderId);
      return;
    }

    try {
      const textData = e.dataTransfer.getData('application/json') || e.dataTransfer.getData('text/plain');
      if (!textData) return;
      const data = JSON.parse(textData);
      if (!data) return;

      if (data.type === 'folder') {
        if (data.folderId === folderId) return;
        const check = canMoveFolder(data.folderId, folderId, folders);
        if (check.valid) {
          handleMoveFolder(data.folderId, folderId);
          expandFolderPath(folderId);
        } else if (check.error) {
          notify({ type: 'warning', message: check.error });
        }
        return;
      }

      if (data.isPreset) {
        notify({ type: 'info', message: 'Preset images stay in the main library.', duration: 2600 });
        return;
      }
      if (data.sourceFolderId === folderId) return;

      const targetAssetId = data.assetId || ((assets || []).find((a) => a.url === data.url)?.id);
      if (targetAssetId) {
        if (handleMoveAsset(targetAssetId, folderId) !== false) {
          expandFolderPath(folderId);
        }
      }
    } catch (err) {
      console.error('Failed to handle drop on folder:', err);
    }
  };

  const handleDragOverRoot = (e) => {
    if (draggingPresetRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    if (!isOverRootDropzone) {
      setIsOverRootDropzone(true);
    }
  };

  const handleDragLeaveRoot = (e) => {
    e.preventDefault();
    if (!e.currentTarget.contains(e.relatedTarget)) {
      setIsOverRootDropzone(false);
    }
  };

  const handleDropOnRoot = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsOverRootDropzone(false);
    draggingPresetRef.current = false;

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleImageUpload(e.dataTransfer.files, currentRoomId, null);
      return;
    }

    try {
      const textData = e.dataTransfer.getData('application/json') || e.dataTransfer.getData('text/plain');
      if (!textData) return;
      const data = JSON.parse(textData);
      if (!data) return;

      if (data.type === 'folder') {
        if (!data.sourceFolderId) return;
        const check = canMoveFolder(data.folderId, null, folders);
        if (check.valid) {
          handleMoveFolder(data.folderId, null);
        } else if (check.error) {
          notify({ type: 'warning', message: check.error });
        }
        return;
      }

      if (data.isPreset) return;
      if (!data.sourceFolderId) return;

      const targetAssetId = data.assetId || ((assets || []).find((a) => a.url === data.url)?.id);
      if (targetAssetId) {
        handleMoveAsset(targetAssetId, null);
      }
    } catch (err) {
      console.error('Failed to handle drop on root:', err);
    }
  };

  const renderAssetCard = (img) => (
    <div
      key={img.id}
      draggable={editingAssetId !== img.id}
      onDragStart={(e) => {
        if (editingAssetId === img.id) return;
        draggingPresetRef.current = Boolean(img.isPreset);
        const payload = {
          type: 'image',
          url: img.url,
          assetId: img.id,
          isPreset: !!img.isPreset,
          sourceFolderId: img.folderId || null,
        };
        e.dataTransfer.setData('text/plain', JSON.stringify(payload));
        e.dataTransfer.setData('application/json', JSON.stringify(payload));
        e.dataTransfer.effectAllowed = 'copyMove';
      }}
      onDragEnd={() => {
        draggingPresetRef.current = false;
        setDragOverFolderId(null);
        setIsOverRootDropzone(false);
      }}
      className={`group relative rounded-xl overflow-hidden border border-slate-800 bg-slate-950 hover:border-slate-700 transition flex flex-col ${
        editingAssetId === img.id ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
      }`}
    >
      <div className="relative h-24 w-full">
        {/* Primary clickable spawn thumbnail (sibling to overlay controls, no nested buttons) */}
        <button
          ref={(node) => {
            if (node) assetButtonRefs.current.set(img.id, node);
            else assetButtonRefs.current.delete(img.id);
          }}
          type="button"
          onClick={() => handleSpawnImage(img.url)}
          aria-label={`Add ${img.name} to board`}
          className="w-full h-full text-left p-0 bg-transparent border-0 cursor-pointer block"
        >
          <img
            src={getFullUrl(img.url)}
            alt={img.name}
            className="w-full h-full object-cover opacity-65 group-hover:opacity-90 transition duration-300 pointer-events-none"
          />
        </button>

        {/* Bottom Label & Inline Rename */}
        {editingAssetId === img.id ? (
          <div className="absolute inset-x-0 bottom-0 bg-slate-950/95 p-1 z-30 flex gap-1 pointer-events-auto">
            <input
              type="text"
              aria-label="Image name"
              maxLength={40}
              value={editingAssetName}
              onChange={(e) => setEditingAssetName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  saveAssetRename(img.id, true);
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  isSubmittingAssetRef.current = true;
                  setEditingAssetId(null);
                  setEditingAssetName('');
                  setTimeout(() => {
                    isSubmittingAssetRef.current = false;
                    restoreAssetFocus(img.id);
                  }, 0);
                }
              }}
              onBlur={() => saveAssetRename(img.id, false)}
              autoFocus
              className="w-full text-[10px] bg-slate-900 border border-slate-750 text-slate-100 px-1.5 py-0.5 rounded focus-visible:ring-2 focus-visible:ring-sky-400 focus:border-sky-500"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        ) : (
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950 via-slate-950/60 to-transparent flex items-end justify-between p-1.5 pointer-events-none">
            <span className="text-[10px] font-bold text-slate-200 group-hover:text-white transition truncate max-w-[75%]">
              {img.name}
            </span>
            {!img.isPreset && (
              <button
                type="button"
                onClick={(e) => startEditingAsset(e, img)}
                aria-label={`Rename ${img.name}`}
                className="hidden [@media(hover:hover)]:flex pointer-events-auto opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 w-6 h-6 rounded items-center justify-center text-slate-300 hover:text-white hover:bg-slate-800/80 transition cursor-pointer ml-1 z-20"
                title="Rename image"
              >
                <Icon name="pencil" className="w-3 h-3" />
              </button>
            )}
          </div>
        )}

        {/* Desktop hover Overlay Controls (hidden on coarse touch screens to keep thumbnail clear) */}
        <button
          type="button"
          onClick={() => handleUpdateRoomSettings({ backgroundImageUrl: img.url, showBackground: true })}
          aria-label={`Set ${img.name} as board background`}
          className={`hidden [@media(hover:hover)]:flex absolute top-1.5 left-1.5 w-6 h-6 rounded-lg border text-slate-300 items-center justify-center active:scale-95 transition cursor-pointer z-10 ${
            roomSettings.backgroundImageUrl === img.url
              ? 'opacity-100 bg-sky-400 border-sky-300 text-slate-950 shadow-sm'
              : 'opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto bg-slate-900/90 border-slate-700 hover:bg-slate-800 hover:text-sky-400'
          }`}
          title="Set as board background"
        >
          <Icon name="image" className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => toggleHideAsset(img.url)}
          aria-label={`Hide ${img.name}`}
          className="hidden [@media(hover:hover)]:flex absolute top-1.5 right-1.5 w-6 h-6 rounded-lg bg-slate-900/90 border border-slate-700 text-slate-300 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto items-center justify-center hover:bg-slate-800 hover:text-rose-400 active:scale-95 transition cursor-pointer z-10"
          title="Hide image"
        >
          <Icon name="eye-off" className="w-3.5 h-3.5" />
        </button>

        {!img.isPreset && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              confirmPermanentAssetDelete(img);
            }}
            aria-label={`Delete ${img.name} permanently`}
            className="hidden [@media(hover:hover)]:flex absolute top-1.5 right-8 w-6 h-6 rounded-lg bg-slate-900/90 border border-slate-700 text-slate-300 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto items-center justify-center hover:bg-slate-800 hover:text-rose-400 active:scale-95 transition cursor-pointer z-10"
            title="Delete permanently"
          >
            <Icon name="trash" className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Quick folder selector (Desktop hover) */}
        {!img.isPreset && folders && folders.length > 0 && editingAssetId !== img.id && (
          <div className="hidden [@media(hover:hover)]:flex justify-end absolute bottom-7 left-1.5 right-1.5 z-20 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto transition">
            <select
              aria-label={`Move ${img.name} to folder`}
              value={img.folderId || ''}
              onChange={(e) => {
                e.stopPropagation();
                const target = e.target.value || null;
                if (target !== (img.folderId || null)) {
                  const moved = handleMoveAsset(img.id, target);
                  if (moved !== false && target) {
                    expandFolderPath(target);
                  }
                }
              }}
              onClick={(e) => e.stopPropagation()}
              className="text-[10px] bg-slate-900/95 border border-slate-700 text-slate-200 rounded px-1.5 py-1 min-h-[24px] max-w-[min(96px,calc(100%-0.75rem))] cursor-pointer focus-visible:ring-2 focus-visible:ring-sky-400"
              title="Move to folder"
            >
              <option value="">Main library</option>
              {flattenedFolders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.indentPrefix}{f.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Touch-friendly compact action strip below thumbnail on coarse/no-hover devices */}
      <div className="flex flex-wrap [@media(hover:hover)]:hidden items-center justify-between gap-1 gap-y-1.5 px-1.5 py-1 bg-slate-900/80 border-t border-slate-800/80">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => handleUpdateRoomSettings({ backgroundImageUrl: img.url, showBackground: true })}
            aria-label={`Set ${img.name} as board background`}
            className={`w-6 h-6 rounded flex items-center justify-center border cursor-pointer ${
              roomSettings.backgroundImageUrl === img.url
                ? 'bg-sky-400 border-sky-300 text-slate-950'
                : 'bg-slate-950 border-slate-800 text-slate-300'
            }`}
            title="Set as board background"
          >
            <Icon name="image" className="w-3 h-3" />
          </button>
          {!img.isPreset && (
            <button
              type="button"
              onClick={(e) => startEditingAsset(e, img)}
              aria-label={`Rename ${img.name}`}
              className="w-6 h-6 rounded flex items-center justify-center bg-slate-950 border border-slate-800 text-slate-300 cursor-pointer"
              title="Rename image"
            >
              <Icon name="pencil" className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            onClick={() => toggleHideAsset(img.url)}
            aria-label={`Hide ${img.name}`}
            className="w-6 h-6 rounded flex items-center justify-center bg-slate-950 border border-slate-800 text-slate-300 cursor-pointer"
            title="Hide image"
          >
            <Icon name="eye-off" className="w-3 h-3" />
          </button>
          {!img.isPreset && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                confirmPermanentAssetDelete(img);
              }}
              aria-label={`Delete ${img.name} permanently`}
              className="w-6 h-6 rounded flex items-center justify-center bg-slate-950 border border-slate-800 text-rose-300 cursor-pointer"
              title="Delete permanently"
            >
              <Icon name="trash" className="w-3 h-3" />
            </button>
          )}
        </div>
        {!img.isPreset && folders && folders.length > 0 && editingAssetId !== img.id && (
          <select
            aria-label={`Move ${img.name} to folder`}
            value={img.folderId || ''}
            onChange={(e) => {
              e.stopPropagation();
              const target = e.target.value || null;
              if (target !== (img.folderId || null)) {
                const moved = handleMoveAsset(img.id, target);
                if (moved !== false && target) {
                  expandFolderPath(target);
                }
              }
            }}
            className="text-[10px] bg-slate-950 border border-slate-800 text-slate-200 rounded px-1.5 py-1 min-h-[24px] w-full max-w-none cursor-pointer focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <option value="">Main library</option>
            {flattenedFolders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.indentPrefix}{f.name}
              </option>
            ))}
          </select>
        )}
      </div>
    </div>
  );

  const hasMatchingDescendantFolder = (node, query) => {
    if (!node?.children || node.children.length === 0) return false;
    return node.children.some(
      (child) =>
        child.name.toLowerCase().includes(query) ||
        hasMatchingDescendantFolder(child, query)
    );
  };

  const renderFolderNode = (folder) => {
    const folderAssets = visibleAssets.filter((a) => a.folderId === folder.id);
    const subtreeAssetIds = getSubtreeAssetIds(folder.id, folders, visibleAssets);
    const hasSearch = !!searchQuery.trim();
    const searchTrimmed = searchQuery.trim().toLowerCase();
    const folderNameMatches = hasSearch && folder.name.toLowerCase().includes(searchTrimmed);
    const descendantFolderMatches = hasSearch && hasMatchingDescendantFolder(folder, searchTrimmed);

    if (
      hasSearch &&
      folderAssets.length === 0 &&
      subtreeAssetIds.length === 0 &&
      !folderNameMatches &&
      !descendantFolderMatches
    ) {
      return null;
    }

    const isCollapsed = hasSearch ? false : collapsedFolderIds.includes(folder.id);
    const visibleChildNodes =
      !isCollapsed && folder.children && folder.children.length > 0
        ? folder.children.map((childNode) => renderFolderNode(childNode)).filter(Boolean)
        : [];
    const isDragOver = dragOverFolderId === folder.id;
    const isAtMaxDepth = (folder.depth || 1) >= MAX_FOLDER_DEPTH;

    return (
      <div
        key={folder.id}
        onDragOver={(e) => handleDragOverFolder(e, folder.id)}
        onDragLeave={handleDragLeaveFolder}
        onDrop={(e) => handleDropOnFolder(e, folder.id)}
        className={`border rounded-xl overflow-hidden transition duration-150 ${
          folder.depth > 1 ? 'ml-2.5 border-l-2 border-slate-700/60' : ''
        } ${
          isDragOver
            ? 'border-sky-500 bg-sky-500/10 shadow-sm shadow-sky-500/20 ring-1 ring-sky-500/40'
            : 'border-slate-900/60 bg-slate-950/20'
        }`}
      >
        {/* Folder Header */}
        <div
          draggable={editingFolderId !== folder.id}
          onDragStart={(e) => {
            if (editingFolderId === folder.id) return;
            e.stopPropagation();
            const payload = {
              type: 'folder',
              folderId: folder.id,
              sourceFolderId: folder.parentId || null
            };
            e.dataTransfer.setData('text/plain', JSON.stringify(payload));
            e.dataTransfer.setData('application/json', JSON.stringify(payload));
            e.dataTransfer.effectAllowed = 'move';
          }}
          onDragEnd={() => {
            setDragOverFolderId(null);
            setIsOverRootDropzone(false);
          }}
          className="flex items-center justify-between p-2 bg-slate-950/40 hover:bg-slate-950/70 transition select-none border-b border-slate-900/40 gap-1"
        >
          {editingFolderId === folder.id ? (
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              <Icon
                name={isCollapsed ? 'chevron-right' : 'chevron-down'}
                className="w-3.5 h-3.5 text-slate-400 shrink-0"
              />
              <Icon name="folder" className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <input
                type="text"
                aria-label="Folder name"
                maxLength={40}
                value={editingFolderName}
                onFocus={() => {
                  folderNameEscapeRef.current = false;
                }}
                onChange={(e) => setEditingFolderName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    saveFolderRename(folder.id);
                    restoreFolderFocus(folder.id);
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    folderNameEscapeRef.current = true;
                    setEditingFolderId(null);
                    setEditingFolderName('');
                    restoreFolderFocus(folder.id);
                  }
                }}
                onBlur={() => saveFolderRename(folder.id)}
                autoFocus
                className="w-full min-w-0 text-xs bg-slate-900 border border-slate-750 text-slate-100 px-1.5 py-0.5 rounded focus-visible:ring-2 focus-visible:ring-sky-400 focus:border-sky-500"
                onClick={(e) => e.stopPropagation()}
              />
            </div>
          ) : (
            <button
              ref={(node) => {
                if (node) folderButtonRefs.current.set(folder.id, node);
                else folderButtonRefs.current.delete(folder.id);
              }}
              type="button"
              aria-expanded={!isCollapsed}
              onClick={() => toggleFolderCollapsed(folder.id)}
              className="flex items-center gap-1.5 min-w-0 flex-1 text-left bg-transparent border-0 min-h-[24px] py-0.5 cursor-pointer rounded"
            >
              <Icon
                name={isCollapsed ? 'chevron-right' : 'chevron-down'}
                className="w-3.5 h-3.5 text-slate-400 shrink-0"
              />
              <Icon name="folder" className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="text-xs font-bold text-slate-200 truncate max-w-[120px]" title={folder.name}>
                {folder.name}
              </span>
              <span className="text-[10px] text-slate-400 font-bold shrink-0">
                {isCollapsed && folder.children && folder.children.length > 0
                  ? `(${folderAssets.length} · ${subtreeAssetIds.length})`
                  : `(${folderAssets.length})`}
              </span>
            </button>
          )}

          <div className="flex items-center gap-0.5 pointer-events-auto shrink-0">
            {!isAtMaxDepth && (
              <button
                ref={(node) => {
                  if (node) addSubfolderButtonRefs.current.set(folder.id, node);
                  else addSubfolderButtonRefs.current.delete(folder.id);
                }}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCreatingSubfolderParentId((prev) => (prev === folder.id ? null : folder.id));
                  setSubfolderName('');
                  setSubfolderError('');
                  if (collapsedFolderIds.includes(folder.id)) {
                    toggleFolderCollapsed(folder.id);
                  }
                }}
                aria-label={`Add subfolder in ${folder.name}`}
                className="w-7 h-7 sm:w-6 sm:h-6 rounded flex items-center justify-center text-slate-400 hover:text-sky-400 hover:bg-slate-800/70 transition cursor-pointer"
                title="Add subfolder"
              >
                <Icon name="folder-plus" className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={(e) => startEditingFolder(e, folder)}
              aria-label={`Rename folder ${folder.name}`}
              className="w-7 h-7 sm:w-6 sm:h-6 rounded flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800/70 transition cursor-pointer"
              title="Rename folder"
            >
              <Icon name="pencil" className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={async (e) => {
                e.stopPropagation();
                const socket = getSocket();
                if (!socket || !socket.connected) {
                  notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
                  return;
                }
                const hasChildren = folder.children && folder.children.length > 0;
                const hasActualAssets = assets.some((a) => a.folderId === folder.id);
                const confirmMessage = (hasActualAssets || hasChildren)
                  ? `Delete folder "${folder.name}"? Its contents will be moved out of the folder and kept in your library.`
                  : `Delete empty folder "${folder.name}"?`;
                const confirmed = await confirm({
                  title: 'Delete folder?',
                  message: confirmMessage,
                  confirmLabel: 'Delete folder',
                  cancelLabel: 'Cancel',
                  tone: 'danger',
                });
                if (confirmed) {
                  handleDeleteFolder(folder.id);
                }
              }}
              aria-label={`Delete folder ${folder.name}`}
              className="w-7 h-7 sm:w-6 sm:h-6 rounded flex items-center justify-center text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
              title="Delete folder"
            >
              <Icon name="trash" className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Folder Body */}
        {!isCollapsed && (
          <div className="p-2 space-y-2">
            {/* Inline Subfolder Creation Form */}
            {creatingSubfolderParentId === folder.id && (
              <div className="p-2 rounded-lg border border-sky-500/30 bg-slate-900/60 mb-2 space-y-1.5">
                <div className="text-[10px] font-bold text-sky-300">
                  New subfolder in {folder.name}
                </div>
                <input
                  type="text"
                  aria-label="Subfolder name"
                  placeholder="Subfolder name"
                  maxLength={40}
                  value={subfolderName}
                  onChange={(e) => {
                    setSubfolderName(e.target.value);
                    if (subfolderError) setSubfolderError('');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      submitSubfolder(folder);
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      setCreatingSubfolderParentId(null);
                      setSubfolderName('');
                      setSubfolderError('');
                      restoreAddSubfolderFocus(folder.id);
                    }
                  }}
                  className="w-full text-xs bg-slate-900 border border-slate-750 text-slate-100 placeholder-slate-400 px-2 py-1 rounded-lg focus-visible:ring-2 focus-visible:ring-sky-400 focus:border-sky-500"
                  autoFocus
                />
                {subfolderError && (
                  <p className="text-[10px] text-rose-400" role="alert">{subfolderError}</p>
                )}
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCreatingSubfolderParentId(null);
                      setSubfolderName('');
                      setSubfolderError('');
                      restoreAddSubfolderFocus(folder.id);
                    }}
                    className="min-h-[26px] px-2 py-1 text-[10px] font-bold text-slate-300 hover:text-white transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => submitSubfolder(folder)}
                    className="min-h-[26px] px-2.5 py-1 text-[10px] font-bold bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-500/30 rounded-lg transition cursor-pointer"
                  >
                    Create
                  </button>
                </div>
              </div>
            )}

            {/* Nested Subfolders List */}
            {visibleChildNodes.length > 0 && (
              <div className="space-y-2">
                {visibleChildNodes}
              </div>
            )}

            {/* Direct Assets Grid */}
            {folderAssets.length === 0 ? (
              visibleChildNodes.length === 0 && (
                <p className="text-[11px] text-slate-400 text-center py-2.5 italic">
                  Drop images here or drag them from your library.
                </p>
              )
            ) : (
              <div className={`grid gap-2.5 ${(folder.depth || 1) >= 3 ? 'grid-cols-1' : 'grid-cols-2'}`}>
                {folderAssets.map((img) => renderAssetCard(img))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const [spawnShapeType, setSpawnShapeType] = useState('rectangle');
  const [spawnFillColor, setSpawnFillColor] = useState('#3b82f6');
  const [spawnFillOpacity, setSpawnFillOpacity] = useState(1);
  const [spawnStrokeEnabled, setSpawnStrokeEnabled] = useState(true);
  const [spawnStrokeColor, setSpawnStrokeColor] = useState('#2563eb');
  const [spawnStrokeOpacity, setSpawnStrokeOpacity] = useState(1);
  const [spawnStrokeWidth, setSpawnStrokeWidth] = useState(2);

  const PRESET_COLORS = [
    '#3b82f6', '#ef4444', '#10b981', '#8b5cf6', '#f59e0b',
    '#ec4899', '#14b8a6', '#64748b', '#ffffff', '#000000',
  ];

  const gridCellLabel = roomSettings.gridType === 'hexagon' ? '1 hex =' : '1 square =';
  const sidebarTopClass = showTabsBar
    ? 'top-[4.25rem] sm:top-[5.25rem]'
    : 'top-3 sm:top-5';

  return (
    <aside
      inert={!showLeftSidebar}
      aria-hidden={!showLeftSidebar}
      aria-label="Library"
      className={`group absolute left-3 right-3 sm:left-6 sm:right-auto sm:w-80 ${sidebarTopClass} bottom-24 sm:bottom-28 z-30 flex flex-col bg-slate-950/85 backdrop-blur-md border border-slate-850 rounded-2xl p-4 sm:p-5 shadow-2xl overflow-hidden transition-all duration-300 ease-in-out select-none ${
        showLeftSidebar
          ? 'opacity-100 scale-100 pointer-events-auto'
          : 'opacity-0 -translate-x-10 scale-95 pointer-events-none invisible'
      } ${
        leftPanelCollapsed ? '-translate-x-[calc(100%-24px)] opacity-80 hover:opacity-100 hover:border-sky-500/50' : 'translate-x-0'
      }`}
      onMouseEnter={leftPanelCollapsed ? () => setLeftPanelCollapsed(false) : undefined}
    >
      {/* Collapsed Expand Button */}
      {leftPanelCollapsed && (
        <button
          type="button"
          onClick={() => {
            setLeftPanelCollapsed(false);
            setTimeout(() => {
              closeButtonRef.current?.focus();
            }, 0);
          }}
          aria-expanded="false"
          aria-label="Expand Library"
          title="Expand Library"
          className="absolute right-0 top-0 bottom-0 w-6 bg-slate-900/90 hover:bg-sky-500/20 border-l border-slate-800 flex items-center justify-center text-sky-400 cursor-pointer z-20 transition-colors"
        >
          <Icon name="chevron-right" className="w-4 h-4" />
        </button>
      )}

      <div
        inert={leftPanelCollapsed}
        aria-hidden={leftPanelCollapsed}
        className="flex flex-col flex-1 min-h-0"
      >
      {/* Header */}
      <div className="flex items-center justify-between mb-4 shrink-0">
        <h2 className="text-sm font-bold text-slate-200 uppercase tracking-widest">
          Library
        </h2>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsLeftPanelPinned((prev) => !prev)}
            aria-pressed={isLeftPanelPinned}
            aria-label={isLeftPanelPinned ? 'Unpin Library panel' : 'Pin Library panel open'}
            title={isLeftPanelPinned ? 'Unpin panel' : 'Pin panel open'}
            className={`hidden lg:flex p-1.5 rounded-lg border transition cursor-pointer active:scale-95 items-center justify-center ${
              isLeftPanelPinned
                ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            <Icon name={isLeftPanelPinned ? 'pin' : 'pin-off'} className="w-3.5 h-3.5" />
          </button>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={() => {
              setShowLeftSidebar(false);
              setLeftPanelCollapsed(false);
              setTimeout(() => {
                document.querySelector('[data-library-toggle="true"]')?.focus();
              }, 0);
            }}
            aria-label="Close Library"
            className="text-slate-300 hover:text-white p-1.5 rounded-lg bg-slate-900 border border-slate-800 transition cursor-pointer active:scale-95 flex items-center justify-center"
            title="Close"
          >
            <Icon name="x" className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Library Tabs */}
      <div className="flex rounded-xl bg-slate-900/60 p-1 border border-slate-800/80 mb-4 shrink-0">
        <button
          type="button"
          onClick={() => setLeftPanelTab('images')}
          aria-pressed={leftPanelTab === 'images'}
          className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all duration-200 cursor-pointer ${
            leftPanelTab === 'images'
              ? 'bg-slate-800 text-sky-300 shadow-sm border border-slate-700/50'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Images
        </button>
        <button
          type="button"
          onClick={() => setLeftPanelTab('canvas')}
          aria-pressed={leftPanelTab === 'canvas'}
          className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all duration-200 cursor-pointer ${
            leftPanelTab === 'canvas'
              ? 'bg-slate-800 text-sky-300 shadow-sm border border-slate-700/50'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Board
        </button>
        <button
          type="button"
          onClick={() => setLeftPanelTab('shapes')}
          aria-pressed={leftPanelTab === 'shapes'}
          className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all duration-200 cursor-pointer ${
            leftPanelTab === 'shapes'
              ? 'bg-slate-800 text-sky-300 shadow-sm border border-slate-700/50'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Shapes
        </button>
      </div>

      {/* Tab Content */}
      <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 space-y-5 custom-scrollbar">
        {leftPanelTab === 'shapes' && (
          <div className="space-y-4.5 animate-in fade-in duration-200">
            {/* Custom Shape Configurator */}
            <div className="p-3.5 rounded-2xl bg-slate-900/60 border border-slate-800/80 space-y-4 shadow-xl">
              <div>
                <h4 className="text-[10px] font-bold text-slate-300 uppercase tracking-widest mb-2 select-none">
                  Shape
                </h4>
                <div className="grid grid-cols-5 gap-1.5">
                  {[
                    { type: 'rectangle', short: 'Rect', label: 'Rectangle' },
                    { type: 'circle', short: 'Circle', label: 'Circle' },
                    { type: 'triangle', short: 'Tri', label: 'Triangle' },
                    { type: 'star', short: 'Star', label: 'Star' },
                    { type: 'hexagon', short: 'Hex', label: 'Hexagon' },
                  ].map((s) => (
                    <button
                      key={s.type}
                      type="button"
                      onClick={() => setSpawnShapeType(s.type)}
                      aria-label={s.label}
                      aria-pressed={spawnShapeType === s.type}
                      className={`py-2 rounded-xl text-center border transition flex flex-col items-center gap-1 active:scale-95 cursor-pointer ${
                        spawnShapeType === s.type
                          ? 'bg-sky-500/15 border-sky-500/50 text-sky-300'
                          : 'bg-slate-950/40 border-slate-800/60 text-slate-300 hover:bg-slate-900 hover:border-slate-700'
                      }`}
                      title={s.label}
                    >
                      <Icon name={`shape-${s.type}`} className="w-4 h-4" />
                      <span className="text-[10px] font-bold uppercase tracking-wider">{s.short}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Fill Section */}
              <div className="space-y-2 border-t border-slate-800/40 pt-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-[10px] font-bold text-slate-300 uppercase tracking-widest select-none">
                    Fill
                  </h4>
                  <span className="text-[10px] text-slate-300 font-bold">{formatPercent(spawnFillOpacity)}</span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {PRESET_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Select shape fill color ${c}`}
                      aria-pressed={spawnFillColor === c}
                      onClick={() => setSpawnFillColor(c)}
                      className={`w-6 h-6 rounded-full border transition-all duration-150 cursor-pointer hover:scale-110 active:scale-95 ${
                        spawnFillColor === c
                          ? 'ring-2 ring-sky-500 border-white scale-105'
                          : 'border-slate-700'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                  <div
                    className="relative w-6 h-6 rounded-full border border-slate-600 overflow-hidden cursor-pointer bg-slate-950 flex items-center justify-center focus-within:ring-2 focus-within:ring-sky-400 focus-within:ring-offset-1 focus-within:ring-offset-slate-950"
                    title="Custom fill color"
                  >
                    <input
                      type="color"
                      aria-label="Custom shape fill color"
                      value={spawnFillColor}
                      onChange={(e) => setSpawnFillColor(e.target.value)}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                    <Icon name="pipette" className="w-3 h-3 text-slate-300 pointer-events-none select-none" />
                  </div>
                </div>

                <input
                  type="range"
                  aria-label="Shape fill opacity"
                  min="0"
                  max="1"
                  step="0.05"
                  value={spawnFillOpacity}
                  onChange={(e) => setSpawnFillOpacity(parseFloat(e.target.value))}
                  className="w-full h-6 bg-transparent cursor-pointer accent-sky-500"
                />
              </div>

              {/* Outline Section */}
              <div className="space-y-2 border-t border-slate-800/40 pt-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-[10px] font-bold text-slate-300 uppercase tracking-widest select-none">
                    Outline
                  </h4>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={spawnStrokeEnabled}
                    aria-label="Toggle shape outline"
                    onClick={() => setSpawnStrokeEnabled(!spawnStrokeEnabled)}
                    className={`w-10 h-6 rounded-full p-0.5 border transition-colors duration-200 cursor-pointer flex items-center ${
                      spawnStrokeEnabled
                        ? 'bg-sky-500 border-sky-600 justify-end'
                        : 'bg-slate-950/80 border-slate-700 justify-start'
                    }`}
                  >
                    <span className="w-4 h-4 rounded-full bg-white shadow-sm" />
                  </button>
                </div>

                {spawnStrokeEnabled && (
                  <div className="space-y-2.5 animate-in fade-in duration-200 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {PRESET_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          aria-label={`Select shape outline color ${c}`}
                          aria-pressed={spawnStrokeColor === c}
                          onClick={() => setSpawnStrokeColor(c)}
                          className={`w-6 h-6 rounded-full border transition-all duration-150 cursor-pointer hover:scale-110 active:scale-95 ${
                            spawnStrokeColor === c
                              ? 'ring-2 ring-sky-500 border-white scale-105'
                              : 'border-slate-700'
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                      <div
                        className="relative w-6 h-6 rounded-full border border-slate-600 overflow-hidden cursor-pointer bg-slate-950 flex items-center justify-center focus-within:ring-2 focus-within:ring-sky-400 focus-within:ring-offset-1 focus-within:ring-offset-slate-950"
                        title="Custom outline color"
                      >
                        <input
                          type="color"
                          aria-label="Custom shape outline color"
                          value={spawnStrokeColor}
                          onChange={(e) => setSpawnStrokeColor(e.target.value)}
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        />
                        <Icon name="pipette" className="w-3 h-3 text-slate-300 pointer-events-none select-none" />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px] text-slate-300 font-bold uppercase tracking-wider">
                        <span>Width</span>
                        <span>{spawnStrokeWidth}px</span>
                      </div>
                      <input
                        type="range"
                        aria-label="Shape outline width"
                        min="1"
                        max="12"
                        step="1"
                        value={spawnStrokeWidth}
                        onChange={(e) => setSpawnStrokeWidth(parseInt(e.target.value, 10))}
                        className="w-full h-6 bg-transparent cursor-pointer accent-sky-500"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px] text-slate-300 font-bold uppercase tracking-wider">
                        <span>Opacity</span>
                        <span>{formatPercent(spawnStrokeOpacity)}</span>
                      </div>
                      <input
                        type="range"
                        aria-label="Shape outline opacity"
                        min="0"
                        max="1"
                        step="0.05"
                        value={spawnStrokeOpacity}
                        onChange={(e) => setSpawnStrokeOpacity(parseFloat(e.target.value))}
                        className="w-full h-6 bg-transparent cursor-pointer accent-sky-500"
                      />
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  handleSpawnShape(
                    spawnShapeType,
                    spawnFillColor,
                    spawnStrokeColor,
                    {
                      strokeWidth: spawnStrokeWidth,
                      fillOpacity: spawnFillOpacity,
                      strokeOpacity: spawnStrokeOpacity,
                      strokeEnabled: spawnStrokeEnabled,
                    }
                  );
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs transition active:scale-[0.98] shadow-lg shadow-sky-500/20 hover:shadow-sky-500/30 flex items-center justify-center gap-2 cursor-pointer mt-2"
              >
                <Icon name="plus" className="w-4 h-4" />
                <span>Add shape</span>
              </button>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-800/40">
              <h4 className="text-[10px] font-bold text-slate-300 uppercase tracking-widest select-none">
                Quick presets
              </h4>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleSpawnShape('rectangle', '#3b82f6', '#2563eb', { fillOpacity: 1, strokeOpacity: 1, strokeEnabled: true, strokeWidth: 2 })}
                  className="py-2 px-2.5 bg-slate-900/40 hover:bg-slate-900/70 border border-slate-800 rounded-xl text-slate-200 font-medium text-[11px] transition flex items-center gap-2 cursor-pointer active:scale-95"
                >
                  <div className="w-4 h-3 bg-blue-500 rounded border border-blue-600 shrink-0" />
                  <span>Blue rectangle</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSpawnShape('rectangle', '#ef4444', '#dc2626', { fillOpacity: 1, strokeOpacity: 1, strokeEnabled: true, strokeWidth: 2 })}
                  className="py-2 px-2.5 bg-slate-900/40 hover:bg-slate-900/70 border border-slate-800 rounded-xl text-slate-200 font-medium text-[11px] transition flex items-center gap-2 cursor-pointer active:scale-95"
                >
                  <div className="w-4 h-3 bg-rose-500 rounded border border-rose-600 shrink-0" />
                  <span>Red rectangle</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSpawnShape('circle', '#10b981', '#059669', { fillOpacity: 1, strokeOpacity: 1, strokeEnabled: true, strokeWidth: 2 })}
                  className="py-2 px-2.5 bg-slate-900/40 hover:bg-slate-900/70 border border-slate-800 rounded-xl text-slate-200 font-medium text-[11px] transition flex items-center gap-2 cursor-pointer active:scale-95"
                >
                  <div className="w-4 h-4 bg-emerald-500 rounded-full border border-emerald-600 shrink-0" />
                  <span>Green circle</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSpawnShape('circle', '#8b5cf6', '#7c3aed', { fillOpacity: 1, strokeOpacity: 1, strokeEnabled: true, strokeWidth: 2 })}
                  className="py-2 px-2.5 bg-slate-900/40 hover:bg-slate-900/70 border border-slate-800 rounded-xl text-slate-200 font-medium text-[11px] transition flex items-center gap-2 cursor-pointer active:scale-95"
                >
                  <div className="w-4 h-4 bg-purple-500 rounded-full border border-purple-600 shrink-0" />
                  <span>Purple circle</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {leftPanelTab === 'images' && (
          <div className="space-y-4 animate-in fade-in duration-200">
            {uploadError && (
              <div
                role="alert"
                className="flex items-start justify-between gap-2 p-2.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-[11px] text-rose-200 font-medium"
              >
                <div className="flex items-start gap-1.5 min-w-0">
                  <Icon name="alert-circle" className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                  <span className="break-words">{uploadError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setUploadError('')}
                  aria-label="Dismiss error"
                  className="w-6 h-6 flex items-center justify-center rounded text-rose-300 hover:text-white hover:bg-rose-500/20 shrink-0 cursor-pointer"
                >
                  <Icon name="x" className="w-3 h-3" />
                </button>
              </div>
            )}

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-300 uppercase tracking-widest">
                  Images
                </h3>
                {visibleAssets.length > 0 && (
                  <span className="text-[10px] bg-slate-800 text-slate-200 font-bold px-2 py-0.5 rounded-full">
                    {visibleAssets.length}
                  </span>
                )}
              </div>

              <p className="text-xs text-slate-400 leading-relaxed">
                {showHiddenMode
                  ? 'Click the eye icon to restore an image.'
                  : 'Click an image or drag it onto the board.'}
              </p>

              <div className="space-y-2">
                <div className="relative">
                  <Icon name="search" className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2 pointer-events-none" />
                  <input
                    type="text"
                    aria-label="Search images"
                    placeholder="Search images…"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-8 pr-7 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs font-medium text-slate-100 placeholder-slate-400 focus-visible:ring-2 focus-visible:ring-sky-400 focus:border-sky-500 transition"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear image search"
                      className="absolute right-1.5 top-1 w-6 h-6 flex items-center justify-center rounded text-slate-300 hover:text-white cursor-pointer"
                    >
                      <Icon name="x" className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <div className="flex gap-1.5 select-none">
                  {[
                    { id: 'all', label: 'All' },
                    { id: 'presets', label: 'Presets' },
                    { id: 'uploads', label: 'Uploads' },
                  ].map((filter) => (
                    <button
                      key={filter.id}
                      type="button"
                      aria-pressed={activeFilter === filter.id}
                      onClick={() => setActiveFilter(filter.id)}
                      className={`min-h-[26px] px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider border transition cursor-pointer ${
                        activeFilter === filter.id
                          ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                          : 'bg-slate-950/40 border-slate-800 text-slate-300 hover:bg-slate-900 hover:text-white'
                      }`}
                    >
                      {filter.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Create Folder Section */}
              {!showHiddenMode && activeFilter !== 'presets' && (
                <div className="space-y-2 border-t border-slate-900 pt-2 pb-1">
                  {showNewFolderForm ? (
                    <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-2.5 flex flex-col gap-2">
                      <input
                        type="text"
                        aria-label="New folder name"
                        maxLength={40}
                        placeholder="Folder name"
                        value={newFolderName}
                        onChange={(e) => {
                          setNewFolderName(e.target.value);
                          if (rootFolderError) setRootFolderError('');
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            submitRootFolder();
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            setShowNewFolderForm(false);
                            setNewFolderName('');
                            setRootFolderError('');
                            restoreNewFolderFocus();
                          }
                        }}
                        className="w-full text-xs bg-slate-900 border border-slate-800 text-slate-100 placeholder-slate-400 px-2 py-1 rounded-lg focus-visible:ring-2 focus-visible:ring-sky-400 focus:border-sky-500"
                        autoFocus
                      />
                      {rootFolderError && (
                        <p className="text-[10px] text-rose-400" role="alert">{rootFolderError}</p>
                      )}
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setShowNewFolderForm(false);
                            setNewFolderName('');
                            setRootFolderError('');
                            restoreNewFolderFocus();
                          }}
                          className="min-h-[26px] px-2 py-1 text-[10px] font-bold text-slate-300 hover:text-white transition cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={submitRootFolder}
                          className="min-h-[26px] px-2.5 py-1 text-[10px] font-bold bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-500/30 rounded-lg transition cursor-pointer"
                        >
                          Create
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex justify-between items-center">
                      <button
                        ref={newFolderButtonRef}
                        type="button"
                        onClick={() => {
                          setRootFolderError('');
                          setShowNewFolderForm(true);
                        }}
                        className="text-[11px] font-bold text-sky-400 hover:text-sky-300 transition cursor-pointer flex items-center gap-1 select-none min-h-[26px] px-1.5 py-1 rounded"
                      >
                        <Icon name="folder-plus" className="w-3.5 h-3.5" />
                        <span>New folder</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="pr-1 space-y-3">
                {!showHiddenMode && activeFilter !== 'presets' && folderTreeNodes.map((rootNode) => renderFolderNode(rootNode))}

                {!showHiddenMode && activeFilter !== 'presets' && folders.length > 0 && (
                  <div
                    onDragOver={handleDragOverRoot}
                    onDragLeave={handleDragLeaveRoot}
                    onDrop={handleDropOnRoot}
                    className={`border border-dashed p-2.5 rounded-xl text-center select-none text-[10px] font-bold uppercase tracking-wider transition duration-150 ${
                      isOverRootDropzone
                        ? 'bg-sky-500/10 border-sky-500/50 text-sky-300'
                        : 'border-slate-800 text-slate-400 bg-slate-950/20 hover:border-slate-700'
                    }`}
                  >
                    <span className="flex items-center justify-center gap-1.5">
                      <Icon name="folder-up" className="w-3.5 h-3.5" />
                      Drop here to move out of folders
                    </span>
                  </div>
                )}

                {showHiddenMode ? (
                  hiddenAssets.length === 0 ? (
                    (searchQuery.trim() || activeFilter !== 'all') ? (
                      <div className="text-xs text-slate-300 text-center py-5 px-3 bg-slate-950/20 border border-dashed border-slate-800 rounded-xl space-y-2">
                        <p>No matching hidden images.</p>
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setActiveFilter('all');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-[11px] font-semibold cursor-pointer transition"
                        >
                          Clear filters
                        </button>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 text-center py-4 italic">No hidden images.</p>
                    )
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5">
                      {hiddenAssets.map((img) => (
                        <div
                          key={img.id}
                          className="group relative h-24 rounded-xl overflow-hidden border border-rose-950 bg-rose-950/20"
                        >
                          <img
                            src={getFullUrl(img.url)}
                            alt={img.name}
                            className="w-full h-full object-cover opacity-30 grayscale pointer-events-none"
                          />
                          {editingAssetId === img.id ? (
                            <div className="absolute inset-x-0 bottom-0 bg-slate-950/95 p-1 z-20 flex gap-1 pointer-events-auto">
                              <input
                                type="text"
                                aria-label="Image name"
                                maxLength={40}
                                value={editingAssetName}
                                onChange={(e) => setEditingAssetName(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    saveAssetRename(img.id, true);
                                  } else if (e.key === 'Escape') {
                                    e.preventDefault();
                                    isSubmittingAssetRef.current = true;
                                    setEditingAssetId(null);
                                    setEditingAssetName('');
                                    setTimeout(() => {
                                      isSubmittingAssetRef.current = false;
                                      restoreAssetFocus(img.id);
                                    }, 0);
                                  }
                                }}
                                onBlur={() => saveAssetRename(img.id, false)}
                                autoFocus
                                className="w-full text-[10px] bg-slate-900 border border-slate-750 text-slate-100 px-1 py-0.5 rounded focus-visible:ring-2 focus-visible:ring-sky-400 focus:border-sky-500"
                                onClick={(e) => e.stopPropagation()}
                              />
                            </div>
                          ) : (
                            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950 via-slate-950/50 to-transparent flex items-end justify-between p-1.5 pointer-events-none">
                              <span className="text-[10px] font-bold text-rose-200 truncate max-w-[75%]" title={img.name}>
                                {img.name}
                              </span>
                              {!img.isPreset && (
                                <button
                                  type="button"
                                  onClick={(e) => startEditingAsset(e, img)}
                                  aria-label={`Rename ${img.name}`}
                                  className="pointer-events-auto opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 touch-visible w-6 h-6 rounded flex items-center justify-center text-slate-300 hover:text-white transition cursor-pointer ml-1 z-20"
                                  title="Rename image"
                                >
                                  <Icon name="pencil" className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          )}

                          <button
                            ref={(node) => {
                              if (node) assetButtonRefs.current.set(img.id, node);
                              else assetButtonRefs.current.delete(img.id);
                            }}
                            type="button"
                            onClick={() => toggleHideAsset(img.url)}
                            aria-label={`Restore ${img.name}`}
                            className="absolute top-1.5 right-1.5 w-7 h-7 sm:w-6 sm:h-6 rounded-lg bg-emerald-400 text-slate-950 flex items-center justify-center shadow-lg hover:bg-emerald-300 hover:scale-105 active:scale-95 transition cursor-pointer z-10"
                            title="Restore image"
                          >
                            <Icon name="eye" className="w-3.5 h-3.5" />
                          </button>

                          {!img.isPreset && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                e.preventDefault();
                                confirmPermanentAssetDelete(img);
                              }}
                              aria-label={`Delete ${img.name} permanently`}
                              className="absolute top-1.5 left-1.5 w-7 h-7 sm:w-6 sm:h-6 rounded-lg bg-slate-900/90 border border-slate-700 text-slate-300 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto touch-visible flex items-center justify-center hover:bg-slate-800 hover:text-rose-400 active:scale-95 transition cursor-pointer z-10"
                              title="Delete permanently"
                            >
                              <Icon name="trash" className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )
                ) : (() => {
                    const existingFolderIds = new Set(folders.map((f) => f.id));
                    const rootAssets = folders.length > 0
                      ? visibleAssets.filter((a) => !a.folderId || !existingFolderIds.has(a.folderId))
                      : visibleAssets;
                    const normalizedSearch = searchQuery.trim().toLowerCase();
                    const hasMatchingFolders = activeFilter !== 'presets' && normalizedSearch
                      ? folders.some((f) => f.name.toLowerCase().includes(normalizedSearch))
                      : false;
                    const showFilteredEmpty =
                      (normalizedSearch || activeFilter !== 'all') &&
                      visibleAssets.length === 0 &&
                      !hasMatchingFolders;

                    return (
                      <div
                        onDragOver={handleDragOverRoot}
                        onDragLeave={handleDragLeaveRoot}
                        onDrop={handleDropOnRoot}
                        className={`rounded-xl transition duration-150 ${
                          isOverRootDropzone ? 'ring-1 ring-sky-500/40 bg-sky-500/5 p-1' : ''
                        }`}
                      >
                        {rootAssets.length === 0 ? (
                          showFilteredEmpty ? (
                            <div className="text-xs text-slate-300 text-center py-5 px-3 bg-slate-950/20 border border-dashed border-slate-800 rounded-xl space-y-2">
                              <p>No matching images.</p>
                              <button
                                type="button"
                                onClick={() => {
                                  setSearchQuery('');
                                  setActiveFilter('all');
                                }}
                                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-[11px] font-semibold cursor-pointer transition"
                              >
                                Clear filters
                              </button>
                            </div>
                          ) : folders.length > 0 ? (
                            !normalizedSearch && activeFilter === 'all' ? (
                              <p className="text-[11px] text-slate-400 text-center py-2.5 italic">
                                No images outside folders
                              </p>
                            ) : null
                          ) : (
                            <p className="text-xs text-slate-300 text-center py-5 px-3 bg-slate-950/20 border border-dashed border-slate-800 rounded-xl animate-in zoom-in-95 duration-200">
                              No visible images. Upload images below or restore hidden ones.
                            </p>
                          )
                        ) : (
                          <div className="grid grid-cols-2 gap-2.5">
                            {rootAssets.map((img) => renderAssetCard(img))}
                          </div>
                        )}
                      </div>
                    );
                  })()}
              </div>

              {(hiddenAssets.length > 0 || showHiddenMode) && (
                <div className="flex items-center justify-between pt-2.5 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => setShowHiddenMode(!showHiddenMode)}
                    className={`text-xs font-bold px-3 py-1.5 rounded-xl transition border cursor-pointer ${
                      showHiddenMode
                        ? 'bg-rose-500/15 border-rose-500/40 text-rose-300 hover:bg-rose-500/25'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    {showHiddenMode ? '← Back to images' : `Hidden (${hiddenAssets.length})`}
                  </button>
                  {showHiddenMode && (
                    <button
                      type="button"
                      onClick={() => {
                        if (typeof restoreAllHiddenAssets === 'function') {
                          restoreAllHiddenAssets();
                        } else {
                          setHiddenAssetUrls([]);
                          setShowHiddenMode(false);
                        }
                      }}
                      className="text-xs font-bold text-slate-300 hover:text-white transition cursor-pointer min-h-[26px] px-2 py-1 rounded"
                    >
                      Restore all
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Upload Form */}
            <div className="border-t border-slate-800/80 pt-4 space-y-2.5">
              <h3 className="text-xs font-bold text-slate-300 uppercase tracking-widest">
                Upload images
              </h3>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!isOverUploadDropzone) setIsOverUploadDropzone(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  if (!e.currentTarget.contains(e.relatedTarget)) {
                    setIsOverUploadDropzone(false);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsOverUploadDropzone(false);
                  if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                    handleImageUpload(e.dataTransfer.files);
                  }
                }}
                className={`group relative border border-dashed rounded-xl p-4.5 text-center transition cursor-pointer flex flex-col items-center justify-center min-h-[100px] focus-within:ring-2 focus-within:ring-sky-400 focus-within:ring-offset-1 focus-within:ring-offset-slate-950 ${
                  isOverUploadDropzone
                    ? 'border-blue-500/80 bg-blue-500/10'
                    : 'border-slate-800 bg-slate-950/40 hover:border-slate-700'
                }`}
              >
                <input
                  type="file"
                  aria-label="Upload images"
                  multiple
                  accept="image/*"
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      handleImageUpload(e.target.files);
                      e.target.value = '';
                    }
                  }}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  disabled={isUploading}
                />
                {isUploading ? (
                  <div className="flex flex-col items-center gap-2">
                    <div className="w-6 h-6 border-2 border-sky-500 border-t-transparent rounded-full animate-spin" />
                    <span className="text-xs font-bold text-sky-300">Uploading images…</span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-1.5">
                    <Icon name="upload" className="w-7 h-7 text-slate-400 group-hover:text-slate-200 transition" />
                    <span className="text-xs font-bold text-slate-300 group-hover:text-white transition">
                      Drop images here or browse
                    </span>
                    <span className="text-[10px] text-slate-400 max-w-[200px] leading-tight">
                      PNG, JPG, GIF, or WebP up to 20 MB
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {leftPanelTab === 'canvas' && (
          <div className="space-y-5 animate-in fade-in duration-200">
            <h3 className="text-xs font-bold text-slate-300 uppercase tracking-widest">
              Board settings
            </h3>

            {/* Background Image Toggle */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-200">Background image</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={!!roomSettings.showBackground}
                  aria-label="Toggle background image"
                  onClick={() => handleUpdateRoomSettings({ showBackground: !roomSettings.showBackground })}
                  className={`w-10 h-6 rounded-full p-0.5 transition-colors duration-200 cursor-pointer ${
                    roomSettings.showBackground ? 'bg-sky-500' : 'bg-slate-800'
                  }`}
                  title="Toggle background image"
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white shadow-md transform transition-transform duration-200 ${
                      roomSettings.showBackground ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {roomSettings.showBackground && (
                <div className="space-y-4 animate-in fade-in duration-200">
                  {/* Active Background Status */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-300 font-bold uppercase tracking-wider">Active background</span>
                      {roomSettings.backgroundImageUrl && (
                        <button
                          type="button"
                          onClick={() => handleUpdateRoomSettings({ backgroundImageUrl: null })}
                          className="text-xs font-bold text-rose-400 hover:text-rose-300 transition cursor-pointer min-h-[26px] px-2 py-1 rounded"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    {roomSettings.backgroundImageUrl ? (
                      <div className="relative rounded-xl overflow-hidden border border-slate-800 bg-slate-950/60 p-2.5 flex items-center gap-3">
                        <div className="w-14 h-10 rounded bg-slate-900 overflow-hidden border border-slate-800 shrink-0">
                          <img
                            src={getFullUrl(roomSettings.backgroundImageUrl)}
                            alt="Active background"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-bold text-slate-100 truncate">
                            {(() => {
                              const found = allImageAssets.find((img) => img.url === roomSettings.backgroundImageUrl);
                              return found ? found.name : 'Custom background';
                            })()}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 italic py-2">
                        No background set. Choose a preset below or pick one from Images.
                      </p>
                    )}
                  </div>

                  {/* Preset Backgrounds Grid */}
                  <div className="space-y-2 pt-1">
                    <span className="text-xs text-slate-300 font-bold uppercase tracking-wider block">Preset backgrounds</span>
                    <div className="grid grid-cols-2 gap-2 pr-0.5">
                      {SAMPLE_IMAGES.map((img, index) => {
                        const isActive = roomSettings.backgroundImageUrl === img.url;
                        return (
                          <button
                            key={`preset_${index}`}
                            type="button"
                            onClick={() => handleUpdateRoomSettings({ backgroundImageUrl: img.url, showBackground: true })}
                            aria-pressed={isActive}
                            className={`group text-left rounded-lg overflow-hidden bg-slate-950/20 border transition duration-200 cursor-pointer flex flex-col ${
                              isActive
                                ? 'border-sky-500 ring-1 ring-sky-500/30'
                                : 'border-slate-800/80 hover:border-slate-700/80'
                            }`}
                          >
                            <div className="h-12 w-full bg-slate-950 relative overflow-hidden flex items-center justify-center border-b border-slate-900">
                              <img
                                src={getFullUrl(img.url)}
                                alt={img.name}
                                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                              />
                            </div>
                            <div className="p-1.5 flex-1 flex flex-col justify-center min-w-0">
                              <div className="text-[10px] font-bold text-slate-300 group-hover:text-white truncate">{img.name}</div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Board Size */}
              <div className="space-y-2 pt-2 border-t border-slate-800/40">
                <span className="text-xs text-slate-300 font-bold uppercase tracking-wider block">Board size</span>
                <div className="flex gap-2">
                  <div className="flex-1 space-y-1">
                    <label htmlFor="board-width-input" className="text-[10px] text-slate-300 font-bold block">Width (px)</label>
                    <input
                      id="board-width-input"
                      type="number"
                      min="100"
                      max="10000"
                      placeholder={activeVirtualDimensions.width}
                      value={boardWidthDraft}
                      onFocus={() => {
                        boardDimensionEscapeRef.current = false;
                      }}
                      onChange={(e) => setBoardWidthDraft(e.target.value)}
                      onBlur={() => {
                        if (boardDimensionEscapeRef.current) {
                          boardDimensionEscapeRef.current = false;
                          setBoardWidthDraft(roomSettings?.customBackgroundWidth ? String(roomSettings.customBackgroundWidth) : '');
                        } else {
                          commitBoardDimension('customBackgroundWidth', boardWidthDraft);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.currentTarget.blur();
                        } else if (e.key === 'Escape') {
                          boardDimensionEscapeRef.current = true;
                          setBoardWidthDraft(roomSettings?.customBackgroundWidth ? String(roomSettings.customBackgroundWidth) : '');
                          e.currentTarget.blur();
                        }
                      }}
                      className="w-full bg-slate-950/60 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-400 font-mono focus-visible:ring-2 focus-visible:ring-sky-400 focus:border-sky-500"
                    />
                  </div>
                  <div className="flex-1 space-y-1">
                    <label htmlFor="board-height-input" className="text-[10px] text-slate-300 font-bold block">Height (px)</label>
                    <input
                      id="board-height-input"
                      type="number"
                      min="100"
                      max="10000"
                      placeholder={activeVirtualDimensions.height}
                      value={boardHeightDraft}
                      onFocus={() => {
                        boardDimensionEscapeRef.current = false;
                      }}
                      onChange={(e) => setBoardHeightDraft(e.target.value)}
                      onBlur={() => {
                        if (boardDimensionEscapeRef.current) {
                          boardDimensionEscapeRef.current = false;
                          setBoardHeightDraft(roomSettings?.customBackgroundHeight ? String(roomSettings.customBackgroundHeight) : '');
                        } else {
                          commitBoardDimension('customBackgroundHeight', boardHeightDraft);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.currentTarget.blur();
                        } else if (e.key === 'Escape') {
                          boardDimensionEscapeRef.current = true;
                          setBoardHeightDraft(roomSettings?.customBackgroundHeight ? String(roomSettings.customBackgroundHeight) : '');
                          e.currentTarget.blur();
                        }
                      }}
                      className="w-full bg-slate-950/60 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-400 font-mono focus-visible:ring-2 focus-visible:ring-sky-400 focus:border-sky-500"
                    />
                  </div>
                </div>
                {(roomSettings.customBackgroundWidth || roomSettings.customBackgroundHeight) && (
                  <button
                    type="button"
                    onClick={() => handleUpdateRoomSettings({
                      customBackgroundWidth: null,
                      customBackgroundHeight: null
                    })}
                    className="text-xs font-bold text-sky-400 hover:text-sky-300 transition cursor-pointer min-h-[26px] px-2 py-1 rounded"
                  >
                    Reset to auto-fit
                  </button>
                )}
              </div>
            </div>

            <hr className="border-slate-800/40" />

            {/* Grid Settings */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-200">Grid overlay</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={!!roomSettings.showGrid}
                  aria-label="Toggle grid overlay"
                  onClick={() => handleUpdateRoomSettings({ showGrid: !roomSettings.showGrid })}
                  className={`w-10 h-6 rounded-full p-0.5 transition-colors duration-200 cursor-pointer ${
                    roomSettings.showGrid ? 'bg-sky-500' : 'bg-slate-800'
                  }`}
                  title="Toggle grid overlay"
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white shadow-md transform transition-transform duration-200 ${
                      roomSettings.showGrid ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {roomSettings.showGrid && (
                <div className="space-y-3 animate-in fade-in duration-200">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-300 font-bold uppercase tracking-wider block">Grid snapping</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={!!roomSettings.gridSnapping}
                      aria-label="Toggle grid snapping"
                      onClick={() => handleUpdateRoomSettings({ gridSnapping: !roomSettings.gridSnapping })}
                      className={`w-10 h-6 rounded-full p-0.5 transition-colors duration-200 cursor-pointer ${
                        roomSettings.gridSnapping ? 'bg-sky-500' : 'bg-slate-800'
                      }`}
                      title="Toggle grid snapping"
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white shadow-md transform transition-transform duration-200 ${
                          roomSettings.gridSnapping ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-xs text-slate-300 font-bold uppercase tracking-wider block">Grid style</span>
                    <div className="flex rounded-xl bg-slate-950/60 p-1 border border-slate-800/80">
                      {['square', 'hexagon'].map((type) => (
                        <button
                          key={type}
                          type="button"
                          aria-pressed={roomSettings.gridType === type}
                          onClick={() => handleUpdateRoomSettings({ gridType: type })}
                          className={`flex-1 py-1.5 text-xs font-bold rounded-lg capitalize transition cursor-pointer ${
                            roomSettings.gridType === type
                              ? 'bg-slate-800 text-sky-300 shadow-sm border border-slate-700/50'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {type}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-bold uppercase tracking-wider text-slate-300">
                      <span>Grid spacing</span>
                      <span className="font-mono text-slate-100">{gridSizeDraft}px</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Grid spacing"
                      min="15"
                      max="150"
                      value={gridSizeDraft}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        setGridSizeDraft(val);
                        emitThrottledSetting({ gridSize: val });
                      }}
                      onMouseUp={() => commitSliderSetting({ gridSize: gridSizeDraft })}
                      onTouchEnd={() => commitSliderSetting({ gridSize: gridSizeDraft })}
                      className="w-full h-6 bg-transparent cursor-pointer accent-sky-500"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-bold uppercase tracking-wider text-slate-300">
                      <span>Line weight</span>
                      <span className="font-mono text-slate-100">{gridLineWidthDraft}px</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Grid line weight"
                      min="1"
                      max="10"
                      step="1"
                      value={gridLineWidthDraft}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        setGridLineWidthDraft(val);
                        emitThrottledSetting({ gridLineWidth: val });
                      }}
                      onMouseUp={() => commitSliderSetting({ gridLineWidth: gridLineWidthDraft })}
                      onTouchEnd={() => commitSliderSetting({ gridLineWidth: gridLineWidthDraft })}
                      className="w-full h-6 bg-transparent cursor-pointer accent-sky-500"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-300 font-bold uppercase tracking-wider">Line color</span>
                      {roomSettings.gridColor && (
                        <button
                          type="button"
                          onClick={() => handleUpdateRoomSettings({ gridColor: null })}
                          className="text-[10px] text-sky-400 hover:text-sky-300 font-bold transition cursor-pointer min-h-[26px] px-2 py-1 rounded"
                        >
                          Reset to default
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {PRESET_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          aria-label={`Select grid line color ${c}`}
                          aria-pressed={roomSettings.gridColor === c}
                          onClick={() => handleUpdateRoomSettings({ gridColor: c })}
                          className={`w-6 h-6 rounded-full border transition-all duration-150 cursor-pointer hover:scale-110 active:scale-95 ${
                            roomSettings.gridColor === c
                              ? 'ring-2 ring-sky-500 border-white scale-105'
                              : 'border-slate-700'
                          }`}
                          style={{ backgroundColor: c }}
                          title={c}
                        />
                      ))}
                      <div
                        className="relative w-6 h-6 rounded-full border border-slate-600 overflow-hidden cursor-pointer bg-slate-950 flex items-center justify-center hover:scale-110 active:scale-95 focus-within:ring-2 focus-within:ring-sky-400 focus-within:ring-offset-1 focus-within:ring-offset-slate-950 transition-all"
                        title="Custom color"
                      >
                        <input
                          type="color"
                          aria-label="Custom grid line color"
                          value={roomSettings.gridColor || '#475569'}
                          onChange={(e) => handleUpdateRoomSettings({ gridColor: e.target.value })}
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        />
                        <Icon name="pipette" className="w-3 h-3 text-slate-300 pointer-events-none select-none" />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5 border-t border-slate-800/40 pt-3">
                    <span className="text-xs text-slate-300 font-bold uppercase tracking-wider block">Measurement scale</span>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 flex items-center gap-1.5 rounded-xl bg-slate-950/60 px-3 py-2 border border-slate-800/80 focus-within:border-sky-500">
                        <span className="text-slate-300 text-xs select-none">{gridCellLabel}</span>
                        <input
                          type="text"
                          aria-label="Distance per grid cell"
                          value={scaleNumberDraft}
                          onFocus={() => {
                            scaleNumberEscapeRef.current = false;
                          }}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === '' || /^\d*\.?\d*$/.test(val)) {
                              setScaleNumberDraft(val);
                            }
                          }}
                          onBlur={() => {
                            const fallbackNum = roomSettings?.gridScaleNumber !== undefined ? roomSettings.gridScaleNumber : 5;
                            if (scaleNumberEscapeRef.current) {
                              scaleNumberEscapeRef.current = false;
                              setScaleNumberDraft(String(fallbackNum));
                              return;
                            }
                            const parsed = parseFloat(scaleNumberDraft);
                            const nextNum = Number.isFinite(parsed) && parsed > 0 ? parsed : 5;
                            if (nextNum !== fallbackNum) {
                              const ok = handleUpdateRoomSettings({ gridScaleNumber: nextNum });
                              if (ok === false) {
                                setScaleNumberDraft(String(fallbackNum));
                                return;
                              }
                            }
                            setScaleNumberDraft(String(nextNum));
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.currentTarget.blur();
                            } else if (e.key === 'Escape') {
                              const fallbackNum = roomSettings?.gridScaleNumber !== undefined ? roomSettings.gridScaleNumber : 5;
                              scaleNumberEscapeRef.current = true;
                              setScaleNumberDraft(String(fallbackNum));
                              e.currentTarget.blur();
                            }
                          }}
                          className="w-12 bg-transparent text-white text-xs font-medium focus:outline-none focus-visible:ring-1 focus-visible:ring-sky-400 rounded px-0.5"
                          placeholder="5"
                        />
                      </div>
                      <div className="w-20 rounded-xl bg-slate-950/60 px-3 py-2 border border-slate-800/80 focus-within:border-sky-500">
                        <input
                          type="text"
                          aria-label="Distance unit"
                          value={scaleUnitDraft}
                          onFocus={() => {
                            scaleUnitEscapeRef.current = false;
                          }}
                          onChange={(e) => setScaleUnitDraft(e.target.value)}
                          onBlur={() => {
                            if (scaleUnitEscapeRef.current) {
                              scaleUnitEscapeRef.current = false;
                              setScaleUnitDraft(roomSettings?.gridScaleUnit ?? 'ft');
                              return;
                            }
                            const nextUnit = scaleUnitDraft.trim() || 'ft';
                            if (nextUnit !== roomSettings?.gridScaleUnit) {
                              const ok = handleUpdateRoomSettings({ gridScaleUnit: nextUnit });
                              if (ok === false) {
                                setScaleUnitDraft(roomSettings?.gridScaleUnit ?? 'ft');
                                return;
                              }
                            }
                            setScaleUnitDraft(nextUnit);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.currentTarget.blur();
                            } else if (e.key === 'Escape') {
                              scaleUnitEscapeRef.current = true;
                              setScaleUnitDraft(roomSettings?.gridScaleUnit ?? 'ft');
                              e.currentTarget.blur();
                            }
                          }}
                          className="w-full bg-transparent text-white text-xs font-medium focus:outline-none focus-visible:ring-1 focus-visible:ring-sky-400 rounded px-0.5"
                          placeholder="ft"
                          maxLength={10}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <hr className="border-slate-800/40" />

            {/* Show Cursor Names toggle */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-200">Show cursor names</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={!!showCursorNames}
                  aria-label="Toggle cursor names"
                  onClick={() => setShowCursorNames(!showCursorNames)}
                  className={`w-10 h-6 rounded-full p-0.5 transition-colors duration-200 cursor-pointer ${
                    showCursorNames ? 'bg-sky-500' : 'bg-slate-800'
                  }`}
                  title="Toggle cursor names"
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white shadow-md transform transition-transform duration-200 ${
                      showCursorNames ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            <hr className="border-slate-800/40" />

            <ActiveUsersWidget
              users={users}
              currentUser={currentUser}
              tabs={tabs}
              handleRecolorUser={handleRecolorUser}
              isCollapsedDisabled={false}
              maxHeightClass=""
            />
          </div>
        )}
      </div>
      </div>
    </aside>
  );
}
