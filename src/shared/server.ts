/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Agent Server: what the main process reads for the *Agent Server* tab and
 * hands the renderer — the traffic of the person's published agents, their
 * websites (each with the record that proves its domain), the actions an
 * agent reaches with what the Shield decides of each, the person's own
 * permissions, and the calls that wait for a person — and the changes the
 * tab makes: a website added, its domain checked, one action allowed,
 * asked about or denied, a waiting call allowed or denied.
 *
 * The routes are ai-agents' own, under `/api/ai-agents/v1/server/…`. Every
 * figure and every decision is the service's; nothing is worked out here.
 *
 * Pure: no Electron, no React, no network. Read by the main process
 * (`main/services/server.ts`) and the renderer (`pages/agentServerPage.ts`).
 *
 * @module shared/server
 */

const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const text = (value: unknown): string =>
  typeof value === 'string' ? value : '';

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const count = (value: unknown): number =>
  Number.isFinite(Number(value)) && Number(value) > 0
    ? Math.trunc(Number(value))
    : 0;

const base = (url: string): string => url.replace(/\/+$/, '');

// --- the routes --------------------------------------------------------------

/** One of Agent Server's routes on ai-agents. */
export function serverUrl(aiAgentsUrl: string, path: string): string {
  return `${base(aiAgentsUrl)}/api/ai-agents/v1/server${path}`;
}

/** The days of traffic the tab reads. */
export const TRAFFIC_DAYS = 30;

/** Agent Server's routes the tab asks. */
export const SERVER_PATHS = {
  traffic: `/traffic?days=${TRAFFIC_DAYS}`,
  sites: '/sites',
  siteCheck: (uid: string): string => `/sites/${encodeURIComponent(uid)}/check`,
  tools: '/tools',
  permissions: '/permissions?level=personal',
  permission: (change: PermissionChange): string =>
    `/permissions/${encodeURIComponent(change.level)}/${encodeURIComponent(change.subject)}/${encodeURIComponent(change.tool)}`,
  approvals: '/approvals?status=pending',
  resolve: (id: string): string =>
    `/approvals/${encodeURIComponent(id)}/resolve`,
} as const;

/** Agent Server on the web, where pages, activity, the playground, sources and the keys are. */
export function serverWebUrl(origin: string, section = ''): string {
  return `${base(origin)}/agent-server${section ? `/${section}` : ''}`;
}

// --- traffic -----------------------------------------------------------------

/** What reached one published agent over the last 7 days. */
export interface AgentTraffic {
  deploymentUid: string;
  name: string;
  /** `hosted` or `embedded`, as ai-agents names where it is published. */
  target: string;
  turns: number;
  sessions: number;
}

/** A recent conversation with one of the person's published agents. */
export interface TrafficConversation {
  at: string;
  title: string;
  turns: number;
  name: string;
}

/** What reached the person's published agents, as ai-agents counts it. */
export interface ServerTraffic {
  days: number;
  until: string;
  /** Requests a day, oldest first. */
  perDay: { day: string; turns: number }[];
  /** The last 7 days. */
  last7: { turns: number; sessions: number; stopped: number; refused: number };
  agents: AgentTraffic[];
  latest: TrafficConversation[];
}

/**
 * The traffic, read.
 *
 * @param body - The answer of `GET /server/traffic`.
 *
 * @returns The traffic.
 *
 * @throws When the answer has no days: never drawn as no traffic.
 */
export function serverTrafficOf(body: unknown): ServerTraffic {
  const raw = record(body);
  if (!Array.isArray(raw.per_day) || typeof raw.until !== 'string') {
    throw new Error('Agent Server answered the traffic without its days.');
  }
  const last = record(raw.last_7);
  return {
    days: count(raw.days),
    until: raw.until,
    perDay: raw.per_day.map(item => ({
      day: text(record(item).day),
      turns: count(record(item).turns),
    })),
    last7: {
      turns: count(last.turns),
      sessions: count(last.sessions),
      stopped: count(last.stopped),
      refused: count(last.refused),
    },
    agents: list(raw.agents).map(item => {
      const said = record(item);
      return {
        deploymentUid: text(said.deployment_uid),
        name: text(said.name) || text(said.slug),
        target: text(said.target),
        turns: count(said.turns),
        sessions: count(said.sessions),
      };
    }),
    latest: list(raw.latest).map(item => {
      const said = record(item);
      return {
        at: text(said.at),
        title: text(said.title),
        turns: count(said.turns),
        name: text(said.name) || text(said.slug),
      };
    }),
  };
}

