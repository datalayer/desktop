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
 * Studio, one that is not theirs *An agent shared with you* — or, when
 * their agents could not be read, *Agent name unavailable*, never said
 * shared nor theirs — a catalogue
 * agent (`agent:<spec>`) by its agentspec, a team run (`team:<team>`) by
 * its team — and a runtime by the agent it runs, when it names one. A
 * session whose record names its application in none of these forms is
 * said, not listed, as on the web.
 *
 * Every runtime of the person's is listed By agent: one that runs no
 * listed session has its own header row, with its actions and no session
 * under it. A session on Datalayer is listed under the runtime its record
 * names: two runtimes of one agent are two rows, each with its own sessions
 * and its own actions — never one runtime's actions over another's sessions. Where an agent stands is its runtime's: a phase under way
 * (*Starting*, *Pausing*, *Resuming*) is said as such, never *Running*; a
 * session of this machine runs only where a runtime of this app holds it.
 *
 * Pure: the page (`AgentsAndSessions`) reads, this decides.
 *
 * @module renderer/components/home/homeSessions
 */

import type {
  HomeAgent,
  HomeAgentState,
} from '@datalayer/agent-runtimes/lib/portable/agentsHome';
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
export type HomeGroupState =
  'running' | 'changing' | 'paused' | 'stopped' | 'team';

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
    changing: 'Changing',
    paused: 'Paused',
    stopped: 'On no runtime',
    team: 'Agent team',
  } as Record<HomeGroupState, string>,
  groupStateHint: {
    running: 'Its runtime runs: its sessions are open on it',
    changing:
      'Its runtime is starting, pausing or resuming: Home reads it again until it settles',
    paused: 'Its runtime is in its pause: Resume resumes it, with its sessions',
    stopped:
      'No runtime runs it now: its sessions are kept here; launch it again to talk to it',
    team: 'The runs of an agent team',
  } as Record<HomeGroupState, string>,
  chat: 'Chat',
  chatHint: 'Go on with this conversation, in the Sessions page’s chat',
  audits: 'Audits',
  auditsHint: 'This agent’s audits, in Agent Studio',
  edit: (name: string): string => `Edit ${name}`,
  editHint: 'Its own page in Agent Studio, where it is built',
  sharedApp: 'An agent shared with you',
  unreadApp: 'Agent name unavailable',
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

/** A uid as Home compares it: the runtimes service and the records differ in case. */
const lower = (uid: string): string => uid.toLowerCase();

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
  /** One of the person's own agents: its uid, for its audits and its page; `''` otherwise. */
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
    return session.heldIn ? session.where : '';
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
 *
 * @param names - The person's agents' names by uid; `null` when they could
 * not be read.
 */
export function appNameOf(
  session: HomeSessionListed,
  kind: HomeSessionKind,
  names: ReadonlyMap<string, string> | null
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
  if (!names) {
    // The person's agents were not read: whose it is is not known.
    return HOME_SESSIONS_WORDS.unreadApp;
  }
  return names.get(session.application) ?? HOME_SESSIONS_WORDS.sharedApp;
}

/** What a local session's group key starts with when no runtime of this app holds it. */
const UNHELD_LOCAL = 'local';

/** What a runtime's own group key starts with, when it runs no listed session. */
const RUNTIME_GROUP = 'runtime:';

/**
 * The agent a session is listed under: on Datalayer, its application on the
 * runtime its record names (open or paused), its application alone when it
 * names none or it is a team's run; on this machine, its application in the
 * runtime that holds it — or, held by none (paused, or open in VS Code or a
 * terminal), apart from every runtime's, whichever runtime happened to list
 * it.
 */
export function groupKeyOf(
  session: HomeSessionListed,
  kind: HomeSessionKind
): string {
  if (session.place.kind !== 'local') {
    return kind === 'agent' && session.runtimeUid
      ? `${session.application}|${lower(session.runtimeUid)}`
      : session.application;
  }
  return session.heldIn
    ? `${placeKey({ ...session.place, folder: session.heldIn })}|${session.application}`
    : `${UNHELD_LOCAL}|${session.application}`;
}

/**
 * The sessions Home lists, each with its agent's name and its details, and
 * the sentence for those it cannot list. A session of this machine no
 * runtime holds is listed once, whichever runtimes listed it: both views
 * and the line beside the heading count the same rows.
 *
 * @param named - The person's agents, and whether they could be read: an
 * unread list names no agent theirs nor shared.
 */
