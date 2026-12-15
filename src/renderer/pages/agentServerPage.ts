/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The Agent Server page's pure parts: its five sections, the traffic's
 * figures and its days as bars, a website's state and the record that
 * proves it, the actions counted by what the Shield decides, the person's
 * permissions in the order they are read, the calls that wait, and the
 * words the page says. Every figure and decision is the service's
 * (`shared/server.ts`); nothing is worked out here.
 *
 * @module renderer/pages/agentServerPage
 */

import type {
  ServerTraffic,
  ShieldHold,
  ShieldTool,
  ShieldToolInventory,
  ShieldToolPermissions,
  Site,
  ToolDecision,
} from '@datalayer/agent-server/client';

/** The page's sections, in the order they are shown. */
export const SERVER_SECTIONS = [
  'traffic',
  'websites',
  'actions',
  'permissions',
  'approvals',
] as const;

/** One of the page's sections. */
export type ServerSection = (typeof SERVER_SECTIONS)[number];

/** The words the page says, in one place. */
export const SERVER_WORDS = {
  title: 'Agent Server',
  promise:
    'Publish your agent once, behind its Shield, and let people, machines and other agents reach it.',
  refresh: 'Refresh',
  signedOut: 'Sign in to Datalayer to see what reaches your agents.',
  reading: 'Reading…',
  openOnWeb: 'Open on datalayer.ai',
  sections: {
    traffic: 'Traffic',
    websites: 'Websites',
    actions: 'Actions',
    permissions: 'Permissions',
    approvals: 'Approvals',
  } satisfies Record<ServerSection, string>,
  purposes: {
    traffic: 'What reached your published agents.',
    websites:
      'The websites an Agent Server serves for you, each proven by a record of its domain.',
    actions:
      'Every action an agent reaches, and whether it runs, waits for a person or is refused.',
    permissions: 'Your own rules, read top to bottom.',
    approvals: 'The calls that wait for you to say yes or no.',
  } satisfies Record<ServerSection, string>,
  noTraffic: 'No request reached your published agents in this period.',
  noTrafficSaid:
    'Publish an agent in Agent Studio and turn its addresses on: what reaches it is counted here.',
  perAgent: 'By agent, the last 7 days',
  latest: 'Latest conversations',
  noSite: 'No website yet',
  noSiteSaid:
    'Add yours by its address, publish the DNS record it gives, then check the domain.',
  siteAddress: 'A website’s address',
  addSite: 'Add',
  checkSite: 'Check the domain',
  record: 'Publish this DNS record to prove the domain is yours:',
  websitesOnWeb:
    'The keys, the installation steps and what agents read on each page are on datalayer.ai. There too, agent enrichment adds your agent’s tag to the pages an Agent Server proxies.',
  noAction: 'No action is reachable yet',
  noActionSaid:
    'Actions come from Datalayer’s own tools and from the sources you connect on datalayer.ai.',
  mayNotChange: 'Your role does not let you change what is decided here.',
  noRule:
    'You named no action: everything runs, unless a rule of your organization or team says otherwise.',
  clear: 'Clear',
  noHold: 'Nothing waits for you',
  noHoldSaid:
    'A call the Shield holds for a person is listed here, and counted in the sidebar and the tray.',
  notify: 'Notify me when a call waits for approval',
  notifySaid:
    'A system notification names the agent and the action, never its arguments. Your system’s own notification settings apply.',
  allow: 'Allow',
  deny: 'Deny',
  allowed: (title: string) =>
    `${title} is allowed: it runs when the agent asks again.`,
  denied: (title: string) => `${title} is denied.`,
} as const;

/** What the Shield's decisions are called. */
export const DECISION_WORDS: Record<ToolDecision, string> = {
  allow: 'Runs without asking',
  ask: 'A person says yes first',
  deny: 'Refused',
};

/** The short word of a decision, for a control. */
export const DECISION_NAMES: Record<ToolDecision, string> = {
  allow: 'Allow',
  ask: 'Ask',
  deny: 'Deny',
};

