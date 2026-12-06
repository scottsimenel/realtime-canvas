import { EVENTS } from '../../../../shared/protocol.js';
import { useCallback } from 'react';
import { getSocket } from '../../lib/socket.js';
import { useCanvasStore } from '../../state/canvasStore.js';
import { useNotificationStore } from '../../state/notificationStore.js';
import { useHistoryStore } from '../../state/historyStore.js';
import { newTabId } from '../../lib/ids.js';
import { locksArrayToMap } from '../../lib/locks.js';

/**
 * Hook to manage collaborative board tab CRUD operations.
 * @param {function} setUsers State setter for active user list.
 * @returns {object} Tab handlers.
 */
export function useTabs(setUsers) {
  const {
    tabs,
    setTabs,
    activeTabId,
    setActiveTabId
  } = useCanvasStore();
  const { notify, confirm } = useNotificationStore();
  const { pruneTabHistory } = useHistoryStore();

  const handleSwitchTab = useCallback((tabId) => {
    const socket = getSocket();
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return;
    }

    const previousTabId = activeTabId;
    setActiveTabId(tabId);
    setUsers((prev) =>
      prev.map((u) => (u.id === socket.id ? { ...u, activeTabId: tabId } : u))
    );

    socket.emit(EVENTS.TAB_SWITCH, { tabId }, (res) => {
      if (!res || !res.success) {
        setActiveTabId(previousTabId);
        setUsers((prev) =>
          prev.map((u) => (u.id === socket.id ? { ...u, activeTabId: previousTabId } : u))
        );
        notify({ type: 'error', message: "Couldn't switch boards." });
      }
    });
  }, [activeTabId, setActiveTabId, setUsers, notify]);

  const handleCreateTab = useCallback(() => {
    const socket = getSocket();
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return;
    }

    const createdTabId = newTabId();
    let counter = tabs.length + 1;
    while (tabs.some((t) => t.name.toLowerCase() === `board ${counter}`.toLowerCase())) {
      counter++;
    }
    const newName = `Board ${counter}`;

    socket.emit(EVENTS.TAB_CREATE, { tabId: createdTabId, name: newName }, (res) => {
      if (res && res.success && res.tab) {
        const formattedTab = {
          ...res.tab,
          locks: locksArrayToMap(res.tab.locks),
        };
        setTabs((prev) => [...prev, formattedTab]);
        handleSwitchTab(createdTabId);
      } else {
        notify({ type: 'error', message: "Couldn't create a new board." });
      }
    });
  }, [tabs, setTabs, handleSwitchTab, notify]);

  const handleDeleteTab = useCallback(async (tabId) => {
    const socket = getSocket();
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return;
    }

    if (tabs.length <= 1) return;

    const tabToDelete = tabs.find((t) => t.id === tabId);
    const boardName = tabToDelete?.name || 'this board';
    const elementCount = tabToDelete?.elements?.length || 0;
    const confirmMessage = elementCount > 0
      ? `Delete "${boardName}"? This permanently removes ${elementCount === 1 ? '1 item' : `${elementCount} items`} on this board and can't be undone.`
      : `Delete "${boardName}"? This can't be undone.`;

    const confirmed = await confirm({
      title: 'Delete board?',
      message: confirmMessage,
      confirmLabel: 'Delete board',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!confirmed) return;

    socket.emit(EVENTS.TAB_DELETE, { tabId }, (res) => {
      if (res && res.success) {
        setTabs((prev) => prev.filter((t) => t.id !== tabId));
        pruneTabHistory?.(tabId);
        if (res.users) {
          setUsers(res.users);
        }
        if (res.fallbackTabId) {
          setActiveTabId((currentActiveTabId) => {
            if (currentActiveTabId === tabId) {
              return res.fallbackTabId;
            }
            return currentActiveTabId;
          });
        }
        notify({ type: 'info', message: `Deleted "${boardName}".`, duration: 2500 });
      } else {
        notify({ type: 'error', message: "Couldn't delete that board." });
      }
    });
  }, [tabs, setTabs, setActiveTabId, setUsers, pruneTabHistory, confirm, notify]);

  const handleRenameTab = useCallback((tabId, name) => {
    const socket = getSocket();
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return;
    }

    const trimmedName = name.trim();
    if (!trimmedName) return;

    const current = tabs.find((t) => t.id === tabId);
    if (!current || current.name === trimmedName) return;

    if (tabs.some((t) => t.id !== tabId && t.name.toLowerCase() === trimmedName.toLowerCase())) {
      notify({ type: 'warning', message: 'A board with that name already exists.' });
      return;
    }

    const previousName = current.name;
    setTabs((prev) =>
      prev.map((t) => (t.id === tabId ? { ...t, name: trimmedName } : t))
    );

    socket.emit(EVENTS.TAB_RENAME, { tabId, name: trimmedName }, (res) => {
      if (!res || !res.success) {
        setTabs((prev) =>
          prev.map((t) => (t.id === tabId ? { ...t, name: previousName } : t))
        );
        notify({ type: 'error', message: "Couldn't rename that board." });
      }
    });
  }, [tabs, setTabs, notify]);

  return {
    handleSwitchTab,
    handleCreateTab,
    handleDeleteTab,
    handleRenameTab
  };
}
