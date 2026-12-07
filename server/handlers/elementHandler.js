import { EVENTS } from '../../shared/protocol.js';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsDir = path.resolve(__dirname, '..', 'public', 'uploads');

export const lockTimeouts = new Map(); // key: "${tabId}:${elementId}" -> timeout

export function clearLockTimeout(tabId, elementId) {
  const key = `${tabId}:${elementId}`;
  if (lockTimeouts.has(key)) {
    clearTimeout(lockTimeouts.get(key));
    lockTimeouts.delete(key);
  }
}

function resetLockTimeout(io, room, tabId, elementId, userId, registry) {
  const key = `${tabId}:${elementId}`;
  if (lockTimeouts.has(key)) {
    clearTimeout(lockTimeouts.get(key));
  }

  const timeout = setTimeout(() => {
    const success = registry.unlockElement(tabId, elementId, userId);
    if (success) {
      console.log(`[Auto-Unlock] Element ${elementId} unlocked due to inactivity in tab ${tabId}`);
      io.to(room).emit(EVENTS.ELEMENT_UNLOCKED, { elementId, userId, tabId });
    }
    lockTimeouts.delete(key);
  }, 30000); // 30 seconds

  lockTimeouts.set(key, timeout);
}

export function registerElementHandlers(io, socket, roomManager) {
  const getRoomContext = () => {
    const room = socket.roomId || socket.room;
    if (!room) return null;
    const registry = roomManager.getOrCreateRoom(room);
    return { room, registry };
  };

  /**
   * Handle element lock request when a user selects/drags an element.
   * Prevents multiple users from moving the same element simultaneously.
   */
  socket.on(EVENTS.ELEMENT_LOCK, (data, callback) => {
    const { elementId, elementIds, tabId } = data || {};
    const ctx = getRoomContext();
    if (!ctx) {
      if (typeof callback === 'function') callback({ success: false, error: 'Not in a room.' });
      return;
    }
    const { room, registry } = ctx;
    const targetTabId = tabId || 'tab-default';

    if (elementIds && Array.isArray(elementIds)) {
      const lockedIds = registry.lockElements(targetTabId, elementIds, socket.id);
      console.log(`Elements locked: [${lockedIds.join(', ')}] by ${socket.id} in tab ${targetTabId}`);
      lockedIds.forEach((id) => {
        resetLockTimeout(io, room, targetTabId, id, socket.id, registry);
        socket.to(room).emit(EVENTS.ELEMENT_LOCKED, { elementId: id, userId: socket.id, tabId: targetTabId });
      });
      if (typeof callback === 'function') {
        callback({ success: lockedIds.length > 0, lockedIds });
      }
      return;
    }

    if (!elementId) {
      if (typeof callback === 'function') callback({ success: false, error: 'Item not specified.' });
      return;
    }

    const success = registry.lockElement(targetTabId, elementId, socket.id);
    if (success) {
      console.log(`Element locked: ${elementId} by ${socket.id} in tab ${targetTabId}`);
      resetLockTimeout(io, room, targetTabId, elementId, socket.id, registry);
      socket.to(room).emit(EVENTS.ELEMENT_LOCKED, { elementId, userId: socket.id, tabId: targetTabId });
      if (typeof callback === 'function') callback({ success: true });
    } else {
      const tab = registry.tabs.get(targetTabId);
      const currentHolder = tab ? tab.locks.get(elementId) : null;
      console.log(`Element lock failed: ${elementId} is held by ${currentHolder} in tab ${targetTabId}`);
      if (typeof callback === 'function') {
        callback({
          success: false,
          error: 'This item is being edited by another user.',
          lockedBy: currentHolder
        });
      }
    }
  });

  /**
   * Handle element unlock request when a user deselects or stops dragging an element.
   */
  socket.on(EVENTS.ELEMENT_UNLOCK, (data, callback) => {
    const { elementId, elementIds, tabId } = data || {};
    const ctx = getRoomContext();
    if (!ctx) {
      if (typeof callback === 'function') callback({ success: false, error: 'Not in a room.' });
      return;
    }
    const { room, registry } = ctx;
    const targetTabId = tabId || 'tab-default';

    if (elementIds && Array.isArray(elementIds)) {
      const unlockedIds = registry.unlockElements(targetTabId, elementIds, socket.id);
      console.log(`Elements unlocked: [${unlockedIds.join(', ')}] by ${socket.id} in tab ${targetTabId}`);
      unlockedIds.forEach((id) => {
        clearLockTimeout(targetTabId, id);
        socket.to(room).emit(EVENTS.ELEMENT_UNLOCKED, { elementId: id, userId: socket.id, tabId: targetTabId });
      });
      if (typeof callback === 'function') {
        callback({ success: unlockedIds.length > 0, unlockedIds });
      }
      return;
    }

    if (!elementId) {
      if (typeof callback === 'function') callback({ success: false, error: 'Item not specified.' });
      return;
    }

    const success = registry.unlockElement(targetTabId, elementId, socket.id);
    if (success) {
      console.log(`Element unlocked: ${elementId} by ${socket.id} in tab ${targetTabId}`);
      clearLockTimeout(targetTabId, elementId);
      socket.to(room).emit(EVENTS.ELEMENT_UNLOCKED, { elementId, userId: socket.id, tabId: targetTabId });
      if (typeof callback === 'function') callback({ success: true });
    } else {
      if (typeof callback === 'function') {
        callback({ success: false, error: 'You do not hold the lock for this item.' });
      }
    }
  });

  /**
   * Handle updating properties of a canvas element (position, size, styling).
   * Verifies locks before applying updates and broadcasts changes.
   */
  socket.on(EVENTS.ELEMENT_UPDATE, (data, callback) => {
    const { elementId, updates, batch, tabId } = data || {};
    const ctx = getRoomContext();
    if (!ctx) {
      if (typeof callback === 'function') callback({ success: false, error: 'Not in a room.' });
      return;
    }
    const { room, registry } = ctx;
    const targetTabId = tabId || 'tab-default';

    if (batch && Array.isArray(batch)) {
      const updatedElements = registry.updateElements(targetTabId, batch, socket.id);
      if (updatedElements.length > 0) {
        updatedElements.forEach((el) => {
          resetLockTimeout(io, room, targetTabId, el.id, socket.id, registry);
        });
        // Broadcast batch updates to other clients
        socket.to(room).emit(EVENTS.ELEMENT_UPDATED_BATCH, {
          batch: batch.filter(item => updatedElements.some(el => el.id === item.elementId)),
          userId: socket.id,
          tabId: targetTabId
        });
      }
      if (typeof callback === 'function') {
        callback({ success: updatedElements.length > 0, elements: updatedElements });
      }
      return;
    }

    if (!elementId || !updates) {
      if (typeof callback === 'function') callback({ success: false, error: 'Missing update details.' });
      return;
    }

    const updatedElement = registry.updateElement(targetTabId, elementId, updates, socket.id);
    if (updatedElement) {
      resetLockTimeout(io, room, targetTabId, elementId, socket.id, registry);
      socket.to(room).emit(EVENTS.ELEMENT_UPDATED, {
        elementId,
        updates,
        userId: socket.id,
        tabId: targetTabId
      });

      if (typeof callback === 'function') {
        callback({ success: true, element: updatedElement });
      }
    } else {
      if (typeof callback === 'function') {
        callback({ success: false, error: 'Could not update item: it may be locked or deleted.' });
      }
    }
  });

  /**
   * Handle creation of a new canvas element.
   * Saves it to the registry and broadcasts creation to all room members.
   */
  socket.on(EVENTS.ELEMENT_CREATE, (data, callback) => {
    const { element, tabId } = data || {};
    const ctx = getRoomContext();
    if (!ctx) {
      if (typeof callback === 'function') callback({ success: false, error: 'Not in a room.' });
      return;
    }
    const { room, registry } = ctx;
    const targetTabId = tabId || 'tab-default';
    if (!element || !element.id || !element.type) {
      if (typeof callback === 'function') callback({ success: false, error: 'Could not add that item.' });
      return;
    }

    const createdElement = registry.createElement(targetTabId, element);
    if (!createdElement) {
      if (typeof callback === 'function') callback({ success: false, error: 'Could not add that item to the board.' });
      return;
    }

    socket.to(room).emit(EVENTS.ELEMENT_CREATED, {
      element: createdElement,
      userId: socket.id,
      tabId: targetTabId
    });

    if (typeof callback === 'function') {
      callback({ success: true, element: createdElement });
    }
  });

  /**
   * Handle registration of a new custom image asset.
   * Saves it to the registry and broadcasts it to all room members.
   */
  socket.on(EVENTS.ASSET_CREATE, (data, callback) => {
    const { asset } = data || {};
    const ctx = getRoomContext();
    if (!ctx) {
      if (typeof callback === 'function') callback({ success: false, error: 'Not in a room.' });
      return;
    }
    const { room, registry } = ctx;
    if (!asset || !asset.id || !asset.url) {
      if (typeof callback === 'function') callback({ success: false, error: 'Could not add that image.' });
      return;
    }

    const createdAsset = registry.createAsset(asset);

    // Broadcast newly created asset to other clients in the room
    socket.to(room).emit(EVENTS.ASSET_CREATED, {
      asset: createdAsset,
      userId: socket.id
    });

    if (typeof callback === 'function') {
      callback({ success: true, asset: createdAsset });
    }
  });

  /**
   * Handle deletion of an image asset permanently from disk and database registry.
   */
  socket.on(EVENTS.ASSET_DELETE, (data, callback) => {
    const { assetId } = data || {};
    const ctx = getRoomContext();
    if (!ctx) {
      if (typeof callback === 'function') callback({ success: false, error: 'Not in a room.' });
      return;
    }
    const { room, registry } = ctx;
    if (!assetId) {
      if (typeof callback === 'function') callback({ success: false, error: 'Image not specified.' });
      return;
    }

    const deletedAsset = registry.deleteAsset(assetId);
    if (!deletedAsset) {
      if (typeof callback === 'function') callback({ success: false, error: 'That image could not be found.' });
      return;
    }

    // Attempt to delete physical file from disk
    if (deletedAsset.url && deletedAsset.url.startsWith('/uploads/')) {
      try {
        const relPath = deletedAsset.url.replace(/^\/uploads\//, '');
        const filePath = path.join(uploadsDir, relPath);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      } catch (err) {
        console.error('Error deleting asset file from server:', err);
      }
    }

    // Broadcast asset deletion to all other clients in the room
    socket.to(room).emit(EVENTS.ASSET_DELETED, {
      assetId,
      userId: socket.id
    });

    if (typeof callback === 'function') {
      callback({ success: true, assetId });
    }
  });

  /**
   * Handle asset renaming.
   */
  socket.on(EVENTS.ASSET_RENAME, (data, callback) => {
    const { assetId, name } = data || {};
    const ctx = getRoomContext();
    if (!ctx) {
      if (typeof callback === 'function') callback({ success: false, error: 'Not in a room.' });
      return;
    }
    const { room, registry } = ctx;
    if (!assetId || !name) {
      if (typeof callback === 'function') callback({ success: false, error: 'Please enter an image name.' });
      return;
    }

    const updatedAsset = registry.renameAsset(assetId, name);
    if (!updatedAsset) {
      if (typeof callback === 'function') callback({ success: false, error: 'That image could not be found.' });
      return;
    }

    // Broadcast renamed asset to all other clients in the room
    socket.to(room).emit(EVENTS.ASSET_RENAMED, {
      asset: updatedAsset,
      userId: socket.id
    });

    if (typeof callback === 'function') {
      callback({ success: true, asset: updatedAsset });
    }
  });

  /**
   * Handle folder creation.
   */
  socket.on(EVENTS.FOLDER_CREATE, (data, callback) => {
    const { folder } = data || {};
    const ctx = getRoomContext();
    if (!ctx) {
      if (typeof callback === 'function') callback({ success: false, error: 'Not in a room.' });
      return;
    }
    const { room, registry } = ctx;
    if (!folder || !folder.id || !folder.name) {
      if (typeof callback === 'function') callback({ success: false, error: 'Please enter a folder name.' });
      return;
    }

    const createdFolder = registry.createFolder(folder);

    socket.to(room).emit(EVENTS.FOLDER_CREATED, {
      folder: createdFolder,
      userId: socket.id
    });

    if (typeof callback === 'function') {
      callback({ success: true, folder: createdFolder });
    }
  });

  /**
   * Handle folder renaming.
   */
  socket.on(EVENTS.FOLDER_RENAME, (data, callback) => {
    const { folderId, name } = data || {};
    const ctx = getRoomContext();
    if (!ctx) {
      if (typeof callback === 'function') callback({ success: false, error: 'Not in a room.' });
      return;
    }
    const { room, registry } = ctx;
    if (!folderId || !name) {
      if (typeof callback === 'function') callback({ success: false, error: 'Please enter a folder name.' });
      return;
    }

    const updatedFolder = registry.renameFolder(folderId, name);
    if (!updatedFolder) {
      if (typeof callback === 'function') callback({ success: false, error: 'That folder could not be found.' });
      return;
    }

    socket.to(room).emit(EVENTS.FOLDER_RENAMED, {
      folder: updatedFolder,
      userId: socket.id
    });

    if (typeof callback === 'function') {
      callback({ success: true, folder: updatedFolder });
    }
  });

  /**
   * Handle moving a folder to another parent or root.
   */
  socket.on(EVENTS.FOLDER_MOVE, (data, callback) => {
    const { folderId, parentId } = data || {};
    const ctx = getRoomContext();
    if (!ctx) {
      if (typeof callback === 'function') callback({ success: false, error: 'Not in a room.' });
      return;
    }
    const { room, registry } = ctx;
    if (!folderId) {
      if (typeof callback === 'function') callback({ success: false, error: 'Could not move that folder.' });
      return;
    }

    const updatedFolder = registry.moveFolder(folderId, parentId || null);
    if (!updatedFolder) {
      if (typeof callback === 'function') {
        callback({ success: false, error: 'Could not move that folder here.' });
      }
      return;
    }

    socket.to(room).emit(EVENTS.FOLDER_MOVED, {
      folder: updatedFolder,
      userId: socket.id
    });

    if (typeof callback === 'function') {
      callback({ success: true, folder: updatedFolder });
    }
  });

  /**
   * Handle folder deletion.
   */
  socket.on(EVENTS.FOLDER_DELETE, (data, callback) => {
    const { folderId } = data || {};
    const ctx = getRoomContext();
    if (!ctx) {
      if (typeof callback === 'function') callback({ success: false, error: 'Not in a room.' });
      return;
    }
    const { room, registry } = ctx;
    if (!folderId) {
      if (typeof callback === 'function') callback({ success: false, error: 'Could not delete that folder.' });
      return;
    }

    const res = registry.deleteFolder(folderId);
    if (!res || !res.success) {
      if (typeof callback === 'function') callback({ success: false, error: 'That folder could not be found.' });
      return;
    }

    socket.to(room).emit(EVENTS.FOLDER_DELETED, {
      folderId,
      fallbackParentId: res.fallbackParentId,
      promotedFolders: res.promotedFolders,
      userId: socket.id
    });

    if (typeof callback === 'function') {
      callback({
        success: true,
        folderId,
        fallbackParentId: res.fallbackParentId,
        promotedFolders: res.promotedFolders
      });
    }
  });

  /**
   * Handle moving an asset to a folder.
   */
  socket.on(EVENTS.ASSET_MOVE, (data, callback) => {
    const { assetId, folderId } = data || {};
    const ctx = getRoomContext();
    if (!ctx) {
      if (typeof callback === 'function') callback({ success: false, error: 'Not in a room.' });
      return;
    }
    const { room, registry } = ctx;
    if (!assetId) {
      if (typeof callback === 'function') callback({ success: false, error: 'Image not specified.' });
      return;
    }

    const updatedAsset = registry.moveAsset(assetId, folderId);
    if (!updatedAsset) {
      if (typeof callback === 'function') callback({ success: false, error: 'That image could not be found.' });
      return;
    }

    socket.to(room).emit(EVENTS.ASSET_MOVED, {
      assetId,
      folderId: updatedAsset.folderId,
      userId: socket.id
    });

    if (typeof callback === 'function') {
      callback({ success: true, asset: updatedAsset });
    }
  });

  /**
   * Handle deletion of an element.
   */
  socket.on(EVENTS.ELEMENT_DELETE, (data, callback) => {
    const { elementId, elementIds, tabId } = data || {};
    const ctx = getRoomContext();
    if (!ctx) {
      if (typeof callback === 'function') callback({ success: false, error: 'Not in a room.' });
      return;
    }
    const { room, registry } = ctx;
    const targetTabId = tabId || 'tab-default';

    if (elementIds && Array.isArray(elementIds)) {
      const { deletedIds, lockedByOtherIds, boardLockedIds, missingIds } =
        registry.deleteElementsDetailed(targetTabId, elementIds, socket.id);
      console.log(`Elements deleted: [${deletedIds.join(', ')}] by ${socket.id} in tab ${targetTabId}`);
      deletedIds.forEach((id) => {
        clearLockTimeout(targetTabId, id);
        socket.to(room).emit(EVENTS.ELEMENT_DELETED, { elementId: id, userId: socket.id, tabId: targetTabId });
      });
      if (typeof callback === 'function') {
        callback({
          success: deletedIds.length > 0,
          deletedIds,
          lockedByOtherIds,
          boardLockedIds,
          missingIds,
        });
      }
      return;
    }

    if (!elementId) {
      if (typeof callback === 'function') callback({ success: false, error: 'Item not specified.' });
      return;
    }

    const success = registry.deleteElement(targetTabId, elementId, socket.id);
    if (success) {
      console.log(`Element deleted: ${elementId} by ${socket.id} in tab ${targetTabId}`);
      clearLockTimeout(targetTabId, elementId);
      socket.to(room).emit(EVENTS.ELEMENT_DELETED, { elementId, userId: socket.id, tabId: targetTabId });
      if (typeof callback === 'function') callback({ success: true });
    } else {
      const tab = registry.tabs.get(targetTabId);
      const element = tab ? tab.elements.get(elementId) : null;
      const reason = !element
        ? 'missing'
        : element.properties?.locked
          ? 'board-locked'
          : 'locked-by-other';
      if (typeof callback === 'function') {
        callback({
          success: false,
          reason,
          error: 'Could not delete item: it may be locked or deleted.',
        });
      }
    }
  });

  /**
   * Handle reordering of elements.
   */
  socket.on(EVENTS.ELEMENTS_REORDER, (data, callback) => {
    const { orderedIds, tabId } = data || {};
    const ctx = getRoomContext();
    if (!ctx) {
      if (typeof callback === 'function') callback({ success: false, error: 'Not in a room.' });
      return;
    }
    const { room, registry } = ctx;
    const targetTabId = tabId || 'tab-default';
    if (!orderedIds || !Array.isArray(orderedIds)) {
      if (typeof callback === 'function') callback({ success: false, error: 'Layer order list is required.' });
      return;
    }

    const finalOrderedIds = registry.reorderElements(targetTabId, orderedIds);

    // Broadcast the new order to all other clients in the room
    socket.to(room).emit(EVENTS.ELEMENTS_REORDERED, { orderedIds: finalOrderedIds, tabId: targetTabId });

    if (typeof callback === 'function') {
      callback({ success: true, orderedIds: finalOrderedIds });
    }
  });

  /**
   * Handle room settings update request (background and grid).
   */
  socket.on(EVENTS.ROOM_SETTINGS_UPDATE, (data, callback) => {
    const { updates, tabId } = data || {};
    const ctx = getRoomContext();
    if (!ctx) {
      if (typeof callback === 'function') callback({ success: false, error: 'Not in a room.' });
      return;
    }
    const { room, registry } = ctx;
    const targetTabId = tabId || 'tab-default';
    const updatedSettings = registry.updateRoomSettings(targetTabId, updates || {});

    if (!updatedSettings) {
      if (typeof callback === 'function') callback({ success: false, error: 'That board could not be found.' });
      return;
    }

    // Broadcast updated settings to everyone else in the room
    socket.to(room).emit(EVENTS.ROOM_SETTINGS_UPDATED, { roomSettings: updatedSettings, tabId: targetTabId });

    if (typeof callback === 'function') {
      callback({ success: true, roomSettings: updatedSettings });
    }
  });
}
