import { EVENTS } from '../../../../shared/protocol.js';
import { useEffect, useState, useCallback } from 'react';
import { getSocket } from '../../lib/socket.js';
import { locksArrayToMap } from '../../lib/locks.js';
import { useCanvasStore } from '../../state/canvasStore.js';
import { useSelectionStore } from '../../state/selectionStore.js';
import { useUploadStore } from '../../state/uploadStore.js';
import { useHistoryStore } from '../../state/historyStore.js';
import { useNotificationStore } from '../../state/notificationStore.js';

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

  const fetchSaves = useCallback(() => {
    const socket = getSocket();
    if (!socket || !socket.connected) {
      setSavesError('Offline — reconnect to load saves.');
      return;
    }

    setIsLoadingSaves(true);
    setSavesError('');
    socket.emit(EVENTS.SAVE_LIST, (res) => {
      setIsLoadingSaves(false);
      if (res && res.success) {
        setSaves(res.saves || []);
      } else {
        console.error('Failed to fetch saves:', res?.error);
        setSavesError("Couldn't load saves. Please try again.");
      }
    });
  }, []);

  const handleCreateSave = useCallback((name) => {
    return new Promise((resolve) => {
      const socket = getSocket();
      if (!socket || !socket.connected) {
        notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
        resolve(false);
        return;
      }

      setIsSaving(true);
      socket.emit(EVENTS.SAVE_CREATE, { name }, (res) => {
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
  }, [fetchSaves, notify]);

  const handleOverwriteSave = useCallback(async (save) => {
    if (!save?.name) return;
    const confirmed = await confirm({
      title: 'Overwrite save?',
      message: `Overwrite "${save.name}" with the current room? This replaces the older save.`,
      confirmLabel: 'Overwrite',
      cancelLabel: 'Cancel',
      tone: 'primary',
    });
    if (!confirmed) return;

    const socket = getSocket();
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return;
    }

    setPendingSaveId(save.id);
    socket.emit(EVENTS.SAVE_CREATE, { name: save.name }, (createRes) => {
      if (createRes && createRes.success) {
        socket.emit(EVENTS.SAVE_DELETE, { saveId: save.id }, (deleteRes) => {
          setPendingSaveId(null);
          fetchSaves();
          if (deleteRes && deleteRes.success !== false) {
            notify({ type: 'success', message: `Updated save "${save.name}".`, duration: 2800 });
          } else {
            notify({ type: 'warning', message: `Saved "${save.name}", but the older copy could not be removed.`, duration: 3500 });
          }
        });
      } else {
        setPendingSaveId(null);
        notify({ type: 'error', message: "Couldn't overwrite that save." });
      }
    });
  }, [confirm, fetchSaves, notify]);

  const handleLoadSave = useCallback(async (saveId, onLoadSuccess) => {
    const confirmed = await confirm({
      title: 'Load save?',
      message: 'This replaces the current room for everyone here.',
      confirmLabel: 'Load save',
      cancelLabel: 'Cancel',
      tone: 'primary',
    });
    if (!confirmed) return;

    const socket = getSocket();
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return;
    }

    setPendingSaveId(saveId);
    socket.emit(EVENTS.SAVE_LOAD, { saveId }, (res) => {
      setPendingSaveId(null);
      if (res && res.success) {
        if (onLoadSuccess) onLoadSuccess();
      } else {
        console.error('Failed to load save:', res?.error);
        notify({ type: 'error', message: "Couldn't load that save. It may have been deleted." });
      }
    });
  }, [confirm, notify]);

  const handleDeleteSave = useCallback(async (saveId, saveName = 'this save') => {
    const confirmed = await confirm({
      title: 'Delete save?',
      message: `Delete "${saveName}"? This can't be undone.`,
      confirmLabel: 'Delete save',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!confirmed) return;

    const socket = getSocket();
    if (!socket || !socket.connected) {
      notify({ type: 'warning', message: 'Offline — waiting to reconnect.' });
      return;
    }

    setPendingSaveId(saveId);
    socket.emit(EVENTS.SAVE_DELETE, { saveId }, (res) => {
      setPendingSaveId(null);
      if (res && res.success) {
        fetchSaves();
        notify({ type: 'info', message: `Deleted "${saveName}".`, duration: 2500 });
      } else {
        console.error('Failed to delete save:', res?.error);
        notify({ type: 'error', message: "Couldn't delete that save. Please try again." });
      }
    });
  }, [confirm, fetchSaves, notify]);

  useEffect(() => {
    const s = getSocket();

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

    return () => {
      s.off(EVENTS.ROOM_STATE_LOADED, onRoomStateLoaded);
    };
  }, [setTabs, setAssets, setFolders, setActiveTabId, setHistory, setRedoStack, setSelectedElementIds, setIsInspectorFocused, inspectorLockRef, setUsers, notify]);

  return {
    saves,
    isLoadingSaves,
    savesError,
    isSaving,
    pendingSaveId,
    fetchSaves,
    handleCreateSave,
    handleOverwriteSave,
    handleLoadSave,
    handleDeleteSave,
  };
}