/** A moment, in the reader's terms: 14 Dec, 09:30. */
export function momentOf(iso: string): string {
  const moment = new Date(iso);
  return Number.isNaN(moment.getTime())
    ? ''
    : moment.toLocaleString('en-GB', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
}

// --- traffic -----------------------------------------------------------------

/** One figure of the traffic. */
export interface TrafficFact {
  label: string;
  value: string;
}

/** The traffic's figures: the period's requests, then the last 7 days. */
export function trafficFactsOf(traffic: ServerTraffic): TrafficFact[] {
  const total = traffic.perDay.reduce((sum, day) => sum + day.turns, 0);
  return [
    { label: `Requests, ${traffic.days} days`, value: String(total) },
    { label: 'Requests, 7 days', value: String(traffic.last7.turns) },
    { label: 'Conversations, 7 days', value: String(traffic.last7.sessions) },
    { label: 'Refused, 7 days', value: String(traffic.last7.refused) },
  ];
}

/** A day of traffic as a bar: its share of the busiest day, 0 to 1. */
export interface DayBar {
  day: string;
  turns: number;
  share: number;
}

/** The days as bars, oldest first. */
export function dayBarsOf(traffic: ServerTraffic): DayBar[] {
  const most = Math.max(0, ...traffic.perDay.map(day => day.turns));
  return traffic.perDay.map(day => ({
    ...day,
    share: most > 0 ? day.turns / most : 0,
  }));
}

/** Whether nothing reached the agents in the period. */
export function quiet(traffic: ServerTraffic): boolean {
  return traffic.perDay.every(day => day.turns === 0);
}

// --- websites ----------------------------------------------------------------

/** A website's state, in a line. */
export function siteSaid(site: Site): string {
  if (site.connected) {
    return 'Connected';
  }
  if (site.state === 'proven') {
    return site.lastEventAt
      ? 'Proven · no report from its Agent Server in the last 7 days'
      : 'Proven · its Agent Server has not reported yet';
  }
  const state = site.state === 'lapsed' ? 'Lapsed' : 'Not proven';
  return site.reason ? `${state} · ${site.reason}` : state;
}

/** The record that proves a website's domain, as a DNS zone takes it; empty when ai-agents gave none. */
export function recordSaid(site: Site): string {
  const { type, name, value } = site.record;
  return name && value ? `${type || 'TXT'}  ${name}  ${value}` : '';
}

// --- actions and permissions -------------------------------------------------

/** One action an agent reaches, as Actions lists it. */
export interface ActionRow {
  name: string;
  title: string;
  /** What it does: read, write, send, delete… as the Shield classes it. */
  kind: string;
  /** Where it is served from: Datalayer's own, or a source's name. */
  from: string;
  decision: ToolDecision;
  /** Why: the rule that decided, in the service's words. */
  why: string;
  /** Whether this person may change what is said of it. */
  mayChange: boolean;
}

/** One action as the list draws it. */
export function actionRowOf(tool: ShieldTool): ActionRow {
  return {
    name: tool.name,
    title: tool.title || tool.name,
    kind: tool.actionClass || 'unclassified',
    from:
      tool.origin === 'builtin'
        ? 'Datalayer'
        : tool.toolset || tool.server || tool.origin,
    decision: tool.decision.decision,
    why: tool.decision.detail,
    mayChange: tool.mayChange,
  };
}

/** The actions, in the service's order. */
export const actionRowsOf = (inventory: ShieldToolInventory): ActionRow[] =>
  inventory.items.map(actionRowOf);

/** How many actions each decision holds. */
export function decisionCountsOf(
  actions: readonly Pick<ActionRow, 'decision'>[]
): Record<ToolDecision, number> {
  const counted: Record<ToolDecision, number> = { allow: 0, ask: 0, deny: 0 };
  for (const action of actions) {
    counted[action.decision] += 1;
  }
  return counted;
}

/** The counts in a line: *12 run · 3 ask · 1 refused*. */
export function decisionCountsSaid(
  actions: readonly Pick<ActionRow, 'decision'>[]
): string {
  const counted = decisionCountsOf(actions);
  return `${counted.allow} run · ${counted.ask} ask · ${counted.deny} refused`;
}

/** One rule, as Permissions lists it. */
export interface RuleRow {
  key: string;
  what: string;
  says: string;
  decision: ToolDecision;
  /** The action a rule names, which can be cleared; none for a rule of the whole level. */
  tool?: string;
}

const RULE_ORDER: Record<ToolDecision, number> = { deny: 0, ask: 1, allow: 2 };

/**
 * The person's rules, read top to bottom: what refuses first, then what
 * asks, then what lets run, then the rules of the whole level, and last
 * what no rule names.
 *
 * @param permissions - The person's permissions.
 *
 * @returns The rows.
 */
export function ruleRowsOf(permissions: ShieldToolPermissions): RuleRow[] {
  const rows: RuleRow[] = [...permissions.tools]
    .sort(
      (a, b) =>
        RULE_ORDER[a.decision] - RULE_ORDER[b.decision] ||
        a.tool.localeCompare(b.tool)
    )
    .map(rule => ({
      key: `tool:${rule.tool}`,
      what: rule.tool,
      says: DECISION_WORDS[rule.decision],
      decision: rule.decision,
      tool: rule.tool,
    }));
  if (permissions.allowlist?.length) {
    rows.push({
      key: 'allowlist',
      what: 'Any action not on your list',
      says: `Only ${permissions.allowlist.join(', ')} may run`,
      decision: 'deny',
    });
  }
  if (
    permissions.destructive === 'ask' ||
    permissions.destructive === 'allow'
  ) {
    rows.push({
      key: 'destructive',
      what: 'Any action that deletes or overwrites',
      says: DECISION_WORDS[permissions.destructive],
      decision: permissions.destructive,
    });
  }
  rows.push({
    key: 'default',
    what: 'Anything no rule names',
    says: 'Runs, unless a rule of your organization or team says otherwise',
    decision: 'allow',
  });
  return rows;
}

// --- approvals ---------------------------------------------------------------

/** A waiting call, as Approvals lists it. */
export interface HoldRow {
  hold: ShieldHold;
  title: string;
  /** Who asked, when, until when. */
  said: string;
}

/** The calls that wait, in the service's order (newest first). */
export function holdRowsOf(holds: readonly ShieldHold[]): HoldRow[] {
  return holds.map(hold => {
    const asked = momentOf(hold.createdAt ?? '');
    const until = momentOf(hold.expiresAt ?? '');
    return {
      hold,
      title: hold.title || hold.tool || hold.id,
      said: [
        hold.agentName ? `Asked by ${hold.agentName}` : 'Asked in your name',
        asked ? `on ${asked}` : '',
        until ? `waits until ${until}` : '',
        hold.reason && hold.reason !== 'step_up' ? hold.reason : '',
      ]
        .filter(Boolean)
        .join(' · '),
    };
  });
}
