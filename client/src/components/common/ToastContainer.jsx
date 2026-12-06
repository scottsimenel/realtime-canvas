import Icon from './Icon.jsx';
import { useNotificationStore } from '../../state/notificationStore.js';

const TOAST_STYLES = {
  info: {
    container: 'bg-slate-900/95 border-sky-500/40 text-slate-100',
    icon: 'info',
    iconClass: 'text-sky-400',
  },
  success: {
    container: 'bg-slate-900/95 border-emerald-500/40 text-slate-100',
    icon: 'check-circle',
    iconClass: 'text-emerald-400',
  },
  warning: {
    container: 'bg-slate-900/95 border-amber-500/40 text-slate-100',
    icon: 'alert-triangle',
    iconClass: 'text-amber-400',
  },
  error: {
    container: 'bg-slate-900/95 border-rose-500/50 text-slate-100',
    icon: 'alert-circle',
    iconClass: 'text-rose-400',
  },
};

/**
 * ToastContainer Component.
 * Renders non-blocking toast notifications in the bottom-left (bottom-center on mobile).
 */
export default function ToastContainer() {
  const { toasts, dismissToast, pauseToast, resumeToast } = useNotificationStore();

  if (!toasts || toasts.length === 0) return null;

  return (
    <div
      role="region"
      aria-label="Notifications"
      aria-live="polite"
      className="fixed bottom-24 left-1/2 -translate-x-1/2 sm:bottom-6 sm:left-6 sm:translate-x-0 z-[60] pointer-events-none flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]"
    >
      {toasts.map((toast) => {
        const style = TOAST_STYLES[toast.type] || TOAST_STYLES.info;
        return (
          <div
            key={toast.id}
            role={toast.type === 'error' ? 'alert' : 'status'}
            onMouseEnter={() => pauseToast(toast.id)}
            onMouseLeave={() => resumeToast(toast.id)}
            onFocus={() => pauseToast(toast.id)}
            onBlur={() => resumeToast(toast.id)}
            className={`pointer-events-auto flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl border backdrop-blur-xl shadow-2xl text-xs transition-all animate-in fade-in slide-in-from-bottom-2 duration-150 ${style.container}`}
          >
            <Icon name={style.icon} className={`w-4 h-4 shrink-0 mt-0.5 ${style.iconClass}`} />
            <div className="flex-1 min-w-0">
              {toast.title && (
                <div className="font-semibold text-slate-100 leading-snug">{toast.title}</div>
              )}
              <div className="text-slate-200 leading-snug break-words">{toast.message}</div>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="w-6 h-6 -mr-1 -mt-0.5 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 transition cursor-pointer shrink-0"
              aria-label="Dismiss notification"
            >
              <Icon name="x" className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
