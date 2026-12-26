/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The proxy's bridge over a stand-in for Electron: each listener of the
 * proxied WebSockets' events has its own stop, which leaves the others
 * listening.
 */

import { EventEmitter } from 'events';
import { describe, expect, it, vi } from 'vitest';

const electron = vi.hoisted(() => ({
  exposed: new Map<string, unknown>(),
  ipc: null as unknown as EventEmitter,
}));

vi.mock('electron', async () => {
  const { EventEmitter: Emitter } = await import('events');
  electron.ipc = new Emitter();
  return {
    contextBridge: {
      exposeInMainWorld: (name: string, api: unknown) =>
        electron.exposed.set(name, api),
    },
    ipcRenderer: Object.assign(electron.ipc, {
      invoke: vi.fn(),
      send: vi.fn(),
    }),
  };
});

import '../index';

interface SocketEvent {
  id: string;
  type: string;
}

interface ProxyApi {
  onWebSocketEvent: (callback: (event: SocketEvent) => void) => () => void;
  removeWebSocketEventListener?: unknown;
}

describe('the events of the proxied WebSockets', () => {
  it('stops one listener and leaves the others listening', () => {
    const api = electron.exposed.get('proxyAPI') as ProxyApi;
    const first = vi.fn();
    const second = vi.fn();
    const stopFirst = api.onWebSocketEvent(first);
    const stopSecond = api.onWebSocketEvent(second);
    electron.ipc.emit('websocket-event', {}, { id: 'a', type: 'open' });
    expect(first).toHaveBeenCalledWith({ id: 'a', type: 'open' });
    expect(second).toHaveBeenCalledWith({ id: 'a', type: 'open' });

    stopFirst();
    electron.ipc.emit('websocket-event', {}, { id: 'b', type: 'message' });
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenLastCalledWith({ id: 'b', type: 'message' });
    expect(electron.ipc.listenerCount('websocket-event')).toBe(1);

    stopSecond();
    expect(electron.ipc.listenerCount('websocket-event')).toBe(0);
    // Nothing removes every listener at once.
    expect(api.removeWebSocketEventListener).toBeUndefined();
  });
});
