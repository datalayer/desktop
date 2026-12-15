/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Home's pure parts: the score of the person's own website from its newest
 * finished audit, beside the score with Agent Server when it is higher;
 * the three steps to an agent in service, each done, to do, or unknown
 * while its fact is not read; the next step; one line a product.
 */

import { describe, expect, it } from 'vitest';
import type { AppDeployment } from '../../../shared/apps';
import type {
  ReadyAuditSummary,
  ReadySite,
} from '@datalayer/agent-ready/client';
import type { ServerTraffic, Site } from '@datalayer/agent-server/client';
import { PRODUCT_KEYS, productOf } from '../../../shared/navigation';
import {
  HOME_RING,
  homeMeasuring,
  homeScoreOf,
  nextStepOf,
  productLinesOf,
  setupFactsOf,
  setupSaid,
  setupStepsOf,
} from '../homePage';

const audit = (over: Partial<ReadyAuditSummary>): ReadyAuditSummary => ({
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
  createdAt: '2026-12-14T10:00:00.000Z',
  finishedAt: '2026-12-14T10:01:00.000Z',
  ...over,
});

const site = (over: Partial<ReadySite>): ReadySite => ({
  uid: 's1',
  url: 'https://example.com',
  domain: 'example.com',
  role: 'own',
  target: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  auditStartedAt: null,
  latest: audit({}),
  ...over,
});

const deployment = (target: string): AppDeployment =>
  ({ uid: `d-${target}`, target }) as AppDeployment;

const served = (connected: boolean): Site => ({ uid: 'w1', connected }) as Site;

const traffic = (turns: number): ServerTraffic => ({
  days: 30,
  since: '2026-11-16',
  until: '2026-12-15',
  perDay: [],
  last7: { turns, sessions: 0, stopped: 0, refused: 0 },
  agents: [],
  latest: [],
  byVia: [],
  visitors: { turns: 0, conversations: 0, stopped: 0 },
  feedback: { worked: 0, partly: 0, failed: 0 },
  intents: [],
});

describe('the score', () => {
  it('is the newest finished audit of the person’s own website, with Agent Server beside it', () => {
    expect(homeScoreOf([site({})])).toEqual({
      siteUid: 's1',
      domain: 'example.com',
      score: 61,
      grade: 'C',
      day: '14 Dec 2026',
      withAgentServer: 88,
    });
  });

  it('shows no second figure when Agent Server would not raise it', () => {
    expect(
      homeScoreOf([site({ latest: audit({ scoreWithAgentServer: 61 }) })])
        ?.withAgentServer
    ).toBeNull();
    expect(
      homeScoreOf([site({ latest: audit({ scoreWithAgentServer: null }) })])
        ?.withAgentServer
    ).toBeNull();
  });

  it('is none before an audit is finished, and never a peer’s', () => {
    expect(homeScoreOf([])).toBeNull();
    expect(homeScoreOf([site({ latest: null })])).toBeNull();
    expect(
      homeScoreOf([site({ latest: audit({ state: 'running', score: null }) })])
    ).toBeNull();
    expect(homeScoreOf([site({ role: 'peer' })])).toBeNull();
    expect(
      homeScoreOf([
        site({ uid: 'p', role: 'peer' }),
        site({ uid: 'mine', domain: 'mine.example' }),
      ])?.siteUid
    ).toBe('mine');
  });

  it('says when an audit runs', () => {
    expect(homeMeasuring([site({ latest: audit({ state: 'running' }) })])).toBe(
      true
    );
    expect(homeMeasuring([site({})])).toBe(false);
  });
});

describe('the steps', () => {
  it('are measure, publish and connect a website, each leading to its place', () => {
    const steps = setupStepsOf({});
    expect(steps.map(step => step.name)).toEqual([
      'Measure your website',
      'Publish an agent',
      'Connect your website',
    ]);
    expect(steps.map(step => step.place)).toEqual([
      'ready/audit',
      'studio/agents',
      'server/websites',
    ]);
    expect(steps.map(step => step.intent)).toEqual([
      'audit-website',
      undefined,
      'add-website',
    ]);
  });

  it('say nothing of a fact not read, rather than "to do"', () => {
    expect(setupStepsOf(setupFactsOf({})).map(step => step.state)).toEqual([
      'unknown',
      'unknown',
      'unknown',
    ]);
    expect(setupSaid(setupStepsOf({}), true)).toBe('Checking where you stand…');
    expect(setupSaid(setupStepsOf({ measured: true }), false)).toBe(
      '1 of 3 done; some could not be checked.'
    );
    expect(nextStepOf(setupStepsOf({}))).toBeUndefined();
  });

  it('are done from what the services answered', () => {
    const facts = setupFactsOf({
      sites: [site({})],
      deployments: [deployment('preview')],
      serverSites: [served(false)],
    });
    expect(facts).toEqual({ measured: true, published: false, website: false });
    const steps = setupStepsOf(facts);
    expect(setupSaid(steps, false)).toBe('1 of 3 done');
    expect(nextStepOf(steps)?.key).toBe('publish');

    const all = setupStepsOf(
      setupFactsOf({
        sites: [site({})],
        deployments: [deployment('embedded')],
        serverSites: [served(true)],
      })
    );
    expect(setupSaid(all, false)).toBe('All done.');
    expect(nextStepOf(all)).toBeUndefined();
  });
});

describe('a product’s line', () => {
  it('is empty while its fact is not read', () => {
    expect(productLinesOf({}, undefined, undefined)).toEqual({
      ready: '',
      studio: '',
      server: '',
    });
  });

  it('counts the websites, the agents published, the requests and what waits', () => {
    expect(
      productLinesOf(
        {
          sites: [site({}), site({ uid: 'p', role: 'peer' })],
          deployments: [deployment('hosted'), deployment('preview')],
        },
        traffic(12),
        2
      )
    ).toEqual({
      ready: '1 website',
      studio: '1 agent published',
      server: '12 requests in 7 days · 2 waiting for approval',
    });
    expect(
      productLinesOf({ sites: [], deployments: [] }, traffic(1), 0)
    ).toEqual({
      ready: 'No website measured yet',
      studio: 'No agent published yet',
      server: '1 request in 7 days',
    });
  });
});

describe('what Home says beside the ring', () => {
  it('says one line a product, in the ring’s order, then the way back', () => {
    expect(HOME_RING.steps.map(step => step.product)).toEqual(
      PRODUCT_KEYS.filter(key => key !== 'home')
    );
    for (const step of HOME_RING.steps) {
      expect(productOf(step.product).label).toContain(
        step.word === 'Serve' ? 'Server' : step.word
      );
      expect(step.says).toMatch(/\.$/);
    }
    expect(HOME_RING.back).toBe(
      'Then back to Ready: what you serve is measured again.'
    );
  });
});
