/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * What the desktop adds to Agent Ready's client
 * (`@datalayer/agent-ready/client`, which holds the routes, the shapes and
 * the readers of Agent Ready on Datalayer): **an audit on this machine**.
 * The same engine runs as `agent ready audit <url> --json`; the address it
 * takes is read here, and what it prints is read into the client's own
 * `ReadyAudit`, so the page draws both ways of auditing alike.
 *
 * What a score is, which fixes come first and what a check found are the
 * engine's, never worked out here.
 *
 * Pure: no Electron, no React, no network.
 *
 * @module shared/ready
 */

import type {
  LayerKey,
  ReadyAudit,
  ReadyCheck,
  ReadyFix,
  ReadyReportLayer,
} from '@datalayer/agent-ready/client';

const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const text = (value: unknown): string =>
  typeof value === 'string' ? value : '';

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const score = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

const amount = (value: unknown): number => score(value) ?? 0;

/** Agent Ready on the web, where journeys, evaluations, files and the comparison are. */
export function readyWebUrl(origin: string): string {
  return `${origin.replace(/\/+$/, '')}/agent-ready`;
}

/** What names an audit run on this machine: the app gives it its uid. */
export const LOCAL_AUDIT_PREFIX = 'local-';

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

const STATUSES: readonly ReadyCheck['status'][] = [
  'pass',
  'warning',
  'fail',
  'na',
  'error',
];

const checkOf = (raw: unknown): ReadyCheck => {
  const said = record(raw);
  const status = said.status as ReadyCheck['status'];
  return {
    id: text(said.id),
    name: text(said.name) || text(said.id),
    status: STATUSES.includes(status) ? status : 'error',
    score: amount(said.score),
    maxScore: amount(said.maxScore),
    details: text(said.details),
    recommendation: text(said.recommendation),
    estScoreGain: amount(said.estScoreGain),
  };
};

/** The engine's layers (`report.layers`), each with its checks. */
const layersOf = (report: Record<string, unknown>): ReadyReportLayer[] =>
  list(report.layers).map(raw => {
    const said = record(raw);
    return {
      id: text(said.id) as LayerKey,
      name: text(said.name) || text(said.id),
      question: text(said.question),
      weight: amount(said.weight),
      percent: score(said.percent),
      checks: list(said.checks).map(checkOf),
    };
  });

const fixOf = (raw: unknown): ReadyFix => {
  const said = record(raw);
  return {
    id: text(said.id),
    layer: text(said.layer) as LayerKey,
    name: text(said.name) || text(said.id),
    status: text(said.status),
    gain: amount(said.gain ?? said.estScoreGain),
    recommendation: text(said.recommendation),
    bonus: said.bonus === true,
    specUrl: text(said.specUrl),
    closedByAgentServer: said.closedByAgentServer === true,
  };
};

/**
 * The audit `agent ready audit <url> --json` printed, read into the
 * client's `ReadyAudit`: the engine's own report of the site (the first of
 * `reports`), its layers and its top fixes.
 *
 * @param output - What the command wrote on its standard output.
 * @param uid - The name the app gives this audit ({@link LOCAL_AUDIT_PREFIX}…).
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
  const scored = score(report.score);
  if (scored === null) {
    const failed = Object.values(record(audit.failures)).find(
      one => typeof one === 'string'
    );
    throw new Error(
      typeof failed === 'string' && failed
        ? `The audit on this machine could not run: ${failed}`
        : 'The audit on this machine printed no score.'
    );
  }
  const layers = layersOf(report);
  return {
    uid,
    siteUid: '',
    url: text(audit.url) || text(report.url),
    domain: text(audit.domain) || text(report.domain),
    state: 'done',
    reason: '',
    score: scored,
    scoreWithAgentServer: score(report.scoreWithAgentServer),
    grade: text(report.grade),
    trigger: 'person',
    createdAt: at,
    finishedAt: at,
    report: {
      score: scored,
      grade: text(report.grade),
      verdict: text(report.verdict),
      summary: text(report.summary),
      notes: list(report.notes).filter(
        (note): note is string => typeof note === 'string'
      ),
      layers,
    },
    layers: layers.map(layer => ({
      key: layer.id,
      name: layer.name,
      question: layer.question,
      weight: layer.weight,
      percent: layer.percent,
    })),
    fixes: list(report.topFixes).map(fixOf),
  };
}
