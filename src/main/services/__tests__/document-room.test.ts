/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

// @vitest-environment node

/**
 * The door of a document's room in the main process: asked once per call
 * with the token this process holds, its answer handed over as it came,
 * a refusal said in the door's own sentence, nothing asked signed out.
 */

import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ ipcMain: { handle: vi.fn() } }));
vi.mock('electron-log/main', () => ({
  default: { warn: vi.fn(), info: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));
vi.mock('../datalayer-sdk-bridge', () => ({
  sdkBridge: { isAuthenticated: () => false, getConfig: () => ({}) },
}));

import { websocketOriginOf } from '../../../shared/documentRoom';
import { askDocumentRoomDoor } from '../document-room';

const DOOR = {
  endpoint: '/api/spacer/v1/sync',
  kind: 'document',
  token: 'room-token',
  access: 'update',
};

function world(
  respond: () => Promise<Response> | Response,
  token: string | null = 'tok'
) {
  const fetched = vi.fn(async (_url: unknown, _init?: unknown) => respond());
  return {
    fetched,
    deps: {
      token: () => token,
      spacerUrl: () => 'https://spacer.example/',
      fetch: fetched as unknown as typeof fetch,
    },
  };
}

describe('the door of a document’s room', () => {
  it('asks Spacer once with the token and hands the answer over', async () => {
    const { deps, fetched } = world(() => Response.json(DOOR));

    expect(await askDocumentRoomDoor(deps, 'd 1')).toEqual({
      ok: true,
      doorUrl: 'https://spacer.example/api/spacer/v1/sync/document/d%201',
      door: DOOR,
    });
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(fetched).toHaveBeenCalledWith(
      'https://spacer.example/api/spacer/v1/sync/document/d%201',
      {
        method: 'GET',
        headers: { Accept: 'application/json', Authorization: 'Bearer tok' },
      }
    );
  });

  it('asks nothing signed out', async () => {
    const { deps, fetched } = world(() => Response.json(DOOR), null);

    expect(await askDocumentRoomDoor(deps, 'd1')).toEqual({
      ok: false,
      status: 401,
      message: 'Sign in to Datalayer to open this document.',
    });
    expect(fetched).not.toHaveBeenCalled();
  });

  it('says a refusal in the door’s sentence, or its own for the status', async () => {
    const said = world(() =>
      Response.json({ detail: 'Only members open it.' }, { status: 403 })
    );
    expect(await askDocumentRoomDoor(said.deps, 'd1')).toEqual({
      ok: false,
      status: 403,
      message: 'Only members open it.',
    });

    const silent = world(() => new Response('', { status: 403 }));
    expect(await askDocumentRoomDoor(silent.deps, 'd1')).toEqual({
      ok: false,
      status: 403,
      message: 'You do not have access to this document.',
    });

    const missing = world(() => new Response('', { status: 404 }));
    expect((await askDocumentRoomDoor(missing.deps, 'd1')).ok).toBe(false);
  });

  it('says a door that cannot be reached', async () => {
    const { deps } = world(() => {
      throw new Error('getaddrinfo ENOTFOUND');
    });

    expect(await askDocumentRoomDoor(deps, 'd1')).toEqual({
      ok: false,
      status: 0,
      message:
        'The room of this document cannot be reached: getaddrinfo ENOTFOUND',
    });
  });
});

describe('where the rooms are, for the window’s connect-src', () => {
  it('is the websocket origin of an HTTPS Spacer, and nothing else', () => {
    expect(websocketOriginOf('https://spacer.example/api')).toBe(
      'wss://spacer.example'
    );
    expect(websocketOriginOf('https://spacer.example:8443')).toBe(
      'wss://spacer.example:8443'
    );
    expect(websocketOriginOf('http://localhost:8888')).toBe('');
    expect(websocketOriginOf('https://u:p@spacer.example')).toBe('');
    expect(websocketOriginOf(undefined)).toBe('');
  });
});