// --- websites ----------------------------------------------------------------

/** Whether a website's domain is proven to be its owner's. */
export type SiteState = 'unproven' | 'proven' | 'lapsed';

/** One of the person's websites an Agent Server serves. */
export interface ServerSite {
  uid: string;
  origin: string;
  host: string;
  state: SiteState;
  /** Why it is not proven, or why it lapsed; empty when proven. */
  reason: string;
  /** The DNS record its owner publishes to prove the domain. */
  record: { type: string; name: string; value: string };
  /** When its Agent Server last reported (ISO); empty when it never did. */
  lastEventAt: string;
  /** Proven, with a report in the last 7 days. */
  connected: boolean;
}

const SITE_STATES: readonly SiteState[] = ['unproven', 'proven', 'lapsed'];

/**
 * A website as ai-agents answers it.
 *
 * @param raw - One website.
 *
 * @returns The website.
 *
 * @throws When it has no uid or no `https` origin.
 */
export function serverSiteOf(raw: unknown): ServerSite {
  const said = record(raw);
  const origin = text(said.origin);
  if (!text(said.uid) || !/^https:\/\/[a-z0-9.-]+$/.test(origin)) {
    throw new Error('Agent Server answered a website without its address.');
  }
  const proof = record(said.record);
  return {
    uid: text(said.uid),
    origin,
    host: text(said.host),
    state: SITE_STATES.includes(said.state as SiteState)
      ? (said.state as SiteState)
      : 'unproven',
    reason: text(said.reason),
    record: {
      type: text(proof.type),
      name: text(proof.name),
      value: text(proof.value),
    },
    lastEventAt: text(said.last_event_at),
    connected: said.connected === true,
  };
}

/** The person's websites, as `GET /server/sites` answers them. */
export function serverSitesOf(body: unknown): ServerSite[] {
  const sites = record(body).sites;
  if (!Array.isArray(sites)) {
    throw new Error('Agent Server answered no list of websites.');
  }
  return sites.map(serverSiteOf);
}

/**
 * The origin a website is added by: `https`, a host, nothing else. A bare
 * domain is read as `https://`.
 *
 * @param given - What the person typed.
 *
 * @returns The origin.
 *
 * @throws When it is no website's origin, in a sentence.
 */
export function siteOriginOf(given: string): string {
  const typed = given.trim().toLowerCase();
  try {
    const parsed = new URL(
      /^[a-z][a-z0-9+.-]*:\/\//.test(typed) ? typed : `https://${typed}`
    );
    if (
      parsed.protocol === 'https:' &&
      !parsed.username &&
      !parsed.password &&
      !parsed.port &&
      /^https:\/\/[a-z0-9.-]+\.[a-z0-9-]+$/.test(parsed.origin)
    ) {
      return parsed.origin;
    }
  } catch {
    // Said below.
  }
  throw new Error(
    `A website is added by its address, such as https://example.com, not ${JSON.stringify(given)}.`
  );
}

// --- actions and permissions -------------------------------------------------

/** What the Shield says of one action. */
export type ToolDecision = 'allow' | 'ask' | 'deny';

/** What a level says of one action; `inherit` clears the level's word. */
export type ToolDecisionChoice = ToolDecision | 'inherit';

const DECISIONS: readonly ToolDecision[] = ['allow', 'ask', 'deny'];
export const DECISION_CHOICES: readonly ToolDecisionChoice[] = [
  'allow',
  'ask',
  'deny',
  'inherit',
];

/** One action an agent reaches, with what the Shield makes of it. */
export interface ServerAction {
  name: string;
  title: string;
  /** What it does: read, write, send, delete… as the Shield classes it. */
  kind: string;
  /** Where it is served from: Datalayer's own, or a source's name. */
  from: string;
  decision: ToolDecision;
  /** Why: the layer and the rule that decided, in the service's words. */
  why: string;
  /** Whether this person may change what is said of it. */
  mayChange: boolean;
}

/** The actions, and the level this person may write. */
export interface ServerActions {
  actions: ServerAction[];
  /** The level and subject a change is written at; null when the person may change none. */
  changeable: { level: string; subject: string } | null;
}

const decisionOf = (value: unknown): ToolDecision => {
  if (!DECISIONS.includes(value as ToolDecision)) {
    throw new Error(
      `Agent Server answered a decision that is not allow, ask or deny: ${JSON.stringify(value)}.`
    );
  }
  return value as ToolDecision;
};

