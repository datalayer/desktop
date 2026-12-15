/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The Agent Ready page's pure parts: the websites listed with what their
 * newest audit says, the audit asked for a typed address (the website the
 * person already has, or one to add), an audit's score, layers, fixes and
 * findings as the page draws them, the past audits of both places, and the
 * words the page says. What a score is and which fixes come first are the
 * engine's, as Agent Ready's client reads them; nothing is worked out here.
 *
 * @module renderer/pages/agentReadyPage
 */

import {
  INSTALL_COMMAND,
  type ReadyAudit,
  type ReadyAuditSummary,
  type ReadyCheck,
  type ReadyReportLayer,
  type ReadySite,
} from '@datalayer/agent-ready/client';
import { auditAddressOf } from '../../shared/ready';

/** What a check came to, as the engine says it. */
export type ReadyCheckStatus = ReadyCheck['status'];

/** The words the page says, in one place. */
export const READY_WORDS = {
  title: 'Agent Ready',
  promise:
    'See how AI agents find, read and use your website, and what to fix first.',
  refresh: 'Refresh',
  address: 'A website’s address',
  addressPlaceholder: 'https://example.com',
  auditOnDatalayer: 'Audit on Datalayer',
  auditHere: 'Audit on this machine',
  auditHereSaid: `On this machine the same engine runs with the agent command and nothing is saved on Datalayer: a website only this machine reaches can be measured before it is public. It needs the engine beside agent (${INSTALL_COMMAND}).`,
  auditingHere: 'Auditing on this machine…',
  signedOut: 'Sign in to Datalayer to see your websites and their audits.',
  yourSites: 'Your websites',
  loading: 'Reading your websites…',
  noSite: 'No audit yet',
  noSiteSaid:
    'A website you audit on Datalayer is listed here with every audit of it, to read again and to compare over time.',
  auditOne: 'Audit a website',
  pickSite: 'Pick a website',
  pickSiteSaid: 'Its newest audit is read here, with every audit before it.',
  onThisMachine: 'On this machine',
  onThisMachineSaid: 'Listed until the app is closed.',
  pickOne: 'Type a website’s address to audit it',
  pickOneSaid:
    'An audit scores four layers, lists the fixes that raise the score most, and says what each check found.',
  measuring: 'Measuring…',
  notAudited: 'Not audited yet',
  readingAudit: 'Reading the audit…',
  score: 'Score',
  withServer: (score: number) => `${score} with an Agent Server`,
  layers: 'The four layers',
  fixes: 'What to fix first',
  noFix: 'Nothing to fix first: every check that counts passed.',
  closedByServer: 'An Agent Server closes it',
  gain: (points: number) => `+${points} points`,
  findings: 'What each check found',
  pastAudits: 'Past audits',
  noPast: 'No audit of this website yet.',
  openOnWeb: 'Open on datalayer.ai',
  webSaid:
    'Journeys, evaluations, the drafted files, the comparison and the weekly monitoring are on datalayer.ai.',
} as const;

/** A day, in the reader's terms: 14 Dec 2026. */
export function dayOf(iso: string): string {
  const moment = new Date(iso);
  return Number.isNaN(moment.getTime())
    ? ''
    : moment.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      });
}

/**
 * What an audit says in a line: its score and grade, that it is being
 * measured, or why it failed.
 *
 * @param audit - The audit, or null when the website has none.
 *
 * @returns The line.
 */
export function auditSaid(audit: ReadyAuditSummary | null): string {
  if (!audit) {
    return READY_WORDS.notAudited;
  }
  if (audit.state === 'running') {
    return READY_WORDS.measuring;
  }
  if (audit.state === 'failed') {
    return audit.reason ? `Failed: ${audit.reason}` : 'Failed';
  }
  if (audit.score === null) {
    return 'No score';
  }
  return audit.grade ? `${audit.score} · ${audit.grade}` : `${audit.score}`;
}

