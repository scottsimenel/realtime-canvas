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
    useContext: () => reactMockValueCapture.captured,
    createElement: (type, props) => {
      if (props && props.value) {
        reactMockValueCapture.captured = props.value;
      }
      return null;
    }
  };
});

// Import the providers *after* the react mock is defined
import { UiProvider, useUiStore } from '../uiStore.js';
import { ClipboardProvider, useClipboardStore } from '../clipboardStore.js';

// Mock Socket
const mockSocket = {
  connected: true,
  id: 'socket-user-123',
  emit: vi.fn((event, data, callback) => {
    if (callback) {
      callback({ success: true, roomSettings: { name: 'Test' } });
    }
  }),
  on: vi.fn(),
  off: vi.fn()
};

vi.mock('../../lib/socket.js', () => ({
  getSocket: () => mockSocket
}));

// Mock selections and other stores for cross-store references
const mockSetSelectedElementIds = vi.fn();
vi.mock('../selectionStore.js', () => ({
  useSelectionStore: () => ({
    selectedElementIds: ['el1'],
    setSelectedElementIds: mockSetSelectedElementIds,
    setIsInspectorFocused: vi.fn(),
    inspectorLockRef: { current: false },
    originalInspectorElementsRef: { current: [] }
  })
}));

const mockSetTabs = vi.fn();
const mockSetElements = vi.fn();
vi.mock('../canvasStore.js', () => ({
  useCanvasStore: () => ({
    activeTabId: 'tab-default',
    setActiveTabId: vi.fn(),
    tabs: [{ id: 'tab-default', elements: [{ id: 'el1', type: 'circle', x: 50, y: 50, properties: {} }] }],
    setTabs: mockSetTabs,
    elements: [{ id: 'el1', type: 'circle', x: 50, y: 50, properties: {} }],
    setElements: mockSetElements,
    locks: {}
  })
}));

const mockPushHistoryAction = vi.fn();
vi.mock('../historyStore.js', () => ({
  useHistoryStore: () => ({
    history: [],
    redoStack: [],
    pushHistoryAction: mockPushHistoryAction,
    handleUndo: vi.fn(),
    handleRedo: vi.fn()
  })
}));

const mockNotify = vi.fn();
vi.mock('../notificationStore.js', () => ({
  useNotificationStore: () => ({
    notify: mockNotify,
  }),
}));

