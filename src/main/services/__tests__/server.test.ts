/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

// @vitest-environment node

/**
 * Agent Server's calls in the main process, made through its client
 * (`@datalayer/agent-server/client`): each signed with the token this
 * process holds, none made signed out, the routes asked, a permission
 * written at the level named, a waiting call settled with its outcome, a
 * refusal said with the service's own sentence after what could not be
 * done.
 */

import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ ipcMain: { handle: vi.fn() } }));
vi.mock('electron-log/main', () => ({
  default: { warn: vi.fn(), info: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));
vi.mock('../datalayer-sdk-bridge', () => ({
  sdkBridge: { isAuthenticated: () => false, getConfig: () => ({}) },
}));
vi.mock('../app-chat', () => ({
  servicesOf: () => ({ aiAgentsUrl: '', runtimesUrl: '' }),
}));

import { SERVER_SIGNED_OUT, serverCalls } from '../server';

const AT = 'https://agents.example/api/ai-agents/v1/server';

function world(answers: Array<{ status: number; body: unknown }>) {
  const asked: Array<{ url: string; init: RequestInit | undefined }> = [];
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    asked.push({ url, init });
    const answer = answers.shift() ?? { status: 500, body: {} };
    return new Response(JSON.stringify(answer.body), {
      status: answer.status,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  return {
    asked,
    calls: serverCalls({
      token: () => 'tok',
      aiAgentsUrl: () => 'https://agents.example',
      fetch: fetch as unknown as typeof globalThis.fetch,
    }),
  };
}

const SITE = {
  uid: 's1',
  origin: 'https://example.com',
  host: 'example.com',
  state: 'unproven',
};

describe('serverCalls', () => {
  it('reads the five sections on their routes, with the token', async () => {
    const { asked, calls } = world([
      { status: 200, body: { days: 30, until: '2026-12-15', per_day: [] } },
      { status: 200, body: { sites: [SITE], connected: false } },
      { status: 200, body: { items: [], changeable: null } },
      { status: 200, body: { level: 'personal', subject: 'u1', tools: [] } },
      { status: 200, body: { items: [], next_cursor: null } },
    ]);
    expect((await calls.traffic()).days).toBe(30);
    expect((await calls.sites()).map(site => site.uid)).toEqual(['s1']);
    expect((await calls.actions()).items).toEqual([]);
    expect((await calls.permissions()).level).toBe('personal');
    expect(await calls.approvals()).toEqual([]);
    expect(asked.map(one => one.url)).toEqual([
      `${AT}/traffic?days=30`,
      `${AT}/sites`,
      `${AT}/tools`,
      `${AT}/permissions?level=personal`,
      `${AT}/approvals?status=pending`,
    ]);
    for (const one of asked) {
      expect(one.init?.method).toBe('GET');
      expect((one.init?.headers as Record<string, string>).Authorization).toBe(
        'Bearer tok'
      );
    }
  });

  it('adds a website by its origin, and checks its domain', async () => {
    const { asked, calls } = world([
      { status: 201, body: { site: SITE } },
      { status: 200, body: { site: { ...SITE, state: 'proven' } } },
    ]);
    expect((await calls.addSite('https://example.com')).state).toBe('unproven');
    expect((await calls.checkSite('s1')).state).toBe('proven');
    expect(JSON.parse(String(asked[0].init?.body))).toEqual({
      origin: 'https://example.com',
    });
    expect(asked[1].url).toBe(`${AT}/sites/s1/check`);
    expect(asked[1].init?.method).toBe('POST');
  });

  it('writes one action’s decision at the level named', async () => {
    const { asked, calls } = world([
      {
        status: 200,
        body: {
          effective: 'applied; every gateway decides with it within 30 s',
        },
      },
    ]);
    const changed = await calls.setPermission({
      level: 'personal',
      subject: 'u1',
      tool: 'send_mail',
      decision: 'ask',
    });
    expect(changed.effective).toBe(
      'applied; every gateway decides with it within 30 s'
    );
    expect(asked[0].url).toBe(`${AT}/permissions/personal/u1/send_mail`);
    expect(asked[0].init?.method).toBe('PUT');
    expect(JSON.parse(String(asked[0].init?.body))).toEqual({
      decision: 'ask',
    });
  });

  it('settles a waiting call with its outcome', async () => {
    const { asked, calls } = world([{ status: 200, body: {} }]);
    await calls.resolve({ id: 'h1', outcome: 'deny', note: 'Not today' });
    expect(asked[0].url).toBe(`${AT}/approvals/h1/resolve`);
    expect(asked[0].init?.method).toBe('POST');
    expect(JSON.parse(String(asked[0].init?.body))).toEqual({
      outcome: 'deny',
      note: 'Not today',
    });
  });

  it('says a refusal with the service’s detail', async () => {
    const { calls } = world([
      {
        status: 403,
        body: { detail: 'The agent that asked never settles its own hold.' },
      },
    ]);
    await expect(calls.resolve({ id: 'h1', outcome: 'allow' })).rejects.toThrow(
      'The call could not be allowed: The agent that asked never settles its own hold.'
    );
  });

  it('says the status when the service gives no sentence', async () => {
    const { calls } = world([{ status: 502, body: {} }]);
    await expect(calls.traffic()).rejects.toThrow(
      'The traffic of your agents could not be read: Agent Server did not answer (502). Try again in a moment.'
    );
  });

  it('refuses an answer that is not what was asked for', async () => {
    const { calls } = world([{ status: 200, body: { days: 30 } }]);
    await expect(calls.traffic()).rejects.toThrow();
  });

  it('asks nothing signed out', async () => {
    const fetch = vi.fn();
    const calls = serverCalls({
      token: () => null,
      aiAgentsUrl: () => 'https://agents.example',
      fetch,
    });
    await expect(calls.traffic()).rejects.toThrow(SERVER_SIGNED_OUT);
    await expect(calls.resolve({ id: 'h1', outcome: 'allow' })).rejects.toThrow(
      SERVER_SIGNED_OUT
    );
    expect(fetch).not.toHaveBeenCalled();
  });
});
