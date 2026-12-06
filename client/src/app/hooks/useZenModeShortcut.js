import { useEffect } from 'react';
import { useUiStore } from '../../state/uiStore.js';
import { useNotificationStore } from '../../state/notificationStore.js';
import { isEditableTarget } from '../../lib/dom.js';

/**
 * Hook to register the global shortcut ('\') for toggling Focus Mode.
 */
export function useZenModeShortcut() {
  const { handleToggleZenMode, showSavesModal, showShortcutsModal, showDiceRoller, showUsersPopover } = useUiStore();
  const { confirmDialog } = useNotificationStore();

  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      if (e.defaultPrevented || confirmDialog || showSavesModal || showShortcutsModal || showDiceRoller || showUsersPopover) {
        return;
      }
      if (e.key === '\\' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (!isEditableTarget(e.target) && !isEditableTarget(document.activeElement)) {
          e.preventDefault();
          handleToggleZenMode();
        }
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [handleToggleZenMode, confirmDialog, showSavesModal, showShortcutsModal, showDiceRoller, showUsersPopover]);
}
