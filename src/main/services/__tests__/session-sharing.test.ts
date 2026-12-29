/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

// @vitest-environment node

/**
 * A session's sharing in the main process: the renderer's requests are
 * taken only for a session's address and a sharing of the two levels, and
 * answered with the token this process holds, never handed over.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

const handlers = vi.hoisted(
  () => new Map<string, (event: unknown, argument: unknown) => unknown>()
);

vi.mock('electron', () => ({
  ipcMain: {
    handle: (channel: string, handler: (e: unknown, a: unknown) => unknown) =>
      handlers.set(channel, handler),
  },
}));
vi.mock('electron-log/main', () => ({
  default: { warn: vi.fn(), info: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));
vi.mock('../datalayer-sdk-bridge', () => ({
  sdkBridge: {
    isAuthenticated: () => true,
    getConfig: () => ({ token: 'tok', iamUrl: 'https://iam.example' }),
    getAuthState: () => ({ user: { uid: 'u-opener' } }),
  },
}));
vi.mock('../app-chat', () => ({
  servicesOf: () => ({
    aiAgentsUrl: 'https://agents.example',
    runtimesUrl: 'https://runtimes.example',
  }),
}));

import {
  IPC,
  readSessionInfoAddress,
  readSessionRename,
  readSessionSharingAddress,
  readSessionSharingSave,
} from '../../../shared/types/ipc.types';
import { registerSessionSharingIpc } from '../session-sharing';

const ADDRESS = '01JAGENT000000000000000000:01JSESSION0000000000000000';

describe('a session’s sharing in the main process', () => {
  beforeEach(() => {
    handlers.clear();
    vi.unstubAllGlobals();
  });

  it('takes only a session’s address', () => {
    expect(readSessionSharingAddress({ address: ADDRESS })).toBe(ADDRESS);
    expect(() => readSessionSharingAddress({ address: '../x' })).toThrow(
      /AGENT_ULID/
    );
    expect(() => readSessionSharingAddress(ADDRESS)).toThrow(/object/);
  });

  it('keeps only the two levels of a sharing saved', () => {
    const { sharing } = readSessionSharingSave({
      address: ADDRESS,
      sharing: {
        access: {
          view: { userUids: ['u-1'], agentUids: ['a-1'] },
          admin: { userUids: ['u-2'] },
        },
      },
    });
    expect(sharing).toEqual({
      access: {
        view: { userUids: ['u-1'], teamUids: [], organizationUids: [] },
        execute: { userUids: [], teamUids: [], organizationUids: [] },
      },
    });
    expect(() =>
      readSessionSharingSave({ address: ADDRESS, sharing: {} })
    ).toThrow(/object/);
  });

  it('reads with the token it holds, and hands back no token', async () => {
    const fetched = vi.fn(async (url: string) =>
      url.endsWith('/sharing')
        ? Response.json({
            sharing: { access: {} },
            owners: [{ uid: 'u-opener' }],
            collaborators: [],
            may_share: true,
          })
        : Response.json({ users: [{ uid: 'u-opener', handle_s: 'ada' }] })
    );
    vi.stubGlobal('fetch', fetched);
    registerSessionSharingIpc();
    const read = await handlers.get(IPC.sessionSharingRead)!(null, {
      address: ADDRESS,
    });
    expect(fetched).toHaveBeenCalledTimes(2);
    expect(fetched.mock.calls[0][0]).toContain(
      'https://agents.example/api/ai-agents/v1/agents/sessions/'
    );
    expect(JSON.stringify(read)).not.toContain('tok');
    expect(read).toMatchObject({
      ok: true,
      names: { 'u-opener': '@ada' },
      me: 'u-opener',
    });
  });

  it('takes an address for the information, and an address and a title to rename', () => {
    expect(readSessionInfoAddress({ address: ADDRESS })).toBe(ADDRESS);
    expect(() => readSessionInfoAddress({ address: 'x' })).toThrow(
      /AGENT_ULID/
    );
    expect(readSessionRename({ address: ADDRESS, title: 'Q4' })).toEqual({
      address: ADDRESS,
      title: 'Q4',
    });
    expect(() => readSessionRename({ address: ADDRESS, title: 3 })).toThrow(
      /title/
    );
  });

  it('reads the information and renames an ended session with the token it holds', async () => {
    const fetched = vi.fn(async (url: string, init?: RequestInit) =>
      url.endsWith('/info')
        ? Response.json({ turns: 1 })
        : Response.json({ title: JSON.parse(String(init?.body)).title })
    );
    vi.stubGlobal('fetch', fetched);
    registerSessionSharingIpc();
    expect(
      await handlers.get(IPC.sessionInfoRead)!(null, { address: ADDRESS })
    ).toEqual({ turns: 1 });
    expect(
      await handlers.get(IPC.sessionRenameEnded)!(null, {
        address: ADDRESS,
        title: 'Q4',
      })
    ).toBe('Q4');
    expect(fetched.mock.calls[1][1]).toMatchObject({
      method: 'PATCH',
      headers: { Authorization: 'Bearer tok' },
    });
  });
});
