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
import { LENT_TOKEN } from '../../../shared/sharing';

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
        details: {
          url: string;
          method: string;
          requestHeaders: Record<string, string>;
        },
        callback: (answer: { requestHeaders: Record<string, string> }) => void
      ) => void,
    ];
    expect(filter).toEqual({ urls: ['https://*/*'] });
    const standIn = { Authorization: `Bearer ${LENT_TOKEN}` };
    const signed = { Authorization: 'Bearer person-token' };
    const sent = (method: string, url: string) => {
      let headers: Record<string, string> = {};
      listener({ url, method, requestHeaders: standIn }, answer => {
        headers = answer.requestHeaders;
      });
      return headers;
    };
    const CORE = 'https://core1.datalayer.run';
    const DECK = `${CORE}/api/spacer/v1/decks/01J/sharing`;

    expect(chat.sharingServicesOf()).toEqual({
      spacerUrl: CORE,
      iamUrl: CORE,
    });
    // No panel shown: the sharing of no item is signed; IAM's reads are.
    expect(sent('GET', DECK)).toEqual(standIn);
    expect(sent('POST', `${CORE}/api/iam/v1/principals/search`)).toEqual(
      signed
    );

    chat.sharingOpenedOn({ kind: 'deck', uid: '01J' });
    expect(sent('GET', DECK)).toEqual(signed);
    expect(sent('DELETE', `${DECK}/links/l1`)).toEqual(signed);
    // Another item's sharing leaves as the view sent it.
    expect(sent('GET', `${CORE}/api/spacer/v1/decks/01K/sharing`)).toEqual(
      standIn
    );
    // No change of IAM is signed, on a read's route or another.
    for (const method of ['DELETE', 'PATCH', 'PUT', 'POST']) {
      expect(sent(method, `${CORE}/api/iam/v1/teams/01JTEAM`)).toEqual(standIn);
    }
    expect(sent('GET', `${CORE}/api/iam/v1/teams/01JTEAM`)).toEqual(signed);
    expect(sent('GET', `${CORE}/api/iam/v1/principals/search`)).toEqual(
      standIn
    );
    // Anything else of the services leaves as the view sent it.
    expect(sent('GET', `${CORE}/api/spacer/v1/decks/01J`)).toEqual(standIn);
    expect(sent('GET', `${CORE}/api/iam/v1/usage/credits`)).toEqual(standIn);
    expect(
      sent('GET', 'https://evil.example/api/spacer/v1/decks/01J/sharing')
    ).toEqual(standIn);

    // Another panel's closing leaves this one; its own ends the signing.
    chat.sharingClosedOn({ kind: 'deck', uid: '01K' });
    expect(sent('GET', DECK)).toEqual(signed);
    chat.sharingClosedOn({ kind: 'deck', uid: '01J' });
    expect(sent('GET', DECK)).toEqual(standIn);
    // Signed out: nothing of the item shown stays.
    chat.sharingOpenedOn({ kind: 'deck', uid: '01J' });
    chat.forgetAppChats();
    expect(sent('GET', DECK)).toEqual(standIn);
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