export function homeSessionLinesOf(
  sessions: readonly HomeSessionListed[],
  named: Pick<AgentsHomeRead, 'apps' | 'appsRead'>
): { lines: HomeSessionLine[]; notListed: string } {
  const names = named.appsRead
    ? new Map(named.apps.map(app => [app.uid, app.name]))
    : null;
  const lines: HomeSessionLine[] = [];
  const unknown: string[] = [];
  const unheld = new Set<string>();
  for (const session of sessions) {
    const kind = sessionKindOf(session);
    if (!kind) {
      unknown.push(session.application);
      continue;
    }
    const groupKey = groupKeyOf(session, kind);
    if (session.place.kind === 'local' && !session.heldIn) {
      const once = `${groupKey}|${session.uid.toUpperCase()}`;
      if (unheld.has(once)) {
        continue;
      }
      unheld.add(once);
    }
    const own =
      session.place.kind === 'datalayer' && names?.has(session.application)
        ? session.application
        : '';
    lines.push({
      session,
      kind,
      groupKey,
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
  /** Its sessions; none for a runtime that runs no listed session. */
  lines: HomeSessionLine[];
}

/** Where an agent stands, from its runtime's state: a phase under way is `changing`. */
const GROUP_STATE_OF_RUNTIME: Readonly<Record<HomeAgentState, HomeGroupState>> =
  {
    running: 'running',
    changing: 'changing',
    paused: 'paused',
    other: 'stopped',
  };

/**
 * The sessions grouped by the agent they are listed under, as the web's
 * `sessionsByAgentOf` groups them, each group in the order its first
 * session comes (most recently active first), its sessions in their order;
 * then each runtime of the person's that runs none of them, in the order
 * the runtimes are listed (running, changing, paused), its header row alone.
 *
 * Each group says where its agent stands. A group on Datalayer is the
 * sessions of one agent on the one runtime their records name: it stands as
 * that runtime does — running, changing (its phase said), paused — and on
 * no runtime when that runtime is not one of the person's listed, or the
 * records name none; another runtime of the same agent is never taken in
 * its place. On this machine, an agent runs
 * where a runtime of this app holds its sessions, and stands on no runtime
 * when none holds them. A team's runs are a team's.
 *
 * One pass over the sessions and one over the runtimes: the runtimes are
 * looked up by their uid.
 */
export function homeSessionGroupsOf(
  lines: readonly HomeSessionLine[],
  read: Pick<AgentsHomeRead, 'agents' | 'runtimeApps' | 'apps'>
): HomeSessionGroup[] {
  const { agents, runtimeApps, apps } = read;
  const byUid = new Map(agents.map(agent => [lower(agent.uid), agent]));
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
  const claimed = new Set<string>();
  const sessionGroups = [...groups.values()].map((group): HomeSessionGroup => {
    if (group.kind === 'team') {
      return { ...group, state: 'team' };
    }
    const first = group.lines[0].session;
    if (first.place.kind === 'local') {
      // Its key holds the runtime that holds its sessions, when one does.
      return { ...group, state: first.heldIn ? 'running' : 'stopped' };
    }
    // Its key holds the runtime its sessions' records name, when they name one.
    const runtime = first.runtimeUid
      ? byUid.get(lower(first.runtimeUid))
      : undefined;
    if (!runtime) {
      return group;
    }
    claimed.add(runtime.uid);
    return {
      ...group,
      runtime,
      state: GROUP_STATE_OF_RUNTIME[runtime.state],
    };
  });
  const owned = new Set(apps.map(app => app.uid));
  const runtimeGroups = agents
    .filter(agent => !claimed.has(agent.uid))
    .map((agent): HomeSessionGroup => {
      const app = runtimeApps[agent.uid] ?? '';
      return {
        key: `${RUNTIME_GROUP}${agent.uid}`,
        name: agentNameOf(agent, runtimeApps, apps),
        kind: 'agent',
        ownApp: owned.has(app) ? app : '',
        state: GROUP_STATE_OF_RUNTIME[agent.state],
        runtime: agent,
        lines: [],
      };
    });
  return [...sessionGroups, ...runtimeGroups];
}

/**
 * Where an agent stands, in words: a runtime changing by its phase
 * (*Starting*, *Pausing*, *Resuming*), never *Running*.
 *
 * @throws Error when a changing group has no runtime to say the phase of.
 */
export function groupStateSaid(
  group: Pick<HomeSessionGroup, 'key' | 'state' | 'runtime'>
): string {
  if (group.state !== 'changing') {
    return HOME_SESSIONS_WORDS.groupState[group.state];
  }
  if (!group.runtime) {
    throw new Error(`The agent of group ${group.key} changes on no runtime.`);
  }
  const { phase } = group.runtime;
  return phase.charAt(0).toUpperCase() + phase.slice(1);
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
 * changing, or an agent with an open session where it runs, each agent
 * once — and the sessions open and paused. On this machine an agent is on
 * only where a runtime of this app holds an open session of it: a session
 * open in VS Code or a terminal counts as open, its agent not as on.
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
    if (!group.lines.some(line => line.session.state === 'open')) {
      continue;
    }
    const first = group.lines[0].session;
    if (group.runtime) {
      on.add(read.runtimeApps[group.runtime.uid] || group.runtime.uid);
    } else if (first.place.kind === 'local') {
      // Its key holds the runtime that holds it; held by none, it is on nowhere.
      if (first.heldIn) {
        on.add(group.key);
      }
    } else {
      on.add(first.application);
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
