import { describe, expect, test, vi, beforeEach } from 'vitest';

// State capture objects
const reactMockValueCapture = { captured: null };
let currentMockStates = {};
let stateIndex = 0;

// Mock React Module
vi.mock('react', () => {
  const mockUseState = (init) => {
    const idx = stateIndex++;
    if (currentMockStates[idx] === undefined) {
      currentMockStates[idx] = typeof init === 'function' ? init() : init;
    }
    const setter = (val) => {
      currentMockStates[idx] = typeof val === 'function' ? val(currentMockStates[idx]) : val;
    };
    return [currentMockStates[idx], setter];
  };

  const mockUseRef = (init) => {
    const idx = stateIndex++;
    if (currentMockStates[idx] === undefined) {
      currentMockStates[idx] = { current: init };
    }
    return currentMockStates[idx];
  };

  return {
    useState: mockUseState,
    useRef: mockUseRef,
    useCallback: (fn) => fn,
    useMemo: (fn) => fn(),
    useEffect: () => {},
    createContext: () => ({}),
    useContext: () => {
      // Return captured value if resolving HistoryContext
      return reactMockValueCapture.captured;
    },
    createElement: (type, props) => {
      if (props && props.value) {
        reactMockValueCapture.captured = props.value;
      }
      return null;
    }
  };
});

// Import the provider
import { HistoryProvider, useHistoryStore } from '../historyStore.js';

// Mock Socket
const mockSocket = {
  connected: true,
  id: 'socket-user-123',
  emit: vi.fn((event, data, callback) => {
    if (callback) {
      callback({ success: true });
    }
  }),
  on: vi.fn(),
  off: vi.fn()
};

vi.mock('../../lib/socket.js', () => ({
  getSocket: () => mockSocket
}));

// Dynamic mocks for cross-store references
let currentActiveTabId = 'tab-default';
let currentSelectedElementIds = [];
const mockSetSelectedElementIds = vi.fn((updateFn) => {
  if (typeof updateFn === 'function') {
    currentSelectedElementIds = updateFn(currentSelectedElementIds);
  } else {
    currentSelectedElementIds = updateFn;
  }
});
vi.mock('../selectionStore.js', () => ({
  useSelectionStore: () => ({
    setSelectedElementIds: mockSetSelectedElementIds
  })
}));

const mockNotify = vi.fn();
vi.mock('../notificationStore.js', () => ({
  useNotificationStore: () => ({
    notify: mockNotify
  })
}));

let currentTabs = [{ id: 'tab-default', elements: [{ id: 'el1', type: 'circle', x: 50, y: 50, properties: {} }] }];
const mockSetTabs = vi.fn((updateFn) => {
  if (typeof updateFn === 'function') {
    currentTabs = updateFn(currentTabs);
  } else {
    currentTabs = updateFn;
  }
});
const mockSetActiveTabId = vi.fn((id) => {
  currentActiveTabId = id;
});
vi.mock('../canvasStore.js', () => ({
  useCanvasStore: () => ({
    setTabs: mockSetTabs,
    activeTabId: currentActiveTabId,
    setActiveTabId: mockSetActiveTabId,
    tabs: currentTabs
  })
}));

