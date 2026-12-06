import { useEffect } from 'react';
import { useUiStore } from '../../state/uiStore.js';
import { isEditableTarget } from '../../lib/dom.js';

/**
 * Hook to register the global shortcut ('\') for toggling Focus Mode.
 */
export function useZenModeShortcut() {
  const { handleToggleZenMode } = useUiStore();

  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      if (e.key === '\\') {
        if (!isEditableTarget(e.target) && !isEditableTarget(document.activeElement)) {
          e.preventDefault();
          handleToggleZenMode();
        }
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [handleToggleZenMode]);
}
