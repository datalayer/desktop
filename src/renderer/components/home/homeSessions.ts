/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Home's sessions as the web's signed-in Home draws them (the landing's
 * `views/products/HomeNow`, `homeSessionsView` and `views/sessions/
 * SessionsByAgent`): a *Sessions* heading with what is on (*2 agents on ·
 * 6 sessions open*), a switch between **By agent** — one table, each agent a
 * header row (its name, *Agent*, how many, where it stands) with its open and
 * paused sessions under it, each with its state, its details (*bills-reviewer
 * · 1 turn · On Datalayer runtime 01…*), when it started and its ways on —
 * and **Separate**, the sessions and the agents in two lists; *See all
 * sessions* beside it.
 *
 * An agent is named as the web names it: a session's by the application
 * its record names — one of the person's agents by its name in Agent
 * Studio, one that is not theirs *An agent shared with you*, a catalogue
 * agent (`agent:<spec>`) by its agentspec, a team run (`team:<team>`) by
 * its team — and a runtime by the agent it runs, when it names one. A
 * session whose record names its application in none of these forms is
 * said, not listed, as on the web.
 *
 * Pure: the page (`AgentsAndSessions`) reads, this decides.
 *
 * @module renderer/components/home/homeSessions
 */

import type { HomeAgent } from '@datalayer/agent-runtimes/lib/portable/agentsHome';
import { placeKey } from '@datalayer/agent-runtimes/lib/portable/sessionList';
import type {
  AgentsHomeRead,
  HomeApp,
  HomeSessionListed,
} from '../../../shared/types/ipc.types';

// ─── The view ────────────────────────────────────────────────────────────

/** The two views, in the order the switch offers them. */
export const HOME_SESSIONS_VIEWS = ['grouped', 'separate'] as const;
export type HomeSessionsView = (typeof HOME_SESSIONS_VIEWS)[number];

/** The view Home opens on until the person chooses. */
export const DEFAULT_HOME_SESSIONS_VIEW: HomeSessionsView = 'grouped';

/** Where the person's choice is kept in this app. */
export const HOME_SESSIONS_VIEW_KEY = 'datalayer.home.sessionsView';

/** The view kept, the default until the person chooses. */
export function keptHomeSessionsView(kept: string | null): HomeSessionsView {
  return (HOME_SESSIONS_VIEWS as readonly string[]).includes(kept ?? '')
    ? (kept as HomeSessionsView)
    : DEFAULT_HOME_SESSIONS_VIEW;
}

/** The view at a place of the switch. A place it does not have is refused. */
export function homeSessionsViewAt(index: number): HomeSessionsView {
  const view = HOME_SESSIONS_VIEWS[index];
  if (!view) {
    throw new Error(`The sessions view switch has no place ${index}.`);
  }
  return view;
}

// ─── The words ───────────────────────────────────────────────────────────

/** What an agent's header row says of where it stands. */
export type HomeGroupState = 'running' | 'paused' | 'stopped' | 'team';

/** What a session is of: an agent, or an agent team's run. */
export type HomeSessionKind = 'agent' | 'team';

/** The web's words, in one place. */
export const HOME_SESSIONS_WORDS = {
  title: 'Sessions',
  allSessions: 'See all sessions',
  allSessionsHint:
    'Every session, open, paused and ended, on the Sessions page',
  view: {
    label: 'Sessions view',
    views: {
      grouped: {
        label: 'By agent',
        hint: 'Your sessions grouped under their agent',
      },
      separate: {
        label: 'Separate',
        hint: 'Sessions and agents in two lists',
      },
    } as Record<HomeSessionsView, { label: string; hint: string }>,
    table: 'Open and paused sessions, by agent',
  },
  columns: {
    session: 'Session',
    state: 'State',
    details: 'Details',
    started: 'Started',
    actions: 'Actions',
  },
  groupKind: { agent: 'Agent', team: 'Agent team' } as Record<
    HomeSessionKind,
    string
  >,
  groupCount: (count: number): string =>
    `${count} session${count === 1 ? '' : 's'}`,
  states: { open: 'Open session', paused: 'Paused session' } as Record<
    'open' | 'paused',
    string
  >,
  groupState: {
    running: 'Running',
    paused: 'Paused',
    stopped: 'On no runtime',
    team: 'Agent team',
  } as Record<HomeGroupState, string>,
  groupStateHint: {
    running: 'Its runtime runs: its sessions are open on it',
    paused: 'Its runtime is in its pause: Resume resumes it, with its sessions',
    stopped:
      'No runtime runs it now: its sessions are kept here; launch it again to talk to it',
    team: 'The runs of an agent team',
  } as Record<HomeGroupState, string>,
  chat: 'Chat',
  chatHint: 'Go on with this conversation, in the Sessions page’s chat',
  plays: 'Plays',
  playsHint: 'This agent’s plays, in Agent Studio',
  edit: (name: string): string => `Edit ${name}`,
  editHint: 'Its own page in Agent Studio, where it is built',
  sharedApp: 'An agent shared with you',
  runtime: (uid: string): string => `On Datalayer runtime ${uid}`,
  turns: (count: number): string => `${count} turn${count === 1 ? '' : 's'}`,
  notListed: (count: number, forms: readonly string[]): string =>
    `${count === 1 ? 'A session names its application' : `${count} sessions name their application`} ${forms
      .map(form => `“${form}”`)
      .join(
        ', '
      )}: neither an agent’s uid, nor agent:<agent>, nor team:<team>. ${count === 1 ? 'It is' : 'They are'} not listed.`,
} as const;

