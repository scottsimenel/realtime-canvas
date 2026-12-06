import { UiProvider } from '../state/uiStore.js';
import { NotificationProvider } from '../state/notificationStore.js';
import { DiceProvider } from '../state/diceStore.js';
import { CanvasProvider } from '../state/canvasStore.js';
import { SelectionProvider } from '../state/selectionStore.js';
import { HistoryProvider } from '../state/historyStore.js';
import { ClipboardProvider } from '../state/clipboardStore.js';
import { UploadProvider } from '../state/uploadStore.js';
import ToastContainer from '../components/common/ToastContainer.jsx';
import ConfirmDialog from '../components/common/ConfirmDialog.jsx';

/**
 * Global App State and Socket Providers.
 * Nesting structure for application contexts:
 * Notification -> Ui -> Dice -> Upload -> Canvas -> Selection -> History -> Clipboard
 */
export function AppProviders({ children }) {
  return (
    <NotificationProvider>
      <UiProvider>
        <DiceProvider>
          <UploadProvider>
            <CanvasProvider>
              <SelectionProvider>
                <HistoryProvider>
                  <ClipboardProvider>
                    {children}
                    <ToastContainer />
                    <ConfirmDialog />
                  </ClipboardProvider>
                </HistoryProvider>
              </SelectionProvider>
            </CanvasProvider>
          </UploadProvider>
        </DiceProvider>
      </UiProvider>
    </NotificationProvider>
  );
}
