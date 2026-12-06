import { useCallback } from 'react';
import { useHistoryStore } from '../../state/historyStore.js';
import { useDiceStore } from '../../state/diceStore.js';
import { useUploadStore } from '../../state/uploadStore.js';
import { useClipboardStore } from '../../state/clipboardStore.js';
import { useSelectionStore } from '../../state/selectionStore.js';
import { useUiStore } from '../../state/uiStore.js';
import { useCanvasStore } from '../../state/canvasStore.js';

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
  const { setSelectedElementIds, setIsInspectorFocused } = useSelectionStore();
  const { setShowSavesModal, setShowShortcutsModal, setShowDiceRoller, setShowUsersPopover } = useUiStore();
  const { resetCanvasState } = useCanvasStore();

  return useCallback(() => {
    clearHistory();
    clearDiceState();
    clearUploadState();
    clearClipboard();
    resetCanvasState?.();
    setSelectedElementIds([]);
    setIsInspectorFocused?.(false);
    setShowSavesModal(false);
    setShowShortcutsModal(false);
    setShowDiceRoller(false);
    setShowUsersPopover(false);
  }, [
    clearHistory,
    clearDiceState,
    clearUploadState,
    clearClipboard,
    resetCanvasState,
    setSelectedElementIds,
    setIsInspectorFocused,
    setShowSavesModal,
    setShowShortcutsModal,
    setShowDiceRoller,
    setShowUsersPopover,
  ]);
}
