/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * What Home works out from the products' own answers, as on the web: the
 * score of the person's website today beside the score with Agent Server,
 * the steps to an agent in service with where each stands, and one line a
 * product. Every figure is the services'; they are only put together here.
 *
 * A fact not read yet (still loading, or refused) is `undefined`: its step
 * says nothing rather than "to do".
 *
 * @module renderer/pages/homePage
 */

import type { AppDeployment } from '../../shared/apps';
import type { Intent } from '../../shared/commands';
import type { PlaceId, ProductKey } from '../../shared/navigation';
import type { ReadySite } from '@datalayer/agent-ready/client';
import type { ServerTraffic, Site } from '@datalayer/agent-server/client';
import { dayOf } from './agentReadyPage';

/** The words Home says, in one place. */
export const HOME_WORDS = {
  refresh: 'Refresh',
  scoreTitle: 'Your website, for AI agents',
  today: 'Today',
  withServer: 'With Agent Server',
  withServerSaid:
    'The score once an Agent Server serves the website: every open fix it closes, passing.',
  noGain:
    'Agent Server would not raise this score: what is open is yours to fix.',
  measuredOn: (domain: string, day: string) =>
    day ? `${domain} · measured ${day}` : domain,
  measuring: 'Measuring…',
  notMeasured: 'Not measured yet',
  notMeasuredSaid:
    'Audit your website to see how AI agents find, read and use it, and what an Agent Server would bring.',
  audit: 'Audit a website',
  readAudit: 'Read the audit',
  setupTitle: 'Get set up',
  trafficTitle: 'Traffic',
  trafficSaid: (days: number) =>
    `What reached your published agents, the last ${days} days.`,
  noTraffic: 'No request reached your published agents yet.',
  openTraffic: 'Open traffic',
  waiting: (count: number) =>
    count === 1
      ? 'One call waits for your approval.'
      : `${count} calls wait for your approval.`,
  openApprovals: 'Open approvals',
  productsTitle: 'Your products',
  reading: 'Reading…',
  unread: 'Could not be read',
} as const;

/**
 * What Home says beside the ring: one line a product, in the ring's order,
 * and the way back from the last to the first.
 */
export const HOME_RING = {
  title: 'Ready, Studio, Serve: one loop around your agent',
  steps: [
    {
      product: 'ready',
      word: 'Ready',
      says: 'Measure how ready you are for agents.',
    },
    { product: 'studio', word: 'Studio', says: 'Build your own agent.' },
    {
      product: 'server',
      word: 'Serve',
      says: 'Serve it, and answer every agent, behind the Shield.',
    },
  ],
  back: 'Then back to Ready: what you serve is measured again.',
} as const satisfies {
  title: string;
  steps: readonly {
    product: Exclude<ProductKey, 'home'>;
    word: string;
    says: string;
  }[];
  back: string;
};

/** The score Home shows: the newest finished audit of the person's own website. */
export interface HomeScore {
  siteUid: string;
  domain: string;
  score: number;
  grade: string;
  /** The day it was measured, in the reader's terms. */
  day: string;
  /** The score once Agent Server serves the site; null when it would not raise it. */
  withAgentServer: number | null;
}

const own = (sites: readonly ReadySite[]): ReadySite[] =>
  sites.filter(site => site.role === 'own');

/**
 * The score Home shows: of the first of the person's own websites whose
 * newest audit is finished; null before any is.
 *
 * @param sites - The person's websites, in ai-agents' order.
 *
 * @returns The score, or null.
 */
export function homeScoreOf(sites: readonly ReadySite[]): HomeScore | null {
  for (const site of own(sites)) {
    const latest = site.latest;
    if (latest?.state === 'done' && latest.score !== null) {
      return {
        siteUid: site.uid,
        domain: site.domain || site.url,
        score: latest.score,
        grade: latest.grade,
        day: dayOf(latest.createdAt),
        withAgentServer:
          latest.scoreWithAgentServer !== null &&
          latest.scoreWithAgentServer > latest.score
            ? latest.scoreWithAgentServer
            : null,
      };
    }
  }
  return null;
}

/** Whether an audit of one of the person's own websites runs now. */
export const homeMeasuring = (sites: readonly ReadySite[]): boolean =>
  own(sites).some(site => site.latest?.state === 'running');

/** A step of the setup. */
export type SetupKey = 'measure' | 'publish' | 'website';

/** Where a step stands; `unknown` while its fact is not read. */
export type SetupState = 'done' | 'todo' | 'unknown';

