import { EVENTS } from '../../../../shared/protocol.js';
import { useEffect, useState, useCallback, useRef } from 'react';
import { getSocket } from '../../lib/socket.js';
import { locksArrayToMap } from '../../lib/locks.js';
import { useCanvasStore } from '../../state/canvasStore.js';
import { useSelectionStore } from '../../state/selectionStore.js';
import { useUploadStore } from '../../state/uploadStore.js';
import { useHistoryStore } from '../../state/historyStore.js';
import { useNotificationStore } from '../../state/notificationStore.js';

const SAVE_REQUEST_TIMEOUT_MS = 10000;

/**
 * Hook to manage collaborative room save list operations and state loading events.
 */
export function useSaveEvents({ setUsers } = {}) {
  const { setTabs, setActiveTabId } = useCanvasStore();
  const { setAssets, setFolders } = useUploadStore();
  const { setSelectedElementIds, setIsInspectorFocused, inspectorLockRef } = useSelectionStore();
  const { setHistory, setRedoStack } = useHistoryStore();
  const { notify, confirm } = useNotificationStore();

  const [saves, setSaves] = useState([]);
  const [isLoadingSaves, setIsLoadingSaves] = useState(false);
  const [savesError, setSavesError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [pendingSaveId, setPendingSaveId] = useState(null);
  const [pendingSaveAction, setPendingSaveAction] = useState(null);
  const isMountedRef = useRef(true);
  const pendingRequestsRef = useRef(new Set());
  const isActionPendingRef = useRef(false);

  const trackRequest = useCallback((onAbort) => {
    let settled = false;
    let timerId = null;
    const entry = {
      abort: (reason) => {
        if (settled) return;
        settled = true;
        if (timerId) clearTimeout(timerId);
        pendingRequestsRef.current.delete(entry);
        onAbort?.(reason);
      },
    };
    pendingRequestsRef.current.add(entry);
    timerId = setTimeout(() => entry.abort('timeout'), SAVE_REQUEST_TIMEOUT_MS);
    return {
      isActive: () => !settled && isMountedRef.current,
      finish: () => {
        if (settled) return false;
        settled = true;
        if (timerId) clearTimeout(timerId);
        pendingRequestsRef.current.delete(entry);
        return isMountedRef.current;
      },
    };
  }, []);

  const fetchSaves = useCallback(() => {
    const socket = getSocket();
    if (!socket || !socket.connected) {
      setSavesError('Offline — reconnect to load saves.');
      return;
    }

    setIsLoadingSaves(true);
    setSavesError('');
    const req = trackRequest((reason) => {
      if (reason !== 'unmount' && isMountedRef.current) {
        setIsLoadingSaves(false);
        setSavesError(
          reason === 'disconnect'
            ? 'Offline — reconnect to load saves.'
            : "Couldn't load saves. Connection timed out."
        );
      }
    });
    socket.emit(EVENTS.SAVE_LIST, (res) => {
      if (!req.finish()) return;
      setIsLoadingSaves(false);
      if (res && res.success) {
        setSaves(res.saves || []);
      } else {
        console.error('Failed to fetch saves:', res?.error);
        setSavesError("Couldn't load saves. Please try again.");
      }
    });
  }, [trackRequest]);

  const handleCreateSave = useCallback((name) => {
    return new Promise((resolve) => {
      if (isActionPendingRef.current) {
        resolve(false);
        return;
      }
      const socket = getSocket();
      if (!socket || !socket.connected) {
        notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
        resolve(false);
        return;
      }

      isActionPendingRef.current = true;
      setIsSaving(true);
      const req = trackRequest((reason) => {
        isActionPendingRef.current = false;
        if (reason !== 'unmount' && isMountedRef.current) {
          setIsSaving(false);
          notify({
            type: reason === 'disconnect' ? 'warning' : 'error',
            message:
              reason === 'disconnect'
                ? 'Disconnected — check saves after reconnecting.'
                : 'Saving timed out. Please try again.',
          });
        }
        resolve(false);
      });
      socket.emit(EVENTS.SAVE_CREATE, { name }, (res) => {
        if (!req.finish()) return;
        isActionPendingRef.current = false;
        setIsSaving(false);
        if (res && res.success) {
          fetchSaves();
          notify({
            type: 'success',
            message: res.save?.name ? `Saved "${res.save.name}".` : 'Room saved.',
            duration: 2800,
          });
          resolve(true);
        } else {
          console.error('Failed to create save:', res?.error);
          notify({ type: 'error', message: "Couldn't create save. Please try again." });
          resolve(false);
        }
      });
    });
  }, [fetchSaves, notify, trackRequest]);

  const handleOverwriteSave = useCallback(async (save) => {
    if (isActionPendingRef.current || !save?.name) return;
    const precheckSocket = getSocket();
    if (!precheckSocket || !precheckSocket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return;
    }
    const confirmed = await confirm({
      title: 'Overwrite save?',
      message: `Overwrite "${save.name}" with the current room? This replaces the older save.`,
      confirmLabel: 'Overwrite',
      cancelLabel: 'Cancel',
      tone: 'primary',
    });
    if (!confirmed || isActionPendingRef.current) return;

    const socket = getSocket();
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return;
    }

    isActionPendingRef.current = true;
    setPendingSaveId(save.id);
    setPendingSaveAction('overwrite');
    const req = trackRequest((reason) => {
      isActionPendingRef.current = false;
      if (reason !== 'unmount' && isMountedRef.current) {
        setPendingSaveId(null);
        setPendingSaveAction(null);
        notify({
          type: reason === 'disconnect' ? 'warning' : 'error',
          message:
            reason === 'disconnect'
              ? 'Disconnected while overwriting — check saves after reconnecting.'
              : 'Overwrite timed out. Please try again.',
        });
      }
    });
    socket.emit(EVENTS.SAVE_CREATE, { name: save.name }, (createRes) => {
      if (!req.isActive()) return;
      if (createRes && createRes.success) {
        if (!socket.connected) {
          if (!req.finish()) return;
          isActionPendingRef.current = false;
          setPendingSaveId(null);
          setPendingSaveAction(null);
          notify({
            type: 'warning',
            message: `Saved "${save.name}", but disconnected before removing the older copy.`,
            duration: 3500,
          });
          return;
        }
        socket.emit(EVENTS.SAVE_DELETE, { saveId: save.id }, (deleteRes) => {
          if (!req.finish()) return;
          isActionPendingRef.current = false;
          setPendingSaveId(null);
          setPendingSaveAction(null);
          fetchSaves();
          if (deleteRes && deleteRes.success !== false) {
            notify({ type: 'success', message: `Updated save "${save.name}".`, duration: 2800 });
          } else {
            notify({ type: 'warning', message: `Saved "${save.name}", but the older copy could not be removed.`, duration: 3500 });
          }
        });
      } else {
        if (!req.finish()) return;
        isActionPendingRef.current = false;
        setPendingSaveId(null);
        setPendingSaveAction(null);
        notify({ type: 'error', message: "Couldn't overwrite that save." });
      }
    });
  }, [confirm, fetchSaves, notify, trackRequest]);

  const handleLoadSave = useCallback(async (saveId, onLoadSuccess) => {
    if (isActionPendingRef.current) return;
    const precheckSocket = getSocket();
    if (!precheckSocket || !precheckSocket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return;
    }
    const confirmed = await confirm({
      title: 'Load save?',
      message: 'This replaces the current room for everyone here.',
      confirmLabel: 'Load save',
      cancelLabel: 'Cancel',
      tone: 'primary',
    });
    if (!confirmed || isActionPendingRef.current) return;

    const socket = getSocket();
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return;
    }

    isActionPendingRef.current = true;
    setPendingSaveId(saveId);
    setPendingSaveAction('load');
    const req = trackRequest((reason) => {
      isActionPendingRef.current = false;
      if (reason !== 'unmount' && isMountedRef.current) {
        setPendingSaveId(null);
        setPendingSaveAction(null);
        notify({
          type: reason === 'disconnect' ? 'warning' : 'error',
          message:
            reason === 'disconnect'
              ? 'Disconnected before save finished loading.'
              : 'Loading save timed out. Please try again.',
        });
      }
    });
    socket.emit(EVENTS.SAVE_LOAD, { saveId }, (res) => {
      if (!req.finish()) return;
      isActionPendingRef.current = false;
      setPendingSaveId(null);
      setPendingSaveAction(null);
      if (res && res.success) {
        if (onLoadSuccess) onLoadSuccess();
      } else {
        console.error('Failed to load save:', res?.error);
        notify({ type: 'error', message: "Couldn't load that save. It may have been deleted." });
      }
    });
  }, [confirm, notify, trackRequest]);

  const handleDeleteSave = useCallback(async (saveId, saveName = 'this save') => {
    if (isActionPendingRef.current) return;
    const precheckSocket = getSocket();
    if (!precheckSocket || !precheckSocket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return;
    }
    const confirmed = await confirm({
      title: 'Delete save?',
      message: `Delete "${saveName}"? This can't be undone.`,
      confirmLabel: 'Delete save',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!confirmed || isActionPendingRef.current) return;

    const socket = getSocket();
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return;
    }

    isActionPendingRef.current = true;
    setPendingSaveId(saveId);
    setPendingSaveAction('delete');
    const req = trackRequest((reason) => {
      isActionPendingRef.current = false;
      if (reason !== 'unmount' && isMountedRef.current) {
        setPendingSaveId(null);
        setPendingSaveAction(null);
        notify({
          type: reason === 'disconnect' ? 'warning' : 'error',
          message:
            reason === 'disconnect'
              ? 'Disconnected — check saves after reconnecting.'
              : 'Delete timed out. Please try again.',
        });
      }
    });
    socket.emit(EVENTS.SAVE_DELETE, { saveId }, (res) => {
      if (!req.finish()) return;
      isActionPendingRef.current = false;
      setPendingSaveId(null);
      setPendingSaveAction(null);
      if (res && res.success) {
        fetchSaves();
        notify({ type: 'info', message: `Deleted "${saveName}".`, duration: 2500 });
      } else {
        console.error('Failed to delete save:', res?.error);
        notify({ type: 'error', message: "Couldn't delete that save. Please try again." });
      }
    });
  }, [confirm, fetchSaves, notify, trackRequest]);

  useEffect(() => {
    isMountedRef.current = true;
    const s = getSocket();
    const pendingRequests = pendingRequestsRef.current;

    const onDisconnect = () => {
      Array.from(pendingRequests).forEach((entry) => entry.abort('disconnect'));
    };

    const onRoomStateLoaded = ({ tabs, assets, folders, users }) => {
      const formattedTabs = (tabs || []).map((tab) => ({
        ...tab,
        locks: locksArrayToMap(tab.locks),
      }));
      setTabs(formattedTabs);
      setAssets(assets || []);
      setFolders(folders || []);
      if (Array.isArray(users) && typeof setUsers === 'function') {
        setUsers(users);
      }

      setActiveTabId((prev) => {
        if (formattedTabs.some((t) => t.id === prev)) {
          return prev;
        }
        return formattedTabs.length > 0 ? formattedTabs[0].id : 'tab-default';
      });

      setHistory([]);
      setRedoStack([]);
      setSelectedElementIds([]);
      setIsInspectorFocused(false);
      inspectorLockRef.current = false;
      notify({
        type: 'info',
        message: 'Save loaded — room updated for everyone here.',
        duration: 3500,
      });
    };

    s.on(EVENTS.ROOM_STATE_LOADED, onRoomStateLoaded);
    s.on(EVENTS.DISCONNECT, onDisconnect);

    return () => {
      isMountedRef.current = false;
      s.off(EVENTS.ROOM_STATE_LOADED, onRoomStateLoaded);
      s.off(EVENTS.DISCONNECT, onDisconnect);
      Array.from(pendingRequests).forEach((entry) => entry.abort('unmount'));
    };
  }, [setTabs, setAssets, setFolders, setActiveTabId, setHistory, setRedoStack, setSelectedElementIds, setIsInspectorFocused, inspectorLockRef, setUsers, notify]);

  return {
    saves,
    isLoadingSaves,
    savesError,
    isSaving,
    pendingSaveId,
    pendingSaveAction,
    fetchSaves,
    handleCreateSave,
    handleOverwriteSave,
    handleLoadSave,
    handleDeleteSave,
  };
}
