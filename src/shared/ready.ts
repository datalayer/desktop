/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Agent Ready: what the main process reads for the *Agent Ready* tab and
 * hands the renderer — the person's websites with their newest audit, a
 * website's past audits, one audit in full (its score, its four layers, the
 * fixes that come first, every check) — and the two ways an audit is run:
 * on Datalayer (ai-agents, `/api/ai-agents/v1/ready/…`, signed in) and on
 * this machine (the `agent ready audit <url> --json` command, the same
 * engine, no sign-in).
 *
 * What a score is, which fixes come first and what a check found are the
 * engine's, never worked out here: both ways are read into the one
 * {@link ReadyAudit} the page draws.
 *
 * Pure: no Electron, no React, no network. Read by the main process
 * (`main/services/ready.ts`) and the renderer (`pages/agentReadyPage.ts`).
 *
 * @module shared/ready
 */

const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const text = (value: unknown): string =>
  typeof value === 'string' ? value : '';

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const score = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

const base = (url: string): string => url.replace(/\/+$/, '');

// --- the routes --------------------------------------------------------------

/** One of Agent Ready's routes on ai-agents. */
export function readyUrl(aiAgentsUrl: string, path: string): string {
  return `${base(aiAgentsUrl)}/api/ai-agents/v1/ready${path}`;
}

/** Agent Ready's routes the tab asks. */
export const READY_PATHS = {
  sites: '/sites',
  siteAudits: (siteUid: string): string =>
    `/sites/${encodeURIComponent(siteUid)}/audits`,
  audits: (siteUid: string): string =>
    `/audits?site=${encodeURIComponent(siteUid)}`,
  audit: (uid: string): string => `/audits/${encodeURIComponent(uid)}`,
} as const;

/** Agent Ready on the web, where journeys, evaluations, files and the comparison are. */
export function readyWebUrl(origin: string): string {
  return `${base(origin)}/agent-ready`;
}

// --- the shapes --------------------------------------------------------------

/** Where an audit ran. */
export type ReadyPlace = 'datalayer' | 'local';

export type ReadyAuditState = 'running' | 'done' | 'failed';

/** An audit as a list names it. */
export interface ReadyAuditSummary {
  /** Its uid on Datalayer; a local one is named by the app (`local-…`). */
  uid: string;
  place: ReadyPlace;
  url: string;
  domain: string;
  state: ReadyAuditState;
  /** Why it failed; empty otherwise. */
  reason: string;
  score: number | null;
  /** The engine's score once an Agent Server serves the site; null when it would not raise it. */
  scoreWithAgentServer: number | null;
  grade: string;
  /** When it was started (ISO). */
  createdAt: string;
}

/** One of the person's websites on Datalayer. */
export interface ReadySite {
  uid: string;
  url: string;
  domain: string;
  /** The person's own, or one they compare theirs with. */
  role: 'own' | 'peer';
  latest: ReadyAuditSummary | null;
}

/** What a check came to, as the engine says it. */
export type ReadyCheckStatus = 'pass' | 'warning' | 'fail' | 'na' | 'error';

/** One check of an audit. */
export interface ReadyCheck {
  id: string;
  name: string;
  status: ReadyCheckStatus;
  details: string;
  recommendation: string;
}

/** One of the four layers of an audit. */
export interface ReadyLayer {
  key: string;
  name: string;
  question: string;
  percent: number | null;
  checks: ReadyCheck[];
}

/** A check worth fixing, with what it would add to the score. */
export interface ReadyFix {
  id: string;
  layer: string;
  name: string;
  gain: number;
  recommendation: string;
  /** The engine says serving an Agent Server on the site closes it. */
  closedByAgentServer: boolean;
}

/** One audit in full. */
export interface ReadyAudit extends ReadyAuditSummary {
  verdict: string;
  summary: string;
  layers: ReadyLayer[];
  /** The fixes, the most valuable first, in the engine's order. */
  fixes: ReadyFix[];
}

// --- reading ai-agents' answers ----------------------------------------------

const STATES: readonly ReadyAuditState[] = ['running', 'done', 'failed'];
const STATUSES: readonly ReadyCheckStatus[] = [
  'pass',
  'warning',
  'fail',
  'na',
  'error',
];

/**
 * An audit as ai-agents lists it.
 *
 * @param raw - One audit of `GET /ready/audits`, or a site's `latest`.
 *
 * @returns The summary.
 *
 * @throws When it has no uid or no state the tab knows.
 */
export function auditSummaryOf(raw: unknown): ReadyAuditSummary {
  const said = record(raw);
  const uid = text(said.uid);
  const state = said.state as ReadyAuditState;
  if (!uid || !STATES.includes(state)) {
    throw new Error('Agent Ready answered an audit without its uid or state.');
  }
  return {
    uid,
    place: 'datalayer',
    url: text(said.url),
    domain: text(said.domain),
    state,
    reason: text(said.reason),
    score: score(said.score),
    scoreWithAgentServer: score(said.scoreWithAgentServer),
    grade: text(said.grade),
    createdAt: text(said.createdAt),
  };
}

/**
 * The person's websites.
 *
 * @param body - The answer of `GET /ready/sites`.
 *
 * @returns The websites, in ai-agents' order.
 *
 * @throws When the answer lists no sites.
 */
export function readySitesOf(body: unknown): ReadySite[] {
  const sites = record(body).sites;
  if (!Array.isArray(sites)) {
    throw new Error('Agent Ready answered no list of websites.');
  }
  return sites.map(readySiteOf);
}

