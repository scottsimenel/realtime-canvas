import { useCallback } from 'react';
import { useHistoryStore } from '../../state/historyStore.js';
import { useDiceStore } from '../../state/diceStore.js';
import { useUploadStore } from '../../state/uploadStore.js';
import { useClipboardStore } from '../../state/clipboardStore.js';
import { useSelectionStore } from '../../state/selectionStore.js';
import { useUiStore } from '../../state/uiStore.js';

/**
 * Hook returning a resetRoomState callback that clears room-scoped client stores
 * and transient overlays when leaving or switching rooms.
 * @returns {function(): void}
 */
export function useRoomReset() {
  const { clearHistory } = useHistoryStore();
  const { clearDiceState } = useDiceStore();
  const { clearUploadState } = useUploadStore();
  const { clearClipboard } = useClipboardStore();
  const { setSelectedElementIds } = useSelectionStore();
  const { setShowSavesModal, setShowShortcutsModal, setShowDiceRoller } = useUiStore();

  return useCallback(() => {
    clearHistory();
    clearDiceState();
    clearUploadState();
    clearClipboard();
    setSelectedElementIds([]);
    setShowSavesModal(false);
    setShowShortcutsModal(false);
    setShowDiceRoller(false);
  }, [
    clearHistory,
    clearDiceState,
    clearUploadState,
    clearClipboard,
    setSelectedElementIds,
    setShowSavesModal,
    setShowShortcutsModal,
    setShowDiceRoller,
  ]);
}
