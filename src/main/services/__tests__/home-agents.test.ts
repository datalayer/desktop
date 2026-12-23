/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Home's agents and sessions over stand-ins: the runtimes' records listed
 * as agents (no sandbox, no pod name), the Sessions page's places as
 * sessions with what each offers, a list refused said and the other kept,
 * signed out nothing asked of the runtimes service, an agent's verbs sent
 * to the runtimes service with the token, a session's to its runtime with
 * none on loopback, a verb a row does not offer refused in a sentence.
 *
 * Needs agent-runtimes with `portable/agentsHome` (after 1.13.83).
 */

import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({
  app: { getPath: () => '/nowhere' },
  safeStorage: { isEncryptionAvailable: () => false },
}));

vi.mock('electron-log/main', () => ({
  default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

vi.mock('@datalayer/core/lib/config/planes', () => ({
  DEFAULT_PLANE_URLS: { aiAgentsUrl: 'https://run1.datalayer.run' },
}));

vi.mock('../datalayer-sdk-bridge', () => ({
  sdkBridge: {
    getConfig: () => ({}),
    isAuthenticated: () => false,
    getAuthState: () => ({}),
    getSDK: () => ({}),
  },
}));

import {
  listedSessionOf,
  type SessionEntry,
  type SessionPlace,
} from '@datalayer/agent-runtimes/lib/portable/sessionList';
import type { SessionsListed } from '../../../shared/types/ipc.types';
import { createHomeAgents, type HomeAgentsDeps } from '../home-agents';

const RUNNING = '01KRUNNING0000000000000000';
const PAUSED = '01KPAUSED00000000000000000';
const AGENT = '01KAGENT00000000000000000A';

const RECORDS: Record<string, unknown>[] = [
  {
    uid: RUNNING,
    runtime_name: 'runtime-pod-abc-123',
    given_name: 'Writer',
    kind: 'agent',
    phase: 'running',
    always_on: true,
    agent_spec_id: 'writer',
    sessions: 1,
    ingress: 'https://run1.datalayer.run/jupyter/server/runtime-x',
  },
  {
    uid: PAUSED,
    kind: 'agent',
    phase: 'paused',
    agent_spec_id: 'analyst',
  },
  { uid: '01KSANDBOX0000000000000000', kind: 'sandbox', phase: 'running' },
];

const LOCAL: SessionPlace = {
  kind: 'local',
  folder: '/home/ada/project',
  folderName: 'project',
  url: 'http://127.0.0.1:41231',
};

const entry = (
  over: Record<string, unknown>,
  place: SessionPlace
): SessionEntry => ({
  ...listedSessionOf({
    uid: 'S1',
    agent_uid: AGENT,
    agentspec: { id: 'writer', name: 'Writer' },
    title: 'A talk',
    state: 'open',
    turn: '',
    held: place.kind === 'local' ? true : null,
    runs_on:
      place.kind === 'datalayer' ? { kind: 'runtime', uid: RUNNING } : null,
    started_at: '2026-12-20T10:00:00Z',
    archived: false,
    ...over,
  }),
  place,
  elsewhere: false,
});

const listed = (
  entries: SessionEntry[],
  notes: string[] = []
): SessionsListed => ({
  places: [
    ...entries.map(one => ({
      place: one.place,
      groups: [{ application: one.application, sessions: [one] }],
      note: '',
    })),
    ...notes.map(note => ({
      place: { kind: 'datalayer' } as SessionPlace,
      groups: [],
      note,
    })),
  ],
  signedIn: true,
  folders: { folders: [], last: null },
});

const deps = (over: Partial<HomeAgentsDeps> = {}): HomeAgentsDeps => ({
  token: () => 'the-token',
  runtimeRecords: async () => RECORDS,
  runtimesUrl: () => 'https://run1.datalayer.run',
  sessions: async () =>
    listed([
      entry(
        { uid: 'REMOTE', last_activity_at: '2026-12-22T10:00:00Z' },
        {
          kind: 'datalayer',
        }
      ),
      entry({ uid: 'MINE', last_activity_at: '2026-12-21T10:00:00Z' }, LOCAL),
    ]),
  fetch: vi.fn(
    async () =>
      new Response('{}', {
        status: 202,
        headers: { 'Content-Type': 'application/json' },
      })
  ) as unknown as typeof fetch,
  ...over,
});

describe('the lists', () => {
  it('lists the agents and the sessions, most recent first, no pod name', async () => {
    const read = await createHomeAgents(deps()).read();
    expect(read.signedIn).toBe(true);
    expect(read.agents.map(agent => agent.uid)).toEqual([RUNNING, PAUSED]);
    expect(read.agents[0]).toMatchObject({ name: 'Writer', alwaysOn: true });
    expect(read.sessions.map(session => session.uid)).toEqual([
      'REMOTE',
      'MINE',
    ]);
    expect(read.problems).toEqual([]);
    expect(JSON.stringify(read)).not.toContain('runtime-pod');
  });

  it('says a list refused and keeps the other', async () => {
    const read = await createHomeAgents(
      deps({
        runtimeRecords: async () => {
          throw new Error('The runtimes service answered 503.');
        },
      })
    ).read();
    expect(read.agents).toEqual([]);
    expect(read.sessions).toHaveLength(2);
    expect(read.problems).toEqual([
      'Your agents could not be read: The runtimes service answered 503.',
    ]);
  });

  it('says a place that did not answer, not a place with nothing', async () => {
    const read = await createHomeAgents(
      deps({
        sessions: async () =>
          listed([], ['Datalayer did not answer: 502.', 'No session yet.']),
      })
    ).read();
    expect(read.problems).toEqual(['Datalayer did not answer: 502.']);
  });

  it('asks nothing of the runtimes service signed out', async () => {
    const runtimeRecords = vi.fn(async () => RECORDS);
    const read = await createHomeAgents(
      deps({ token: () => null, runtimeRecords })
    ).read();
    expect(read.signedIn).toBe(false);
    expect(runtimeRecords).not.toHaveBeenCalled();
  });
});

describe('the verbs', () => {
  it('pauses an agent at the runtimes service, with the token', async () => {
    const given = deps();
    const home = createHomeAgents(given);
    await home.read();
    const said = await home.act({
      target: 'agent',
      uid: RUNNING,
      action: 'pause',
    });
    expect(said).toBe(
      'Writer is pausing: every session on it is paused, its address kept.'
    );
    const [url, init] = (given.fetch as unknown as ReturnType<typeof vi.fn>)
      .mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      `https://run1.datalayer.run/api/runtimes/v1/runtimes/${RUNNING}/pause`
    );
    expect(init.method).toBe('POST');
    expect(new Headers(init.headers).get('Authorization')).toBe(
      'Bearer the-token'
    );
  });

  it('pauses a local session over loopback, with no token', async () => {
    const given = deps();
    const home = createHomeAgents(given);
    const read = await home.read();
    const mine = read.sessions.find(session => session.uid === 'MINE');
    const said = await home.act({
      target: 'session',
      key: mine?.key ?? '',
      action: 'pause',
    });
    expect(said).toBe(
      'A talk is paused: its agent runs on, with its other sessions.'
    );
    const [url, init] = (given.fetch as unknown as ReturnType<typeof vi.fn>)
      .mock.calls[0] as [string, RequestInit];
    expect(url.startsWith(`${LOCAL.url}/`)).toBe(true);
    expect(url).toContain('/MINE');
    expect(new Headers(init.headers).get('Authorization')).toBeNull();
  });

  it('refuses a verb the row does not offer, asking nothing', async () => {
    const given = deps();
    const home = createHomeAgents(given);
    await home.read();
    const said = await home.act({
      target: 'agent',
      uid: PAUSED,
      action: 'pause',
    });
    expect(said).toBe(
      'analyst does not offer pause now: refresh, then try again.'
    );
    expect(given.fetch).not.toHaveBeenCalled();
  });

  it('says the service’s refusal', async () => {
    const home = createHomeAgents(
      deps({
        fetch: (async () =>
          new Response(JSON.stringify({ detail: 'Not your runtime.' }), {
            status: 403,
            headers: { 'Content-Type': 'application/json' },
          })) as unknown as typeof fetch,
      })
    );
    await home.read();
    const said = await home.act({
      target: 'agent',
      uid: RUNNING,
      action: 'remove',
    });
    expect(said).toContain('Not your runtime.');
  });
});
