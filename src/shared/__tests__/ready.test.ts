/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Agent Ready's shared parts: the routes asked, ai-agents' answers read
 * (a website, a summary, an audit in full with the engine's layers and
 * the service's fixes), the address an audit on this machine takes, and
 * the report `agent ready audit --json` prints read into the same shape.
 */

import { describe, expect, it } from 'vitest';
import {
  auditAddressOf,
  auditSummariesOf,
  localAuditArguments,
  localAuditOf,
  READY_PATHS,
  readyAuditOf,
  readySitesOf,
  readyUrl,
  readyWebUrl,
} from '../ready';

const REPORT = {
  auditor: 'agent-ready',
  url: 'https://example.com',
  domain: 'example.com',
  score: 61,
  grade: 'C',
  verdict: 'Partly ready',
  summary: 'Agents find the site but cannot act on it.',
  scoreWithAgentServer: 88,
  layers: [
    {
      id: 'discovery',
      name: 'Discovery',
      question: 'Can agents find it?',
      weight: 0.3,
      percent: 80,
      checks: [
        { id: 'robots', name: 'robots.txt', status: 'pass', details: 'Found.' },
        {
          id: 'llms',
          name: 'llms.txt',
          status: 'fail',
          details: 'Missing.',
          recommendation: 'Publish /llms.txt.',
        },
        { id: 'odd', status: 'unheard-of' },
      ],
    },
  ],
  topFixes: [
    {
      id: 'llms',
      layer: 'discovery',
      name: 'llms.txt',
      estScoreGain: 6.5,
      recommendation: 'Publish /llms.txt.',
      closedByAgentServer: true,
    },
  ],
};

describe('the routes', () => {
  it('are ai-agents’ own, under /ready', () => {
    expect(readyUrl('https://a.example/', READY_PATHS.sites)).toBe(
      'https://a.example/api/ai-agents/v1/ready/sites'
    );
    expect(READY_PATHS.siteAudits('s 1')).toBe('/sites/s%201/audits');
    expect(READY_PATHS.audits('s1')).toBe('/audits?site=s1');
    expect(READY_PATHS.audit('a1')).toBe('/audits/a1');
    expect(readyWebUrl('https://datalayer.ai/')).toBe(
      'https://datalayer.ai/agent-ready'
    );
  });
});

describe('ai-agents’ answers', () => {
  it('reads the websites with their newest audit', () => {
    const sites = readySitesOf({
      sites: [
        {
          uid: 's1',
          url: 'https://example.com',
          domain: 'example.com',
          role: 'own',
          latest: {
            uid: 'a1',
            state: 'done',
            score: 61,
            scoreWithAgentServer: 88,
            grade: 'C',
            createdAt: '2026-12-14T09:00:00Z',
          },
        },
        { uid: 's2', domain: 'peer.example', role: 'peer', latest: null },
      ],
    });
    expect(sites[0].latest).toMatchObject({
      uid: 'a1',
      place: 'datalayer',
      score: 61,
      scoreWithAgentServer: 88,
    });
    expect(sites[1]).toMatchObject({ role: 'peer', latest: null });
  });

  it('refuses an answer without sites, and an audit without its state', () => {
    expect(() => readySitesOf({})).toThrow('no list of websites');
    expect(() => auditSummariesOf({ audits: [{ uid: 'a1' }] })).toThrow(
      'without its uid or state'
    );
    expect(() => auditSummariesOf({})).toThrow('no list of audits');
  });

  it('reads an audit in full: the engine’s layers, the service’s fixes', () => {
    const audit = readyAuditOf({
      audit: {
        uid: 'a1',
        state: 'done',
        url: 'https://example.com',
        domain: 'example.com',
        score: 61,
        scoreWithAgentServer: 88,
        grade: 'C',
        createdAt: '2026-12-14T09:00:00Z',
        report: REPORT,
        fixes: [
          {
            id: 'llms',
            layer: 'discovery',
            name: 'llms.txt',
            gain: 6.5,
            recommendation: 'Publish /llms.txt.',
            closedByAgentServer: true,
          },
        ],
      },
    });
    expect(audit.verdict).toBe('Partly ready');
    expect(audit.layers[0]).toMatchObject({ key: 'discovery', percent: 80 });
    expect(audit.layers[0].checks.map(check => check.status)).toEqual([
      'pass',
      'fail',
      'error',
    ]);
    expect(audit.fixes).toEqual([
      {
        id: 'llms',
        layer: 'discovery',
        name: 'llms.txt',
        gain: 6.5,
        recommendation: 'Publish /llms.txt.',
        closedByAgentServer: true,
      },
    ]);
  });
});

describe('an audit on this machine', () => {
  it('takes a website’s address, a bare domain read as https', () => {
    expect(auditAddressOf(' example.com ')).toBe('https://example.com');
    expect(auditAddressOf('http://localhost:3000/')).toBe(
      'http://localhost:3000'
    );
    expect(auditAddressOf('https://example.com/docs/')).toBe(
      'https://example.com/docs/'
    );
    expect(localAuditArguments('https://example.com')).toEqual([
      'ready',
      'audit',
      'https://example.com',
      '--json',
    ]);
  });

  it('refuses what is no website’s address, or what a shell would read', () => {
    for (const given of [
      '',
      'ftp://example.com',
      'https://user:pw@example.com',
      'https://example.com/$(id)',
      'example.com; rm -rf x',
      '--out=/tmp/x',
    ]) {
      expect(() => auditAddressOf(given), given).toThrow(
        'An audit takes a website’s address'
      );
    }
  });

  it('drops a query and a fragment: the site is audited, not one request', () => {
    expect(auditAddressOf('https://example.com/a?b=1&c=2#d')).toBe(
      'https://example.com/a'
    );
  });

  it('reads the report the command prints into the same audit', () => {
    const audit = localAuditOf(
      JSON.stringify({
        url: 'https://example.com',
        domain: 'example.com',
        reports: [REPORT],
        failures: {},
      }),
      'local-1',
      '2026-12-15T10:00:00.000Z'
    );
    expect(audit).toMatchObject({
      uid: 'local-1',
      place: 'local',
      state: 'done',
      domain: 'example.com',
      score: 61,
      scoreWithAgentServer: 88,
      grade: 'C',
      createdAt: '2026-12-15T10:00:00.000Z',
    });
    expect(audit.fixes[0]).toMatchObject({
      id: 'llms',
      gain: 6.5,
      closedByAgentServer: true,
    });
    expect(audit.layers[0].checks).toHaveLength(3);
  });

  it('says why when the output is no report', () => {
    expect(() => localAuditOf('Auditing…', 'l', '')).toThrow(
      'did not print its report'
    );
    expect(() =>
      localAuditOf(
        JSON.stringify({ reports: [], failures: { ax: 'not installed' } }),
        'l',
        ''
      )
    ).toThrow('could not run: not installed');
    expect(() => localAuditOf('{}', 'l', '')).toThrow('printed no score');
  });
});
