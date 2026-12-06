import { describe, expect, test, vi, beforeEach } from 'vitest';

// Mock React
const hookEffects = [];
let mockRefs = [];
let mockRefIndex = 0;
vi.mock('react', () => ({
  useCallback: (fn) => fn,
  useMemo: (fn) => fn(),
  useState: (init) => [typeof init === 'function' ? init() : init, vi.fn()],
  useRef: (init) => {
    const idx = mockRefIndex++;
    if (mockRefs[idx] === undefined) {
      mockRefs[idx] = { current: init };
    }
    return mockRefs[idx];
  },
  useEffect: (fn) => {
    hookEffects.push(fn);
  },
  createContext: () => ({}),
  useContext: () => null,
}));

import { useElementActions } from '../useElementActions.js';
import { EVENTS } from '../../../../../shared/protocol.js';

// Mock Socket
const mockSocketListeners = new Map();
const mockSocket = {
  connected: true,
  id: 'socket-test-123',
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
  emit: vi.fn((event, payload, callback) => {
    if (typeof callback === 'function') {
      callback({ success: true });
    }
  }),
  trigger(event, ...args) {
    for (const handler of [...(mockSocketListeners.get(event) || [])]) {
      handler(...args);
    }
  },
};

vi.mock('../../../lib/socket.js', () => ({
  SOCKET_URL: 'http://localhost:5000',
  getSocket: () => mockSocket,
}));

// Mock Stores
let mockTabs = [];
let mockActiveTabId = 'tab-1';
let mockElements = [];
const mockSetTabs = vi.fn((updater) => {
  mockTabs = typeof updater === 'function' ? updater(mockTabs) : updater;
  mockElements = mockTabs.find((t) => t.id === mockActiveTabId)?.elements || [];
});
const mockSetElements = vi.fn((updater) => {
  mockElements = typeof updater === 'function' ? updater(mockElements) : updater;
  mockTabs = mockTabs.map((t) => (t.id === mockActiveTabId ? { ...t, elements: mockElements } : t));
});

const mockPushHistoryAction = vi.fn();

let mockSelectedElementIds = [];

const mockNotify = vi.fn();
const mockSetDragOverElementId = vi.fn();

vi.mock('../../../state/canvasStore.js', () => ({
  useCanvasStore: () => ({
    elements: mockElements,
    setElements: mockSetElements,
    setTabs: mockSetTabs,
    activeTabId: mockActiveTabId,
    locks: {},
  }),
}));

vi.mock('../../../state/notificationStore.js', () => ({
  useNotificationStore: () => ({
    notify: mockNotify,
  }),
}));

vi.mock('../../../state/historyStore.js', () => ({
  useHistoryStore: () => ({
    pushHistoryAction: mockPushHistoryAction,
  }),
}));

vi.mock('../../../state/selectionStore.js', () => ({
  useSelectionStore: () => ({
    selectedElementIds: mockSelectedElementIds,
    setSelectedElementIds: vi.fn(),
  }),
}));

let mockCurrentRoomId = 'room-alpha';
vi.mock('../../../state/uploadStore.js', () => ({
  useUploadStore: () => ({
    draggedElementId: null,
    setDraggedElementId: vi.fn(),
    setDragOverElementId: mockSetDragOverElementId,
    currentRoomId: mockCurrentRoomId,
  }),
}));

const mockViewportCenterRef = { current: null };
vi.mock('../../../state/uiStore.js', () => ({
  useUiStore: () => ({
    activeVirtualDimensions: { width: 1920, height: 1080 },
    viewportCenterRef: mockViewportCenterRef,
    activeTool: 'select',
    setActiveTool: vi.fn(),
  }),
}));

