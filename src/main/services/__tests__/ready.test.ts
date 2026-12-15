/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

// @vitest-environment node

/**
 * Agent Ready's calls in the main process: each read signed with the
 * token this process holds, none made signed out, a website added and an
 * audit started on the routes ai-agents answers, a refusal said with the
 * service's detail — and the audit on this machine: the `agent` found,
 * `ready audit <url> --json` run with no sign-in, its report read, a
 * missing `agent` or a missing engine said in a sentence.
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
vi.mock('../local-runtime', () => ({
  localRuntimes: { detect: vi.fn() },
}));

import {
  type CommandAnswer,
  localAuditRefusal,
  READY_SIGNED_OUT,
  readyCalls,
  type ReadyDeps,
} from '../ready';

const AI_AGENTS = 'https://agents.example';

const REPORT = {
  url: 'https://example.com',
  domain: 'example.com',
  reports: [
    {
      auditor: 'agent-ready',
      score: 61,
      grade: 'C',
      scoreWithAgentServer: 88,
      layers: [],
      topFixes: [],
    },
  ],
  failures: {},
};

function world(
  answers: Array<{ status: number; body: unknown }>,
  over: Partial<ReadyDeps> = {}
) {
  const asked: Array<{ url: string; init: RequestInit | undefined }> = [];
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    asked.push({ url, init });
    const answer = answers.shift() ?? { status: 500, body: {} };
    return new Response(JSON.stringify(answer.body), {
      status: answer.status,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  const ran: Array<{ command: string; args: string[] }> = [];
  const run = vi.fn(
    async (command: string, args: string[]): Promise<CommandAnswer> => {
      ran.push({ command, args });
      return { ok: true, stdout: JSON.stringify(REPORT), stderr: '' };
    }
  );
  return {
    asked,
    ran,
    fetch,
    calls: readyCalls({
      token: () => 'tok',
      aiAgentsUrl: () => AI_AGENTS,
      fetch: fetch as unknown as typeof globalThis.fetch,
      agent: async () => ({
        ok: true,
        path: '/home/me/.local/bin/agent',
        version: '1.13.31',
      }),
      run,
      now: () => new Date('2026-12-15T10:00:00.000Z'),
      ...over,
    }),
  };
}

const AUDIT = { uid: 'a1', state: 'running', url: 'https://example.com' };

describe('readyCalls, on Datalayer', () => {
  it('lists the websites with the token', async () => {
    const { asked, calls } = world([
      { status: 200, body: { sites: [{ uid: 's1', domain: 'example.com' }] } },
    ]);
    expect((await calls.sites()).map(site => site.uid)).toEqual(['s1']);
    expect(asked[0].url).toBe(`${AI_AGENTS}/api/ai-agents/v1/ready/sites`);
    expect(asked[0].init?.method).toBeUndefined();
    expect(
      (asked[0].init?.headers as Record<string, string>).Authorization
    ).toBe('Bearer tok');
  });

  it('adds a website as the person’s own, then starts its audit', async () => {
    const { asked, calls } = world([
      { status: 201, body: { site: { uid: 's1', domain: 'example.com' } } },
      { status: 202, body: { audit: AUDIT } },
    ]);
    const site = await calls.addSite('https://example.com');
    const audit = await calls.startAudit(site.uid);
    expect(audit).toMatchObject({ uid: 'a1', state: 'running' });
    expect(asked[0].init?.method).toBe('POST');
    expect(JSON.parse(String(asked[0].init?.body))).toEqual({
      url: 'https://example.com',
      role: 'own',
    });
    expect(asked[1].url).toBe(
      `${AI_AGENTS}/api/ai-agents/v1/ready/sites/s1/audits`
    );
    expect(asked[1].init?.method).toBe('POST');
  });

  it('lists a website’s audits and reads one in full', async () => {
    const { asked, calls } = world([
      { status: 200, body: { audits: [{ ...AUDIT, state: 'done' }] } },
      {
        status: 200,
        body: { audit: { ...AUDIT, state: 'done', score: 61, fixes: [] } },
      },
    ]);
    expect((await calls.audits('s1'))[0].state).toBe('done');
    expect((await calls.audit('a1')).score).toBe(61);
    expect(asked.map(one => one.url)).toEqual([
      `${AI_AGENTS}/api/ai-agents/v1/ready/audits?site=s1`,
      `${AI_AGENTS}/api/ai-agents/v1/ready/audits/a1`,
    ]);
  });

  it('asks nothing signed out', async () => {
    const { calls, fetch } = world([], { token: () => null });
    await expect(calls.sites()).rejects.toThrow(READY_SIGNED_OUT);
    await expect(calls.startAudit('s1')).rejects.toThrow(READY_SIGNED_OUT);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('says a refusal with the service’s detail', async () => {
    const { calls } = world([
      {
        status: 409,
        body: { detail: 'example.com is already in your sites.' },
      },
    ]);
    await expect(calls.addSite('https://example.com')).rejects.toThrow(
      'The website could not be added: example.com is already in your sites.'
    );
  });
});

describe('readyCalls, on this machine', () => {
  it('runs agent ready audit with no sign-in and no call to Datalayer', async () => {
    const { calls, ran, fetch } = world([], { token: () => null });
    const audit = await calls.localAudit('http://localhost:3000');
    expect(ran).toEqual([
      {
        command: '/home/me/.local/bin/agent',
        args: ['ready', 'audit', 'http://localhost:3000', '--json'],
      },
    ]);
    expect(fetch).not.toHaveBeenCalled();
    expect(audit).toMatchObject({
      place: 'local',
      state: 'done',
      score: 61,
      scoreWithAgentServer: 88,
      createdAt: '2026-12-15T10:00:00.000Z',
    });
  });

  it('names each audit apart', async () => {
    const { calls } = world([]);
    const first = await calls.localAudit('https://example.com');
    const second = await calls.localAudit('https://example.com');
    expect(first.uid).not.toBe(second.uid);
    expect(first.uid.startsWith('local-')).toBe(true);
  });

  it('says the sentence of a missing agent, and runs nothing', async () => {
    const { calls, ran } = world([], {
      agent: async () => ({
        ok: false,
        reason: 'missing',
        sentence: 'Datalayer Desktop needs agent on this machine.',
      }),
    });
    await expect(calls.localAudit('https://example.com')).rejects.toThrow(
      'Datalayer Desktop needs agent on this machine.'
    );
    expect(ran).toEqual([]);
  });

  it('says how to install the engine when agent has no ready command', async () => {
    const { calls } = world([], {
      run: async () => ({
        ok: false,
        stdout: '',
        stderr: "Usage: agent [OPTIONS]\nError: No such command 'ready'.",
      }),
    });
    await expect(calls.localAudit('https://example.com')).rejects.toThrow(
      'pip install datalayer-agent-ready'
    );
  });

  it('says the command’s last line when the audit fails', () => {
    expect(
      localAuditRefusal({
        ok: false,
        stdout: '',
        stderr: 'Auditing…\nexample.invalid could not be reached.\n',
      })
    ).toBe(
      'The audit on this machine could not run: example.invalid could not be reached.'
    );
    expect(localAuditRefusal({ ok: false, stdout: '', stderr: '' })).toContain(
      'the app’s log'
    );
  });
});
