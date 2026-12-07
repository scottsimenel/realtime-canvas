import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { RoomManager } from '../roomManager.js';
import { sanitizeRoomId } from '../registry.js';
import { registerElementHandlers } from '../handlers/elementHandler.js';
import { registerTabHandlers } from '../handlers/tabHandler.js';
import { registerSaveHandlers } from '../handlers/saveHandler.js';
import { EVENTS } from '../../shared/protocol.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const baseSavesDir = path.join(__dirname, '..', 'saves');

describe('RoomManager & Multi-Room Isolation Tests', () => {
  const testRoomA = 'test-room-alpha';
  const testRoomB = 'test-room-beta';

  const cleanTestDirs = () => {
    [testRoomA, testRoomB].forEach((roomId) => {
      const roomDir = path.join(baseSavesDir, roomId);
      if (fs.existsSync(roomDir)) {
        fs.rmSync(roomDir, { recursive: true, force: true });
      }
    });
  };

  before(() => {
    cleanTestDirs();
  });

  after(() => {
    cleanTestDirs();
  });

  it('sanitizeRoomId removes invalid characters and limits length', () => {
    assert.strictEqual(sanitizeRoomId('My Room 123!@#'), 'my-room-123');
    assert.strictEqual(sanitizeRoomId('../../etc/passwd'), 'etc-passwd');
    assert.strictEqual(sanitizeRoomId(''), 'canvas-default');
    assert.strictEqual(sanitizeRoomId(null), 'canvas-default');
    assert.strictEqual(sanitizeRoomId('A'.repeat(50)).length, 32);
  });

  it('getOrCreateRoom creates and caches registry instances', () => {
    const manager = new RoomManager();
    const reg1 = manager.getOrCreateRoom(testRoomA);
    const reg2 = manager.getOrCreateRoom(testRoomA);
    const regB = manager.getOrCreateRoom(testRoomB);

    assert.ok(reg1);
    assert.strictEqual(reg1, reg2, 'Repeated call for same room should return same cached instance');
    assert.notStrictEqual(reg1, regB, 'Different rooms should return distinct instances');
    assert.strictEqual(reg1.roomId, testRoomA);
    assert.strictEqual(regB.roomId, testRoomB);
  });

  it('isolates user sessions and elements between rooms', () => {
    const manager = new RoomManager();
    const regA = manager.getOrCreateRoom(testRoomA);
    const regB = manager.getOrCreateRoom(testRoomB);

    // Alice joins room A
    const aliceState = regA.joinRoom('socket-alice', 'Alice', '#ff0000');
    assert.strictEqual(regA.users.size, 1);
    assert.strictEqual(regB.users.size, 0);

    // Bob joins room B
    const bobState = regB.joinRoom('socket-bob', 'Bob', '#00ff00');
    assert.strictEqual(regA.users.size, 1);
    assert.strictEqual(regB.users.size, 1);

    // Alice adds element to room A
    const tabA = aliceState.activeTabId;
    regA.createElement(tabA, {
      id: 'shape-1',
      type: 'rectangle',
      x: 100,
      y: 100,
      width: 50,
      height: 50
    });

    assert.strictEqual(regA.tabs.get(tabA).elements.size, 1);
    const tabB = bobState.activeTabId;
    assert.strictEqual(regB.tabs.get(tabB).elements.size, 0);
  });

  it('isolates saves on disk per room', () => {
    const manager = new RoomManager();
    const regA = manager.getOrCreateRoom(testRoomA);
    const regB = manager.getOrCreateRoom(testRoomB);

    const saveRes = regA.saveState('Alpha Save');
    assert.ok(saveRes.id);
    const saveFilePath = path.join(regA.savesDir, `${saveRes.id}.json`);
    assert.ok(fs.existsSync(saveFilePath));
    assert.ok(saveFilePath.includes(testRoomA));

    const savesA = regA.listSaves();
    const savesB = regB.listSaves();

    assert.strictEqual(savesA.length, 1);
    assert.strictEqual(savesB.length, 0, 'Room B should not see saves belonging to Room A');
  });

  it('listRooms accurately aggregates active rooms and disk saves', () => {
    const manager = new RoomManager();
    manager.getOrCreateRoom(testRoomA);
    manager.getOrCreateRoom(testRoomB);

    const roomList = manager.listRooms();
    assert.ok(Array.isArray(roomList));

    const roomA = roomList.find(r => r.id === testRoomA);
    const roomB = roomList.find(r => r.id === testRoomB);

    assert.ok(roomA);
    assert.ok(roomB);
    assert.strictEqual(roomA.hasSave, true);
    assert.strictEqual(roomB.hasSave, false);
  });

  it('removeUser disconnects user and releases locks for specified room', () => {
    const manager = new RoomManager();
    const regA = manager.getOrCreateRoom(testRoomA);

    regA.joinRoom('socket-temp', 'TempUser', '#ffffff');
    const tabId = regA.tabs.keys().next().value;
    regA.createElement(tabId, {
      id: 'shape-lock-1',
      type: 'rectangle',
      x: 10,
      y: 10
    });
    regA.lockElement(tabId, 'shape-lock-1', 'socket-temp');
    assert.strictEqual(regA.tabs.get(tabId).locks.has('shape-lock-1'), true);

    const result = manager.removeUser('socket-temp', testRoomA);
    assert.strictEqual(regA.users.has('socket-temp'), false);
    assert.strictEqual(result.releasedLocks.length, 1);
    assert.strictEqual(result.releasedLocks[0].elementId, 'shape-lock-1');
  });

  it('autosaveAllRooms saves active rooms', () => {
    const manager = new RoomManager();
    const regA = manager.getOrCreateRoom(testRoomA);
    regA.joinRoom('socket-alice', 'Alice', '#ff0000');

    const count = manager.autosaveAllRooms();
    assert.ok(count >= 1);
  });

  it('updates and persists custom grid settings in room registry', () => {
    const manager = new RoomManager();
    const reg = manager.getOrCreateRoom(testRoomA);
    const tabId = reg.tabs.keys().next().value;

    const initial = reg.tabs.get(tabId).roomSettings;
    assert.strictEqual(initial.gridColor, null);
    assert.strictEqual(initial.gridLineWidth, 1);

    const updated = reg.updateRoomSettings(tabId, {
      gridColor: '#38bdf8',
      gridLineWidth: 3,
    });

    assert.strictEqual(updated.gridColor, '#38bdf8');
    assert.strictEqual(updated.gridLineWidth, 3);

    // Also supports gridLineWeight alias
    const updatedAlias = reg.updateRoomSettings(tabId, {
      gridLineWeight: 5,
    });
    assert.strictEqual(updatedAlias.gridLineWidth, 5);
  });

  it('manages nested folders, validates moves, and promotes children on non-cascading delete', () => {
    const manager = new RoomManager();
    const reg = manager.getOrCreateRoom(testRoomA);

    // 1. Create root folder
    const rootFolder = reg.createFolder({ id: 'f-root', name: 'Root Folder', parentId: null });
    assert.strictEqual(rootFolder.parentId, null);

    // 2. Create nested child folder
    const subFolder = reg.createFolder({ id: 'f-sub', name: 'Sub Folder', parentId: 'f-root' });
    assert.strictEqual(subFolder.parentId, 'f-root');

    // 3. Move folder: cycle prevention rejects moving root into its own child
    const cycleMove = reg.moveFolder('f-root', 'f-sub');
    assert.strictEqual(cycleMove, null, 'Cycle move should be rejected');

    // 4. Create an asset inside subFolder and inside rootFolder
    reg.createAsset({ id: 'asset-1', name: 'Asset 1', url: '/uploads/a1.png', folderId: 'f-sub' });
    reg.createAsset({ id: 'asset-2', name: 'Asset 2', url: '/uploads/a2.png', folderId: 'f-root' });

    // 5. Create another folder at root level with duplicate name to test collision resolution
    reg.createFolder({ id: 'f-other', name: 'Sub Folder', parentId: null });

    // 6. Delete root folder: non-cascading promotion
    const delResult = reg.deleteFolder('f-root');
    assert.strictEqual(delResult.success, true);
    assert.strictEqual(delResult.deletedFolderId, 'f-root');
    assert.strictEqual(delResult.fallbackParentId, null);

    // Promoted subFolder should now have parentId null, and name renamed with suffix (1) because 'Sub Folder' already exists at root!
    const promoted = reg.folders.get('f-sub');
    assert.ok(promoted);
    assert.strictEqual(promoted.parentId, null);
    assert.strictEqual(promoted.name, 'Sub Folder (1)');

    // Direct assets in f-root should now have folderId null
    assert.strictEqual(reg.assets.get('asset-2').folderId, null);
    // Asset in f-sub remains in f-sub
    assert.strictEqual(reg.assets.get('asset-1').folderId, 'f-sub');
  });

  it('persists and restores folder hierarchy on save and load', () => {
    const manager = new RoomManager();
    const reg = manager.getOrCreateRoom(testRoomA);

    reg.createFolder({ id: 'p-1', name: 'Parent', parentId: null });
    reg.createFolder({ id: 'c-1', name: 'Child', parentId: 'p-1' });

    const saveRes = reg.saveState('Hierarchy Save');
    assert.ok(saveRes.id);

    // Clear and reload state
    reg.folders.clear();
    assert.strictEqual(reg.folders.size, 0);

    const loaded = reg.loadState(saveRes.id);
    assert.strictEqual(loaded, true);
    assert.strictEqual(reg.folders.size, 2);
    assert.strictEqual(reg.folders.get('p-1').parentId, null);
    assert.strictEqual(reg.folders.get('c-1').parentId, 'p-1');
  });

  it('reassigns users whose activeTabId is absent after loadState', () => {
    const manager = new RoomManager();
    const reg = manager.getOrCreateRoom(testRoomA);

    const saveRes = reg.saveState('Baseline Save');
    assert.ok(saveRes.id);

    reg.createTab('temp-board', 'Temp Board');
    const userState = reg.joinRoom('sock-load-test', 'Loader', '#3b82f6');
    reg.switchUserTab('sock-load-test', 'temp-board');
    assert.strictEqual(reg.users.get('sock-load-test').activeTabId, 'temp-board');

    const loaded = reg.loadState(saveRes.id);
    assert.strictEqual(loaded, true);
    assert.strictEqual(reg.tabs.has('temp-board'), false);
    const firstLoadedTabId = reg.tabs.keys().next().value;
    assert.strictEqual(reg.users.get('sock-load-test').activeTabId, firstLoadedTabId);
    assert.ok(userState);
  });

  it('sanitizes dangling asset folderId references in createAsset, moveAsset, and loadState', () => {
    const manager = new RoomManager();
    const reg = manager.getOrCreateRoom(testRoomA);

    reg.createFolder({ id: 'valid-folder', name: 'Valid Folder', parentId: null });
    const createdValid = reg.createAsset({
      id: 'asset-valid',
      name: 'Valid',
      url: '/uploads/valid.png',
      folderId: 'valid-folder',
    });
    const createdDangling = reg.createAsset({
      id: 'asset-dangling',
      name: 'Dangling',
      url: '/uploads/dangling.png',
      folderId: 'deleted-folder',
    });

    assert.strictEqual(createdValid.folderId, 'valid-folder');
    assert.strictEqual(createdDangling.folderId, null);

    const movedToMissing = reg.moveAsset('asset-valid', 'missing-folder');
    assert.strictEqual(movedToMissing.folderId, null);

    const movedBack = reg.moveAsset('asset-valid', 'valid-folder');
    assert.strictEqual(movedBack.folderId, 'valid-folder');

    reg.assets.set('asset-corrupt', {
      id: 'asset-corrupt',
      name: 'Corrupt',
      url: '/uploads/corrupt.png',
      folderId: 'ghost-folder',
    });
    const saveRes = reg.saveState('Dangling Asset Save');
    const loaded = reg.loadState(saveRes.id);
    assert.strictEqual(loaded, true);
    assert.strictEqual(reg.assets.get('asset-valid').folderId, 'valid-folder');
    assert.strictEqual(reg.assets.get('asset-corrupt').folderId, null);
  });

  it('prevents updating or deleting board-locked elements unless explicitly unlocking', () => {
    const manager = new RoomManager();
    const reg = manager.getOrCreateRoom(testRoomA);
    const defaultTabId = reg.tabs.keys().next().value;

    reg.createElement(defaultTabId, {
      id: 'el-locked-1',
      type: 'rectangle',
      x: 10,
      y: 20,
      width: 100,
      height: 100,
      properties: { locked: true, fill: '#3b82f6' },
    });

    const rejectedMove = reg.updateElement(defaultTabId, 'el-locked-1', { x: 99 }, 'sock-1');
    assert.strictEqual(rejectedMove, null);
    assert.strictEqual(reg.tabs.get(defaultTabId).elements.get('el-locked-1').x, 10);

    const rejectedReplace = reg.updateElement(
      defaultTabId,
      'el-locked-1',
      { x: 99, properties: { fill: '#ef4444' }, replaceProperties: true },
      'sock-1'
    );
    assert.strictEqual(rejectedReplace, null);
    assert.strictEqual(reg.tabs.get(defaultTabId).elements.get('el-locked-1').properties.locked, true);

    const rejectedDelete = reg.deleteElement(defaultTabId, 'el-locked-1', 'sock-1');
    assert.strictEqual(rejectedDelete, false);
    assert.strictEqual(reg.tabs.get(defaultTabId).elements.has('el-locked-1'), true);

    const unlocked = reg.updateElement(
      defaultTabId,
      'el-locked-1',
      { properties: { locked: false } },
      'sock-1'
    );
    assert.ok(unlocked);
    assert.strictEqual(unlocked.properties.locked, false);

    const deletedAfterUnlock = reg.deleteElement(defaultTabId, 'el-locked-1', 'sock-1');
    assert.strictEqual(deletedAfterUnlock, true);
  });

  it('prevents createElement from overwriting an existing element or stripping its lock', () => {
    const manager = new RoomManager();
    const reg = manager.getOrCreateRoom(testRoomA);
    const defaultTabId = reg.tabs.keys().next().value;

    const original = reg.createElement(defaultTabId, {
      id: 'el-existing-1',
      type: 'rectangle',
      x: 40,
      y: 60,
      width: 100,
      height: 100,
      properties: { locked: true, fill: '#10b981' },
    });
    assert.ok(original);

    const duplicateAttempt = reg.createElement(defaultTabId, {
      id: 'el-existing-1',
      type: 'rectangle',
      x: 200,
      y: 300,
      width: 50,
      height: 50,
      properties: { locked: false, fill: '#ef4444' },
    });
    assert.strictEqual(duplicateAttempt, null);

    const preserved = reg.tabs.get(defaultTabId).elements.get('el-existing-1');
    assert.strictEqual(preserved.x, 40);
    assert.strictEqual(preserved.properties.locked, true);
    assert.strictEqual(preserved.properties.fill, '#10b981');
  });

  it('rejects unroomed sockets across element, tab, and save handlers instead of mutating canvas-default', () => {
    const listeners = {};
    const mockSocket = {
      id: 'lobby-sock-1',
      roomId: null,
      room: null,
      on(evt, handler) {
        listeners[evt] = handler;
      },
      to() {
        return { emit() {} };
      },
    };
    const mockIo = {
      emit() {},
      to() {
        return { emit() {} };
      },
    };
    let getOrCreateCount = 0;
    const mockRoomManager = {
      getOrCreateRoom() {
        getOrCreateCount += 1;
        throw new Error('Should not resolve a room registry for unroomed sockets');
      },
      listRooms() {
        return [];
      },
    };

    registerElementHandlers(mockIo, mockSocket, mockRoomManager);
    registerTabHandlers(mockIo, mockSocket, mockRoomManager);
    registerSaveHandlers(mockIo, mockSocket, mockRoomManager);

    const results = [];
    listeners[EVENTS.ELEMENT_CREATE](
      { element: { id: 'el-lobby', type: 'rectangle', x: 0, y: 0 }, tabId: 'tab-default' },
      (res) => results.push(res)
    );
    listeners[EVENTS.TAB_CREATE]({ tabId: 'tab-2', name: 'Leak' }, (res) => results.push(res));
    listeners[EVENTS.SAVE_LIST]((res) => results.push(res));
    listeners[EVENTS.SAVE_CREATE]({ name: 'Leak Save' }, (res) => results.push(res));

    assert.strictEqual(getOrCreateCount, 0);
    assert.strictEqual(results.length, 4);
    results.forEach((res) => {
      assert.deepStrictEqual(res, { success: false, error: 'Not in a room.' });
    });
  });

  it('deleteElementsDetailed separates deletedIds, missingIds, boardLockedIds, and lockedByOtherIds', () => {
    const manager = new RoomManager();
    const reg = manager.getOrCreateRoom(testRoomA);
    const defaultTabId = reg.tabs.keys().next().value;

    reg.createElement(defaultTabId, {
      id: 'el-ok',
      type: 'path',
      x: 0,
      y: 0,
      width: 20,
      height: 20,
      properties: {},
    });
    reg.createElement(defaultTabId, {
      id: 'el-board-locked',
      type: 'path',
      x: 10,
      y: 10,
      width: 20,
      height: 20,
      properties: { locked: true },
    });
    reg.createElement(defaultTabId, {
      id: 'el-other-locked',
      type: 'path',
      x: 20,
      y: 20,
      width: 20,
      height: 20,
      properties: {},
    });
    reg.lockElement(defaultTabId, 'el-other-locked', 'sock-other');

    const result = reg.deleteElementsDetailed(
      defaultTabId,
      ['el-ok', 'el-missing', 'el-board-locked', 'el-other-locked'],
      'sock-requester'
    );

    assert.deepStrictEqual(result, {
      deletedIds: ['el-ok'],
      missingIds: ['el-missing'],
      boardLockedIds: ['el-board-locked'],
      lockedByOtherIds: ['el-other-locked'],
    });
  });
});