// ─── The sessions, named and grouped ─────────────────────────────────────

/** What the record names a catalogue agent's session with, before its agentspec's id. */
export const AGENT_APP_PREFIX = 'agent:';

/** What the record names a team run's application with, before its team's id. */
export const TEAM_APP_PREFIX = 'team:';

/** An agent's uid: a ULID, 26 characters of Crockford's base32. */
const AGENT_UID = /^[0-9A-HJKMNP-TV-Z]{26}$/i;

/**
 * What a session is of, from the application its record names; `null` for
 * a Datalayer record in none of the three forms. A session of a runtime on
 * this machine is its agentspec's.
 */
export function sessionKindOf(
  session: Pick<HomeSessionListed, 'application' | 'place'>
): HomeSessionKind | null {
  if (session.place.kind === 'local') {
    return 'agent';
  }
  if (session.application.startsWith(AGENT_APP_PREFIX)) return 'agent';
  if (session.application.startsWith(TEAM_APP_PREFIX)) return 'team';
  return AGENT_UID.test(session.application) ? 'agent' : null;
}

/** One session as Home lists it: the row, the agent it is listed under, its details. */
export interface HomeSessionLine {
  session: HomeSessionListed;
  kind: HomeSessionKind;
  /** The agent it is listed under: its application, in its place. */
  groupKey: string;
  /** The agent's name, as the web names it. */
  appName: string;
  /** One of the person's own agents: its uid, for its plays and its page; `''` otherwise. */
  ownApp: string;
  /** *bills-reviewer · 1 turn · On Datalayer runtime 01…*. */
  details: string;
}

/**
 * Where an open session runs, in words: a Datalayer runtime by its uid, a
 * runtime of this machine by its folder; `''` for a paused one.
 */
export function runsOnSaid(session: HomeSessionListed): string {
  if (session.state !== 'open') {
    return '';
  }
  if (session.place.kind === 'local') {
    return session.where;
  }
  return session.runtimeUid
    ? HOME_SESSIONS_WORDS.runtime(session.runtimeUid)
    : '';
}

/**
 * The name of the agent a session is listed under, as the web's Sessions
 * table names it (`sessionEntryOf`): one of the person's agents by its
 * name; another agent's *An agent shared with you*; a catalogue agent by
 * its agentspec; a team run by its team. A local runtime's session by the
 * agentspec its runtime names.
 */
export function appNameOf(
  session: HomeSessionListed,
  kind: HomeSessionKind,
  names: ReadonlyMap<string, string>
): string {
  if (session.place.kind === 'local') {
    return session.agent;
  }
  if (kind === 'team') {
    return session.application.slice(TEAM_APP_PREFIX.length);
  }
  if (session.application.startsWith(AGENT_APP_PREFIX)) {
    return session.application.slice(AGENT_APP_PREFIX.length);
  }
  return names.get(session.application) ?? HOME_SESSIONS_WORDS.sharedApp;
}

/**
 * The sessions Home lists, each with its agent's name and its details, and
 * the sentence for those it cannot list.
 */
export function homeSessionLinesOf(
  sessions: readonly HomeSessionListed[],
  apps: readonly HomeApp[]
): { lines: HomeSessionLine[]; notListed: string } {
  const names = new Map(apps.map(app => [app.uid, app.name]));
  const lines: HomeSessionLine[] = [];
  const unknown: string[] = [];
  for (const session of sessions) {
    const kind = sessionKindOf(session);
    if (!kind) {
      unknown.push(session.application);
      continue;
    }
    const own =
      session.place.kind === 'datalayer' && names.has(session.application)
        ? session.application
        : '';
    lines.push({
      session,
      kind,
      groupKey:
        session.place.kind === 'local'
          ? `${placeKey(session.place)}|${session.application}`
          : session.application,
      appName: appNameOf(session, kind, names),
      ownApp: own,
      details: [
        session.agentSaid,
        HOME_SESSIONS_WORDS.turns(session.turns),
        session.lineageSaid,
        runsOnSaid(session),
      ]
        .filter(Boolean)
        .join(' · '),
    });
  }
  const forms = [...new Set(unknown)];
  return {
    lines,
    notListed: unknown.length
      ? HOME_SESSIONS_WORDS.notListed(unknown.length, forms)
      : '',
  };
}

