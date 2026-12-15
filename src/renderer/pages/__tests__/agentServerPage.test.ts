/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The Agent Server page's pure parts: the traffic's figures and bars, a
 * website's state and its record, the actions counted, the person's rules
 * in the order they are read, the calls that wait.
 */

import { describe, expect, it } from 'vitest';
import type {
  ServerTraffic,
  ShieldHold,
  ShieldTool,
  ShieldToolPermissions,
  Site,
} from '@datalayer/agent-server/client';
import {
  actionRowsOf,
  dayBarsOf,
  decisionCountsSaid,
  holdRowsOf,
  quiet,
  recordSaid,
  ruleRowsOf,
  SERVER_SECTIONS,
  SERVER_WORDS,
  siteSaid,
  trafficFactsOf,
} from '../agentServerPage';

const traffic = (turns: number[]): ServerTraffic => ({
  days: 30,
  since: '2026-11-16',
  until: '2026-12-15',
  perDay: turns.map((count, index) => ({
    day: `2026-12-${String(index + 1).padStart(2, '0')}`,
    turns: count,
  })),
  last7: { turns: 9, sessions: 4, stopped: 0, refused: 2 },
  agents: [],
  latest: [],
  byVia: [],
  visitors: { turns: 0, conversations: 0, stopped: 0 },
  feedback: { worked: 0, partly: 0, failed: 0 },
  intents: [],
});

const site = (over: Partial<Site> = {}): Site => ({
  uid: 's1',
  origin: 'https://example.com',
  host: 'example.com',
  state: 'unproven',
  reason: '',
  record: { type: 'TXT', name: '_datalayer.example.com', value: 'dl=abc' },
  createdAt: '',
  provenAt: '',
  checkedAt: '',
  lastEventAt: '',
  connected: false,
  ...over,
});

describe('the sections', () => {
  it('are five, each named and with its purpose', () => {
    expect(SERVER_SECTIONS).toEqual([
      'traffic',
      'websites',
      'actions',
      'permissions',
      'approvals',
    ]);
    for (const section of SERVER_SECTIONS) {
      expect(SERVER_WORDS.sections[section]).toBeTruthy();
      expect(SERVER_WORDS.purposes[section]).toBeTruthy();
    }
  });
});

describe('the traffic', () => {
  it('says the period’s requests and the last 7 days', () => {
    expect(trafficFactsOf(traffic([1, 2, 6]))).toEqual([
      { label: 'Requests, 30 days', value: '9' },
      { label: 'Requests, 7 days', value: '9' },
      { label: 'Conversations, 7 days', value: '4' },
      { label: 'Refused, 7 days', value: '2' },
    ]);
  });

  it('draws each day as its share of the busiest', () => {
    expect(dayBarsOf(traffic([0, 3, 6])).map(bar => bar.share)).toEqual([
      0, 0.5, 1,
    ]);
    expect(dayBarsOf(traffic([0, 0])).map(bar => bar.share)).toEqual([0, 0]);
    expect(quiet(traffic([0, 0]))).toBe(true);
    expect(quiet(traffic([0, 1]))).toBe(false);
  });
});

describe('a website', () => {
  it('says its state in a line', () => {
    expect(siteSaid(site({ state: 'proven', connected: true }))).toBe(
      'Connected'
    );
    expect(siteSaid(site({ state: 'proven' }))).toBe(
      'Proven · its Agent Server has not reported yet'
    );
    expect(
      siteSaid(site({ state: 'proven', lastEventAt: '2026-11-01T00:00:00Z' }))
    ).toBe('Proven · no report from its Agent Server in the last 7 days');
    expect(siteSaid(site({ reason: 'The record is not published.' }))).toBe(
      'Not proven · The record is not published.'
    );
    expect(siteSaid(site({ state: 'lapsed' }))).toBe('Lapsed');
  });

  it('gives the record as a DNS zone takes it, or nothing', () => {
    expect(recordSaid(site())).toBe('TXT  _datalayer.example.com  dl=abc');
    expect(
      recordSaid(site({ record: { type: '', name: '', value: '' } }))
    ).toBe('');
  });
});

