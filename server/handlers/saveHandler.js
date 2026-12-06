import { EVENTS } from '../../shared/protocol.js';

export function registerSaveHandlers(io, socket, roomManager) {
  const getRoomContext = () => {
    const room = socket.roomId || socket.room;
    if (!room) return null;
    const registry = roomManager.getOrCreateRoom(room);
    return { room, registry };
  };

  /**
   * Handle save creation.
   */
  socket.on(EVENTS.SAVE_CREATE, (data, callback) => {
    const { name } = data || {};
    const ctx = getRoomContext();
    if (!ctx) {
      if (typeof callback === 'function') callback({ success: false, error: 'Not in a room.' });
      return;
    }
    const { registry } = ctx;
    try {
      const save = registry.saveState(name);
      io.emit(EVENTS.ROOMS_UPDATED, roomManager.listRooms());
      if (typeof callback === 'function') {
        callback({ success: true, save });
      }
    } catch (err) {
      console.error('Failed to create save:', err);
      if (typeof callback === 'function') {
        callback({ success: false, error: 'Could not create save.' });
      }
    }
  });

  /**
   * Handle save listing for the active room.
   */
  socket.on(EVENTS.SAVE_LIST, (callback) => {
    const ctx = getRoomContext();
    if (!ctx) {
      if (typeof callback === 'function') callback({ success: false, error: 'Not in a room.' });
      return;
    }
    const { registry } = ctx;
    try {
      const saves = registry.listSaves();
      if (typeof callback === 'function') {
        callback({ success: true, saves });
      }
    } catch (err) {
      console.error('Failed to list saves:', err);
      if (typeof callback === 'function') {
        callback({ success: false, error: 'Could not load saves.' });
      }
    }
  });

  /**
   * Handle loading a save in the active room.
   */
  socket.on(EVENTS.SAVE_LOAD, (data, callback) => {
    const { saveId } = data || {};
    if (!saveId) {
      if (typeof callback === 'function') {
        callback({ success: false, error: 'Save not specified.' });
      }
      return;
    }

    const ctx = getRoomContext();
    if (!ctx) {
      if (typeof callback === 'function') callback({ success: false, error: 'Not in a room.' });
      return;
    }
    const { room, registry } = ctx;
    try {
      const success = registry.loadState(saveId);
      if (success) {
        // Map the tabs map to a serialized list for transfer
        const tabsList = Array.from(registry.tabs.values()).map(tab => ({
          id: tab.id,
          name: tab.name,
          elements: Array.from(tab.elements.values()),
          locks: [], // Locks are cleared on new save load
          roomSettings: tab.roomSettings
        }));
        const assetsList = Array.from(registry.assets.values());
        
        // Broadcast newly loaded state to all users in the room
        io.to(room).emit(EVENTS.ROOM_STATE_LOADED, {
          tabs: tabsList,
          assets: assetsList,
          folders: Array.from(registry.folders.values()),
          users: Array.from(registry.users.values())
        });
        
        io.emit(EVENTS.ROOMS_UPDATED, roomManager.listRooms());

        if (typeof callback === 'function') {
          callback({ success: true });
        }
      } else {
        if (typeof callback === 'function') {
          callback({ success: false, error: 'That save could not be found.' });
        }
      }
    } catch (err) {
      console.error('Failed to load save:', err);
      if (typeof callback === 'function') {
        callback({ success: false, error: 'Could not load that save.' });
      }
    }
  });

  /**
   * Handle deleting a save in the active room.
   */
  socket.on(EVENTS.SAVE_DELETE, (data, callback) => {
    const { saveId } = data || {};
    if (!saveId) {
      if (typeof callback === 'function') {
        callback({ success: false, error: 'Save not specified.' });
      }
      return;
    }

    const ctx = getRoomContext();
    if (!ctx) {
      if (typeof callback === 'function') callback({ success: false, error: 'Not in a room.' });
      return;
    }
    const { registry } = ctx;
    try {
      const success = registry.deleteSave(saveId);
      if (success) {
        io.emit(EVENTS.ROOMS_UPDATED, roomManager.listRooms());
        if (typeof callback === 'function') {
          callback({ success: true });
        }
      } else {
        if (typeof callback === 'function') {
          callback({ success: false, error: 'That save could not be deleted.' });
        }
      }
    } catch (err) {
      console.error('Failed to delete save:', err);
      if (typeof callback === 'function') {
        callback({ success: false, error: 'Could not delete that save.' });
      }
    }
  });
}
