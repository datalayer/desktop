/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The deployments a session on Datalayer picks from: the main process lists them with the token it holds, one not
 * always on closed with why, and lends the token to the chats'
 * prefixes once. The `agentChatEnabled` flag of 0.0.5 is gone.
 */

import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const electron = vi.hoisted(() => ({
  userData: '',
  onBeforeSendHeaders: vi.fn(),
}));

vi.mock('electron', () => ({
  app: { getPath: () => electron.userData },
  session: {
    defaultSession: {
      webRequest: { onBeforeSendHeaders: electron.onBeforeSendHeaders },
    },
  },
}));

vi.mock('electron-log/main', () => ({
  default: { warn: vi.fn(), info: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

vi.mock('@datalayer/core/lib/config/planes', () => ({
  DEFAULT_PLANE_URLS: {
    aiAgentsUrl: 'https://run1.datalayer.run',
    runtimesUrl: 'https://run1.datalayer.run',
  },
}));

vi.mock('../datalayer-sdk-bridge', () => ({
  sdkBridge: {
    getConfig: () => ({
      token: 'person-token',
      iamUrl: 'https://core1.datalayer.run',
      runtimesUrl: 'https://run1.datalayer.run',
      spacerUrl: 'https://core1.datalayer.run',
    }),
    isAuthenticated: () => true,
  },
}));

/** The service, fresh: the setting is read once per launch. */
const load = async () => {
  vi.resetModules();
  return import('../app-chat');
};

describe('the deployments listed', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    electron.userData = mkdtempSync(join(tmpdir(), 'desktop-settings-'));
    electron.onBeforeSendHeaders.mockReset();
    fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        deployments: [
          {
            uid: 'dep-1',
            agentspec_name: 'Support Desk',
            state: 'live',
            version: 2,
            always_on: false,
          },
        ],
      }),
    }));
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    rmSync(electron.userData, { recursive: true, force: true });
  });

  it('lends the token to the Share panel’s requests, with nothing listed, and to nothing else', async () => {
    const chat = await load();
    chat.lendTokenToAppChats();
    const [filter, listener] = electron.onBeforeSendHeaders.mock.calls[0] as [
      { urls: string[] },
      (
        details: { url: string; requestHeaders: Record<string, string> },
        callback: (answer: { requestHeaders: Record<string, string> }) => void
      ) => void,
    ];
    expect(filter).toEqual({ urls: ['https://*/*'] });
    const sent = (url: string, requestHeaders: Record<string, string>) => {
      let headers: Record<string, string> = {};
      listener({ url, requestHeaders }, answer => {
        headers = answer.requestHeaders;
      });
      return headers;
    };
    const standIn = { Authorization: 'Bearer lent-by-the-main-process' };

    expect(chat.sharingServicesOf()).toEqual({
      spacerUrl: 'https://core1.datalayer.run',
      iamUrl: 'https://core1.datalayer.run',
    });
    expect(
      sent(
        'https://core1.datalayer.run/api/spacer/v1/decks/01J/sharing',
        standIn
      )
    ).toEqual({ Authorization: 'Bearer person-token' });
    expect(
      sent('https://core1.datalayer.run/api/iam/v1/principals/search', standIn)
    ).toEqual({ Authorization: 'Bearer person-token' });
    // Anything else of the services leaves as the view sent it.
    expect(
      sent('https://core1.datalayer.run/api/spacer/v1/decks/01J', standIn)
    ).toEqual(standIn);
    expect(
      sent('https://core1.datalayer.run/api/iam/v1/usage/credits', standIn)
    ).toEqual(standIn);
    expect(
      sent('https://evil.example/api/spacer/v1/decks/01J/sharing', standIn)
    ).toEqual(standIn);
  });

  it('on, lists the deployments; one not always on is closed, saying why', async () => {
    const chat = await load();
    chat.lendTokenToAppChats();
    chat.lendTokenToAppChats();
    expect(electron.onBeforeSendHeaders).toHaveBeenCalledTimes(1);

    const listed = await chat.listAppChatDeployments();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      'https://run1.datalayer.run/api/ai-agents/v1/agents/deployments'
    );
    expect(listed.deployments).toEqual([
      {
        kind: 'closed',
        uid: 'dep-1',
        name: 'Support Desk',
        why: 'Support Desk is not always on, so no runtime holds its agent: turn on Always on in its Ship tab to talk to it here.',
      },
    ]);
  });
});
