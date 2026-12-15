/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Agent Server's shared parts: the routes asked and ai-agents' answers
 * read — the traffic, a website with the record that proves it, the
 * actions with the Shield's decision, the person's permissions, the calls
 * that wait — each refused when it is not what the service answers.
 */

import { describe, expect, it } from 'vitest';
import {
  SERVER_PATHS,
  serverActionsOf,
  serverHoldsOf,
  serverPermissionsOf,
  serverSiteOf,
  serverSitesOf,
  serverTrafficOf,
  serverUrl,
  serverWebUrl,
  siteOriginOf,
} from '../server';

describe('the routes', () => {
  it('are ai-agents’ own, under /server', () => {
    expect(serverUrl('https://a.example/', SERVER_PATHS.traffic)).toBe(
      'https://a.example/api/ai-agents/v1/server/traffic?days=30'
    );
    expect(SERVER_PATHS.siteCheck('s1')).toBe('/sites/s1/check');
    expect(
      SERVER_PATHS.permission({
        level: 'personal',
        subject: 'u/1',
        tool: 'send mail',
        decision: 'ask',
      })
    ).toBe('/permissions/personal/u%2F1/send%20mail');
    expect(SERVER_PATHS.approvals).toBe('/approvals?status=pending');
    expect(SERVER_PATHS.resolve('h1')).toBe('/approvals/h1/resolve');
    expect(serverWebUrl('https://datalayer.ai/', 'activity')).toBe(
      'https://datalayer.ai/agent-server/activity'
    );
  });
});

describe('the traffic', () => {
  it('is read with its days, its last 7 days, its agents and conversations', () => {
    const traffic = serverTrafficOf({
      days: 30,
      until: '2026-12-15',
      per_day: [
        { day: '2026-12-14', turns: 4 },
        { day: '2026-12-15', turns: '6' },
      ],
      last_7: { turns: 10, sessions: 3, stopped: 1, refused: 2 },
      agents: [
        { deployment_uid: 'd1', slug: 'desk', target: 'hosted', turns: 10 },
      ],
      latest: [{ at: '2026-12-15T09:00:00Z', title: 'Hello', turns: 2 }],
    });
    expect(traffic.perDay.map(day => day.turns)).toEqual([4, 6]);
    expect(traffic.last7).toEqual({
      turns: 10,
      sessions: 3,
      stopped: 1,
      refused: 2,
    });
    expect(traffic.agents[0]).toMatchObject({ name: 'desk', turns: 10 });
    expect(traffic.latest[0].title).toBe('Hello');
  });

  it('is refused without its days, never drawn as no traffic', () => {
    expect(() => serverTrafficOf({ days: 30 })).toThrow('without its days');
  });
});

describe('the websites', () => {
  const SITE = {
    uid: 's1',
    origin: 'https://example.com',
    host: 'example.com',
    state: 'unproven',
    reason: 'The record is not published yet.',
    record: { type: 'TXT', name: '_datalayer.example.com', value: 'dl=abc' },
    last_event_at: '',
    connected: false,
  };

  it('are read with the record that proves the domain', () => {
    expect(serverSitesOf({ sites: [SITE] })[0]).toMatchObject({
      uid: 's1',
      state: 'unproven',
      record: { name: '_datalayer.example.com', value: 'dl=abc' },
      connected: false,
    });
  });

  it('are refused without an https origin, or without the list', () => {
    expect(() =>
      serverSiteOf({ ...SITE, origin: 'http://example.com' })
    ).toThrow('without its address');
    expect(() => serverSitesOf({})).toThrow('no list of websites');
  });

  it('are added by an https origin, a bare domain read as https', () => {
    expect(siteOriginOf(' Example.com ')).toBe('https://example.com');
    expect(siteOriginOf('https://example.com/shop')).toBe(
      'https://example.com'
    );
    for (const given of ['', 'http://example.com', 'localhost', 'a b.com']) {
      expect(() => siteOriginOf(given), given).toThrow(
        'A website is added by its address'
      );
    }
  });
});

describe('the actions and the permissions', () => {
  it('reads each action with the Shield’s decision and where it is from', () => {
    const read = serverActionsOf({
      items: [
        {
          name: 'send_mail',
          title: 'Send a mail',
          origin: 'builtin',
          actionClass: 'send',
          decision: { decision: 'ask', detail: 'personal · your rule' },
          mayChange: true,
        },
        {
          name: 'crm_read',
          origin: 'source',
          toolset: 'CRM',
          decision: { decision: 'allow', detail: '' },
          mayChange: false,
        },
      ],
      changeable: { level: 'personal', subject: 'u1' },
    });
    expect(read.changeable).toEqual({ level: 'personal', subject: 'u1' });
    expect(read.actions).toEqual([
      {
        name: 'send_mail',
        title: 'Send a mail',
        kind: 'send',
        from: 'Datalayer',
        decision: 'ask',
        why: 'personal · your rule',
        mayChange: true,
      },
      {
        name: 'crm_read',
        title: 'crm_read',
        kind: 'unclassified',
        from: 'CRM',
        decision: 'allow',
        why: '',
        mayChange: false,
      },
    ]);
  });

  it('refuses a decision the Shield does not make, and names no level when none is writable', () => {
    expect(() =>
      serverActionsOf({
        items: [{ name: 't', decision: { decision: 'maybe' } }],
      })
    ).toThrow('not allow, ask or deny');
    expect(serverActionsOf({ items: [], changeable: null }).changeable).toBe(
      null
    );
    expect(() => serverActionsOf({})).toThrow('no list of actions');
  });

  it('reads the person’s permissions as their level holds them', () => {
    expect(
      serverPermissionsOf({
        level: 'personal',
        subject: 'u1',
        tools: [{ tool: 'send_mail', decision: 'ask', rule: 'approvalPolicy' }],
        allowlist: null,
        destructive: 'ask',
        mayChange: true,
      })
    ).toEqual({
      level: 'personal',
      subject: 'u1',
      rules: [{ tool: 'send_mail', decision: 'ask' }],
      allowlist: null,
      destructive: 'ask',
      mayChange: true,
    });
    expect(() => serverPermissionsOf({})).toThrow('no list of permissions');
  });
});

describe('the approvals', () => {
  it('reads the calls that wait, and leaves out one without an id', () => {
    const holds = serverHoldsOf({
      items: [
        {
          id: 'h1',
          kind: 'defer',
          tool: 'send_mail',
          title: 'Send a mail',
          agentName: 'Desk',
          createdAt: '2026-12-15T09:00:00Z',
          expiresAt: '2026-12-15T10:00:00Z',
        },
        { tool: 'nameless' },
      ],
      next_cursor: null,
    });
    expect(holds).toHaveLength(1);
    expect(holds[0]).toMatchObject({ id: 'h1', agentName: 'Desk' });
    expect(() => serverHoldsOf({})).toThrow('no list of approvals');
  });
});
