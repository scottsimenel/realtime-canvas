import { useState, useEffect, useRef, useCallback } from 'react';
import Lobby from './components/lobby/Lobby.jsx';
import AppContent from './app/AppContent.jsx';
import { RANDOM_NAMES, PRESET_COLORS } from './constants.js';
import { getSocket, reconnectSocket } from './lib/socket.js';
import { locksArrayToMap } from './lib/locks.js';
import { loadSavedProfile, saveProfile, normalizeRoomCodeForJoin } from './lib/dom.js';
import { useCanvasStore } from './state/canvasStore.js';
import { useUploadStore } from './state/uploadStore.js';
import { useNotificationStore } from './state/notificationStore.js';
import { useRoomReset } from './app/hooks/useRoomReset.js';
import { EVENTS } from '../../shared/protocol.js';

export default function App() {
  // Connection states
  const [connected, setConnected] = useState(() => getSocket().connected);
  const [reconnectFailed, setReconnectFailed] = useState(false);
  const [joined, setJoined] = useState(false);
  const socketRef = useRef(null);

  // Lobby Inputs (persisted in localStorage)
  const [nameInput, setNameInput] = useState(() => loadSavedProfile(RANDOM_NAMES[Math.floor(Math.random() * RANDOM_NAMES.length)], PRESET_COLORS[0]).name);
  const [colorInput, setColorInput] = useState(() => loadSavedProfile(RANDOM_NAMES[0], PRESET_COLORS[Math.floor(Math.random() * PRESET_COLORS.length)]).color);
  const [roomIdInput, setRoomIdInput] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const roomParam = params.get('room') || params.get('roomId');
      if (roomParam && roomParam.trim()) {
        return normalizeRoomCodeForJoin(roomParam);
      }
    } catch {
      // Ignore URL parsing errors
    }
    return 'canvas-default';
  });

  const [users, setUsers] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);

  const { activeTabId, setActiveTabId, setTabs } = useCanvasStore();
  const { setAssets, setFolders } = useUploadStore();
  const { notify } = useNotificationStore();
  const resetRoomState = useRoomReset();

  // Connect socket and keep connection state updated for Lobby
  useEffect(() => {
    const s = getSocket();
    socketRef.current = s;
    const onConnect = () => {
      setConnected(true);
      setReconnectFailed(false);
    };
    const onDisconnect = () => setConnected(false);
    const onReconnectFailed = () => setReconnectFailed(true);
    const onReconnectAttempt = () => setReconnectFailed(false);
    s.on(EVENTS.CONNECT, onConnect);
    s.on(EVENTS.DISCONNECT, onDisconnect);
    s.io?.on?.('reconnect_failed', onReconnectFailed);
    s.io?.on?.('reconnect_attempt', onReconnectAttempt);
    return () => {
      s.off(EVENTS.CONNECT, onConnect);
      s.off(EVENTS.DISCONNECT, onDisconnect);
      s.io?.off?.('reconnect_failed', onReconnectFailed);
      s.io?.off?.('reconnect_attempt', onReconnectAttempt);
    };
  }, []);

  const handleReconnect = useCallback(() => {
    setReconnectFailed(false);
    reconnectSocket();
  }, []);

  const handleJoin = useCallback(
    (e, overrideRoomId) => {
      if (e?.preventDefault) e.preventDefault();
      if (!nameInput.trim()) return Promise.resolve(false);

      const rawTarget = (overrideRoomId || roomIdInput || 'canvas-default').trim();
      const targetRoom = normalizeRoomCodeForJoin(rawTarget);
      setRoomIdInput(targetRoom);
      saveProfile(nameInput, colorInput);

      const socket = socketRef.current;
      if (!socket || !socket.connected) {
        notify({ type: 'error', message: 'Not connected to the server yet. Wait a moment and try again.' });
        return Promise.resolve(false);
      }

      return new Promise((resolve) => {
        let settled = false;
        let timeoutId = null;
        const finish = (ok) => {
          if (settled) return;
          settled = true;
          if (timeoutId) clearTimeout(timeoutId);
          socket.off(EVENTS.DISCONNECT, onDisconnect);
          resolve(ok);
        };
        const onDisconnect = () => {
          if (!settled) {
            notify({ type: 'warning', message: 'Connection lost while joining room. Please try again.' });
          }
          finish(false);
        };
        timeoutId = setTimeout(() => {
          if (!settled) {
            notify({ type: 'error', message: 'Joining room timed out. Please try again.' });
          }
          finish(false);
        }, 6000);
        socket.once(EVENTS.DISCONNECT, onDisconnect);

        socket.emit(
          EVENTS.JOIN_ROOM,
          { name: nameInput.trim(), color: colorInput, roomId: targetRoom },
          (res) => {
            if (settled) return;
            if (res && res.success) {
              resetRoomState();
              const formattedTabs = (res.tabs || []).map((tab) => ({
                ...tab,
                locks: locksArrayToMap(tab.locks),
              }));
              setTabs(formattedTabs);
              setUsers(res.users || []);
              setAssets(res.assets || []);
              setFolders(res.folders || []);

              let targetTabId = activeTabId;
              if (!formattedTabs.some((t) => t.id === targetTabId)) {
                targetTabId = res.activeTabId || 'tab-default';
              }
              setActiveTabId(targetTabId);

              if (targetTabId !== 'tab-default') {
                socket.emit(EVENTS.TAB_SWITCH, { tabId: targetTabId });
              }

              setCurrentUser({ id: socket.id, name: nameInput.trim(), color: colorInput });
              setJoined(true);

              try {
                const url = new URL(window.location.href);
                url.searchParams.delete('roomId');
                url.searchParams.set('room', targetRoom);
                window.history.replaceState({}, '', url.toString());
              } catch {
                // Ignore URL history errors
              }
              finish(true);
            } else {
              notify({ type: 'error', message: "Couldn't join this room. Check your connection and try again." });
              finish(false);
            }
          }
        );
      });
    },
    [nameInput, colorInput, roomIdInput, activeTabId, setTabs, setAssets, setFolders, setActiveTabId, resetRoomState, notify]
  );

  const handleLeaveRoom = useCallback(() => {
    let done = false;
    let timeoutId = null;
    const socket = socketRef.current;

    const clearUrlAndReset = () => {
      if (done) return;
      done = true;
      if (timeoutId) clearTimeout(timeoutId);
      if (socket) socket.off(EVENTS.DISCONNECT, clearUrlAndReset);
      const latest = loadSavedProfile(nameInput, colorInput);
      setNameInput(latest.name);
      setColorInput(latest.color);
      resetRoomState();
      setJoined(false);
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('room');
        url.searchParams.delete('roomId');
        window.history.replaceState({}, '', url.toString());
      } catch {
        // Ignore
      }
    };

    if (socket && socket.connected) {
      timeoutId = setTimeout(clearUrlAndReset, 500);
      socket.once(EVENTS.DISCONNECT, clearUrlAndReset);
      socket.emit(EVENTS.LEAVE_ROOM, clearUrlAndReset);
    } else {
      clearUrlAndReset();
    }
  }, [resetRoomState, nameInput, colorInput]);

  if (!joined) {
    return (
      <Lobby
        connected={connected}
        reconnectFailed={reconnectFailed}
        onReconnect={handleReconnect}
        nameInput={nameInput}
        setNameInput={setNameInput}
        colorInput={colorInput}
        setColorInput={setColorInput}
        roomIdInput={roomIdInput}
        setRoomIdInput={setRoomIdInput}
        handleJoin={handleJoin}
      />
    );
  }

  return (
    <AppContent
      connected={connected}
      reconnectFailed={reconnectFailed}
      onReconnect={handleReconnect}
      setConnected={setConnected}
      joined={joined}
      socketRef={socketRef}
      currentUser={currentUser}
      setCurrentUser={setCurrentUser}
      users={users}
      setUsers={setUsers}
      roomIdInput={roomIdInput}
      handleLeaveRoom={handleLeaveRoom}
    />
  );
}
