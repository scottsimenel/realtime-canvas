/**
 * Shared Socket.io event protocols and constants.
 * This serves as a tool-agnostic contract between client and server.
 *
 * @typedef {Object} DiceRollRequestPayload
 * @property {{ count?: number, mode?: 'normal'|'advantage'|'disadvantage' }} [d20]
 * @property {Array<{ type: number, count: number }>} [dice]
 * @property {number} [modifier] - Optional integer modifier clamped to [-99, 99].
 * @property {string} [userColor]
 *
 * @typedef {Object} DiceRolledPayload
 * @property {string} rollId
 * @property {string} timestamp
 * @property {string} userId
 * @property {string} userName
 * @property {string} userColor
 * @property {{ count: number, mode: string, rolls: Array<{ roll1: number, roll2: number|null, kept: number, discarded: number|null }> } | null} d20
 * @property {Array<{ type: number, count: number, rolls: number[], sum: number }>} dice
 * @property {number} modifier - Clamped integer modifier applied to totalSum.
 * @property {number} totalSum - Combined sum of kept d20 results, dice pool sums, and modifier.
 */

export const EVENTS = {
  // Connection Events
  CONNECT: 'connect',
  DISCONNECT: 'disconnect',

  // Client to Server Events
  JOIN_ROOM: 'join-room',
  CURSOR_MOVE: 'cursor-move',
  USER_RENAME: 'user-rename',
  USER_RECOLOR: 'user-recolor',
  DICE_ROLL: 'dice-roll',
  ELEMENT_LOCK: 'element-lock',
  ELEMENT_UNLOCK: 'element-unlock',
  ELEMENT_UPDATE: 'element-update',
  ELEMENT_CREATE: 'element-create',
  ASSET_CREATE: 'asset-create',
  ASSET_DELETE: 'asset-delete',
  ASSET_RENAME: 'asset-rename',
  FOLDER_CREATE: 'folder-create',
  FOLDER_RENAME: 'folder-rename',
  FOLDER_DELETE: 'folder-delete',
  FOLDER_MOVE: 'folder-move',
  ASSET_MOVE: 'asset-move',
  ELEMENT_DELETE: 'element-delete',
  ELEMENTS_REORDER: 'elements-reorder',
  ROOM_SETTINGS_UPDATE: 'room-settings-update',
  SAVE_CREATE: 'save-create',
  SAVE_LIST: 'save-list',
  SAVE_LOAD: 'save-load',
  SAVE_DELETE: 'save-delete',
  TAB_CREATE: 'tab-create',
  TAB_DELETE: 'tab-delete',
  TAB_RENAME: 'tab-rename',
  TAB_SWITCH: 'tab-switch',
  ROOMS_LIST: 'rooms-list',
  LEAVE_ROOM: 'leave-room',

  // Server to Client Broadcast Events
  USER_JOINED: 'user-joined',
  USER_RENAMED: 'user-renamed',
  USER_RECOLORED: 'user-recolored',
  USER_LEFT: 'user-left',
  CURSOR_UPDATE: 'cursor-update',
  ELEMENT_LOCKED: 'element-locked',
  ELEMENT_UNLOCKED: 'element-unlocked',
  ELEMENT_UPDATED: 'element-updated',
  ELEMENT_UPDATED_BATCH: 'element-updated-batch',
  ELEMENT_CREATED: 'element-created',
  ELEMENT_DELETED: 'element-deleted',
  ASSET_CREATED: 'asset-created',
  ASSET_DELETED: 'asset-deleted',
  ASSET_RENAMED: 'asset-renamed',
  FOLDER_CREATED: 'folder-created',
  FOLDER_RENAMED: 'folder-renamed',
  FOLDER_DELETED: 'folder-deleted',
  FOLDER_MOVED: 'folder-moved',
  ASSET_MOVED: 'asset-moved',
  ELEMENTS_REORDERED: 'elements-reordered',
  ROOM_SETTINGS_UPDATED: 'room-settings-updated',
  TAB_CREATED: 'tab-created',
  TAB_DELETED: 'tab-deleted',
  TAB_RENAMED: 'tab-renamed',
  DICE_ROLLED: 'dice-rolled',
  TAB_SWITCHED: 'tab-switched',
  ROOM_STATE_LOADED: 'room-state-loaded',
  ROOMS_UPDATED: 'rooms-updated',
};
