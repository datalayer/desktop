/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Home's agents and sessions, read and acted on by the main process (the
 * token stays here): the agents from the runtimes service through the SDK
 * the app holds (`listRuntimes()`, each runtime's raw record), the sessions
 * from the Sessions page's own two sources (`sessions-sources.ts`), each
 * listed by agent-runtimes' `portable/agentsHome`, and the person's agents
 * (`GET /api/runtimes/v1/agents`), whose names Home shows as the web's
 * Sessions table does — the three read at once, each one request. An agent's pause, resume
 * and removal go to the runtimes service (`agentsLifecycleClient`: `POST
 * /api/runtimes/v1/runtimes/{uid}/pause|resume`, `DELETE …/{uid}`); a
 * session's to its agent's session API on the runtime that holds it
 * (`agentSessionsClient`: `resume`, `remove`, and `pauseSession`, which
 * pauses as `agent sessions pause` does), a session paused with its agent
 * resumed by resuming its agent — one paused on its own before stays paused
 * then, and is resumed itself once its agent runs. Opening a session and a new
 * session are the renderer's (the Sessions page's chat); a removal is
 * confirmed by the renderer before it is asked.
 *
 * @module main/services/home-agents
 */

import { UNNAMED_SESSION } from '@datalayer/agent-runtimes/lib/portable/sessionInfo';
import {
  agentsLifecycleClient,
  HOME_WORDS,
  type HomeAgent,
  homeAgentsOf,
  type HomeSession,
  homeSessionsOf,
  pauseSession,
  sessionBaseOf,
} from '@datalayer/agent-runtimes/lib/portable/agentsHome';
import {
  sessionAgentSaid,
  sessionLineageSaid,
} from '@datalayer/agent-runtimes/lib/portable/activity';
import { agentSessionsClient } from '@datalayer/agent-runtimes/lib/portable/sessions';
import {
  NO_LOCAL_SESSION_YET,
  NOTHING_LISTED,
  placeKey,
  SIGNED_OUT_SENTENCE,
  type PlaceGroup,
  type SessionEntry,
} from '@datalayer/agent-runtimes/lib/portable/sessionList';
import { agentsUrl, listedAppsOf } from '../../shared/apps';
import type {
  AgentsHomeAct,
  AgentsHomeRead,
  HomeApp,
  HomeSessionListed,
  SessionsListed,
} from '../../shared/types/ipc.types';
import { sdkBridge } from './datalayer-sdk-bridge';
import { sessionsSources } from './sessions-sources';
import { refusal } from './signed-fetch';

/** What Home's lists are read from and acted with, so the tests give their own. */
export interface HomeAgentsDeps {
  /** The person's token when signed in; `null` otherwise. */
  token: () => string | null;
  /** The runtimes' raw records, as the runtimes service lists them. */
  runtimeRecords: () => Promise<Record<string, unknown>[]>;
  /** The runtimes service's base URL. */
  runtimesUrl: () => string;
  /** The Sessions page's two places merged. */
  sessions: () => Promise<SessionsListed>;
  /** The person's agents as Agent Studio lists them: what Home names sessions and runtimes by. */
  apps: () => Promise<HomeApp[]>;
  fetch: typeof fetch;
}

/** Home's agents and sessions: read, and acted on. */
export interface HomeAgents {
  read(said?: string): Promise<AgentsHomeRead>;
  /** What was done, or why not, in a sentence. */
  act(act: AgentsHomeAct): Promise<string>;
}

