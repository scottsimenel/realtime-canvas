import { describe, expect, test, vi, beforeEach } from 'vitest';

const hookRefs = [];
let hookRefCursor = 0;
let pendingEffects = [];

vi.mock('react', () => ({
  useCallback: (fn) => fn,
  useMemo: (fn) => fn(),
  useState: (init) => [typeof init === 'function' ? init() : init, vi.fn()],
  useRef: (init) => {
    const idx = hookRefCursor++;
    if (!(idx in hookRefs)) {
      hookRefs[idx] = { current: init };
    }
    return hookRefs[idx];
  },
  useEffect: (fn) => {
    pendingEffects.push(fn);
  },
  createContext: () => ({}),
  useContext: () => null,
}));

function beginHookRender() {
  hookRefCursor = 0;
  pendingEffects = [];
}

function flushHookEffects() {
  const prevWindow = globalThis.window;
  if (!prevWindow) {
    globalThis.window = { addEventListener: vi.fn(), removeEventListener: vi.fn() };
  }
  try {
    for (const effectFn of pendingEffects) {
      effectFn();
    }
  } finally {
    if (!prevWindow) {
      delete globalThis.window;
    }
  }
}

import { useSelectionActions } from '../useSelectionActions.js';
import { EVENTS } from '../../../../../shared/protocol.js';

const mockSocketListeners = new Map();
const mockSocket = {
  connected: true,
  id: 'user-1',
  on: vi.fn((event, handler) => {
    if (!mockSocketListeners.has(event)) mockSocketListeners.set(event, new Set());
    mockSocketListeners.get(event).add(handler);
  }),
  once: vi.fn((event, handler) => {
    if (!mockSocketListeners.has(event)) mockSocketListeners.set(event, new Set());
    mockSocketListeners.get(event).add(handler);
  }),
  off: vi.fn((event, handler) => {
    mockSocketListeners.get(event)?.delete(handler);
  }),
  emit: vi.fn(),
  trigger(event, ...args) {
    for (const handler of [...(mockSocketListeners.get(event) || [])]) {
      handler(...args);
    }
  },
};

vi.mock('../../../lib/socket.js', () => ({
  getSocket: () => mockSocket,
}));

let mockTabs = [];
let mockActiveTabId = 'tab-1';
let mockLocks = {};
let mockSelectedElementIds = [];
let mockIsInspectorFocused = false;
const mockInspectorLockRef = { current: false };
const mockOriginalInspectorElementsRef = { current: [] };
const mockCanvasActiveLockIdsRef = { current: { tabId: null, ids: new Set() } };

const mockTabsRef = {
  get current() {
    return mockTabs;
  },
  set current(val) {
    mockTabs = val;
  },
};
const mockSetTabs = vi.fn((updater) => {
  mockTabs = typeof updater === 'function' ? updater(mockTabs) : updater;
});
const mockSetLocks = vi.fn((updater) => {
  mockLocks = typeof updater === 'function' ? updater(mockLocks) : updater;
  mockTabs = mockTabs.map((t) => (t.id === mockActiveTabId ? { ...t, locks: mockLocks } : t));
});
const mockSetSelectedElementIds = vi.fn((updater) => {
  mockSelectedElementIds = typeof updater === 'function' ? updater(mockSelectedElementIds) : updater;
});
const mockSetIsInspectorFocused = vi.fn((val) => {
  mockIsInspectorFocused = val;
});
const mockPushHistoryAction = vi.fn();
const mockNotify = vi.fn();
const mockConfirm = vi.fn();

vi.mock('../../../state/canvasStore.js', () => ({
  useCanvasStore: () => ({
    setTabs: mockSetTabs,
    tabsRef: mockTabsRef,
    activeTabId: mockActiveTabId,
    elements: mockTabs.find((t) => t.id === mockActiveTabId)?.elements || [],
    locks: mockLocks,
    setLocks: mockSetLocks,
  }),
}));

