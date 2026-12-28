/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

// @vitest-environment node

/**
 * The account from the main process: the profile read at IAM with the
 * token (whoami, then the organizations and the teams, whose refusal
 * leaves the person read), the name changed with `PUT /me`, nothing asked
 * signed out; and the settings — each switch and the path of `agent`
 * written to `settings.json` and read back from it, as after a restart.
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({
  app: { getPath: () => '/nowhere', getVersion: () => '0.0.0' },
  ipcMain: { handle: vi.fn() },
}));
vi.mock('electron-log/main', () => ({
  default: { warn: vi.fn(), info: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));
const bridge = vi.hoisted(() => ({
  retryRestore: vi.fn(async () => undefined),
  getAuthState: vi.fn(),
}));
vi.mock('../datalayer-sdk-bridge', () => ({
  sdkBridge: {
    isAuthenticated: () => false,
    getConfig: () => ({}),
    retryRestore: bridge.retryRestore,
    getAuthState: bridge.getAuthState,
  },
}));
vi.mock('../app-chat', () => ({
  servicesOf: () => ({ aiAgentsUrl: '', runtimesUrl: '' }),
}));
vi.mock('../local-runtime', () => ({
  localRuntimes: { detect: vi.fn(), folders: () => ({ folders: [] }) },
}));
vi.mock('../../app/environment', () => ({ isDevelopment: () => false }));

import type { AgentFound } from '../../../shared/account';
import { DESKTOP_SETTINGS_FILE } from '../../../shared/appChat';
import { ipcMain } from 'electron';
import {
  ACCOUNT_SIGNED_OUT,
  accountCalls,
  type AccountDeps,
  registerAccountIpc,
} from '../account';

const IAM = 'https://iam.example';

const WHOAMI = {
  profile: {
    uid: '01ADA',
    handle_s: 'ada',
    first_name_t: 'Ada',
    last_name_t: 'Lovelace',
    email_s: 'ada@example.com',
    roles_ss: ['platform_member'],
  },
};

const FOUND: AgentFound = {
  ok: true,
  path: '/usr/bin/agent',
  version: '1.13.50',
  sentence: '',
};

let folder = '';

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'desktop-account-'));
});
afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

interface Asked {
  url: string;
  method: string;
  authorization: string;
  body: unknown;
}

function world(
  answers: Array<{ status: number; body: unknown } | Error>,
  over: Partial<AccountDeps> = {}
) {
  const asked: Asked[] = [];
  const switched: Array<[string, boolean]> = [];
  const state = { token: 'tok' as string | null, renamed: 0, agent: FOUND };
  const deps: AccountDeps = {
    token: () => state.token,
    fetch: (async (input: unknown, init?: RequestInit) => {
      asked.push({
        url: String(input),
        method: init?.method ?? 'GET',
        authorization:
          (init?.headers as Record<string, string> | undefined)
            ?.Authorization ?? '',
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      });
      const answer = answers.shift();
      if (!answer) {
        throw new Error('nothing more to answer');
      }
      if (answer instanceof Error) {
        throw answer;
      }
      return new Response(JSON.stringify(answer.body), {
        status: answer.status,
      });
    }) as typeof fetch,
    iamUrl: () => `${IAM}/`,
    settings: { userData: () => folder },
    agent: async () => state.agent,
    folders: () => ['/home/ada/project', '/home/ada/site'],
    services: () => ({
      iam: IAM,
      runtimes: 'https://runtimes.example',
      spacer: 'https://spacer.example',
      aiAgents: 'https://agents.example',
      web: 'https://datalayer.ai',
    }),
    version: () => '0.1.7',
    switched: (name, on) => switched.push([name, on]),
    renamed: async () => {
      state.renamed += 1;
    },
    ...over,
  };
  return { asked, switched, state, account: accountCalls(deps) };
}

describe('the profile', () => {
  it('is read at IAM with the token: the person, then their organizations and teams', async () => {
    const { asked, account } = world([
      { status: 200, body: WHOAMI },
      {
        status: 200,
        body: {
          principals: [
            { kind: 'organization', uid: 'o1', handle: 'acme', name: 'Acme' },
          ],
        },
      },
    ]);
    const person = await account.profile();
    expect(asked.map(one => one.url)).toEqual([
      `${IAM}/api/iam/v1/whoami`,
      `${IAM}/api/iam/v1/principals/shareable`,
    ]);
    expect(asked.every(one => one.authorization === 'Bearer tok')).toBe(true);
    expect(person.displayName).toBe('Ada Lovelace');
    expect(person.roles).toEqual(['platform_member']);
    expect(person.organizations?.map(one => one.name)).toEqual(['Acme']);
    expect(person.teams).toEqual([]);
  });

  it('keeps the person when the organizations are refused or do not answer', async () => {
    const refused = world([
      { status: 200, body: WHOAMI },
      { status: 500, body: {} },
    ]);
    expect((await refused.account.profile()).organizations).toBeNull();
    const down = world([{ status: 200, body: WHOAMI }, new Error('offline')]);
    const person = await down.account.profile();
    expect(person.handle).toBe('ada');
    expect(person.teams).toBeNull();
  });

  it('says IAM’s refusal', async () => {
    const { account } = world([
      { status: 401, body: { detail: 'Invalid authentication token' } },
    ]);
    await expect(account.profile()).rejects.toThrow(
      'Your profile could not be read: Invalid authentication token'
    );
  });

  it('asks nothing signed out', async () => {
    const { asked, state, account } = world([]);
    state.token = null;
    await expect(account.profile()).rejects.toThrow(ACCOUNT_SIGNED_OUT);
    await expect(
      account.rename({ firstName: 'Ada', lastName: 'Byron' })
    ).rejects.toThrow(ACCOUNT_SIGNED_OUT);
    expect(asked).toEqual([]);
  });
});

describe('the name', () => {
  it('is changed with PUT /me, the names alone, then the person is read again', async () => {
    const { asked, state, account } = world([
      { status: 200, body: { success: true } },
      {
        status: 200,
        body: { profile: { ...WHOAMI.profile, last_name_t: 'Byron' } },
      },
      { status: 200, body: { principals: [] } },
    ]);
    const person = await account.rename({
      firstName: ' Ada ',
      lastName: 'Byron',
    });
    expect(asked[0]).toEqual({
      url: `${IAM}/api/iam/v1/me`,
      method: 'PUT',
      authorization: 'Bearer tok',
      body: { firstName: 'Ada', lastName: 'Byron' },
    });
    expect(state.renamed).toBe(1);
    expect(person.displayName).toBe('Ada Byron');
  });

  it('is not sent empty, and IAM’s refusal is said', async () => {
    const empty = world([]);
    await expect(
      empty.account.rename({ firstName: ' ', lastName: 'Byron' })
    ).rejects.toThrow('Type a first name and a last name.');
    expect(empty.asked).toEqual([]);
    const refused = world([
      { status: 422, body: { detail: 'The first name is not accepted.' } },
    ]);
    await expect(
      refused.account.rename({ firstName: 'Ada', lastName: 'Byron' })
    ).rejects.toThrow(
      'Your name could not be saved: The first name is not accepted.'
    );
    expect(refused.state.renamed).toBe(0);
  });
});

describe('the settings', () => {
  const file = () => join(folder, DESKTOP_SETTINGS_FILE);
  const kept = () => JSON.parse(readFileSync(file(), 'utf8'));

  it('are read with no file: the notification on, the sound off, agent found by the app', async () => {
    const { account } = world([]);
    expect(await account.settings()).toEqual({
      approvalNotifications: true,
      attentionSound: false,
      agentPath: '',
      agent: FOUND,
      folders: ['/home/ada/project', '/home/ada/site'],
      userData: folder,
      settingsFile: file(),
      services: {
        iam: IAM,
        runtimes: 'https://runtimes.example',
        spacer: 'https://spacer.example',
        aiAgents: 'https://agents.example',
        web: 'https://datalayer.ai',
      },
      version: '0.1.7',
    });
  });

  it('keeps each switch in settings.json, read back by an app started again', async () => {
    writeFileSync(file(), JSON.stringify({ other: 'stays' }));
    const { account, switched } = world([]);
    account.setSwitch('approvalNotifications', false);
    account.setSwitch('attentionSound', true);
    expect(kept()).toEqual({
      other: 'stays',
      approvalNotifications: false,
      attentionSound: true,
    });
    expect(switched).toEqual([
      ['approvalNotifications', false],
      ['attentionSound', true],
    ]);
    // Another launch: new calls over the same folder.
    const again = await world([]).account.settings();
    expect(again.approvalNotifications).toBe(false);
    expect(again.attentionSound).toBe(true);
    account.setSwitch('attentionSound', false);
    expect((await world([]).account.settings()).attentionSound).toBe(false);
  });

  it('keeps the path of agent, judges agent again, and lets the app find it when emptied', async () => {
    const { account, state } = world([]);
    state.agent = {
      ok: false,
      path: '',
      version: '',
      sentence: '`agent` was not found at /opt/agent.',
    };
    expect(await account.setAgentPath('  /opt/agent ')).toEqual(state.agent);
    expect(kept()).toEqual({ agentPath: '/opt/agent' });
    expect((await world([]).account.settings()).agentPath).toBe('/opt/agent');
    state.agent = FOUND;
    expect(await account.setAgentPath('')).toEqual(FOUND);
    expect((await world([]).account.settings()).agentPath).toBe('');
  });
});

describe('who is signed in, asked by the renderer', () => {
  it('answers the person from the session held here, never its token', async () => {
    bridge.getAuthState.mockReturnValue({
      isAuthenticated: true,
      token: 'person-token',
      runUrl: IAM,
      user: {
        uid: '01ADA',
        firstName: 'Ada',
        lastName: 'Lovelace',
        displayName: 'ada-l',
        handle: 'ada',
        email: 'ada@example.com',
        avatarUrl: '',
      },
    });
    registerAccountIpc(world([]).account);
    const handler = vi
      .mocked(ipcMain.handle)
      .mock.calls.find(([channel]) => channel === 'account:identity')?.[1] as
      (() => Promise<unknown>) | undefined;

    const identity = await handler?.();

    expect(identity).toEqual({
      signedIn: true,
      person: {
        uid: '01ADA',
        displayName: 'Ada Lovelace',
        handle: 'ada',
        email: 'ada@example.com',
        avatarUrl: '',
      },
    });
    expect(JSON.stringify(identity)).not.toContain('person-token');
    // A stored token IAM has not judged yet is checked first, as for the auth state.
    expect(bridge.retryRestore).toHaveBeenCalledTimes(1);
  });
});