/** The sentence of a failure, the error's own words. */
function shown(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * A place's note when it is a problem: not the notes of a place with nothing
 * in it, signed out, or with no runtime started.
 */
function problemOf(group: PlaceGroup): string {
  if (!group.note || group.groups.length > 0) {
    return '';
  }
  if (
    group.note === NOTHING_LISTED ||
    group.note === SIGNED_OUT_SENTENCE ||
    group.note === NO_LOCAL_SESSION_YET ||
    (group.place.kind === 'local' && group.place.url === '')
  ) {
    return '';
  }
  return group.note;
}

/**
 * The agent each runtime runs, by the runtime's uid: the Operator's Agent
 * uid its record names (`agent_uid`), as the web's Sessions table finds an
 * agent's runtime. A runtime that names none is left out.
 *
 * @param records - The runtimes' raw records.
 *
 * @returns Runtime uid → Agent uid.
 */
export function runtimeAppsOf(
  records: readonly Record<string, unknown>[]
): Record<string, string> {
  const apps: Record<string, string> = {};
  for (const record of records) {
    const uid = typeof record.uid === 'string' ? record.uid : '';
    const app = typeof record.agent_uid === 'string' ? record.agent_uid : '';
    if (uid && app) {
      apps[uid] = app;
    }
  }
  return apps;
}

/**
 * Home's sessions with what the web's Sessions table says of each: the
 * entry each was listed from is found by the same key `homeSessionsOf` gives.
 *
 * @param sessions - `homeSessionsOf`'s rows.
 * @param entries - The entries they were listed from.
 *
 * @returns The rows, each with its application, agent, mode, turns, lineage and
 * start, and on this machine the folder of the runtime that holds it.
 */
export function listedHomeSessionsOf(
  sessions: ReturnType<typeof homeSessionsOf>,
  entries: readonly SessionEntry[]
): HomeSessionListed[] {
  const byKey = new Map(
    entries.map(entry => [
      `${placeKey(entry.place)}:${entry.row.uid.toUpperCase()}`,
      entry,
    ])
  );
  return sessions.map(session => {
    const entry = byKey.get(session.key);
    if (!entry) {
      throw new Error(`Home listed session ${session.key} from no entry.`);
    }
    return {
      ...session,
      application: entry.application.key,
      agentSaid: sessionAgentSaid(entry.row),
      mode: entry.row.mode,
      turns: entry.row.turns,
      lineageSaid: sessionLineageSaid(entry.row),
      startedAt: entry.row.startedAt,
      heldIn:
        entry.place.kind === 'local' && entry.row.held === true
          ? entry.place.folder
          : '',
    };
  });
}

/**
 * Home's agents and sessions over the deps given.
 *
 * @param deps - The token, the SDK's runtimes, the sessions' sources, `fetch`.
 *
 * @returns `read` and `act`.
 */
export function createHomeAgents(deps: HomeAgentsDeps): HomeAgents {
  let agents: HomeAgent[] = [];
  let sessions: HomeSession[] = [];

  const lifecycle = () =>
    agentsLifecycleClient({
      runtimesUrl: deps.runtimesUrl(),
      getAccessToken: () => deps.token() ?? undefined,
      fetch: deps.fetch,
    });

  const actOnAgent = async (
    uid: string,
    action: AgentsHomeAct['action']
  ): Promise<string> => {
    const agent = agents.find(candidate => candidate.uid === uid);
    if (!agent || !agent.actions.includes(action)) {
      return `${agent?.name ?? uid} does not offer ${action} now: refresh, then try again.`;
    }
    switch (action) {
      case 'pause':
        await lifecycle().pause(uid);
        return HOME_WORDS.paused(agent.name);
      case 'resume':
        await lifecycle().resume(uid);
        return HOME_WORDS.resumed(agent.name);
      case 'remove':
        await lifecycle().remove(uid);
        return HOME_WORDS.removed(agent.name);
    }
  };

  const actOnSession = async (
    key: string,
    action: AgentsHomeAct['action']
  ): Promise<string> => {
    const session = sessions.find(candidate => candidate.key === key);
    if (!session || !session.actions.includes(action)) {
      return `${session?.name || key} does not offer ${action} now: refresh, then try again.`;
    }
    const name = session.name || UNNAMED_SESSION;
    if (action === 'resume' && session.resumeAgent) {
      // Paused with its agent: it comes back with its agent.
      const agent = agents.find(one => one.uid === session.resumeAgent);
      await lifecycle().resume(session.resumeAgent);
      return HOME_WORDS.sessionResumedWithAgent(
        name,
        agent?.name ?? session.resumeAgent
      );
    }
    const base = sessionBaseOf(session, agents);
    if (typeof base === 'string') {
      return base;
    }
    const client = agentSessionsClient({
      baseUrl: base.baseUrl,
      agentUid: session.agentUid,
      getAccessToken: () =>
        base.signed ? (deps.token() ?? undefined) : undefined,
      fetch: deps.fetch,
    });
    switch (action) {
      case 'pause':
        await pauseSession(client, session.uid);
        return HOME_WORDS.sessionPaused(name);
      case 'resume':
        await client.resume(session.uid, { onEvent: () => undefined });
        return HOME_WORDS.sessionResumed(name);
      case 'remove':
        await client.remove(session.uid);
        return HOME_WORDS.sessionRemoved(name);
    }
  };

  return {
    async read(said = '') {
      const signedIn = deps.token() !== null;
      const problems: string[] = [];
      // The three lists at once, each one request: the runtimes, the sessions, the agents' names.
      const [recordsRead, sessionsRead, appsRead] = await Promise.allSettled([
        signedIn ? deps.runtimeRecords() : Promise.resolve([]),
        deps.sessions(),
        signedIn ? deps.apps() : Promise.resolve([]),
      ]);
      let records: Record<string, unknown>[] = [];
      if (recordsRead.status === 'fulfilled') {
        records = recordsRead.value;
      } else {
        problems.push(
          `Your agents could not be read: ${shown(recordsRead.reason)}`
        );
      }
      const listedAgents = homeAgentsOf(records);
      const entries: SessionEntry[] = [];
      if (sessionsRead.status === 'fulfilled') {
        for (const group of sessionsRead.value.places) {
          const problem = problemOf(group);
          if (problem) {
            problems.push(problem);
          }
          for (const byApplication of group.groups) {
            entries.push(...byApplication.sessions);
          }
        }
      } else {
        problems.push(
          `Your sessions could not be read: ${shown(sessionsRead.reason)}`
        );
      }
      let apps: HomeApp[] = [];
      if (appsRead.status === 'fulfilled') {
        apps = appsRead.value;
      } else {
        problems.push(
          `Your agents' names could not be read: ${shown(appsRead.reason)}`
        );
      }
      agents = listedAgents;
      sessions = homeSessionsOf(entries, listedAgents);
      return {
        signedIn,
        agents,
        sessions: listedHomeSessionsOf(sessions, entries),
        apps,
        appsRead: appsRead.status === 'fulfilled',
        runtimeApps: runtimeAppsOf(records),
        problems,
        said,
      };
    },
    async act(act) {
      try {
        return act.target === 'agent'
          ? await actOnAgent(act.uid, act.action)
          : await actOnSession(act.key, act.action);
      } catch (error) {
        return shown(error);
      }
    },
  };
}

/** The app's: the SDK bridge's sign-in and runtimes, the Sessions page's sources. */
export const homeAgents: HomeAgents = createHomeAgents({
  token: () => {
    if (!sdkBridge.isAuthenticated()) {
      return null;
    }
    return sdkBridge.getAuthState().token || null;
  },
  runtimeRecords: async () =>
    (await sdkBridge.getSDK().listRuntimes()).map(
      runtime => runtime.rawData() as unknown as Record<string, unknown>
    ),
  runtimesUrl: () => sdkBridge.getSDK().getRuntimesUrl(),
  sessions: () => sessionsSources.list(),
  apps: async () => {
    const token = sdkBridge.getAuthState().token;
    const response = await fetch(
      agentsUrl(sdkBridge.getSDK().getRuntimesUrl()),
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!response.ok) {
      throw new Error(
        await refusal(response, 'Your agents could not be listed')
      );
    }
    return listedAppsOf(await response.json()).map(({ uid, name }) => ({
      uid,
      name,
    }));
  },
  fetch: (input, init) => fetch(input, init),
});