vi.mock('../../../state/selectionStore.js', () => ({
  useSelectionStore: () => ({
    selectedElementIds: mockSelectedElementIds,
    setSelectedElementIds: mockSetSelectedElementIds,
    isInspectorFocused: mockIsInspectorFocused,
    setIsInspectorFocused: mockSetIsInspectorFocused,
    inspectorLockRef: mockInspectorLockRef,
    originalInspectorElementsRef: mockOriginalInspectorElementsRef,
    canvasActiveLockIdsRef: mockCanvasActiveLockIdsRef,
  }),
}));

vi.mock('../../../state/historyStore.js', () => ({
  useHistoryStore: () => ({
    pushHistoryAction: mockPushHistoryAction,
  }),
}));

vi.mock('../../../state/notificationStore.js', () => ({
  useNotificationStore: () => ({
    notify: mockNotify,
    confirm: mockConfirm,
  }),
}));

describe('useSelectionActions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hookRefs.length = 0;
    hookRefCursor = 0;
    pendingEffects = [];
    mockSocket.connected = true;
    mockActiveTabId = 'tab-1';
    mockLocks = {};
    mockSelectedElementIds = ['el-1'];
    mockIsInspectorFocused = false;
    mockInspectorLockRef.current = false;
    mockOriginalInspectorElementsRef.current = [];
    mockTabs = [
      {
        id: 'tab-1',
        name: 'Main Board',
        locks: mockLocks,
        elements: [
          {
            id: 'el-1',
            type: 'rectangle',
            x: 10,
            y: 20,
            width: 100,
            height: 80,
            properties: { rotation: 0, fillOpacity: 1 },
          },
        ],
      },
    ];
  });

  test('stale ELEMENT_LOCK ack after fast-tabbing does not unlock an actively wanted element', () => {
    const lockAcks = [];
    mockSocket.emit.mockImplementation((event, payload, ack) => {
      if (event === EVENTS.ELEMENT_LOCK) {
        lockAcks.push(ack);
      }
    });

    const { handleStartInspectorTransform, handleEndInspectorTransform } = useSelectionActions({ id: 'user-1' });

    handleStartInspectorTransform();
    handleEndInspectorTransform({ source: 'focus' });
    handleStartInspectorTransform();

    expect(lockAcks).toHaveLength(2);
    lockAcks[0]({ success: true, lockedIds: ['el-1'] });

    expect(mockSocket.emit).not.toHaveBeenCalledWith(
      EVENTS.ELEMENT_UNLOCK,
      expect.anything()
    );

    lockAcks[1]({ success: true, lockedIds: ['el-1'] });
    expect(mockLocks['el-1']).toBe('user-1');
  });

  test('pending finalizeSession preserves lock held/wanted by next focused input while recording history', async () => {
    let firstUpdateAck = null;
    mockSocket.emit.mockImplementation((event, _payload, ack) => {
      if (event === EVENTS.ELEMENT_LOCK) {
        ack?.({ success: true, lockedIds: ['el-1'] });
      } else if (event === EVENTS.ELEMENT_UPDATE) {
        firstUpdateAck = ack;
      }
    });

    const {
      handleStartInspectorTransform,
      handleEndInspectorTransform,
      handleInspectorChange,
    } = useSelectionActions({ id: 'user-1' });

    handleStartInspectorTransform();
    handleInspectorChange({ width: 150 });
    handleEndInspectorTransform({ source: 'focus' });

    // User immediately tabs to the next input before the first ELEMENT_UPDATE ack resolves
    handleStartInspectorTransform();
    expect(mockLocks['el-1']).toBe('user-1');

    firstUpdateAck?.({ success: true });
    await Promise.resolve();
    await Promise.resolve();

    expect(mockLocks['el-1']).toBe('user-1');
    expect(mockSocket.emit).not.toHaveBeenCalledWith(
      EVENTS.ELEMENT_UNLOCK,
      expect.anything()
    );
    expect(mockPushHistoryAction).toHaveBeenCalledTimes(1);
    expect(mockPushHistoryAction.mock.calls[0][0].elementsBefore[0].width).toBe(100);
    expect(mockPushHistoryAction.mock.calls[0][0].elementsAfter[0].width).toBe(150);
  });

  test('direct input-to-slider transition keeps slider locked and groups slider drag into one undo entry', async () => {
    mockSocket.emit.mockImplementation((_event, _payload, ack) => {
      ack?.({ success: true, lockedIds: ['el-1'] });
    });

    const {
      handleStartInspectorTransform,
      handleEndInspectorTransform,
      handleInspectorChange,
    } = useSelectionActions({ id: 'user-1' });

    // Input focused first
    handleStartInspectorTransform();
    // User presses slider before blur fires, then late blur fires
    handleStartInspectorTransform({ isSlider: true });
    handleEndInspectorTransform({ source: 'focus' });

    // Intermediate slider ticks should not push individual undo actions
    handleInspectorChange({ properties: { fillOpacity: 0.8 } });
    handleInspectorChange({ properties: { fillOpacity: 0.5 } });
    expect(mockLocks['el-1']).toBe('user-1');
    expect(mockPushHistoryAction).not.toHaveBeenCalled();

    // Ending slider drag unlocks once and pushes one grouped transform action
    handleEndInspectorTransform();
    await Promise.resolve();
    await Promise.resolve();

    expect(mockLocks['el-1']).toBeUndefined();
    expect(mockSocket.emit).toHaveBeenCalledWith(EVENTS.ELEMENT_UNLOCK, {
      elementIds: ['el-1'],
      tabId: 'tab-1',
    });
    expect(mockPushHistoryAction).toHaveBeenCalledTimes(1);
    expect(mockPushHistoryAction.mock.calls[0][0].elementsBefore[0].properties.fillOpacity).toBe(1);
    expect(mockPushHistoryAction.mock.calls[0][0].elementsAfter[0].properties.fillOpacity).toBe(0.5);
  });

  test('failed inspector update rollback after switching tabs restores originating tab without overwriting it with current tab elements', async () => {
    mockTabs.push({
      id: 'tab-2',
      name: 'Second Board',
      locks: {},
      elements: [
        {
          id: 'el-2',
          type: 'circle',
          x: 50,
          y: 60,
          width: 40,
          height: 40,
          properties: { rotation: 0, fillOpacity: 1 },
        },
      ],
    });

    let updateAck = null;
    mockSocket.emit.mockImplementation((event, _payload, ack) => {
      if (event === EVENTS.ELEMENT_UPDATE) {
        updateAck = ack;
      }
    });

    beginHookRender();
    const { handleInspectorChange } = useSelectionActions({ id: 'user-1' });
    flushHookEffects();
    handleInspectorChange({ width: 222 });
    expect(mockTabs.find((t) => t.id === 'tab-1').elements[0].width).toBe(222);

    // Switch to tab-2 before tab-1's ELEMENT_UPDATE settles (updating elementsRef.current to tab-2's elements)
    mockActiveTabId = 'tab-2';
    mockSelectedElementIds = ['el-2'];
    beginHookRender();
    useSelectionActions({ id: 'user-1' });
    flushHookEffects();

    // Trigger failure ack for tab-1's update
    updateAck?.({ success: false, error: 'Server rejected' });

    const tab1 = mockTabs.find((t) => t.id === 'tab-1');
    const tab2 = mockTabs.find((t) => t.id === 'tab-2');
    expect(tab1.elements).toHaveLength(1);
    expect(tab1.elements[0].id).toBe('el-1');
    expect(tab1.elements[0].width).toBe(100);
    expect(tab2.elements).toHaveLength(1);
    expect(tab2.elements[0].id).toBe('el-2');
  });

  test('DISCONNECT and ROOM_STATE_LOADED reset orphaned isSliderDragRef and hasPendingLockRef', async () => {
    mockSocketListeners.clear();
    mockSocket.emit.mockImplementation((event, _payload, ack) => {
      if (event === EVENTS.ELEMENT_LOCK) {
        ack?.({ success: true, lockedIds: ['el-1'] });
      } else if (event === EVENTS.ELEMENT_UPDATE) {
        ack?.({ success: true });
      }
    });

    beginHookRender();
    const first = useSelectionActions({ id: 'user-1' });
    flushHookEffects();

    // Start slider drag and receive ROOM_STATE_LOADED mid-drag
    first.handleStartInspectorTransform({ isSlider: true });
    expect(mockLocks['el-1']).toBe('user-1');

    mockSocket.trigger(EVENTS.ROOM_STATE_LOADED, {});
    expect(mockIsInspectorFocused).toBe(false);

    // Subsequent focus edit + blur should NOT be swallowed by stale isSliderDragRef
    first.handleStartInspectorTransform();
    first.handleInspectorChange({ width: 140 });
    first.handleEndInspectorTransform({ source: 'focus' });

    await Promise.resolve();
    await Promise.resolve();

    expect(mockSocket.emit).toHaveBeenCalledWith(EVENTS.ELEMENT_UNLOCK, {
      elementIds: ['el-1'],
      tabId: 'tab-1',
    });

    // Pending lock before DISCONNECT should reset hasPendingLockRef so later ungrouped changes push Undo
    mockSocket.emit.mockImplementationOnce(() => {}); // withhold lock ack
    first.handleStartInspectorTransform();
    mockSocket.trigger(EVENTS.DISCONNECT);
    mockSocket.emit.mockImplementation((event, _payload, ack) => {
      ack?.({ success: true });
    });

    const historyCallsBefore = mockPushHistoryAction.mock.calls.length;
    first.handleInspectorChange({ width: 175 });
    expect(mockPushHistoryAction.mock.calls.length).toBe(historyCallsBefore + 1);
  });

  test('blur-to-canvas drag handoff preserves canvas drag lock and fails fast offline in handleClearDrawings', async () => {
    mockCanvasActiveLockIdsRef.current = { tabId: null, ids: new Set() };
    mockSocket.emit.mockImplementation((event, _payload, ack) => {
      if (event === EVENTS.ELEMENT_LOCK) {
        ack?.({ success: true, lockedIds: ['el-1'] });
      } else if (event === EVENTS.ELEMENT_UPDATE) {
        ack?.({ success: true });
      }
    });

    beginHookRender();
    const actions = useSelectionActions({ id: 'user-1' });
    flushHookEffects();

    actions.handleStartInspectorTransform();
    actions.handleInspectorChange({ width: 160 });

    // Simulate pointerdown on canvas grabbing el-1 right as inspector input blurs
    mockCanvasActiveLockIdsRef.current = { tabId: 'tab-1', ids: new Set(['el-1']) };
    actions.handleEndInspectorTransform({ source: 'focus' });

    await Promise.resolve();
    await Promise.resolve();

    expect(mockSocket.emit).not.toHaveBeenCalledWith(EVENTS.ELEMENT_UNLOCK, expect.anything());
    expect(mockLocks['el-1']).toBe('user-1');

    // handleClearDrawings fails fast offline without opening confirm dialog
    mockCanvasActiveLockIdsRef.current = { tabId: null, ids: new Set() };
    mockSocket.connected = false;
    mockConfirm.mockClear();
    mockNotify.mockClear();
    await actions.handleClearDrawings();
    expect(mockConfirm).not.toHaveBeenCalled();
    expect(mockNotify).toHaveBeenCalledWith({
      type: 'warning',
      message: 'Offline — waiting to reconnect.',
    });
  });

  test('sequential functional updates and immediate handleToggleSelectionLock preserve fresh properties without stale overwrites', () => {
    mockTabs = [
      {
        id: 'tab-1',
        name: 'Main',
        elements: [
          {
            id: 'el-1',
            type: 'rectangle',
            width: 100,
            height: 100,
            properties: {
              fill: '#3b82f6',
              tooltip: { enabled: true, title: 'Old Name', trackers: [{ id: 't1', label: 'HP', value: 10, max: 10 }], stats: [] },
            },
          },
        ],
        locks: {},
      },
    ];
    mockActiveTabId = 'tab-1';
    mockSelectedElementIds = ['el-1'];
    mockSocket.emit.mockImplementation((_evt, _payload, ack) => ack?.({ success: true }));

    beginHookRender();
    const actions = useSelectionActions({ id: 'user-1' });
    flushHookEffects();

    // Two functional updates fired in the same render task before React re-renders
    actions.handleInspectorChange((el) => ({
      properties: { tooltip: { ...(el.properties?.tooltip || {}), title: 'Boss Token' } },
    }));
    actions.handleInspectorChange((el) => ({
      properties: {
        tooltip: {
          ...(el.properties?.tooltip || {}),
          trackers: (el.properties?.tooltip?.trackers || []).map((t) =>
            t.id === 't1' ? { ...t, value: t.value - 1 } : t
          ),
        },
      },
    }));

    // Lock immediately before React re-renders with updated `elements`
    mockSocket.emit.mockClear();
    actions.handleToggleSelectionLock('el-1');

    const lockCall = mockSocket.emit.mock.calls.find(([evt]) => evt === EVENTS.ELEMENT_UPDATE);
    expect(lockCall[1].batch).toEqual([
      { elementId: 'el-1', updates: { properties: { locked: true } } },
    ]);

    const updatedEl = mockTabs[0].elements[0];
    expect(updatedEl.properties.tooltip.title).toBe('Boss Token');
    expect(updatedEl.properties.tooltip.trackers[0].value).toBe(9);
    expect(updatedEl.properties.locked).toBe(true);
  });

  test('cross-section rename-to-inspector focus reads updated tabsRef instead of stale elementsRef', async () => {
    mockTabs = [
      {
        id: 'tab-1',
        name: 'Main',
        elements: [
          {
            id: 'el-1',
            type: 'rectangle',
            width: 100,
            height: 100,
            properties: {
              tooltip: { enabled: true, title: 'Old Name', trackers: [], stats: [] },
            },
          },
        ],
        locks: {},
      },
    ];
    mockTabsRef.current = mockTabs;
    mockActiveTabId = 'tab-1';
    mockSelectedElementIds = ['el-1'];
    mockSocket.emit.mockImplementation((event, _payload, ack) => {
      if (event === EVENTS.ELEMENT_LOCK) {
        ack?.({ success: true, lockedIds: ['el-1'] });
      } else {
        ack?.({ success: true });
      }
    });

    beginHookRender();
    const actions = useSelectionActions({ id: 'user-1' });
    flushHookEffects();

    // Simulate RightSidebar inline layer rename onBlur running right before Inspector Title onFocus
    mockSetTabs((prev) =>
      prev.map((tab) =>
        tab.id === 'tab-1'
          ? {
              ...tab,
              elements: tab.elements.map((item) =>
                item.id === 'el-1'
                  ? {
                      ...item,
                      properties: {
                        ...item.properties,
                        tooltip: { ...item.properties.tooltip, title: 'Goblin' },
                      },
                    }
                  : item
              ),
            }
          : tab
      )
    );

    mockPushHistoryAction.mockClear();
    actions.handleStartInspectorTransform();
    expect(mockOriginalInspectorElementsRef.current[0].properties.tooltip.title).toBe('Goblin');

    // No-op blur immediately after focus must NOT push a duplicate Undo entry for the rename
    actions.handleEndInspectorTransform({ source: 'focus' });
    await Promise.resolve();
    expect(mockPushHistoryAction).not.toHaveBeenCalled();
  });
});