/** One step to an agent in service. */
export interface SetupStep {
  key: SetupKey;
  name: string;
  says: string;
  /** The button of the next step. */
  act: string;
  /** Where the button takes the person. */
  place: PlaceId;
  intent?: Intent;
  state: SetupState;
}

/** What the steps are read from; `undefined` while it is not read. */
export interface SetupFacts {
  /** A website of the person's own has a finished audit. */
  measured?: boolean;
  /** An agent is published, hosted or embedded. */
  published?: boolean;
  /** A website of the person's own is proven and its Agent Server reported in the last 7 days. */
  website?: boolean;
}

/** What Home has read; `undefined` for what it has not. */
export interface HomeRead {
  sites?: readonly ReadySite[];
  deployments?: readonly AppDeployment[];
  serverSites?: readonly Site[];
}

/** The facts of the steps, from what was read. */
export function setupFactsOf(read: HomeRead): SetupFacts {
  return {
    measured: read.sites && homeScoreOf(read.sites) !== null,
    published:
      read.deployments &&
      read.deployments.some(
        one => one.target === 'hosted' || one.target === 'embedded'
      ),
    website: read.serverSites && read.serverSites.some(site => site.connected),
  };
}

const stateOf = (fact: boolean | undefined): SetupState =>
  fact === undefined ? 'unknown' : fact ? 'done' : 'todo';

/** The steps to an agent in service, in order, each where it stands. */
export function setupStepsOf(facts: SetupFacts): SetupStep[] {
  return [
    {
      key: 'measure',
      name: 'Measure your website',
      says: 'Agent Ready scores how AI agents find, read and use it, and lists what to fix first.',
      act: 'Audit a website',
      place: 'ready/audit',
      intent: 'audit-website',
      state: stateOf(facts.measured),
    },
    {
      key: 'publish',
      name: 'Publish an agent',
      says: 'Build it in Agent Studio and publish it: it gets its own addresses.',
      act: 'Open your agents',
      place: 'studio/agents',
      state: stateOf(facts.published),
    },
    {
      key: 'website',
      name: 'Connect your website',
      says: 'Prove your domain and run Agent Server in front of it: agents get your files, your pages as Markdown and your actions.',
      act: 'Add a website',
      place: 'server/websites',
      intent: 'add-website',
      state: stateOf(facts.website),
    },
  ];
}

/** The first step to do: the one with its button. */
export const nextStepOf = (
  steps: readonly SetupStep[]
): SetupStep | undefined => steps.find(step => step.state === 'todo');

/** "2 of 3 done", what is still being read, or what could not be. */
export function setupSaid(
  steps: readonly SetupStep[],
  reading: boolean
): string {
  const unknown = steps.some(step => step.state === 'unknown');
  if (unknown && reading) {
    return 'Checking where you stand…';
  }
  const done = steps.filter(step => step.state === 'done').length;
  if (unknown) {
    return `${done} of ${steps.length} done; some could not be checked.`;
  }
  return done === steps.length
    ? 'All done.'
    : `${done} of ${steps.length} done`;
}

const counted = (count: number, one: string, many: string): string =>
  `${count} ${count === 1 ? one : many}`;

/**
 * What each product's card says of the person's own: websites measured,
 * agents published, requests and calls waiting. Empty while its fact is
 * not read.
 *
 * @param read - What Home has read.
 * @param traffic - The traffic, when read.
 * @param waiting - The calls waiting, when read.
 *
 * @returns One line a product.
 */
export function productLinesOf(
  read: HomeRead,
  traffic: ServerTraffic | undefined,
  waiting: number | undefined
): Record<Exclude<ProductKey, 'home'>, string> {
  const websites = read.sites ? own(read.sites).length : undefined;
  const published = read.deployments?.filter(
    one => one.target === 'hosted' || one.target === 'embedded'
  ).length;
  const server = [
    traffic
      ? `${counted(traffic.last7.turns, 'request', 'requests')} in 7 days`
      : '',
    waiting ? `${waiting} waiting for approval` : '',
  ].filter(Boolean);
  return {
    ready:
      websites === undefined
        ? ''
        : websites === 0
          ? 'No website measured yet'
          : counted(websites, 'website', 'websites'),
    studio:
      published === undefined
        ? ''
        : published === 0
          ? 'No agent published yet'
          : `${counted(published, 'agent', 'agents')} published`,
    server: server.join(' · '),
  };
}
