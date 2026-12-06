import { EVENTS } from '../../../shared/protocol.js';
import { createContext, useContext, useState, useCallback, useMemo, useRef, createElement } from 'react';
import { SOCKET_URL, getSocket } from '../lib/socket.js';
import { newAssetId, newFolderId } from '../lib/ids.js';
import { SAMPLE_IMAGES } from '../constants.js';
import {
  MAX_FOLDER_DEPTH,
  getFolderDepth,
  canMoveFolder,
  resolveUniqueSiblingName,
  getAncestorFolderIds
} from '../lib/folderTree.js';
import { useNotificationStore } from './notificationStore.js';

const UploadContext = createContext(null);
const UPLOAD_REQUEST_TIMEOUT_MS = 10000;

/**
 * Emit an upload library socket mutation with disconnect and timeout recovery
 * so optimistic updates always settle cleanly.
 */
function emitUploadRequest(socket, eventName, payload, onResult, timeoutMs = UPLOAD_REQUEST_TIMEOUT_MS) {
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
  if (typeof socket.once === 'function') {
    socket.once(EVENTS.DISCONNECT, onDisconnect);
  } else {
    socket.on?.(EVENTS.DISCONNECT, onDisconnect);
  }
  socket.emit(eventName, payload, (res) => finish(res || { success: false }));
}

/**
 * Upload State Store Provider.
 * Manages images/assets list, hidden/visible filters, and upload states.
 */
