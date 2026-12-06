import { io } from 'socket.io-client';

export const SOCKET_URL = import.meta.env.DEV
  ? (import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000')
  : window.location.origin;

let socket = null;

/**
 * Returns the lazily initialized Socket.io instance singleton.
 * @returns {import('socket.io-client').Socket} The socket instance.
 */
export const getSocket = () => {
  if (!socket) {
    socket = io(SOCKET_URL, {
      autoConnect: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1500,
      reconnectionDelayMax: 10000,
    });
  }
  return socket;
};

/**
 * Forces an immediate reconnection attempt if the socket is disconnected,
 * clearing any active backoff timer first so connect() opens right away.
 */
export const reconnectSocket = () => {
  const s = getSocket();
  if (s && !s.connected) {
    if (typeof s.disconnect === 'function') {
      s.disconnect();
    }
    if (typeof s.connect === 'function') {
      s.connect();
    }
  }
  return s;
};
