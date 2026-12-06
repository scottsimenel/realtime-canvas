import { describe, expect, test, vi, beforeEach } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { NotificationProvider, useNotificationStore } from '../notificationStore.js';

describe('notificationStore', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  test('returns safe fallback when used outside NotificationProvider', async () => {
    let store;
    function Probe() {
      store = useNotificationStore();
      return null;
    }
    renderToString(React.createElement(Probe));
    expect(store.toasts).toEqual([]);
    expect(store.notify({ message: 'hi' })).toBe('');
    await expect(store.confirm({ message: 'proceed?' })).resolves.toBe(true);
  });

  test('NotificationProvider provides notify, dismissToast, and confirm APIs', () => {
    let store;
    function Probe() {
      store = useNotificationStore();
      return null;
    }
    renderToString(React.createElement(NotificationProvider, null, React.createElement(Probe)));
    expect(typeof store.notify).toBe('function');
    expect(typeof store.dismissToast).toBe('function');
    expect(typeof store.confirm).toBe('function');
    expect(typeof store.resolveConfirm).toBe('function');
  });
});
