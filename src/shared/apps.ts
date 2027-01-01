/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Apps, native: what the main process reads for the
 * *Apps* tab and hands the renderer — the person's agents (each an `Agent`
 * object of the Operator, in no space), one agent's spec (`agent/v1`, its
 * draft definition), the person's deployments at ai-agents — and the one
 * change the tab makes, a deployment paused or resumed for one exact
 * version (agent-runtimes' `stateChangeBody`).
 *
 * The routes are the platform's own: Runtimes'
 * `GET /api/runtimes/v1/agents` and
 * `GET /api/runtimes/v1/agents/{uid}/definition`, ai-agents'
 * `GET /api/ai-agents/v1/agents/deployments` and
 * `PATCH /api/ai-agents/v1/agents/deployments/{uid}`. What the tab does not
 * offer is opened on the web (`appsWebUrl`): the landing origin is
 * `DATALAYER_LANDING_URL` when it is a web origin, else the development
 * server in development, else `https://datalayer.ai`.
 *
 * Pure: no Electron, no React, no network. Read by the main process
 * (`main/services/apps.ts`) and the renderer (`pages/appsPage.ts`).
 *
 * @module shared/apps
 */

import { AGENT_SCHEMA } from '@datalayer/agent-runtimes/lib/agents/agents/agentspec';
import {
  type DeploymentState,
  stateChangeBody,
} from '@datalayer/agent-runtimes/lib/portable/lifecycle';

/** The landing in production; the development server otherwise. */
export const LANDING_ORIGINS = {
  production: 'https://datalayer.ai',
  development: 'http://localhost:3063',
} as const;

const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const text = (value: unknown): string =>
  typeof value === 'string' ? value : '';

const base = (url: string): string => url.replace(/\/+$/, '');

/**
 * An HTTP(S) origin, or `""` for anything else (a path, credentials, a
 * scheme that is not the web's).
 *
 * @param url - A configured URL.
 *
 * @returns Its origin.
 */
export function webOrigin(url: string | undefined): string {
  try {
    const parsed = new URL(url || '');
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      !parsed.username &&
      !parsed.password
      ? parsed.origin
      : '';
  } catch {
    return '';
  }
}

/**
 * The landing's origin, where what the tab does not offer is opened.
 *
 * @param env - The environment.
 * @param development - Whether the app runs in development.
 *
 * @returns The origin, without a trailing slash.
 */
export function landingOrigin(
  env: Record<string, string | undefined>,
  development: boolean
): string {
  return (
    webOrigin(env.DATALAYER_LANDING_URL) ||
    (development ? LANDING_ORIGINS.development : LANDING_ORIGINS.production)
  );
}

/** The web Apps' tabs an application is opened on. */
export type AppsWebTab =
  'build' | 'try' | 'validate' | 'ship' | 'activity' | 'settings';

/**
 * The web Apps' page: its Home, or an application on one of its tabs.
 *
 * @param origin - The landing's origin.
 * @param appUid - The application, or none for the Home.
 * @param tab - The tab, for an application.
 *
 * @returns The URL.
 */
export function appsWebUrl(
  origin: string,
  appUid?: string,
  tab?: AppsWebTab
): string {
  const at = base(origin);
  if (!appUid) {
    return `${at}/studio`;
  }
  const page = `${at}/studio/apps/${encodeURIComponent(appUid)}`;
  return tab ? `${page}?tab=${tab}` : page;
}

// --- the applications -------------------------------------------------------

/** One of the person's agents, as the Operator lists it. */
export interface ListedApp {
  uid: string;
  name: string;
  description: string;
  /** When it last changed phase (ISO), else when it was made; may be empty. */
  updatedAt: string;
}

/**
 * Where the Operator's agents are, through Runtimes: every agent is an
 * `Agent` object there, in no space.
 *
 * @param runtimesUrl - The Runtimes service's base URL.
 *
 * @returns The agents' route.
 */
export function agentsUrl(runtimesUrl: string): string {
  return `${base(runtimesUrl)}/api/runtimes/v1/agents`;
}

/** Where the Operator answers one agent's draft definition. */
export function agentDefinitionUrl(runtimesUrl: string, uid: string): string {
  return `${agentsUrl(runtimesUrl)}/${encodeURIComponent(uid)}/definition`;
}

/**
 * An agent as the Operator lists it (its agent view: `uid`, `name`,
 * `description`, `since` in epoch seconds, `created_at`), or `undefined`
 * for one without a uid.
 *
 * @param raw - One listed agent.
 *
 * @returns The agent.
 */
export function listedAppOf(raw: unknown): ListedApp | undefined {
  const agent = record(raw);
  const uid = text(agent.uid);
  if (!uid) {
    return undefined;
  }
  const since = Number(agent.since);
  return {
    uid,
    name: text(agent.name) || 'Untitled agent',
    description: text(agent.description),
    updatedAt:
      Number.isFinite(since) && since > 0
        ? new Date(since * 1000).toISOString()
        : text(agent.created_at),
  };
}

/**
 * The person's agents, newest first.
 *
 * @param body - The Operator's answer (`{agents}`).
 *
 * @returns The agents.
 *
 * @throws When the answer lists no agents.
 */
export function listedAppsOf(body: unknown): ListedApp[] {
  const agents = record(body).agents;
  if (!Array.isArray(agents)) {
    throw new Error('The Operator answered no list of agents.');
  }
  return agents
    .map(listedAppOf)
    .filter((app): app is ListedApp => app !== undefined)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/**
 * The person's own agents, newest first: those the Operator lists with the
 * `owner` access. It also lists the agents shared with them and the public
 * ones, the platform's always-on demos among them: none of those is theirs.
 *
 * @param body - The Operator's answer (`{agents}`).
 *
 * @returns Their agents.
 *
 * @throws When the answer lists no agents, or one without the person's access.
 */
export function ownAppsOf(body: unknown): ListedApp[] {
  const agents = record(body).agents;
  if (!Array.isArray(agents)) {
    return listedAppsOf(body);
  }
  return listedAppsOf({
    agents: agents.filter(raw => {
      const agent = record(raw);
      const access = text(agent.access);
      if (!access) {
        throw new Error(
          `The agent ${text(agent.uid)} was listed without your access to it.`
        );
      }
      return access === 'owner';
    }),
  });
}

/** One agent read: its spec, as its draft definition holds it. */
export interface AppDocument {
  uid: string;
  name: string;
  description: string;
  /** The saved revision, 0 when none is said. */
  revision: number;
  /** The spec (`agent/v1`) in its own words; null when the definition holds none. */
  spec: Record<string, unknown> | null;
  /** Why there is no spec, in a sentence; empty when there is one. */
  problem: string;
}

/** The sentence when a definition holds no spec. */
export const NO_APPSPEC = `This agent's definition holds no ${AGENT_SCHEMA} spec that can be read: open it on datalayer.ai and save it.`;

/**
 * One agent from its draft definition (`{definition: {spec, state, …}}`).
 *
 * @param body - The Operator's answer.
 * @param uid - The agent asked for.
 *
 * @returns The agent, its spec or why there is none.
 */
export function appDocumentOf(body: unknown, uid: string): AppDocument {
  const definition = record(record(body).definition);
  const spec = record(definition.spec);
  const readable = spec.schema === AGENT_SCHEMA;
  const revision = Number(record(definition.state).revision);
  return {
    uid,
    name: (readable ? text(spec.name) : '') || 'Untitled agent',
    description: readable ? text(spec.description) : '',
    revision: Number.isFinite(revision) ? Math.trunc(revision) : 0,
    spec: readable ? spec : null,
    problem: readable ? '' : NO_APPSPEC,
  };
}

// --- the deployments ------------------------------------------------------

/** A deployment as the tab lists it. */
export interface AppDeployment {
  uid: string;
  /** The agent it deploys (`agent_uid`). */
  agentspecUid: string;
  /** Its spec's name (`agentspec_name`). */
  agentspecName: string;
  version: number;
  /** `hosted`, `embedded` or `preview`. */
  target: string;
  state: DeploymentState;
  slug: string;
  alwaysOn: boolean;
  /** Its always-on runtime's state (`running`, …), from `always_on_record`; empty when none. */
  alwaysOnState: string;
  /** Why its always-on runtime is not running, as ai-agents says it. */
  alwaysOnWhy: string;
  updatedAt: string;
}

/**
 * A deployment as ai-agents answers it, or `undefined` without a uid.
 *
 * @param raw - One listed deployment.
 *
 * @returns The deployment.
 */
export function appDeploymentOf(raw: unknown): AppDeployment | undefined {
  const deployment = record(raw);
  const uid = text(deployment.uid);
  if (!uid) {
    return undefined;
  }
  const version = Number(deployment.version);
  const alwaysOnRecord = record(deployment.always_on_record);
  return {
    uid,
    agentspecUid: text(deployment.agent_uid),
    agentspecName: text(deployment.agentspec_name) || 'This agent',
    version: Number.isInteger(version) && version > 0 ? version : 0,
    target: text(deployment.target) || 'hosted',
    state: deployment.state === 'paused' ? 'paused' : 'live',
    slug: text(deployment.slug),
    alwaysOn: deployment.always_on === true,
    alwaysOnState: text(alwaysOnRecord.state),
    alwaysOnWhy: text(alwaysOnRecord.why),
    updatedAt: text(deployment.updated_at),
  };
}

/**
 * The person's deployments (`{deployments}`).
 *
 * @param body - ai-agents' answer.
 *
 * @returns The deployments, in ai-agents' order.
 *
 * @throws When the answer lists no deployments.
 */
export function appDeploymentsOf(body: unknown): AppDeployment[] {
  const listed = record(body).deployments;
  if (!Array.isArray(listed)) {
    throw new Error('ai-agents answered no list of deployments.');
  }
  return listed
    .map(appDeploymentOf)
    .filter((one): one is AppDeployment => one !== undefined);
}

/** A deployment paused or resumed, for one exact version. */
export interface DeploymentStateChange {
  uid: string;
  version: number;
  state: DeploymentState;
}

/**
 * The change the deployment's button makes: a live one paused, a paused one
 * resumed, for the version it runs.
 *
 * @param deployment - The deployment.
 *
 * @returns The change.
 *
 * @throws When the deployment does not say its version.
 */
export function toggledStateOf(
  deployment: Pick<AppDeployment, 'uid' | 'version' | 'state'>
): DeploymentStateChange {
  const state: DeploymentState =
    deployment.state === 'live' ? 'paused' : 'live';
  return {
    uid: deployment.uid,
    ...stateChangeBody(deployment.version, state),
  };
}

/** Where a deployment's state is changed. */
export function deploymentUrl(aiAgentsUrl: string, uid: string): string {
  return `${base(aiAgentsUrl)}/api/ai-agents/v1/agents/deployments/${encodeURIComponent(uid)}`;
}

/** What the main process answers for the applications: them, and where Apps on the web is. */
export interface AppsListed {
  apps: ListedApp[];
  /** The landing's origin, for what the tab opens on the web. */
  landing: string;
}