/** One website of `GET /ready/sites`, or the one `POST /ready/sites` made. */
export function readySiteOf(raw: unknown): ReadySite {
  const said = record(raw);
  const uid = text(said.uid);
  if (!uid) {
    throw new Error('Agent Ready answered a website without its uid.');
  }
  return {
    uid,
    url: text(said.url),
    domain: text(said.domain),
    role: said.role === 'peer' ? 'peer' : 'own',
    latest: said.latest ? auditSummaryOf(said.latest) : null,
  };
}

/** A website's audits, newest first, as `GET /ready/audits?site=` answers them. */
export function auditSummariesOf(body: unknown): ReadyAuditSummary[] {
  const audits = record(body).audits;
  if (!Array.isArray(audits)) {
    throw new Error('Agent Ready answered no list of audits.');
  }
  return audits.map(auditSummaryOf);
}

const checkOf = (raw: unknown): ReadyCheck => {
  const said = record(raw);
  const status = said.status as ReadyCheckStatus;
  return {
    id: text(said.id),
    name: text(said.name) || text(said.id),
    status: STATUSES.includes(status) ? status : 'error',
    details: text(said.details),
    recommendation: text(said.recommendation),
  };
};

/** The engine's layers (`report.layers`), each with its checks. */
const layersOf = (report: unknown): ReadyLayer[] =>
  list(record(report).layers).map(raw => {
    const said = record(raw);
    return {
      key: text(said.id),
      name: text(said.name) || text(said.id),
      question: text(said.question),
      percent: score(said.percent),
      checks: list(said.checks).map(checkOf),
    };
  });

const fixOf = (raw: unknown): ReadyFix => {
  const said = record(raw);
  const gain = Number(said.gain ?? said.estScoreGain);
  return {
    id: text(said.id),
    layer: text(said.layer),
    name: text(said.name) || text(said.id),
    gain: Number.isFinite(gain) ? gain : 0,
    recommendation: text(said.recommendation),
    closedByAgentServer: said.closedByAgentServer === true,
  };
};

/**
 * One audit in full, as `GET /ready/audits/{uid}` answers it: the record,
 * the engine's report and the fixes ai-agents drew from it.
 *
 * @param body - The answer (`{audit}`).
 *
 * @returns The audit.
 */
export function readyAuditOf(body: unknown): ReadyAudit {
  const said = record(record(body).audit);
  const report = record(said.report);
  return {
    ...auditSummaryOf(said),
    verdict: text(report.verdict),
    summary: text(report.summary),
    layers: layersOf(report),
    fixes: list(said.fixes).map(fixOf),
  };
}

// --- an audit on this machine ------------------------------------------------

/** How the engine is installed beside `agent`. */
export const READY_INSTALL_COMMAND = 'pip install datalayer-agent-ready';

/**
 * The website an audit on this machine is run on, as the command takes it:
 * an `http(s)` origin and a plain path, nothing a shell reads as its own.
 * A bare domain is read as `https://`.
 *
 * @param given - What the person typed.
 *
 * @returns The address.
 *
 * @throws When it is no website's address, in a sentence.
 */
export function auditAddressOf(given: string): string {
  const typed = given.trim();
  const refused = new Error(
    `An audit takes a website’s address, such as https://example.com, not ${JSON.stringify(given)}.`
  );
  let parsed: URL;
  try {
    parsed = new URL(
      /^[a-z][a-z0-9+.-]*:\/\//i.test(typed) ? typed : `https://${typed}`
    );
  } catch {
    throw refused;
  }
  const address = `${parsed.origin}${parsed.pathname === '/' ? '' : parsed.pathname}`;
  if (
    (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') ||
    parsed.username ||
    parsed.password ||
    !/^https?:\/\/[A-Za-z0-9.-]+(:\d{1,5})?(\/[A-Za-z0-9._~/-]*)?$/.test(
      address
    )
  ) {
    throw refused;
  }
  return address;
}

/** The arguments of the command that audits a website on this machine. */
export function localAuditArguments(address: string): string[] {
  return ['ready', 'audit', address, '--json'];
}

/**
 * The audit `agent ready audit <url> --json` printed, read: the engine's
 * own report of the site (the first of `reports`), its layers and its top
 * fixes.
 *
 * @param output - What the command wrote on its standard output.
 * @param uid - The name the app gives this audit.
 * @param at - When it was started (ISO).
 *
 * @returns The audit.
 *
 * @throws When the output is not the engine's audit of one site.
 */
export function localAuditOf(
  output: string,
  uid: string,
  at: string
): ReadyAudit {
  let parsed: unknown;
  try {
    parsed = JSON.parse(output);
  } catch {
    throw new Error('The audit on this machine did not print its report.');
  }
  const audit = record(parsed);
  const report = record(list(audit.reports)[0]);
  if (score(report.score) === null) {
    const failed = Object.values(record(audit.failures)).find(
      one => typeof one === 'string'
    );
    throw new Error(
      typeof failed === 'string' && failed
        ? `The audit on this machine could not run: ${failed}`
        : 'The audit on this machine printed no score.'
    );
  }
  return {
    uid,
    place: 'local',
    url: text(audit.url) || text(report.url),
    domain: text(audit.domain) || text(report.domain),
    state: 'done',
    reason: '',
    score: score(report.score),
    scoreWithAgentServer: score(report.scoreWithAgentServer),
    grade: text(report.grade),
    createdAt: at,
    verdict: text(report.verdict),
    summary: text(report.summary),
    layers: layersOf(report),
    fixes: list(report.topFixes).map(fixOf),
  };
}
