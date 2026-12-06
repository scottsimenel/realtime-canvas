import { EVENTS } from '../../../shared/protocol.js';

export const DEFAULT_SOCKET_REQUEST_TIMEOUT_MS = 10000;

/**
 * Emits a Socket.IO request with single-settlement, disconnect, and timeout
 * recovery so callers never hang silently when connectivity drops mid-flight.
 */
export function emitSocketRequest(
  socket,
  eventName,
  payload,
  onResult,
  timeoutMs = DEFAULT_SOCKET_REQUEST_TIMEOUT_MS
) {
  let settled = false;
  let timerId = null;

  const finish = (result) => {
    if (settled) return;
    settled = true;
    if (timerId) {
      clearTimeout(timerId);
    }
    socket.off?.(EVENTS.DISCONNECT, onDisconnect);
    onResult(result);
  };

  const onDisconnect = () => finish({ success: false, disconnected: true });
  timerId = setTimeout(() => finish({ success: false, timedOut: true }), timeoutMs);

  if (typeof socket.once === 'function') {
    socket.once(EVENTS.DISCONNECT, onDisconnect);
  } else {
    socket.on?.(EVENTS.DISCONNECT, onDisconnect);
  }

  socket.emit(eventName, payload, (res) => finish(res || { success: false }));
}
