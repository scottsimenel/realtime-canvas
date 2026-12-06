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

import { useSelectionActions } from '../useSelectionActions.js';
import { EVENTS } from '../../../../../shared/protocol.js';

const mockSocket = {
  connected: true,
  id: 'user-1',
  once: vi.fn(),
  off: vi.fn(),
  emit: vi.fn(),
};

vi.mock('../../../lib/socket.js', () => ({
  getSocket: () => mockSocket,
}));

let mockTabs = [];
let mockLocks = {};
let mockSelectedElementIds = [];
let mockIsInspectorFocused = false;
const mockInspectorLockRef = { current: false };
const mockOriginalInspectorElementsRef = { current: [] };

const mockSetTabs = vi.fn((updater) => {
  mockTabs = typeof updater === 'function' ? updater(mockTabs) : updater;
});
const mockSetLocks = vi.fn((updater) => {
  mockLocks = typeof updater === 'function' ? updater(mockLocks) : updater;
  mockTabs = mockTabs.map((t) => (t.id === 'tab-1' ? { ...t, locks: mockLocks } : t));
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
    activeTabId: 'tab-1',
    elements: mockTabs.find((t) => t.id === 'tab-1')?.elements || [],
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
    mockSocket.connected = true;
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
});
