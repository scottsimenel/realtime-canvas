import { EVENTS } from '../../../../shared/protocol.js';
import { useEffect, useRef } from 'react';
import { getSocket } from '../../lib/socket.js';
import { locksArrayToMap } from '../../lib/locks.js';
import { useCanvasStore } from '../../state/canvasStore.js';
import { useUploadStore } from '../../state/uploadStore.js';
import { useSelectionStore } from '../../state/selectionStore.js';

/**
 * Hook to manage socket connection events and room rejoin lifecycle.
 */
export function useSocketConnection({
  joined,
  currentUser,
  roomIdInput,
  setConnected,
  setUsers,
  setCurrentUser
}) {
  const { setTabs, activeTabId, setActiveTabId } = useCanvasStore();
  const { setAssets, setFolders } = useUploadStore();
  const { setSelectedElementIds, setIsInspectorFocused, inspectorLockRef } = useSelectionStore();

  const joinedRef = useRef(joined);
  const userRef = useRef(currentUser);
  const roomIdRef = useRef(roomIdInput);
  const activeTabIdRef = useRef(activeTabId);

  useEffect(() => {
    joinedRef.current = joined;
    userRef.current = currentUser;
    roomIdRef.current = roomIdInput;
    activeTabIdRef.current = activeTabId;
  }, [joined, currentUser, roomIdInput, activeTabId]);

  useEffect(() => {
    const s = getSocket();

    const onConnect = () => {
      setConnected(true);
      if (joinedRef.current) {
        s.emit(EVENTS.JOIN_ROOM,
          {
            name: userRef.current?.name || '',
            color: userRef.current?.color || '',
            roomId: roomIdRef.current,
          },
          (res) => {
            if (res && res.success) {
              const formattedTabs = (res.tabs || []).map((tab) => ({
                ...tab,
                locks: locksArrayToMap(tab.locks),
              }));
              setTabs(formattedTabs);
              setUsers(res.users || []);
              setAssets(res.assets || []);
              setFolders(res.folders || []);

              let targetTabId = activeTabIdRef.current;
              if (!formattedTabs.some((t) => t.id === targetTabId)) {
                targetTabId = res.activeTabId || 'tab-default';
              }
              setActiveTabId(targetTabId);

              const targetTab = formattedTabs.find((t) => t.id === targetTabId);
              const validElementIds = new Set((targetTab?.elements || []).map((el) => el.id));
              setSelectedElementIds((prev) => prev.filter((id) => validElementIds.has(id)));
              setIsInspectorFocused(false);
              inspectorLockRef.current = false;

              if (targetTabId !== 'tab-default') {
                s.emit(EVENTS.TAB_SWITCH, { tabId: targetTabId });
              }

              setCurrentUser({
                id: s.id,
                name: userRef.current?.name || '',
                color: userRef.current?.color || '',
              });
            }
          }
        );
      }
    };

    const onDisconnect = () => {
      setConnected(false);
    };

    s.on(EVENTS.CONNECT, onConnect);
    s.on(EVENTS.DISCONNECT, onDisconnect);

    // Do not emit a duplicate JOIN_ROOM on initial mount when already connected;
    // App.jsx already joined and populated initial state. Only sync connected state.
    if (s.connected) {
      setConnected(true);
    }

    return () => {
      s.off(EVENTS.CONNECT, onConnect);
      s.off(EVENTS.DISCONNECT, onDisconnect);
    };
  }, [setConnected, setTabs, setUsers, setAssets, setFolders, setActiveTabId, setCurrentUser, setSelectedElementIds, setIsInspectorFocused, inspectorLockRef]);
}