/**
 * The actions, read.
 *
 * @param body - The answer of `GET /server/tools`.
 *
 * @returns The actions in the service's order, and the level a change is written at.
 *
 * @throws When the answer lists no tools, or a decision is none the Shield makes.
 */
export function serverActionsOf(body: unknown): ServerActions {
  const raw = record(body);
  if (!Array.isArray(raw.items)) {
    throw new Error('Agent Server answered no list of actions.');
  }
  const changeable = record(raw.changeable);
  return {
    actions: raw.items.map(item => {
      const said = record(item);
      const verdict = record(said.decision);
      const origin = text(said.origin);
      return {
        name: text(said.name),
        title: text(said.title) || text(said.name),
        kind: text(said.actionClass) || 'unclassified',
        from:
          origin === 'builtin'
            ? 'Datalayer'
            : text(said.toolset) || text(said.server) || origin,
        decision: decisionOf(verdict.decision),
        why: text(verdict.detail),
        mayChange: said.mayChange === true,
      };
    }),
    changeable:
      text(changeable.level) && text(changeable.subject)
        ? { level: text(changeable.level), subject: text(changeable.subject) }
        : null,
  };
}

/** One rule of the person's own level: an action, and what it says of it. */
export interface PermissionRule {
  tool: string;
  decision: ToolDecision;
}

/** The person's own permissions, as their level holds them. */
export interface ServerPermissions {
  level: string;
  subject: string;
  rules: PermissionRule[];
  /** When set, only these actions may run. */
  allowlist: string[] | null;
  /** What the level says of every action that deletes or overwrites; empty when nothing. */
  destructive: string;
  mayChange: boolean;
}

/** The person's permissions, as `GET /server/permissions` answers them. */
export function serverPermissionsOf(body: unknown): ServerPermissions {
  const raw = record(body);
  if (!Array.isArray(raw.tools)) {
    throw new Error('Agent Server answered no list of permissions.');
  }
  return {
    level: text(raw.level),
    subject: text(raw.subject),
    rules: raw.tools.map(item => ({
      tool: text(record(item).tool),
      decision: decisionOf(record(item).decision),
    })),
    allowlist: Array.isArray(raw.allowlist)
      ? raw.allowlist.filter((item): item is string => typeof item === 'string')
      : null,
    destructive: text(raw.destructive),
    mayChange: raw.mayChange === true,
  };
}

/** One action allowed, asked about or denied at one level; `inherit` clears it. */
export interface PermissionChange {
  level: string;
  subject: string;
  tool: string;
  decision: ToolDecisionChoice;
}

/** What a change came to, in the service's sentence. */
export interface PermissionChanged {
  tool: string;
  decision: ToolDecisionChoice;
  /** For example *applied; every gateway decides with it within 30 s*. */
  effective: string;
}

/** A changed permission, as `PUT /server/permissions/…` answers it. */
export function permissionChangedOf(
  body: unknown,
  change: PermissionChange
): PermissionChanged {
  return {
    tool: change.tool,
    decision: change.decision,
    effective: text(record(body).effective),
  };
}

// --- approvals ---------------------------------------------------------------

/** A call the Shield holds until a person says yes or no. */
export interface ServerHold {
  id: string;
  /** `defer` (someone outside the conversation settles it) or `step_up` (its person). */
  kind: string;
  tool: string;
  title: string;
  reason: string;
  /** The agent that asked, by name, when it asked with its own token. */
  agentName: string;
  createdAt: string;
  expiresAt: string;
}

/**
 * The calls that wait, newest first.
 *
 * @param body - The answer of `GET /server/approvals?status=pending`.
 *
 * @returns The holds that have an id.
 *
 * @throws When the answer lists no holds.
 */
export function serverHoldsOf(body: unknown): ServerHold[] {
  const items = record(body).items;
  if (!Array.isArray(items)) {
    throw new Error('Agent Server answered no list of approvals.');
  }
  return items
    .map(item => {
      const said = record(item);
      return {
        id: text(said.id),
        kind: text(said.kind),
        tool: text(said.tool),
        title: text(said.title) || text(said.tool),
        reason: text(said.reason),
        agentName: text(said.agentName),
        createdAt: text(said.createdAt),
        expiresAt: text(said.expiresAt),
      };
    })
    .filter(hold => hold.id !== '');
}

/** A waiting call settled. */
export interface HoldResolution {
  id: string;
  outcome: 'allow' | 'deny';
  note?: string;
}