describe('the actions and the rules', () => {
  it('counts the actions by decision', () => {
    expect(
      decisionCountsSaid([
        { decision: 'allow' },
        { decision: 'allow' },
        { decision: 'ask' },
      ])
    ).toBe('2 run · 1 ask · 0 refused');
  });

  it('draws an action with what it does, where it is from and why it is decided', () => {
    const tool = (over: Partial<ShieldTool>): ShieldTool => ({
      name: 'send_mail',
      title: 'Send a mail',
      server: 'datalayer',
      origin: 'builtin',
      actionClass: 'send',
      derivation: '',
      detail: '',
      unclassified: false,
      labels: [],
      fingerprint: 'f1',
      changedSinceApproved: false,
      decision: {
        decision: 'ask',
        layer: 'personal',
        rule: 'send_mail',
        detail: 'Your rule asks first',
      },
      mayChange: true,
      ...over,
    });
    expect(
      actionRowsOf({
        items: [
          tool({}),
          tool({
            name: 'crm_read',
            title: '',
            origin: 'source',
            server: 'crm-server',
            toolset: 'CRM',
            actionClass: '',
            mayChange: false,
          }),
          tool({ name: 'x', origin: 'source', server: 'other', toolset: null }),
        ],
        changeable: null,
        approvalSubject: '',
        sourcesError: null,
        evaluatedAt: '',
      })
    ).toEqual([
      {
        name: 'send_mail',
        title: 'Send a mail',
        kind: 'send',
        from: 'Datalayer',
        decision: 'ask',
        why: 'Your rule asks first',
        mayChange: true,
      },
      {
        name: 'crm_read',
        title: 'crm_read',
        kind: 'unclassified',
        from: 'CRM',
        decision: 'ask',
        why: 'Your rule asks first',
        mayChange: false,
      },
      expect.objectContaining({ name: 'x', from: 'other' }),
    ]);
  });

  it('reads the rules top to bottom: refused, asked, run, the level’s, the rest', () => {
    const permissions: ShieldToolPermissions = {
      level: 'personal',
      subject: 'u1',
      version: 3,
      tools: [
        { tool: 'read_page', decision: 'allow', rule: '' },
        { tool: 'send_mail', decision: 'ask', rule: '' },
        { tool: 'delete_all', decision: 'deny', rule: '' },
      ],
      allowlist: ['read_page'],
      destructive: 'ask',
      mayChange: true,
    };
    const rows = ruleRowsOf(permissions);
    expect(rows.map(row => row.key)).toEqual([
      'tool:delete_all',
      'tool:send_mail',
      'tool:read_page',
      'allowlist',
      'destructive',
      'default',
    ]);
    expect(rows[0]).toMatchObject({ tool: 'delete_all', says: 'Refused' });
    expect(rows[3].tool).toBeUndefined();
  });

  it('always ends with what no rule names', () => {
    expect(
      ruleRowsOf({
        level: 'personal',
        subject: 'u1',
        version: null,
        tools: [],
        allowlist: null,
        destructive: null,
        mayChange: false,
      }).map(row => row.key)
    ).toEqual(['default']);
  });
});

describe('the calls that wait', () => {
  const hold = (over: Partial<ShieldHold> = {}): ShieldHold => ({
    id: 'h1',
    kind: 'defer',
    tool: 'send_mail',
    title: 'Send a mail',
    reason: 'A person says yes first',
    agentName: 'Desk',
    createdAt: '',
    expiresAt: '',
    ...over,
  });

  it('say who asked and why', () => {
    expect(holdRowsOf([hold()])[0]).toMatchObject({
      title: 'Send a mail',
      said: 'Asked by Desk · A person says yes first',
    });
    expect(
      holdRowsOf([hold({ agentName: '', reason: 'step_up', title: '' })])[0]
    ).toMatchObject({ title: 'send_mail', said: 'Asked in your name' });
  });
});
