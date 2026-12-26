/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The proxied WebSockets over a stand-in for the main process's bridge:
 * two sockets open at once (two notebooks, each on its kernel), each with
 * its own listener; one that closes leaves the other receiving.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../utils/logger', () => ({
  proxyLogger: { debug: vi.fn(), info: vi.fn(), error: vi.fn() },
}));

import { ProxyWebSocket } from '../proxyServiceManager';

interface SocketEvent {
  id: string;
  type: 'open' | 'message' | 'close' | 'error';
  data?: unknown;
}

const listeners = new Set<(event: SocketEvent) => void>();
const closed: string[] = [];
let opened = 0;

/** The main process tells an event: every listener hears it, as over IPC. */
const tell = (event: SocketEvent): void => {
  for (const listener of [...listeners]) {
    listener(event);
  }
};

beforeEach(() => {
  listeners.clear();
  closed.length = 0;
  opened = 0;
  (window as unknown as { proxyAPI: unknown }).proxyAPI = {
    websocketOpen: async () => {
      opened += 1;
      return { id: `ws-${opened}` };
    },
    websocketSend: vi.fn(),
    websocketClose: ({ id }: { id: string }) => {
      closed.push(id);
    },
    onWebSocketEvent: (listener: (event: SocketEvent) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
});

describe('the proxied WebSockets', () => {
  it('leaves the other sockets receiving when one closes', async () => {
    const first = new ProxyWebSocket('wss://run.example/r1/api/kernels/k1');
    const second = new ProxyWebSocket('wss://run.example/r2/api/kernels/k2');
    await vi.waitFor(() => expect(listeners.size).toBe(2));
    tell({ id: 'ws-1', type: 'open' });
    tell({ id: 'ws-2', type: 'open' });
    expect(first.readyState).toBe(ProxyWebSocket.OPEN);
    expect(second.readyState).toBe(ProxyWebSocket.OPEN);
    const firstHeard = vi.fn();
    const secondHeard = vi.fn();
    first.addEventListener('message', event =>
      firstHeard((event as MessageEvent).data)
    );
    second.addEventListener('message', event =>
      secondHeard((event as MessageEvent).data)
    );

    // The first notebook is closed: its socket, and its listener alone.
    first.close();
    expect(closed).toEqual(['ws-1']);
    expect(listeners.size).toBe(1);

    tell({ id: 'ws-2', type: 'message', data: 'still here' });
    expect(secondHeard).toHaveBeenCalledTimes(1);
    expect(secondHeard).toHaveBeenCalledWith('still here');
    expect(firstHeard).not.toHaveBeenCalled();

    // The server ends the second one: it hears its own close, and stops.
    const ended = vi.fn();
    second.addEventListener('close', ended);
    tell({ id: 'ws-2', type: 'close' });
    expect(ended).toHaveBeenCalledTimes(1);
    expect(second.readyState).toBe(ProxyWebSocket.CLOSED);
    expect(listeners.size).toBe(0);
  });
});
