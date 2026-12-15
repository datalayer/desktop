/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The Agent Ready page's pure parts: what an audit says in a line, the
 * person's own websites listed, the audit a typed address asks for, the
 * layers with what failed first, the score an Agent Server would bring,
 * the past audits.
 */

import { describe, expect, it } from 'vitest';
import type {
  ReadyAudit,
  ReadyAuditSummary,
  ReadySite,
} from '@datalayer/agent-ready/client';
import {
  auditAsked,
  auditSaid,
  checkStateSaid,
  layerRowsOf,
  measuring,
  pastRowsOf,
  siteRowsOf,
  withServerSaid,
} from '../agentReadyPage';

const summary = (over: Partial<ReadyAuditSummary> = {}): ReadyAuditSummary => ({
  uid: 'a1',
  siteUid: 's1',
  url: 'https://example.com',
  domain: 'example.com',
  state: 'done',
  reason: '',
  score: 61,
  scoreWithAgentServer: 88,
  grade: 'C',
  trigger: 'person',
  createdAt: '2026-12-14T09:00:00Z',
  finishedAt: '2026-12-14T09:01:00Z',
  ...over,
});

const site = (over: Partial<ReadySite> = {}): ReadySite => ({
  uid: 's1',
  url: 'https://www.example.com',
  domain: 'example.com',
  role: 'own',
  target: null,
  createdAt: '2026-12-01T09:00:00Z',
  auditStartedAt: null,
  latest: summary(),
  ...over,
});

describe('what an audit says', () => {
  it('its score and grade, that it is measured, why it failed, or nothing yet', () => {
    expect(auditSaid(summary())).toBe('61 · C');
    expect(auditSaid(summary({ grade: '' }))).toBe('61');
    expect(auditSaid(summary({ state: 'running', score: null }))).toBe(
      'Measuring…'
    );
    expect(
      auditSaid(
        summary({ state: 'failed', reason: 'The site did not answer.' })
      )
    ).toBe('Failed: The site did not answer.');
    expect(auditSaid(null)).toBe('Not audited yet');
  });

  it('the score an Agent Server would bring, only when it raises it', () => {
    expect(withServerSaid(summary())).toBe('88 with an Agent Server');
    expect(withServerSaid(summary({ scoreWithAgentServer: 61 }))).toBe('');
    expect(withServerSaid(summary({ scoreWithAgentServer: null }))).toBe('');
  });
});

describe('the websites', () => {
  it('lists the person’s own, not the ones they compare with', () => {
    const rows = siteRowsOf([
      site(),
      site({ uid: 's2', domain: 'peer.example', role: 'peer' }),
    ]);
    expect(rows.map(row => [row.site.uid, row.said])).toEqual([
      ['s1', '61 · C'],
    ]);
  });

  it('knows an audit is running', () => {
    expect(measuring([site()])).toBe(false);
    expect(measuring([site({ latest: summary({ state: 'running' }) })])).toBe(
      true
    );
  });
});

describe('the audit a typed address asks for', () => {
  it('is of the website the person already has, by its domain', () => {
    const asked = auditAsked([site()], 'example.com');
    expect(asked.address).toBe('https://example.com');
    expect(asked.site?.uid).toBe('s1');
  });

  it('is of a website to add when the person has none of that domain', () => {
    expect(auditAsked([site()], 'https://other.example').site).toBeUndefined();
    expect(
      auditAsked([site({ role: 'peer' })], 'example.com').site
    ).toBeUndefined();
  });

  it('refuses what is no address', () => {
    expect(() => auditAsked([], 'not a site')).toThrow(
      'An audit takes a website’s address'
    );
  });
});

describe('an audit drawn', () => {
  const audit: ReadyAudit = {
    ...summary(),
    fixes: [],
    layers: [],
    report: {
      score: 61,
      grade: 'C',
      verdict: 'Partly ready',
      summary: '',
      notes: [],
      layers: [
        {
          id: 'discovery',
          name: 'Discovery',
          question: 'Can agents find it?',
          weight: 0.3,
          percent: 80,
          checks: [
            {
              id: 'a',
              name: 'A',
              status: 'pass',
              details: '',
              recommendation: '',
              score: 0,
              maxScore: 1,
              estScoreGain: 0,
            },
            {
              id: 'b',
              name: 'B',
              status: 'warning',
              details: '',
              recommendation: '',
              score: 0,
              maxScore: 1,
              estScoreGain: 0,
            },
            {
              id: 'c',
              name: 'C',
              status: 'fail',
              details: '',
              recommendation: '',
              score: 0,
              maxScore: 1,
              estScoreGain: 0,
            },
            {
              id: 'd',
              name: 'D',
              status: 'fail',
              details: '',
              recommendation: '',
              score: 0,
              maxScore: 1,
              estScoreGain: 0,
            },
          ],
        },
        {
          key: 'payments',
          name: 'Payments',
          question: '',
          percent: null,
          checks: [],
        },
      ],
    },
  };

  it('puts what failed first, then what is partial, in the engine’s order', () => {
    const rows = layerRowsOf(audit);
    expect(rows[0].checks.map(check => check.id)).toEqual(['c', 'd', 'b', 'a']);
    expect(rows[0].toFix).toBe(3);
    expect(rows.map(row => row.said)).toEqual(['80%', 'Not scored']);
  });

  it('names a check’s state', () => {
    expect(checkStateSaid('warning')).toBe('Partial');
    expect(checkStateSaid('na')).toBe('Not applicable');
  });

  it('lists past audits with their day', () => {
    expect(
      pastRowsOf([summary(), summary({ uid: 'a0', state: 'running' })]).map(
        row => row.said
      )
    ).toEqual(['14 Dec 2026 · 61 · C', '14 Dec 2026 · Measuring…']);
  });
});
