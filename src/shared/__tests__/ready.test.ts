/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * What the desktop adds to Agent Ready's client: the address an audit on
 * this machine takes, and the report `agent ready audit --json` prints
 * read into the client's own `ReadyAudit`.
 */

import { describe, expect, it } from 'vitest';
import {
  auditAddressOf,
  LOCAL_AUDIT_PREFIX,
  localAuditArguments,
  localAuditOf,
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

describe('the web', () => {
  it('keeps the rest of Agent Ready', () => {
    expect(readyWebUrl('https://datalayer.ai/')).toBe(
      'https://datalayer.ai/agent-ready'
    );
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
    expect(LOCAL_AUDIT_PREFIX).toBe('local-');
    expect(audit).toMatchObject({
      uid: 'local-1',
      siteUid: '',
      state: 'done',
      trigger: 'person',
      domain: 'example.com',
      score: 61,
      scoreWithAgentServer: 88,
      grade: 'C',
      createdAt: '2026-12-15T10:00:00.000Z',
      finishedAt: '2026-12-15T10:00:00.000Z',
    });
    // The engine's report, as the client's audit holds it.
    expect(audit.report).toMatchObject({
      score: 61,
      grade: 'C',
      verdict: 'Partly ready',
      summary: 'Agents find the site but cannot act on it.',
      notes: [],
    });
    expect(audit.report?.layers[0]).toMatchObject({
      id: 'discovery',
      percent: 80,
      weight: 0.3,
    });
    // A status the engine does not have is read as not run.
    expect(audit.report?.layers[0].checks.map(check => check.status)).toEqual([
      'pass',
      'fail',
      'error',
    ]);
    expect(audit.layers).toEqual([
      {
        key: 'discovery',
        name: 'Discovery',
        question: 'Can agents find it?',
        weight: 0.3,
        percent: 80,
      },
    ]);
    expect(audit.fixes).toEqual([
      {
        id: 'llms',
        layer: 'discovery',
        name: 'llms.txt',
        status: '',
        gain: 6.5,
        recommendation: 'Publish /llms.txt.',
        bonus: false,
        specUrl: '',
        closedByAgentServer: true,
      },
    ]);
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
