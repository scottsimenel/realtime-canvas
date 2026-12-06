import { createContext, useContext, useState, useCallback, useRef, useEffect, createElement } from 'react';

const NotificationContext = createContext(null);

const MAX_VISIBLE_TOASTS = 4;
const DEFAULT_DURATIONS = {
  info: 4000,
  success: 4000,
  warning: 5500,
  error: 6000,
};

let toastSeq = 0;

/**
 * Generates a unique notification toast ID.
 * @returns {string}
 */
function nextToastId() {
  toastSeq += 1;
  return `toast_${Date.now()}_${toastSeq}`;
}

/**
 * Notification & Confirmation Modal Store Provider.
 * Manages non-blocking toast notifications and promise-based confirmation dialogs.
 */
export function NotificationProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [confirmDialog, setConfirmDialog] = useState(null);

  const timersRef = useRef(new Map());
  const confirmResolverRef = useRef(null);

  const clearTimer = useCallback((id) => {
    const entry = timersRef.current.get(id);
    if (entry?.timerId) {
      clearTimeout(entry.timerId);
    }
    timersRef.current.delete(id);
  }, []);

  const dismissToast = useCallback((id) => {
    clearTimer(id);
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, [clearTimer]);

  const scheduleDismiss = useCallback((id, duration) => {
    if (!duration || duration <= 0) return;
    const existing = timersRef.current.get(id);
    if (existing?.timerId) {
      clearTimeout(existing.timerId);
    }
    const timerId = setTimeout(() => {
      dismissToast(id);
    }, duration);
    timersRef.current.set(id, {
      timerId,
      remaining: duration,
      startedAt: Date.now(),
    });
  }, [dismissToast]);

  const pauseToast = useCallback((id) => {
    const entry = timersRef.current.get(id);
    if (!entry) return;
    if (entry.timerId) {
      clearTimeout(entry.timerId);
    }
    const elapsed = Date.now() - entry.startedAt;
    const remaining = Math.max(800, entry.remaining - elapsed);
    timersRef.current.set(id, {
      timerId: null,
      remaining,
      startedAt: Date.now(),
    });
  }, []);

  const resumeToast = useCallback((id) => {
    const entry = timersRef.current.get(id);
    if (!entry || entry.timerId) return;
    scheduleDismiss(id, entry.remaining);
  }, [scheduleDismiss]);

  /**
   * Queues a non-blocking toast notification.
   * @param {Object} options
   * @param {'info'|'success'|'warning'|'error'} [options.type='info']
   * @param {string} [options.title]
   * @param {string} options.message
   * @param {number} [options.duration]
   * @returns {string} Toast ID
   */
  const notify = useCallback(({ type = 'info', title = '', message, duration } = {}) => {
    if (!message) return '';
    const id = nextToastId();
    const resolvedDuration = duration ?? DEFAULT_DURATIONS[type] ?? 4000;

    setToasts((prev) => {
      // Avoid stacking identical consecutive messages
      const duplicate = prev.find((t) => t.message === message && t.type === type);
      if (duplicate) {
        return prev;
      }
      const next = [...prev, { id, type, title, message, duration: resolvedDuration }];
      if (next.length > MAX_VISIBLE_TOASTS) {
        const dropped = next.slice(0, next.length - MAX_VISIBLE_TOASTS);
        dropped.forEach((d) => clearTimer(d.id));
        return next.slice(next.length - MAX_VISIBLE_TOASTS);
      }
      return next;
    });

    scheduleDismiss(id, resolvedDuration);
    return id;
  }, [clearTimer, scheduleDismiss]);

  /**
   * Opens an accessible in-app confirmation modal and resolves with true/false.
   * @param {Object} options
   * @param {string} options.title
   * @param {string} options.message
   * @param {string} [options.confirmLabel='Confirm']
   * @param {string} [options.cancelLabel='Cancel']
   * @param {'primary'|'danger'} [options.tone='primary']
   * @returns {Promise<boolean>}
   */
  const confirm = useCallback(({
    title = 'Confirm action',
    message,
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    tone = 'primary',
  } = {}) => {
    if (confirmResolverRef.current) {
      confirmResolverRef.current(false);
      confirmResolverRef.current = null;
    }

    return new Promise((resolve) => {
      confirmResolverRef.current = resolve;
      setConfirmDialog({
        title,
        message,
        confirmLabel,
        cancelLabel,
        tone,
      });
    });
  }, []);

  const resolveConfirm = useCallback((accepted) => {
    setConfirmDialog(null);
    if (confirmResolverRef.current) {
      const resolve = confirmResolverRef.current;
      confirmResolverRef.current = null;
      resolve(Boolean(accepted));
    }
  }, []);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((entry) => {
        if (entry?.timerId) clearTimeout(entry.timerId);
      });
      timers.clear();
      if (confirmResolverRef.current) {
        confirmResolverRef.current(false);
        confirmResolverRef.current = null;
      }
    };
  }, []);

  const value = {
    toasts,
    notify,
    dismissToast,
    pauseToast,
    resumeToast,
    confirmDialog,
    confirm,
    resolveConfirm,
  };

  // eslint-disable-next-line react-hooks/refs
  return createElement(NotificationContext.Provider, { value }, children);
}

const FALLBACK_NOTIFICATION_STORE = {
  toasts: [],
  notify: () => '',
  dismissToast: () => {},
  pauseToast: () => {},
  resumeToast: () => {},
  confirmDialog: null,
  confirm: () => Promise.resolve(true),
  resolveConfirm: () => {},
};

/**
 * Hook to consume notification toasts and confirmation dialogs.
 * Returns safe no-op fallbacks when used outside NotificationProvider (e.g. isolated unit tests).
 * @returns {object}
 */
export function useNotificationStore() {
  const context = useContext(NotificationContext);
  return context && typeof context.notify === 'function' ? context : FALLBACK_NOTIFICATION_STORE;
}