/** A website as the list draws it. */
export interface SiteRow {
  site: ReadySite;
  said: string;
}

/** The person's own websites, in ai-agents' order, each with what its newest audit says. */
export function siteRowsOf(sites: readonly ReadySite[]): SiteRow[] {
  return sites
    .filter(site => site.role === 'own')
    .map(site => ({ site, said: auditSaid(site.latest) }));
}

/** Whether an audit of any website is running: the page then asks again shortly. */
export function measuring(sites: readonly ReadySite[]): boolean {
  return sites.some(site => site.latest?.state === 'running');
}

/** How long the page waits before it asks again while an audit runs. */
export const MEASURING_POLL_MS = 4_000;

const hostOf = (address: string): string => {
  try {
    return new URL(address).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

/**
 * The audit on Datalayer a typed address asks for: of a website the person
 * already has (the same domain), or of one to add first.
 *
 * @param sites - The person's websites.
 * @param typed - What the person typed.
 *
 * @returns The address read, and the website when the person has it.
 *
 * @throws When it is no website's address, in a sentence.
 */
export function auditAsked(
  sites: readonly ReadySite[],
  typed: string
): { address: string; site: ReadySite | undefined } {
  const address = auditAddressOf(typed);
  const host = hostOf(address);
  return {
    address,
    site: sites.find(
      site =>
        site.role === 'own' &&
        (site.domain.replace(/^www\./, '') === host ||
          hostOf(site.url) === host)
    ),
  };
}

const CHECK_STATES: Record<ReadyCheckStatus, string> = {
  pass: 'Passed',
  warning: 'Partial',
  fail: 'Failed',
  na: 'Not applicable',
  error: 'Not run',
};

/** A check's state, in the words of a label. */
export const checkStateSaid = (status: ReadyCheckStatus): string =>
  CHECK_STATES[status];

const FINDING_ORDER: Record<ReadyCheckStatus, number> = {
  fail: 0,
  warning: 1,
  error: 2,
  pass: 3,
  na: 4,
};

/** A layer as the page draws it. */
export interface LayerRow {
  layer: ReadyReportLayer;
  /** `72%`, or *Not scored* when the engine gave it no percent. */
  said: string;
  /** Its checks, what failed first, then what is partial, then the rest in the engine's order. */
  checks: ReadyCheck[];
  /** How many checks failed or are partial. */
  toFix: number;
}

/** An audit's layers with their checks, in the engine's order: its report's. */
export function layerRowsOf(audit: ReadyAudit): LayerRow[] {
  return (audit.report?.layers ?? []).map(layer => ({
    layer,
    said: layer.percent === null ? 'Not scored' : `${layer.percent}%`,
    checks: layer.checks
      .map((check, index) => ({ check, index }))
      .sort(
        (a, b) =>
          FINDING_ORDER[a.check.status] - FINDING_ORDER[b.check.status] ||
          a.index - b.index
      )
      .map(item => item.check),
    toFix: layer.checks.filter(
      check => check.status === 'fail' || check.status === 'warning'
    ).length,
  }));
}

/** The score an Agent Server on the site would bring, said; empty when it would not raise it. */
export function withServerSaid(audit: ReadyAuditSummary): string {
  return audit.scoreWithAgentServer !== null &&
    audit.score !== null &&
    audit.scoreWithAgentServer > audit.score
    ? READY_WORDS.withServer(audit.scoreWithAgentServer)
    : '';
}

/** A past audit as the list draws it. */
export interface PastRow {
  audit: ReadyAuditSummary;
  /** `14 Dec 2026 · 72 · B`. */
  said: string;
}

/** Audits as a list draws them, in the order given. */
export function pastRowsOf(audits: readonly ReadyAuditSummary[]): PastRow[] {
  return audits.map(audit => ({
    audit,
    said: [dayOf(audit.createdAt), auditSaid(audit)]
      .filter(Boolean)
      .join(' · '),
  }));
}