describe('State stores behavioral unit tests (Node mode)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    currentMockStates = {};
    stateIndex = 0;
    reactMockValueCapture.captured = null;
  });

  test('UiProvider initial state and Zen Mode toggling', () => {
    // Run Provider
    UiProvider({ children: null });

    let value = reactMockValueCapture.captured;
    expect(value).not.toBeNull();

    // Show sidebars explicitly since window is undefined in Node test environment
    value.setShowLeftSidebar(true);
    value.setShowRightSidebar(true);
    stateIndex = 0;
    UiProvider({ children: null });
    value = reactMockValueCapture.captured;

    expect(value.isZenMode).toBe(false);
    expect(value.showHeader).toBe(true);

    // Call handleCanvasInteraction with true (clicked empty space)
    value.handleCanvasInteraction(true);
    stateIndex = 0;
    UiProvider({ children: null });
    value = reactMockValueCapture.captured;
    expect(value.leftPanelCollapsed).toBe(true);
    expect(value.rightPanelCollapsed).toBe(false);

    // Call toggle Zen Mode callback
    value.handleToggleZenMode();

    // Re-run Provider to get updated states after Zen mode toggle
    stateIndex = 0;
    UiProvider({ children: null });

    value = reactMockValueCapture.captured;
    expect(value.isZenMode).toBe(true);
    expect(value.showHeader).toBe(false);

    // Call handleCanvasInteraction with false (clicked element)
    value.setShowRightSidebar(false);
    value.setRightPanelCollapsed(true);
    stateIndex = 0;
    UiProvider({ children: null });
    value = reactMockValueCapture.captured;

    value.handleCanvasInteraction(false);
    stateIndex = 0;
    UiProvider({ children: null });
    value = reactMockValueCapture.captured;
    // Inspector panel should not jump open or uncollapse when a token is selected
    expect(value.showRightSidebar).toBe(false);
    expect(value.rightPanelCollapsed).toBe(true);

    // Test locateElementTrigger
    expect(value.locateElementTrigger).toBeNull();
    value.setLocateElementTrigger('el_test_123');

    // Re-run Provider to get updated states
    stateIndex = 0;
    UiProvider({ children: null });
    value = reactMockValueCapture.captured;
    expect(value.locateElementTrigger).toBe('el_test_123');

    // Test Tabletop / Continuous Touchscreen Mode toggle
    expect(value.isTabletopMode).toBe(false);
    value.handleToggleTabletopMode();
    stateIndex = 0;
    UiProvider({ children: null });
    value = reactMockValueCapture.captured;
    expect(value.isTabletopMode).toBe(true);

    // Test pinned LeftSidebar prevents desktop auto-collapse
    value.setShowLeftSidebar(true);
    value.setLeftPanelCollapsed(false);
    value.setIsLeftPanelPinned(true);
    stateIndex = 0;
    UiProvider({ children: null });
    value = reactMockValueCapture.captured;
    value.handleCanvasInteraction();
    stateIndex = 0;
    UiProvider({ children: null });
    value = reactMockValueCapture.captured;
    expect(value.leftPanelCollapsed).toBe(false);
  });

  test('ClipboardProvider copy and paste calculations', () => {
    ClipboardProvider({ children: null });

    const value = reactMockValueCapture.captured;
    expect(value).not.toBeNull();

    // Test handleCopy
    value.handleCopy();
    
    // Test handlePaste
    value.handlePaste();
    
    expect(mockSetTabs).toHaveBeenCalled();
    expect(mockSetSelectedElementIds).toHaveBeenCalled();
    expect(mockPushHistoryAction).toHaveBeenCalled();
    expect(mockSocket.emit).toHaveBeenCalled();

    // Test handleCut preserves existing clipboard when delete ack fails
    mockSocket.emit.mockImplementationOnce((_event, _payload, callback) => {
      callback?.({ success: false });
    });
    mockSetSelectedElementIds.mockClear();
    value.handleCut();
    expect(mockSetSelectedElementIds).not.toHaveBeenCalled();
  });

  test('ClipboardProvider handleDuplicate clones selection without clobbering clipboard or firing Copied toast', () => {
    mockSocket.connected = true;
    ClipboardProvider({ children: null });

    const value = reactMockValueCapture.captured;
    value.handleCopy();
    mockNotify.mockClear();
    mockSocket.emit.mockClear();
    mockSetTabs.mockClear();
    mockPushHistoryAction.mockClear();

    value.handleDuplicate();

    expect(mockSocket.emit).toHaveBeenCalledWith(
      'element-create',
      expect.objectContaining({
        element: expect.objectContaining({ x: 70, y: 70, type: 'circle' }),
        tabId: 'tab-default',
      }),
      expect.any(Function)
    );
    expect(mockPushHistoryAction).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'create', tabId: 'tab-default' })
    );
    expect(mockNotify).not.toHaveBeenCalled();

    // Prior clipboard entry from handleCopy remains intact for subsequent paste (+20 offset)
    mockSocket.emit.mockClear();
    value.handlePaste();
    expect(mockSocket.emit).toHaveBeenCalledWith(
      'element-create',
      expect.objectContaining({
        element: expect.objectContaining({ x: 70, y: 70 }),
      }),
      expect.any(Function)
    );

    // Offline duplicate emits only a single warning toast
    mockNotify.mockClear();
    mockSocket.connected = false;
    value.handleDuplicate();
    expect(mockNotify).toHaveBeenCalledTimes(1);
    expect(mockNotify).toHaveBeenCalledWith({
      type: 'warning',
      message: 'Offline — waiting to reconnect.',
    });
    mockSocket.connected = true;
  });

  test('UiProvider handleCanvasInteraction closes sidebars on mobile (<1024px)', () => {
    const originalWindow = globalThis.window;
    globalThis.window = { innerWidth: 400 };

    try {
      UiProvider({ children: null });
      let value = reactMockValueCapture.captured;

      value.setShowLeftSidebar(true);
      value.setShowRightSidebar(true);
      stateIndex = 0;
      UiProvider({ children: null });
      value = reactMockValueCapture.captured;

      expect(value.showLeftSidebar).toBe(true);
      expect(value.showRightSidebar).toBe(true);

      // Mobile canvas interaction
      value.handleCanvasInteraction();
      stateIndex = 0;
      UiProvider({ children: null });
      value = reactMockValueCapture.captured;

      // Both sidebars should now be closed on mobile canvas tap
      expect(value.showLeftSidebar).toBe(false);
      expect(value.showRightSidebar).toBe(false);
    } finally {
      globalThis.window = originalWindow;
    }
  });

  test('useUiStore throws error when used outside provider', () => {
    reactMockValueCapture.captured = null;
    expect(() => useUiStore()).toThrowError('useUiStore must be used within a UiProvider');
  });

  test('useClipboardStore throws error when used outside provider', () => {
    reactMockValueCapture.captured = null;
    expect(() => useClipboardStore()).toThrowError('useClipboardStore must be used within a ClipboardProvider');
  });

  test('CanvasProvider updates tabsRef and activeTabIdRef synchronously across back-to-back mutations', async () => {
    const { CanvasProvider } = await vi.importActual('../canvasStore.js');
    CanvasProvider({ children: null });
    const value = reactMockValueCapture.captured;
    expect(value).not.toBeNull();

    value.setTabs((prev) =>
      prev.map((t) => (t.id === 'tab-default' ? { ...t, elements: [{ id: 'a' }] } : t))
    );
    value.setTabs((prev) =>
      prev.map((t) =>
        t.id === 'tab-default' ? { ...t, elements: [...t.elements, { id: 'b' }] } : t
      )
    );
    expect(value.tabsRef.current[0].elements.map((e) => e.id)).toEqual(['a', 'b']);

    value.setTabs((prev) => [
      ...prev,
      { id: 'tab-2', name: 'Board 2', elements: [], locks: {}, roomSettings: {} },
    ]);
    value.setActiveTabId('tab-2');
    value.setElements([{ id: 'on-tab-2' }]);
    const tab2 = value.tabsRef.current.find((t) => t.id === 'tab-2');
    expect(tab2.elements).toEqual([{ id: 'on-tab-2' }]);
  });
});