describe('useElementActions layer adjustment tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hookEffects.length = 0;
    mockRefs = [];
    mockRefIndex = 0;
    mockSocketListeners.clear();
    mockSocket.connected = true;
    mockCurrentRoomId = 'room-alpha';
    mockViewportCenterRef.current = null;
    mockActiveTabId = 'tab-1';
    mockElements = [
      { id: 'el-bottom', type: 'image', x: 0, y: 0 },
      { id: 'el-middle', type: 'circle', x: 50, y: 50 },
      { id: 'el-top', type: 'rectangle', x: 100, y: 100 },
    ];
    mockTabs = [
      { id: 'tab-1', elements: mockElements },
      { id: 'tab-2', elements: [{ id: 'tab2-el', type: 'rectangle', x: 0, y: 0 }] },
    ];
    mockSelectedElementIds = [];
  });

  test('adjustElementsToFront moves bottom element to top of layer stack', () => {
    const { adjustElementsToFront } = useElementActions();

    adjustElementsToFront(['el-bottom']);

    expect(mockSetTabs).toHaveBeenCalled();
    expect(mockElements.map((el) => el.id)).toEqual(['el-middle', 'el-top', 'el-bottom']);

    expect(mockSocket.emit).toHaveBeenCalledWith(EVENTS.ELEMENTS_REORDER, {
      orderedIds: ['el-middle', 'el-top', 'el-bottom'],
      tabId: 'tab-1',
    }, expect.any(Function));

    expect(mockPushHistoryAction).toHaveBeenCalledWith({
      type: 'reorder',
      orderedIdsBefore: ['el-bottom', 'el-middle', 'el-top'],
      orderedIdsAfter: ['el-middle', 'el-top', 'el-bottom'],
      tabId: 'tab-1',
    });
  });

  test('adjustElementsToFront is a no-op if element is already at the top', () => {
    const { adjustElementsToFront } = useElementActions();

    adjustElementsToFront(['el-top']);

    // State updater should return prev unmodified without socket emission or history push
    expect(mockElements.map((el) => el.id)).toEqual(['el-bottom', 'el-middle', 'el-top']);
    expect(mockSocket.emit).not.toHaveBeenCalled();
    expect(mockPushHistoryAction).not.toHaveBeenCalled();
  });

  test('adjustElementsToFront moves multiple selected tokens to the top preserving relative order', () => {
    const { adjustElementsToFront } = useElementActions();

    adjustElementsToFront(['el-bottom', 'el-middle']);

    expect(mockElements.map((el) => el.id)).toEqual(['el-top', 'el-bottom', 'el-middle']);

    expect(mockSocket.emit).toHaveBeenCalledWith(EVENTS.ELEMENTS_REORDER, {
      orderedIds: ['el-top', 'el-bottom', 'el-middle'],
      tabId: 'tab-1',
    }, expect.any(Function));

    expect(mockPushHistoryAction).toHaveBeenCalledWith({
      type: 'reorder',
      orderedIdsBefore: ['el-bottom', 'el-middle', 'el-top'],
      orderedIdsAfter: ['el-top', 'el-bottom', 'el-middle'],
      tabId: 'tab-1',
    });
  });

  test('adjustElementLayer("front") delegates to adjustElementsToFront', () => {
    const { adjustElementLayer } = useElementActions();

    adjustElementLayer('el-middle', 'front');

    expect(mockElements.map((el) => el.id)).toEqual(['el-bottom', 'el-top', 'el-middle']);
    expect(mockSocket.emit).toHaveBeenCalledWith(EVENTS.ELEMENTS_REORDER, {
      orderedIds: ['el-bottom', 'el-top', 'el-middle'],
      tabId: 'tab-1',
    }, expect.any(Function));
  });

  test('adjustElementsToFront safely handles non-existent IDs or empty array', () => {
    const { adjustElementsToFront } = useElementActions();

    adjustElementsToFront([]);
    expect(mockSocket.emit).not.toHaveBeenCalled();

    adjustElementsToFront(['non-existent']);
    expect(mockSocket.emit).not.toHaveBeenCalled();
    expect(mockPushHistoryAction).not.toHaveBeenCalled();
  });

  test('adjustElementsToFront and adjustElementLayer refuse locked elements', () => {
    mockElements = [
      { id: 'el-locked', type: 'image', x: 0, y: 0, properties: { locked: true } },
      { id: 'el-top', type: 'rectangle', x: 100, y: 100, properties: {} },
    ];
    const { adjustElementsToFront, adjustElementLayer } = useElementActions();

    adjustElementsToFront(['el-locked']);
    expect(mockElements.map((el) => el.id)).toEqual(['el-locked', 'el-top']);
    expect(mockSocket.emit).not.toHaveBeenCalled();
    expect(mockPushHistoryAction).not.toHaveBeenCalled();

    adjustElementLayer('el-locked', 'front');
    expect(mockElements.map((el) => el.id)).toEqual(['el-locked', 'el-top']);
    expect(mockSocket.emit).not.toHaveBeenCalled();
    expect(mockNotify).toHaveBeenCalledWith(expect.objectContaining({ type: 'warning' }));
  });

  test('rolls back layer order and notifies if server rejects ELEMENTS_REORDER', () => {
    mockSocket.emit.mockImplementationOnce((event, payload, callback) => {
      if (typeof callback === 'function') {
        callback({ success: false, error: 'Order failed' });
      }
    });

    const { adjustElementsToFront } = useElementActions();
    adjustElementsToFront(['el-bottom']);

    expect(mockElements.map((el) => el.id)).toEqual(['el-bottom', 'el-middle', 'el-top']);
    expect(mockPushHistoryAction).not.toHaveBeenCalled();
    expect(mockNotify).toHaveBeenCalledWith(expect.objectContaining({ type: 'error', message: 'Order failed' }));
  });

  test('cross-tab layer order rollback restores originating tab without overwriting active tab', () => {
    let pendingAck = null;
    mockSocket.emit.mockImplementationOnce((_event, _payload, callback) => {
      pendingAck = callback;
    });

    const { adjustElementsToFront } = useElementActions();
    adjustElementsToFront(['el-bottom']);

    expect(mockTabs.find((t) => t.id === 'tab-1').elements.map((e) => e.id)).toEqual([
      'el-middle',
      'el-top',
      'el-bottom',
    ]);

    mockActiveTabId = 'tab-2';
    pendingAck?.({ success: false, error: 'Denied' });

    expect(mockTabs.find((t) => t.id === 'tab-1').elements.map((e) => e.id)).toEqual([
      'el-bottom',
      'el-middle',
      'el-top',
    ]);
    expect(mockTabs.find((t) => t.id === 'tab-2').elements.map((e) => e.id)).toEqual(['tab2-el']);
  });

  test('handleDragLeave ignores transitions into child elements of a layer row', () => {
    const { handleDragLeave } = useElementActions();
    const childTarget = { id: 'child-btn' };
    const rowEl = { contains: (node) => node === childTarget };

    handleDragLeave({ currentTarget: rowEl, relatedTarget: childTarget });
    expect(mockSetDragOverElementId).not.toHaveBeenCalled();

    handleDragLeave({ currentTarget: rowEl, relatedTarget: { id: 'outside' } });
    expect(mockSetDragOverElementId).toHaveBeenCalledWith(null);
  });

  test('handleSpawnShape and handleSpawnImage center around viewportCenterRef when set', () => {
    mockViewportCenterRef.current = { x: 1400, y: 250 };
    const { handleSpawnShape, handleSpawnImage } = useElementActions();

    handleSpawnShape('rectangle', '#3b82f6', '#1e40af');
    const shapeCall = mockSocket.emit.mock.calls.find(([evt]) => evt === EVENTS.ELEMENT_CREATE);
    expect(shapeCall).toBeTruthy();
    const spawnedShape = shapeCall[1].element;
    expect(spawnedShape.x).toBeGreaterThanOrEqual(1400 - 60 - 30);
    expect(spawnedShape.x).toBeLessThanOrEqual(1400 - 60 + 30);
    expect(spawnedShape.y).toBeGreaterThanOrEqual(250 - 50 - 30);
    expect(spawnedShape.y).toBeLessThanOrEqual(250 - 50 + 30);

    mockSocket.emit.mockClear();
    const originalImage = globalThis.Image;
    let createdImage = null;
    globalThis.Image = class FakeImage {
      constructor() {
        this.naturalWidth = 100;
        this.naturalHeight = 100;
        createdImage = this;
      }
      set src(_val) {}
    };
    try {
      handleSpawnImage('/uploads/token.png');
      createdImage?.onload?.();
    } finally {
      globalThis.Image = originalImage;
    }

    const imageCall = mockSocket.emit.mock.calls.find(([evt]) => evt === EVENTS.ELEMENT_CREATE);
    expect(imageCall).toBeTruthy();
    const spawnedImage = imageCall[1].element;
    expect(spawnedImage.x).toBeGreaterThanOrEqual(1400 - 75 - 30);
    expect(spawnedImage.x).toBeLessThanOrEqual(1400 - 75 + 30);
    expect(spawnedImage.y).toBeGreaterThanOrEqual(250 - 75 - 30);
    expect(spawnedImage.y).toBeLessThanOrEqual(250 - 75 + 30);
  });

  test('handleSpawnImage aborts silently if currentRoomId changes before image load completes', () => {
    const cleanups = [];
    hookEffects.length = 0;
    mockRefIndex = 0;
    const { handleSpawnImage } = useElementActions();
    while (hookEffects.length > 0) {
      const eff = hookEffects.shift();
      const cleanup = eff();
      if (typeof cleanup === 'function') cleanups.push(cleanup);
    }

    const originalImage = globalThis.Image;
    let createdImage = null;
    globalThis.Image = class FakeImage {
      constructor() {
        this.naturalWidth = 100;
        this.naturalHeight = 100;
        createdImage = this;
      }
      set src(_val) {}
    };

    try {
      handleSpawnImage('/uploads/room-alpha/token.png');

      // Switch room and re-render hook sharing the same refs so currentRoomIdRef updates
      mockCurrentRoomId = 'room-beta';
      mockRefIndex = 0;
      useElementActions();
      while (hookEffects.length > 0) {
        const eff = hookEffects.shift();
        eff();
      }

      mockSocket.emit.mockClear();
      mockSetTabs.mockClear();
      createdImage?.onload?.();

      expect(mockSocket.emit).not.toHaveBeenCalled();
      expect(mockSetTabs).not.toHaveBeenCalled();
    } finally {
      globalThis.Image = originalImage;
      cleanups.forEach((fn) => fn());
    }
  });
});