/** An agent's group: its header row and its sessions under it. */
export interface HomeSessionGroup {
  key: string;
  name: string;
  kind: HomeSessionKind;
  /** One of the person's own agents: its uid; `''` otherwise. */
  ownApp: string;
  state: HomeGroupState;
  /** The runtime that runs it, when one of the person's is listed: its actions are the header's. */
  runtime?: HomeAgent;
  lines: HomeSessionLine[];
}

const lower = (uid: string): string => uid.toLowerCase();

/**
 * The runtime of the person's that runs an agent: a saved agent's by the
 * Agent its record names (`agent_uid`), a catalogue agent's by the runtime
 * its sessions run on; a running one before another.
 */
function runtimeOfGroup(
  key: string,
  lines: readonly HomeSessionLine[],
  agents: readonly HomeAgent[],
  runtimeApps: Readonly<Record<string, string>>
): HomeAgent | undefined {
  const held = new Set(
    lines.map(line => lower(line.session.runtimeUid)).filter(Boolean)
  );
  const candidates = agents.filter(agent =>
    AGENT_UID.test(key)
      ? runtimeApps[agent.uid] === key
      : held.has(lower(agent.uid))
  );
  return candidates.find(agent => agent.state === 'running') ?? candidates[0];
}

/**
 * The sessions grouped by the agent they are listed under, as the web's
 * `sessionsByAgentOf` groups them: each group in the order its first
 * session comes (most recently active first), its sessions in their order,
 * each group saying where its agent stands — running or paused on a runtime
 * of the person's, on no runtime, a team's runs. A local runtime's agent
 * runs: its runtime answered for its sessions.
 */
export function homeSessionGroupsOf(
  lines: readonly HomeSessionLine[],
  agents: readonly HomeAgent[],
  runtimeApps: Readonly<Record<string, string>>
): HomeSessionGroup[] {
  const groups = new Map<string, HomeSessionGroup>();
  for (const line of lines) {
    const group = groups.get(line.groupKey);
    if (group) {
      group.lines.push(line);
    } else {
      groups.set(line.groupKey, {
        key: line.groupKey,
        name: line.appName,
        kind: line.kind,
        ownApp: line.ownApp,
        state: 'stopped',
        lines: [line],
      });
    }
  }
  return [...groups.values()].map((group): HomeSessionGroup => {
    if (group.kind === 'team') {
      return { ...group, state: 'team' };
    }
    if (group.lines[0].session.place.kind === 'local') {
      return { ...group, state: 'running' };
    }
    const runtime = runtimeOfGroup(group.key, group.lines, agents, runtimeApps);
    if (!runtime) {
      return group;
    }
    return {
      ...group,
      runtime,
      state: runtime.state === 'paused' ? 'paused' : 'running',
    };
  });
}

/**
 * A runtime's name as Home shows it: the agent it runs, by its name in
 * Agent Studio, when its record names one the person has; else
 * agent-runtimes' (`homeAgentOf`: given name, agentspec, uid).
 */
export function agentNameOf(
  agent: HomeAgent,
  runtimeApps: Readonly<Record<string, string>>,
  apps: readonly HomeApp[]
): string {
  const app = runtimeApps[agent.uid];
  return (app && apps.find(each => each.uid === app)?.name) || agent.name;
}

/**
 * The line beside the heading: the agents on — a runtime running or
 * changing, or an agent holding an open session, each agent once — and the
 * sessions open and paused.
 */
export function nowSaid(
  read: Pick<AgentsHomeRead, 'agents' | 'runtimeApps'>,
  groups: readonly HomeSessionGroup[]
): string {
  const on = new Set<string>();
  for (const agent of read.agents) {
    if (agent.state === 'running' || agent.state === 'changing') {
      on.add(read.runtimeApps[agent.uid] || agent.uid);
    }
  }
  for (const group of groups) {
    if (group.lines.some(line => line.session.state === 'open')) {
      on.add(
        group.runtime
          ? read.runtimeApps[group.runtime.uid] || group.runtime.uid
          : group.key
      );
    }
  }
  const lines = groups.flatMap(group => group.lines);
  const open = lines.filter(line => line.session.state === 'open').length;
  const paused = lines.filter(line => line.session.state === 'paused').length;
  return [
    `${on.size} ${on.size === 1 ? 'agent' : 'agents'} on`,
    `${open} ${open === 1 ? 'session' : 'sessions'} open`,
    ...(paused ? [`${paused} paused`] : []),
  ].join(' · ');
}