describe('historyStore behavioral unit tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    currentMockStates = {};
    stateIndex = 0;
    reactMockValueCapture.captured = null;
    currentActiveTabId = 'tab-default';
    currentSelectedElementIds = [];
    currentTabs = [{ id: 'tab-default', elements: [{ id: 'el1', type: 'circle', x: 50, y: 50, properties: {} }] }];
  });

  const getStoreInstance = () => {
    stateIndex = 0;
    HistoryProvider({ children: null });
    return reactMockValueCapture.captured;
  };

  test('initial state is correct', () => {
    const store = getStoreInstance();
    expect(store.history).toEqual([]);
    expect(store.redoStack).toEqual([]);
  });

  test('pushHistoryAction pushes action and clears redo stack', () => {
    let store = getStoreInstance();
    store.pushHistoryAction({ type: 'create', id: 'act1' });

    store = getStoreInstance();
    expect(store.history.length).toBe(1);
    expect(store.history[0].id).toBe('act1');

    // Manually pollute redoStack to verify it gets cleared on new action
    store.setRedoStack([{ type: 'create', id: 'redo1' }]);
    store = getStoreInstance();
    expect(store.redoStack.length).toBe(1);

    store.pushHistoryAction({ type: 'create', id: 'act2' });
    store = getStoreInstance();
    expect(store.history.length).toBe(2);
    expect(store.history[0].id).toBe('act2');
    expect(store.redoStack.length).toBe(0); // Cleared!
  });

  test('history stack is capped at 50 actions', () => {
    const store = getStoreInstance();
    // Push 55 actions
    for (let i = 1; i <= 55; i++) {
      store.pushHistoryAction({ type: 'create', id: `act-${i}` });
    }
    const updatedStore = getStoreInstance();
    expect(updatedStore.history.length).toBe(50);
    // The oldest pushed should be evicted, so the oldest remaining is act-6
    expect(updatedStore.history[49].id).toBe('act-6');
    expect(updatedStore.history[0].id).toBe('act-55');
  });

  test('handleUndo and handleRedo do nothing when stacks are empty', () => {
    const store = getStoreInstance();
    store.handleUndo();
    expect(mockSocket.emit).not.toHaveBeenCalled();

    store.handleRedo();
    expect(mockSocket.emit).not.toHaveBeenCalled();
  });

  test('active tab switches when action tabId does not match current tabId', () => {
    currentTabs = [
      { id: 'tab-default', elements: [] },
      { id: 'tab-custom', name: 'Board 2', elements: [{ id: 'el1', type: 'circle', x: 50, y: 50 }] },
    ];
    const store = getStoreInstance();
    store.pushHistoryAction({ type: 'create', tabId: 'tab-custom', elements: [{ id: 'el1' }] });
    
    const updatedStore = getStoreInstance();
    updatedStore.handleUndo();

    expect(mockSetActiveTabId).toHaveBeenCalledWith('tab-custom');
    expect(mockSocket.emit).toHaveBeenCalledWith('tab-switch', { tabId: 'tab-custom' });
  });

  test('handleUndo skips and prunes entries whose target board no longer exists', () => {
    const store = getStoreInstance();
    store.pushHistoryAction({ type: 'create', tabId: 'tab-deleted', elements: [{ id: 'el1' }] });

    const updatedStore = getStoreInstance();
    updatedStore.handleUndo();

    expect(mockSetActiveTabId).not.toHaveBeenCalled();
    expect(mockSocket.emit).not.toHaveBeenCalled();
  });

  test('undo and redo round-trip for "create" action', () => {
    const store = getStoreInstance();
    const action = {
      type: 'create',
      tabId: 'tab-default',
      elements: [{ id: 'el1', type: 'circle', x: 50, y: 50 }]
    };
    store.pushHistoryAction(action);

    // Undo
    let currentStore = getStoreInstance();
    currentStore.handleUndo();
    expect(mockSocket.emit).toHaveBeenCalledWith('element-delete', { elementIds: ['el1'], tabId: 'tab-default' }, expect.any(Function));
    
    // Simulate setTabs execution in callback
    expect(mockSetTabs).toHaveBeenCalled();
    expect(mockSetSelectedElementIds).toHaveBeenCalled();

    // Redo
    currentStore = getStoreInstance();
    expect(currentStore.redoStack.length).toBe(1);
    currentStore.handleRedo();
    expect(mockSocket.emit).toHaveBeenCalledWith('element-create', { element: action.elements[0], tabId: 'tab-default' }, expect.any(Function));
    expect(mockSetTabs).toHaveBeenCalledTimes(2);
  });

  test('undo and redo round-trip for "delete" action', () => {
    currentTabs = [{ id: 'tab-default', elements: [] }];
    HistoryProvider({ children: null });
    const store = getStoreInstance();
    const action = {
      type: 'delete',
      tabId: 'tab-default',
      elements: [{ id: 'el1', type: 'circle', x: 50, y: 50 }]
    };
    store.pushHistoryAction(action);

    // Undo
    let currentStore = getStoreInstance();
    currentStore.handleUndo();
    expect(mockSocket.emit).toHaveBeenCalledWith('element-create', { element: action.elements[0], tabId: 'tab-default' }, expect.any(Function));
    expect(mockSetTabs).toHaveBeenCalled();

    // Redo
    currentStore = getStoreInstance();
    currentStore.handleRedo();
    expect(mockSocket.emit).toHaveBeenCalledWith('element-delete', { elementIds: ['el1'], tabId: 'tab-default' }, expect.any(Function));
    expect(mockSetSelectedElementIds).toHaveBeenCalled();
  });

  test('undo and redo round-trip for "transform" action', () => {
    const store = getStoreInstance();
    const action = {
      type: 'transform',
      tabId: 'tab-default',
      elementsBefore: [{ id: 'el1', x: 50, y: 50, width: 20, height: 20, properties: {} }],
      elementsAfter: [{ id: 'el1', x: 100, y: 100, width: 20, height: 20, properties: {} }]
    };
    store.pushHistoryAction(action);

    // Undo
    let currentStore = getStoreInstance();
    currentStore.handleUndo();
    expect(mockSocket.emit).toHaveBeenCalledWith('element-update', {
      batch: [{ elementId: 'el1', updates: { x: 50, y: 50, width: 20, height: 20, properties: {}, replaceProperties: true } }],
      tabId: 'tab-default'
    }, expect.any(Function));
    expect(mockSetTabs).toHaveBeenCalled();

    // Redo
    currentStore = getStoreInstance();
    currentStore.handleRedo();
    expect(mockSocket.emit).toHaveBeenCalledWith('element-update', {
      batch: [{ elementId: 'el1', updates: { x: 100, y: 100, width: 20, height: 20, properties: {}, replaceProperties: true } }],
      tabId: 'tab-default'
    }, expect.any(Function));
  });

  test('undo and redo round-trip for "erase" action', () => {
    currentTabs = [
      { id: 'tab-default', elements: [{ id: 'el2', type: 'circle', x: 100, y: 100, properties: {} }] },
    ];
    HistoryProvider({ children: null });

    const store = getStoreInstance();
    const action = {
      type: 'erase',
      tabId: 'tab-default',
      elementsBefore: [{ id: 'el1', type: 'circle', x: 50, y: 50 }],
      elementsAfter: [{ id: 'el2', type: 'circle', x: 100, y: 100 }]
    };
    store.pushHistoryAction(action);

    // Undo
    let currentStore = getStoreInstance();
    currentStore.handleUndo();
    expect(mockSocket.emit).toHaveBeenCalledWith('element-delete', { elementIds: ['el2'], tabId: 'tab-default' }, expect.any(Function));
    expect(mockSocket.emit).toHaveBeenCalledWith('element-create', { element: action.elementsBefore[0], tabId: 'tab-default' }, expect.any(Function));
    expect(mockSetTabs).toHaveBeenCalled();

    // Redo
    currentStore = getStoreInstance();
    currentStore.handleRedo();
    expect(mockSocket.emit).toHaveBeenCalledWith('element-delete', { elementIds: ['el1'], tabId: 'tab-default' }, expect.any(Function));
    expect(mockSocket.emit).toHaveBeenCalledWith('element-create', { element: action.elementsAfter[0], tabId: 'tab-default' }, expect.any(Function));
  });

  test('handleUndo drops stale entry when target element was removed remotely without jamming earlier undo', () => {
    const store = getStoreInstance();
    store.pushHistoryAction({
      type: 'transform',
      tabId: 'tab-default',
      elementsBefore: [{ id: 'el1', x: 10, y: 10, width: 20, height: 20, properties: {} }],
      elementsAfter: [{ id: 'el1', x: 50, y: 50, width: 20, height: 20, properties: {} }],
    });
    store.pushHistoryAction({
      type: 'create',
      tabId: 'tab-default',
      elements: [{ id: 'el-gone', type: 'circle', x: 0, y: 0, properties: {} }],
    });

    let currentStore = getStoreInstance();
    expect(currentStore.history.length).toBe(2);
    currentStore.handleUndo();

    currentStore = getStoreInstance();
    expect(currentStore.history.length).toBe(1);
    expect(currentStore.history[0].type).toBe('transform');
    expect(mockSocket.emit).not.toHaveBeenCalled();
  });

  test('handleUndo restores action to history if socket disconnects before ack arrives', () => {
    let disconnectHandler = null;
    mockSocket.on.mockImplementationOnce((event, handler) => {
      if (event === 'disconnect') disconnectHandler = handler;
    });
    mockSocket.emit.mockImplementationOnce(() => {
      // Simulate pending server ack that never resolves before disconnect
    });

    const store = getStoreInstance();
    store.pushHistoryAction({
      type: 'create',
      tabId: 'tab-default',
      elements: [{ id: 'el1', type: 'circle', x: 50, y: 50 }],
    });

    let currentStore = getStoreInstance();
    currentStore.handleUndo();

    currentStore = getStoreInstance();
    expect(currentStore.history.length).toBe(0);
    expect(currentStore.redoStack.length).toBe(1);

    disconnectHandler();

    currentStore = getStoreInstance();
    expect(currentStore.history.length).toBe(1);
    expect(currentStore.redoStack.length).toBe(0);
  });

  test('undo and redo round-trip for "reorder" action', () => {
    const store = getStoreInstance();
    const action = {
      type: 'reorder',
      tabId: 'tab-default',
      orderedIdsBefore: ['el1', 'el2'],
      orderedIdsAfter: ['el2', 'el1']
    };
    store.pushHistoryAction(action);

    // Undo
    let currentStore = getStoreInstance();
    currentStore.handleUndo();
    expect(mockSocket.emit).toHaveBeenCalledWith('elements-reorder', { orderedIds: ['el1', 'el2'], tabId: 'tab-default' }, expect.any(Function));
    expect(mockSetTabs).toHaveBeenCalled();

    // Redo
    currentStore = getStoreInstance();
    currentStore.handleRedo();
    expect(mockSocket.emit).toHaveBeenCalledWith('elements-reorder', { orderedIds: ['el2', 'el1'], tabId: 'tab-default' }, expect.any(Function));
  });

  test('undo "delete" action with _layerIndex restores element at original layer index', () => {
    // Setup initial tabs with [elA, elB]
    currentTabs = [{
      id: 'tab-default',
      elements: [
        { id: 'elA', type: 'rectangle', x: 0, y: 0 },
        { id: 'elB', type: 'circle', x: 10, y: 10 }
      ]
    }];

    const store = getStoreInstance();
    // Action where elMiddle had _layerIndex: 1
    const action = {
      type: 'delete',
      tabId: 'tab-default',
      elements: [{ id: 'elMiddle', type: 'star', x: 5, y: 5, _layerIndex: 1 }]
    };
    store.pushHistoryAction(action);

    const currentStore = getStoreInstance();
    currentStore.handleUndo();

    // Verify element-create was emitted with clean element (no _layerIndex)
    expect(mockSocket.emit).toHaveBeenCalledWith(
      'element-create',
      { element: { id: 'elMiddle', type: 'star', x: 5, y: 5 }, tabId: 'tab-default' },
      expect.any(Function)
    );

    // Verify element was inserted at index 1 between elA and elB
    const updatedTab = currentTabs.find(t => t.id === 'tab-default');
    expect(updatedTab.elements.map(e => e.id)).toEqual(['elA', 'elMiddle', 'elB']);
  });

  test('undo and redo for "transform" action preserves element type and nested properties', () => {
    const store = getStoreInstance();
    const action = {
      type: 'transform',
      tabId: 'tab-default',
      elementsBefore: [{
        id: 'el1',
        type: 'rectangle',
        x: 50,
        y: 50,
        width: 100,
        height: 80,
        properties: { fill: '#ff0000', strokeWidth: 2, tooltip: { title: 'Chest' } }
      }],
      elementsAfter: [{
        id: 'el1',
        type: 'circle',
        x: 50,
        y: 50,
        width: 120,
        height: 120,
        properties: { fill: '#00ff00', strokeWidth: 4, tooltip: { title: 'Mimic' } }
      }]
    };
    store.pushHistoryAction(action);

    // Undo: should emit updates with type 'rectangle' and original properties
    let currentStore = getStoreInstance();
    currentStore.handleUndo();
    expect(mockSocket.emit).toHaveBeenCalledWith('element-update', {
      batch: [{
        elementId: 'el1',
        updates: {
          type: 'rectangle',
          x: 50,
          y: 50,
          width: 100,
          height: 80,
          properties: { fill: '#ff0000', strokeWidth: 2, tooltip: { title: 'Chest' } },
          replaceProperties: true
        }
      }],
      tabId: 'tab-default'
    }, expect.any(Function));

    // Redo: should emit updates with type 'circle' and updated properties
    currentStore = getStoreInstance();
    currentStore.handleRedo();
    expect(mockSocket.emit).toHaveBeenCalledWith('element-update', {
      batch: [{
        elementId: 'el1',
        updates: {
          type: 'circle',
          x: 50,
          y: 50,
          width: 120,
          height: 120,
          properties: { fill: '#00ff00', strokeWidth: 4, tooltip: { title: 'Mimic' } },
          replaceProperties: true
        }
      }],
      tabId: 'tab-default'
    }, expect.any(Function));
  });

  test('undo "erase" restores full-stroke deletion when elementsAfter is empty and syncs layer order', () => {
    currentTabs = [
      {
        id: 'tab-default',
        name: 'Main',
        elements: [{ id: 'token-top', type: 'rectangle', x: 10, y: 10 }],
      },
    ];
    HistoryProvider({ children: null });

    const store = getStoreInstance();
    const erasedStroke = { id: 'path-erased', type: 'path', x: 0, y: 0, _layerIndex: 0 };
    store.pushHistoryAction({
      type: 'erase',
      tabId: 'tab-default',
      elementsBefore: [erasedStroke],
      elementsAfter: [],
    });

    const updatedStore = getStoreInstance();
    updatedStore.handleUndo();

    expect(mockSocket.emit).not.toHaveBeenCalledWith('element-delete', expect.anything(), expect.anything());
    expect(mockSocket.emit).toHaveBeenCalledWith(
      'element-create',
      { element: { id: 'path-erased', type: 'path', x: 0, y: 0 }, tabId: 'tab-default' },
      expect.any(Function)
    );
    expect(mockSocket.emit).toHaveBeenCalledWith('elements-reorder', {
      orderedIds: ['path-erased', 'token-top'],
      tabId: 'tab-default',
    });
  });

  test('undo and redo skip/block board-locked items while keeping history entry intact', () => {
    currentTabs = [
      {
        id: 'tab-default',
        name: 'Main',
        elements: [{ id: 'el-locked', type: 'rectangle', x: 50, y: 50, properties: { locked: true } }],
      },
    ];
    HistoryProvider({ children: null });

    const store = getStoreInstance();
    store.pushHistoryAction({
      type: 'transform',
      tabId: 'tab-default',
      elementsBefore: [{ id: 'el-locked', type: 'rectangle', x: 10, y: 10, properties: {} }],
      elementsAfter: [{ id: 'el-locked', type: 'rectangle', x: 50, y: 50, properties: {} }],
    });

    getStoreInstance().handleUndo();

    expect(mockSocket.emit).not.toHaveBeenCalled();
    expect(mockNotify).toHaveBeenCalledWith({
      type: 'warning',
      message: 'Cannot undo — this item is locked. Unlock it in Layers first.',
    });
    expect(getStoreInstance().history).toHaveLength(1);
    expect(getStoreInstance().redoStack).toHaveLength(0);
  });

  test('redo "create" skips surviving board elements and pops redoStack when all items already exist', () => {
    const el1 = { id: 'el-1', type: 'rectangle', x: 10, y: 10, properties: {} };
    const el2 = { id: 'el-2', type: 'circle', x: 50, y: 50, properties: {} };
    currentTabs = [
      {
        id: 'tab-default',
        name: 'Main',
        elements: [
          { id: 'el-1', type: 'rectangle', x: 10, y: 10, properties: { locked: true } },
          { id: 'el-2', type: 'circle', x: 50, y: 50, properties: {} },
        ],
      },
    ];
    HistoryProvider({ children: null });

    const store = getStoreInstance();
    store.pushHistoryAction({
      type: 'create',
      tabId: 'tab-default',
      elements: [el1, el2],
    });

    // Partial undo deletes unlocked el-2 while leaving locked el-1 on the board
    getStoreInstance().handleUndo();
    expect(getStoreInstance().redoStack).toHaveLength(1);
    mockSocket.emit.mockClear();

    // Redo must recreate only missing el-2 without overwriting locked el-1
    getStoreInstance().handleRedo();
    const createCalls = mockSocket.emit.mock.calls.filter(([evt]) => evt === 'element-create');
    expect(createCalls).toHaveLength(1);
    expect(createCalls[0][1]).toEqual({ element: el2, tabId: 'tab-default' });

    // If all elements are already present on the board, redo should skip and pop redoStack cleanly
    currentTabs = [
      {
        id: 'tab-default',
        name: 'Main',
        elements: [{ id: 'el-1', type: 'rectangle', x: 10, y: 10, properties: {} }],
      },
    ];
    HistoryProvider({ children: null });
    getStoreInstance().pushHistoryAction({
      type: 'create',
      tabId: 'tab-default',
      elements: [el1],
    });
    mockSocket.emit.mockImplementationOnce((_evt, _payload, cb) => cb?.({ success: true }));
    getStoreInstance().handleUndo();
    currentTabs = [
      {
        id: 'tab-default',
        name: 'Main',
        elements: [{ id: 'el-1', type: 'rectangle', x: 10, y: 10, properties: { locked: true } }],
      },
    ];
    mockSocket.emit.mockClear();
    getStoreInstance().handleRedo();
    expect(mockSocket.emit).not.toHaveBeenCalled();
    expect(getStoreInstance().redoStack).toHaveLength(0);
  });

  test('useHistoryStore throws error when used outside HistoryProvider', () => {
    // Temporarily clear captured react values
    reactMockValueCapture.captured = null;
    expect(() => useHistoryStore()).toThrowError('useHistoryStore must be used within a HistoryProvider');
  });
});