export function UploadProvider({ children }) {
  const { notify } = useNotificationStore();
  const [assets, setAssets] = useState([]);
  const [hiddenAssetUrls, setHiddenAssetUrls] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('canvas_hidden_assets') || '[]');
    } catch {
      return [];
    }
  });
  const [showHiddenMode, setShowHiddenMode] = useState(false);
  const [draggedElementId, setDraggedElementId] = useState(null);
  const [dragOverElementId, setDragOverElementId] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('all'); // 'all' | 'presets' | 'uploads'
  const [folders, setFolders] = useState([]);
  const [currentRoomId, setCurrentRoomId] = useState('canvas-default');
  const uploadSessionRef = useRef(0);
  const activeUploadControllersRef = useRef(new Set());

  const clearUploadState = useCallback(() => {
    uploadSessionRef.current += 1;
    activeUploadControllersRef.current.forEach((controller) => {
      try {
        controller.abort();
      } catch {
        // Ignore abort errors
      }
    });
    activeUploadControllersRef.current.clear();
    setIsUploading(false);
    setAssets([]);
    setFolders([]);
    setSearchQuery('');
    setUploadError('');
    setShowHiddenMode(false);
    setDraggedElementId(null);
    setDragOverElementId(null);
  }, []);

  const toggleHideAsset = useCallback((url) => {
    const next = hiddenAssetUrls.includes(url)
      ? hiddenAssetUrls.filter((u) => u !== url)
      : [...hiddenAssetUrls, url];
    setHiddenAssetUrls(next);
    try {
      localStorage.setItem('canvas_hidden_assets', JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
    if (next.length === 0) {
      setShowHiddenMode(false);
    }
  }, [hiddenAssetUrls]);

  const restoreAllHiddenAssets = useCallback(() => {
    setHiddenAssetUrls([]);
    setShowHiddenMode(false);
    try {
      localStorage.setItem('canvas_hidden_assets', '[]');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleImageUpload = useCallback(async (files, targetRoomId, targetFolderId = null) => {
    if (!files || files.length === 0) return;

    const initialSocket = getSocket();
    if (!initialSocket || !initialSocket.connected) {
      const msg = 'Offline — reconnect before uploading images.';
      setUploadError(msg);
      notify({ type: 'warning', message: msg });
      return;
    }

    const filesArray = Array.from(files);
    const filesToUpload = filesArray.slice(0, 50);

    const invalidFiles = filesToUpload.filter(
      (file) => !file.type.startsWith('image/') || file.size > 20 * 1024 * 1024
    );
    const validFiles = filesToUpload.filter(
      (file) => file.type.startsWith('image/') && file.size <= 20 * 1024 * 1024
    );

    if (validFiles.length === 0) {
      if (invalidFiles.length > 0) {
        const msg = 'Please select image files (PNG, JPG, GIF, or WebP) under 20 MB.';
        setUploadError(msg);
        notify({ type: 'warning', message: msg });
      }
      return;
    }

    let warningText = '';
    if (filesArray.length > 50) {
      warningText = 'You can upload up to 50 images at a time. Only the first 50 files were selected. ';
    }
    if (invalidFiles.length > 0) {
      warningText += invalidFiles.length === 1
        ? '1 file was skipped (must be an image under 20 MB).'
        : `${invalidFiles.length} files were skipped (must be images under 20 MB).`;
    }
    if (warningText) {
      const trimmedWarn = warningText.trim();
      setUploadError(trimmedWarn);
      notify({ type: 'warning', message: trimmedWarn });
    } else {
      setUploadError('');
    }

    setIsUploading(true);

    const formData = new FormData();
    validFiles.forEach((file) => {
      formData.append('image', file);
    });

    const room = (targetRoomId || currentRoomId || 'canvas-default').trim();
    const sessionId = uploadSessionRef.current;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    if (controller) {
      activeUploadControllersRef.current.add(controller);
    }

    try {
      const response = await fetch(`${SOCKET_URL}/api/upload?roomId=${encodeURIComponent(room)}`, {
        method: 'POST',
        body: formData,
        ...(controller ? { signal: controller.signal } : {}),
      });
      if (uploadSessionRef.current !== sessionId) return;

      const data = await response.json();
      if (uploadSessionRef.current !== sessionId) return;
      if (data.success && data.files) {
        const socket = getSocket();
        if (!socket || !socket.connected) {
          const msg = data.files.length === 1
            ? 'Offline — image uploaded, but connection was lost before adding to library.'
            : 'Offline — images uploaded, but connection was lost before adding to library.';
          setUploadError(msg);
          notify({ type: 'warning', message: msg });
          return;
        }

        let addedCount = 0;
        let disconnectedCount = 0;
        const failedNames = [];

        const createPromises = data.files.map((uploadedFile) => {
          const assetId = newAssetId();
          const originalName = uploadedFile.originalname || uploadedFile.filename;
          const assetName = originalName.substring(0, originalName.lastIndexOf('.')) || originalName;
          const newAsset = {
            id: assetId,
            name: assetName,
            url: uploadedFile.url,
            folderId: targetFolderId || null,
          };

          return new Promise((resolve) => {
            emitUploadRequest(socket, EVENTS.ASSET_CREATE, { asset: newAsset }, (res) => {
              if (uploadSessionRef.current !== sessionId) {
                resolve();
                return;
              }
              if (res && res.success && res.asset) {
                addedCount += 1;
                setAssets((prev) => [...prev.filter((a) => a.id !== res.asset.id), res.asset]);
              } else if (res?.disconnected) {
                disconnectedCount += 1;
              } else {
                failedNames.push(assetName);
              }
              resolve();
            });
          });
        });

        await Promise.all(createPromises);
        if (uploadSessionRef.current !== sessionId) return;

        if (disconnectedCount > 0) {
          const msg = addedCount > 0
            ? `Uploaded ${addedCount} of ${data.files.length} images before connection was lost.`
            : 'Connection lost before images could be added to the library.';
          setUploadError(msg);
          notify({ type: 'warning', message: msg });
        } else {
          failedNames.forEach((assetName) => {
            notify({ type: 'error', message: `Couldn't add "${assetName}" to the library.` });
          });
          if (addedCount > 0) {
            notify({
              type: 'success',
              message: addedCount === 1 ? 'Uploaded 1 image.' : `Uploaded ${addedCount} images.`,
              duration: 2800,
            });
          }
        }
      } else {
        const msg = data.error || "Couldn't upload your images. Please try again.";
        setUploadError(msg);
        notify({ type: 'error', message: msg });
      }
    } catch (err) {
      if (err?.name === 'AbortError' || uploadSessionRef.current !== sessionId) {
        return;
      }
      console.error('Error uploading images:', err);
      const msg = "Couldn't reach the server. Check your connection and try again.";
      setUploadError(msg);
      notify({ type: 'error', message: msg });
    } finally {
      if (controller) {
        activeUploadControllersRef.current.delete(controller);
      }
      if (uploadSessionRef.current === sessionId) {
        setIsUploading(false);
      }
    }
  }, [currentRoomId, notify]);

  const handleRenameAsset = useCallback((assetId, newName) => {
    if (!newName || !newName.trim()) return;
    const socket = getSocket();
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return;
    }

    const currentAsset = assets.find((a) => a.id === assetId);
    const previousName = currentAsset?.name;
    const trimmed = newName.trim();
    if (!currentAsset || previousName === trimmed) return;
    setAssets((prev) => prev.map((a) => (a.id === assetId ? { ...a, name: trimmed } : a)));

    emitUploadRequest(socket, EVENTS.ASSET_RENAME, { assetId, name: trimmed }, (res) => {
      if (res && res.success && res.asset) {
        setAssets((prev) => prev.map((a) => (a.id === assetId ? res.asset : a)));
      } else {
        setAssets((prev) =>
          prev.map((a) => (a.id === assetId && a.name === trimmed ? { ...a, name: previousName } : a))
        );
        notify(
          res?.disconnected
            ? { type: 'warning', message: 'Offline — waiting to reconnect.' }
            : { type: 'error', message: res?.error || "Couldn't rename that image." }
        );
      }
    });
  }, [assets, notify]);

  const handleDeleteAsset = useCallback((assetId) => {
    const socket = getSocket();
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return;
    }

    const deletedIndex = assets.findIndex((a) => a.id === assetId);
    const deletedAsset = deletedIndex !== -1 ? assets[deletedIndex] : null;
    setAssets((prev) => prev.filter((a) => a.id !== assetId));

    emitUploadRequest(socket, EVENTS.ASSET_DELETE, { assetId }, (res) => {
      if (res && res.success) {
        notify({ type: 'info', message: 'Image deleted.', duration: 2500 });
      } else {
        if (deletedAsset) {
          setAssets((prev) => {
            if (prev.some((a) => a.id === assetId)) return prev;
            const next = [...prev];
            next.splice(Math.min(deletedIndex, next.length), 0, deletedAsset);
            return next;
          });
        }
        notify(
          res?.disconnected
            ? { type: 'warning', message: 'Offline — waiting to reconnect.' }
            : { type: 'error', message: res?.error || "Couldn't delete that image." }
        );
      }
    });
  }, [assets, notify]);

  const handleCreateFolder = useCallback((name, parentId = null) => {
    const trimmed = name ? name.trim() : '';
    if (!trimmed) return false;
    const socket = getSocket();
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return false;
    }
    const safeParentId = parentId || null;

    if (safeParentId) {
      const depth = getFolderDepth(safeParentId, folders);
      if (depth >= MAX_FOLDER_DEPTH) {
        const msg = `Folders can only be nested ${MAX_FOLDER_DEPTH} levels deep.`;
        setUploadError(msg);
        notify({ type: 'warning', message: msg });
        return false;
      }
    }

    if (folders.some((f) => (f.parentId || null) === safeParentId && f.name.toLowerCase() === trimmed.toLowerCase())) {
      const msg = 'A folder with that name already exists here.';
      setUploadError(msg);
      notify({ type: 'warning', message: msg });
      return false;
    }
    setUploadError('');

    const folderId = newFolderId();
    const newFolder = { id: folderId, name: trimmed, parentId: safeParentId };

    // Optimistic update
    setFolders((prev) => [...prev.filter((f) => f.id !== folderId), newFolder]);

    emitUploadRequest(socket, EVENTS.FOLDER_CREATE, { folder: newFolder }, (res) => {
      if (res && res.success && res.folder) {
        setFolders((prev) => [...prev.filter((f) => f.id !== res.folder.id), res.folder]);
      } else {
        // Surgical rollback on failure/disconnect
        setFolders((prev) => prev.filter((f) => f.id !== folderId));
        if (res?.disconnected) {
          notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
        } else {
          const msg = res?.error || "Couldn't create that folder.";
          setUploadError(msg);
          notify({ type: 'error', message: msg });
        }
      }
    });
    return true;
  }, [folders, notify]);

  const handleRenameFolder = useCallback((folderId, name) => {
    const trimmed = name ? name.trim() : '';
    if (!trimmed) return;
    const socket = getSocket();
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return;
    }
    const current = folders.find((f) => f.id === folderId);
    if (!current || current.name === trimmed) return;

    const safeParentId = current.parentId || null;
    if (folders.some((f) => f.id !== folderId && (f.parentId || null) === safeParentId && f.name.toLowerCase() === trimmed.toLowerCase())) {
      const msg = 'A folder with that name already exists here.';
      setUploadError(msg);
      notify({ type: 'warning', message: msg });
      return;
    }
    setUploadError('');

    const previousName = current.name;
    // Optimistic update
    setFolders((prev) => prev.map((f) => (f.id === folderId ? { ...f, name: trimmed } : f)));

    emitUploadRequest(socket, EVENTS.FOLDER_RENAME, { folderId, name: trimmed }, (res) => {
      if (res && res.success && res.folder) {
        setFolders((prev) => prev.map((f) => (f.id === folderId ? { ...f, ...res.folder } : f)));
      } else {
        // Surgical rollback on failure
        setFolders((prev) =>
          prev.map((f) => (f.id === folderId && f.name === trimmed ? { ...f, name: previousName } : f))
        );
        if (res?.disconnected) {
          notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
        } else {
          const msg = res?.error || "Couldn't rename that folder.";
          setUploadError(msg);
          notify({ type: 'error', message: msg });
        }
      }
    });
  }, [folders, notify]);

  const handleMoveFolder = useCallback((folderId, targetParentId = null) => {
    const socket = getSocket();
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return;
    }
    const current = folders.find((f) => f.id === folderId);
    if (!current) return;
    const safeTargetParentId = targetParentId || null;
    const previousParentId = current.parentId || null;
    const validation = canMoveFolder(folderId, safeTargetParentId, folders);
    if (!validation.valid) {
      if (validation.error) {
        setUploadError(validation.error);
        notify({ type: 'warning', message: validation.error });
      }
      return;
    }
    setUploadError('');

    // Optimistic update
    setFolders((prev) =>
      prev.map((f) => (f.id === folderId ? { ...f, parentId: safeTargetParentId } : f))
    );

    emitUploadRequest(socket, EVENTS.FOLDER_MOVE, { folderId, parentId: safeTargetParentId }, (res) => {
      if (res && res.success && res.folder) {
        setFolders((prev) => prev.map((f) => (f.id === folderId ? { ...f, ...res.folder } : f)));
      } else {
        // Surgical rollback on failure
        setFolders((prev) =>
          prev.map((f) =>
            f.id === folderId && (f.parentId || null) === safeTargetParentId
              ? { ...f, parentId: previousParentId }
              : f
          )
        );
        if (res?.disconnected) {
          notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
        } else {
          const msg = res?.error || "Couldn't move that folder.";
          setUploadError(msg);
          notify({ type: 'error', message: msg });
        }
      }
    });
  }, [folders, notify]);

  const handleDeleteFolder = useCallback((folderId) => {
    const targetIndex = folders.findIndex((f) => f.id === folderId);
    const target = targetIndex !== -1 ? folders[targetIndex] : null;
    if (!target) return;
    const socket = getSocket();
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return;
    }
    const fallbackParentId = target.parentId || null;

    // Optimistic non-cascading promotion of child folders and assets
    const childFolders = folders.filter((f) => f.parentId === folderId);
    const previousChildMap = new Map(childFolders.map((child) => [child.id, child]));
    const movedAssetIds = new Set(assets.filter((a) => a.folderId === folderId).map((a) => a.id));
    const remainingFolders = folders.filter((f) => f.id !== folderId);

    const promotedChildren = childFolders.map((child) => {
      const uniqueName = resolveUniqueSiblingName(
        child.name,
        fallbackParentId,
        remainingFolders,
        child.id
      );
      return { ...child, name: uniqueName, parentId: fallbackParentId };
    });

    const nextFolders = [
      ...remainingFolders.filter((f) => f.parentId !== folderId),
      ...promotedChildren
    ];

    setFolders(nextFolders);
    setAssets((prev) =>
      prev.map((a) => (a.folderId === folderId ? { ...a, folderId: fallbackParentId } : a))
    );

    emitUploadRequest(socket, EVENTS.FOLDER_DELETE, { folderId }, (res) => {
      if (res && res.success) {
        if (Array.isArray(res.promotedFolders)) {
          setFolders((prev) => {
            const promotedMap = new Map(res.promotedFolders.map((p) => [p.id, p]));
            return prev.map((f) => promotedMap.get(f.id) || f);
          });
        }
        notify({ type: 'info', message: `Deleted folder "${target.name}".`, duration: 2500 });
      } else {
        // Surgical rollback preserving concurrent folder/asset changes
        setFolders((prev) => {
          const restored = prev.map((f) => previousChildMap.get(f.id) || f);
          if (!restored.some((f) => f.id === folderId)) {
            restored.splice(Math.min(targetIndex, restored.length), 0, target);
          }
          return restored;
        });
        if (movedAssetIds.size > 0) {
          setAssets((prev) =>
            prev.map((a) =>
              movedAssetIds.has(a.id) && (a.folderId || null) === fallbackParentId
                ? { ...a, folderId }
                : a
            )
          );
        }
        if (res?.disconnected) {
          notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
        } else {
          const msg = res?.error || "Couldn't delete that folder.";
          setUploadError(msg);
          notify({ type: 'error', message: msg });
        }
      }
    });
  }, [folders, assets, notify]);

  const handleMoveAsset = useCallback((assetId, folderId) => {
    const socket = getSocket();
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return false;
    }
    const currentAsset = assets.find((a) => a.id === assetId);
    if (!currentAsset) return false;
    const previousFolderId = currentAsset.folderId || null;
    const safeFolderId = folderId || null;
    setAssets((prev) =>
      prev.map((a) => (a.id === assetId ? { ...a, folderId: safeFolderId } : a))
    );

    emitUploadRequest(socket, EVENTS.ASSET_MOVE, { assetId, folderId: safeFolderId }, (res) => {
      if (res && res.success && res.asset) {
        setAssets((prev) =>
          prev.map((a) => (a.id === assetId ? { ...a, folderId: res.asset.folderId } : a))
        );
        const destinationName = res.asset.folderId
          ? (folders.find((f) => f.id === res.asset.folderId)?.name || 'folder')
          : 'Main library';
        notify({
          type: 'info',
          message: `Moved "${currentAsset.name || 'image'}" to ${destinationName}.`,
          duration: 2400,
        });
      } else {
        setAssets((prev) =>
          prev.map((a) =>
            a.id === assetId && (a.folderId || null) === safeFolderId
              ? { ...a, folderId: previousFolderId }
              : a
          )
        );
        notify(
          res?.disconnected
            ? { type: 'warning', message: 'Offline — waiting to reconnect.' }
            : { type: 'error', message: res?.error || "Couldn't move that image." }
        );
      }
    });
    return true;
  }, [assets, folders, notify]);

  const allImageAssets = useMemo(() => {
    const list = [];
    SAMPLE_IMAGES.forEach((item) => {
      const { name, url } = item || {};
      if (url && name) {
        list.push({ id: `preset_${name}`, name, url, isPreset: true, folderId: null });
      }
    });
    assets.forEach((a) => {
      list.push({ ...a, isPreset: false, folderId: a.folderId || null });
    });
    return list;
  }, [assets]);

  const visibleAssets = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const folderMap = new Map(folders.map((f) => [f.id, f]));

    return allImageAssets.filter((a) => {
      if (hiddenAssetUrls.includes(a.url)) return false;
      if (activeFilter === 'presets' && !a.isPreset) return false;
      if (activeFilter === 'uploads' && a.isPreset) return false;
      if (query) {
        const assetNameMatch = a.name.toLowerCase().includes(query);
        if (assetNameMatch) return true;

        if (a.folderId) {
          const selfFolder = folderMap.get(a.folderId);
          if (selfFolder && selfFolder.name.toLowerCase().includes(query)) {
            return true;
          }
          const ancestorIds = getAncestorFolderIds(a.folderId, folders);
          const ancestorMatch = ancestorIds.some((ancId) => {
            const anc = folderMap.get(ancId);
            return anc && anc.name.toLowerCase().includes(query);
          });
          if (ancestorMatch) return true;
        }
        return false;
      }
      return true;
    });
  }, [allImageAssets, hiddenAssetUrls, activeFilter, searchQuery, folders]);

  const hiddenAssets = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const folderMap = new Map(folders.map((f) => [f.id, f]));

    return allImageAssets.filter((a) => {
      if (!hiddenAssetUrls.includes(a.url)) return false;
      if (activeFilter === 'presets' && !a.isPreset) return false;
      if (activeFilter === 'uploads' && a.isPreset) return false;
      if (query) {
        const assetNameMatch = a.name.toLowerCase().includes(query);
        if (assetNameMatch) return true;

        if (a.folderId) {
          const selfFolder = folderMap.get(a.folderId);
          if (selfFolder && selfFolder.name.toLowerCase().includes(query)) {
            return true;
          }
          const ancestorIds = getAncestorFolderIds(a.folderId, folders);
          const ancestorMatch = ancestorIds.some((ancId) => {
            const anc = folderMap.get(ancId);
            return anc && anc.name.toLowerCase().includes(query);
          });
          if (ancestorMatch) return true;
        }
        return false;
      }
      return true;
    });
  }, [allImageAssets, hiddenAssetUrls, activeFilter, searchQuery, folders]);

  const value = useMemo(() => ({
    assets,
    setAssets,
    hiddenAssetUrls,
    setHiddenAssetUrls,
    showHiddenMode,
    setShowHiddenMode,
    draggedElementId,
    setDraggedElementId,
    dragOverElementId,
    setDragOverElementId,
    isUploading,
    setIsUploading,
    uploadError,
    setUploadError,
    toggleHideAsset,
    restoreAllHiddenAssets,
    handleImageUpload,
    allImageAssets,
    visibleAssets,
    hiddenAssets,
    searchQuery,
    setSearchQuery,
    activeFilter,
    setActiveFilter,
    handleRenameAsset,
    handleDeleteAsset,
    folders,
    setFolders,
    handleCreateFolder,
    handleRenameFolder,
    handleMoveFolder,
    handleDeleteFolder,
    handleMoveAsset,
    currentRoomId,
    setCurrentRoomId,
    clearUploadState
  }), [
    assets,
    hiddenAssetUrls,
    showHiddenMode,
    draggedElementId,
    dragOverElementId,
    isUploading,
    uploadError,
    toggleHideAsset,
    restoreAllHiddenAssets,
    handleImageUpload,
    allImageAssets,
    visibleAssets,
    hiddenAssets,
    searchQuery,
    activeFilter,
    handleRenameAsset,
    handleDeleteAsset,
    folders,
    handleCreateFolder,
    handleRenameFolder,
    handleMoveFolder,
    handleDeleteFolder,
    handleMoveAsset,
    currentRoomId,
    clearUploadState
  ]);

  // eslint-disable-next-line react-hooks/refs
  return createElement(UploadContext.Provider, { value }, children);
}

/**
 * Hook to consume the Upload state store context.
 * @returns {object} The Upload state store values and setters.
 */
export function useUploadStore() {
  const context = useContext(UploadContext);
  if (!context) {
    throw new Error('useUploadStore must be used within an UploadProvider');
  }
  return context;
}
