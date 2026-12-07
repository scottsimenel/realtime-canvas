import { createContext, useContext, useState, useRef, useCallback, createElement, useMemo } from 'react';

const CanvasContext = createContext(null);

const createDefaultTab = () => ({
  id: 'tab-default',
  name: 'Board 1',
  elements: [],
  locks: {},
  roomSettings: {
    backgroundImageUrl: null,
    showBackground: true,
    showGrid: true,
    gridSnapping: false,
    gridType: 'square',
    gridSize: 40,
    customBackgroundWidth: null,
    customBackgroundHeight: null,
    gridScaleNumber: 5,
    gridScaleUnit: 'ft',
    gridColor: null,
    gridLineWidth: 1,
  },
});

/**
 * Canvas State Store Provider.
 * Manages the tabs registry, active tab selection, elements, locks, and room settings.
 */
export function CanvasProvider({ children }) {
  const [tabs, setTabsState] = useState(() => [createDefaultTab()]);
  const [activeTabId, setActiveTabIdState] = useState('tab-default');

  const tabsRef = useRef(tabs);
  const activeTabIdRef = useRef('tab-default');

  const setTabs = useCallback((updater) => {
    const nextTabs = typeof updater === 'function' ? updater(tabsRef.current) : updater;
    tabsRef.current = nextTabs;
    setTabsState(nextTabs);
  }, []);

  const setActiveTabId = useCallback((updater) => {
    const nextId = typeof updater === 'function' ? updater(activeTabIdRef.current) : updater;
    activeTabIdRef.current = nextId;
    setActiveTabIdState(nextId);
  }, []);

  const activeTab = useMemo(() => tabs.find((t) => t.id === activeTabId) || tabs[0], [tabs, activeTabId]);
  const elements = useMemo(() => activeTab ? activeTab.elements : [], [activeTab]);
  const locks = useMemo(() => activeTab ? activeTab.locks : {}, [activeTab]);
  const roomSettings = useMemo(() => activeTab ? activeTab.roomSettings : {}, [activeTab]);

  const setElements = useCallback((updater) => {
    setTabs((prev) =>
      prev.map((t) =>
        t.id === activeTabIdRef.current
          ? {
              ...t,
              elements:
                typeof updater === 'function' ? updater(t.elements) : updater,
            }
          : t
      )
    );
  }, [setTabs]);

  const setLocks = useCallback((updater) => {
    setTabs((prev) =>
      prev.map((t) =>
        t.id === activeTabIdRef.current
          ? {
              ...t,
              locks: typeof updater === 'function' ? updater(t.locks) : updater,
            }
          : t
      )
    );
  }, [setTabs]);

  const resetCanvasState = useCallback(() => {
    setActiveTabId('tab-default');
    setTabs([createDefaultTab()]);
  }, [setActiveTabId, setTabs]);

  const value = useMemo(() => ({
    tabs,
    tabsRef,
    setTabs,
    activeTabId,
    setActiveTabId,
    activeTab,
    elements,
    locks,
    roomSettings,
    setElements,
    setLocks,
    resetCanvasState
  }), [tabs, setTabs, activeTabId, setActiveTabId, activeTab, elements, locks, roomSettings, setElements, setLocks, resetCanvasState]);

  // eslint-disable-next-line react-hooks/refs
  return createElement(CanvasContext.Provider, { value }, children);
}

/**
 * Hook to consume the Canvas state store context.
 * @returns {object} The Canvas state store values and setters.
 */
export function useCanvasStore() {
  const context = useContext(CanvasContext);
  if (!context) {
    throw new Error('useCanvasStore must be used within a CanvasProvider');
  }
  return context;
}
