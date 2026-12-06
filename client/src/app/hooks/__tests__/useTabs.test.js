import { describe, expect, test, vi, beforeEach } from 'vitest';

vi.mock('react', () => ({
  useCallback: (fn) => fn,
  useMemo: (fn) => fn(),
  useState: (init) => [typeof init === 'function' ? init() : init, vi.fn()],
  useRef: (init) => ({ current: init }),
  useEffect: () => {},
  createContext: () => ({}),
  useContext: () => null,
}));

import { useTabs } from '../useTabs.js';
import { EVENTS } from '../../../../../shared/protocol.js';

const listeners = new Map();
const mockSocket = {
  connected: true,
  id: 'socket-test-123',
  once: vi.fn((event, handler) => {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event).add(handler);
  }),
  off: vi.fn((event, handler) => {
    listeners.get(event)?.delete(handler);
  }),
  emit: vi.fn(),
  trigger(event, ...args) {
    for (const handler of [...(listeners.get(event) || [])]) {
      listeners.get(event)?.delete(handler);
      handler(...args);
    }
  },
};

vi.mock('../../../lib/socket.js', () => ({
  getSocket: () => mockSocket,
}));

let mockTabs = [];
let mockActiveTabId = 'tab-1';
let mockUsers = [];
const mockSetTabs = vi.fn((updater) => {
  mockTabs = typeof updater === 'function' ? updater(mockTabs) : updater;
});
const mockSetActiveTabId = vi.fn((updater) => {
  mockActiveTabId = typeof updater === 'function' ? updater(mockActiveTabId) : updater;
});
const mockSetUsers = vi.fn((updater) => {
  mockUsers = typeof updater === 'function' ? updater(mockUsers) : updater;
});
const mockNotify = vi.fn();
const mockConfirm = vi.fn();
const mockPruneTabHistory = vi.fn();

vi.mock('../../../state/canvasStore.js', () => ({
  useCanvasStore: () => ({
    tabs: mockTabs,
    setTabs: mockSetTabs,
    activeTabId: mockActiveTabId,
    setActiveTabId: mockSetActiveTabId,
  }),
}));

vi.mock('../../../state/notificationStore.js', () => ({
  useNotificationStore: () => ({
    notify: mockNotify,
    confirm: mockConfirm,
  }),
}));

vi.mock('../../../state/historyStore.js', () => ({
  useHistoryStore: () => ({
    pruneTabHistory: mockPruneTabHistory,
  }),
}));

describe('useTabs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listeners.clear();
    mockSocket.connected = true;
    mockTabs = [
      { id: 'tab-1', name: 'Main Board', elements: [], locks: {} },
      { id: 'tab-2', name: 'Dungeon', elements: [{ id: 'el-1' }], locks: {} },
    ];
    mockActiveTabId = 'tab-1';
    mockUsers = [{ id: 'socket-test-123', activeTabId: 'tab-1' }];
    mockConfirm.mockResolvedValue(true);
    mockSocket.emit.mockReset();
  });

  test('handleDeleteTab re-checks socket connection after confirm and aborts with warning when offline', async () => {
    mockConfirm.mockImplementationOnce(async () => {
      mockSocket.connected = false;
      return true;
    });

    const { handleDeleteTab } = useTabs(mockSetUsers);
    await handleDeleteTab('tab-2');

    expect(mockConfirm).toHaveBeenCalledTimes(1);
    expect(mockSocket.emit).not.toHaveBeenCalled();
    expect(mockNotify).toHaveBeenCalledWith({
      type: 'warning',
      message: 'Offline — waiting to reconnect.',
    });
  });

  test('handleDeleteTab warns and ignores late ack if socket disconnects while delete ack is pending', async () => {
    let pendingAck = null;
    mockSocket.emit.mockImplementationOnce((_event, _payload, ack) => {
      pendingAck = ack;
    });

    const { handleDeleteTab } = useTabs(mockSetUsers);
    await handleDeleteTab('tab-2');

    expect(mockSocket.emit).toHaveBeenCalledWith(
      EVENTS.TAB_DELETE,
      { tabId: 'tab-2' },
      expect.any(Function)
    );

    mockSocket.connected = false;
    mockSocket.trigger(EVENTS.DISCONNECT);

    expect(mockNotify).toHaveBeenCalledWith({
      type: 'warning',
      message: 'Offline — waiting to reconnect.',
    });

    pendingAck?.({ success: true });
    expect(mockTabs).toHaveLength(2);
    expect(mockPruneTabHistory).not.toHaveBeenCalled();
  });

  test('handleRenameTab rolls back optimistic rename and warns on mid-ack disconnect', () => {
    let pendingAck = null;
    mockSocket.emit.mockImplementationOnce((_event, _payload, ack) => {
      pendingAck = ack;
    });

    const { handleRenameTab } = useTabs(mockSetUsers);
    handleRenameTab('tab-2', 'Tavern');

    expect(mockTabs.find((t) => t.id === 'tab-2')?.name).toBe('Tavern');

    mockSocket.connected = false;
    mockSocket.trigger(EVENTS.DISCONNECT);

    expect(mockTabs.find((t) => t.id === 'tab-2')?.name).toBe('Dungeon');
    expect(mockNotify).toHaveBeenCalledWith({
      type: 'warning',
      message: 'Offline — waiting to reconnect.',
    });

    pendingAck?.({ success: true });
    expect(mockTabs.find((t) => t.id === 'tab-2')?.name).toBe('Dungeon');
  });

  test('handleSwitchTab rolls back optimistic tab switch and warns on mid-ack disconnect', () => {
    let pendingAck = null;
    mockSocket.emit.mockImplementationOnce((_event, _payload, ack) => {
      pendingAck = ack;
    });

    const { handleSwitchTab } = useTabs(mockSetUsers);
    handleSwitchTab('tab-2');

    expect(mockActiveTabId).toBe('tab-2');
    expect(mockUsers[0].activeTabId).toBe('tab-2');

    mockSocket.connected = false;
    mockSocket.trigger(EVENTS.DISCONNECT);

    expect(mockActiveTabId).toBe('tab-1');
    expect(mockUsers[0].activeTabId).toBe('tab-1');
    expect(mockNotify).toHaveBeenCalledWith({
      type: 'warning',
      message: 'Offline — waiting to reconnect.',
    });

    pendingAck?.({ success: true });
    expect(mockActiveTabId).toBe('tab-1');
  });

  test('handleSwitchTab is a no-op when clicking already-active tab (even offline)', () => {
    mockSocket.connected = false;
    const { handleSwitchTab } = useTabs(mockSetUsers);
    handleSwitchTab('tab-1');

    expect(mockSocket.emit).not.toHaveBeenCalled();
    expect(mockNotify).not.toHaveBeenCalled();
  });

  test('handleCreateTab ignores duplicate clicks while a TAB_CREATE request is in flight', () => {
    let createAck = null;
    mockSocket.emit.mockImplementation((event, _payload, ack) => {
      if (event === EVENTS.TAB_CREATE) {
        createAck = ack;
      } else {
        ack?.({ success: true });
      }
    });

    const { handleCreateTab } = useTabs(mockSetUsers);
    handleCreateTab();
    handleCreateTab();

    expect(mockSocket.emit).toHaveBeenCalledTimes(1);
    createAck?.({ success: true, tab: { id: 'tab-new', name: 'Board 3', elements: [], locks: [] } });

    handleCreateTab();
    expect(mockSocket.emit).toHaveBeenCalledWith(EVENTS.TAB_CREATE, expect.any(Object), expect.any(Function));
  });
});
