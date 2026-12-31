/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Home's sessions worked out as the web's Home works them out: each
 * session's agent named as Agent Studio names it (never a runtime's given
 * name nor a ULID), another person's agent said shared, a catalogue agent by
 * its agentspec, a team run by its team, a record in no known form said and
 * not listed; the groups in the order of their first session, each saying
 * where its agent stands — a runtime with no session its own row, a phase
 * under way said as such, a local session running only where a runtime
 * holds it; the details line; the line beside the heading; the
 * view kept, the default until one is chosen.
 */

import { describe, expect, it } from 'vitest';
import { homeAgentsOf } from '@datalayer/agent-runtimes/lib/portable/agentsHome';
import type { HomeSessionListed } from '../../../../shared/types/ipc.types';
import {
  agentNameOf,
  DEFAULT_HOME_SESSIONS_VIEW,
  groupStateSaid,
  HOME_SESSIONS_WORDS,
  homeSessionGroupsOf,
  homeSessionLinesOf,
  homeSessionsViewAt,
  keptHomeSessionsView,
  nowSaid,
} from '../homeSessions';

const REPORTS = '01ABC0DEF0GHJ0KMN0PQR0ST01';
const SUPPORT = '01ABC0DEF0GHJ0KMN0PQR0ST02';
const SHARED = '01M0SHARED0000000000000000';
const RUNTIME_E = '01abc0def0ghj0kmn0pqr0rt01';
const RUNTIME_H = '01abc0def0ghj0kmn0pqr0rt02';

const apps = [
  { uid: REPORTS, name: 'reports-agent' },
  { uid: SUPPORT, name: 'support-agent' },
];

/** The person's agents, read. */
const named = { apps, appsRead: true };

/** A runtime that is not one of the person's. */
const ELSEWHERE = '01mother000000000000000000';

const agents = homeAgentsOf([
  {
    uid: RUNTIME_E,
    given_name: 'always-on-01ABC009',
    kind: 'agent',
    phase: 'running',
    always_on: true,
    agent_uid: REPORTS,
  },
  {
    uid: RUNTIME_H,
    given_name: 'always-on-01ABC06A',
    kind: 'agent',
    phase: 'paused',
    always_on: true,
    agent_uid: SUPPORT,
  },
]);

const runtimeApps = { [RUNTIME_E]: REPORTS, [RUNTIME_H]: SUPPORT };

const session = (
  uid: string,
  application: string,
  over: Partial<HomeSessionListed> = {}
): HomeSessionListed => ({
  key: `datalayer:${uid}`,
  address: `A:${uid}`,
  uid,
  agentUid: 'A',
  name: `Talk ${uid}`,
  agent: application,
  state: 'open',
  mode: 'team',
  turn: '',
  place: { kind: 'datalayer' },
  where: 'On Datalayer',
  runtimeUid: application === SUPPORT ? RUNTIME_H : RUNTIME_E,
  moment: '2026-12-29T10:00:00Z',
  actions: ['open', 'pause', 'remove'],
  resumeAgent: '',
  why: '',
  application,
  agentSaid: 'bills-reviewer',
  turns: 1,
  lineageSaid: '',
  startedAt: '2026-12-29T03:00:00Z',
  heldIn: '',
  ...over,
});

describe('the names', () => {
  it('names a session’s agent as Agent Studio does, never by a ULID', () => {
    const { lines, notListed } = homeSessionLinesOf(
      [session('S1', REPORTS)],
      named
    );
    expect(notListed).toBe('');
    expect(lines[0]).toMatchObject({
      appName: 'reports-agent',
      ownApp: REPORTS,
      kind: 'agent',
      details: `bills-reviewer · 1 turn · On Datalayer runtime ${RUNTIME_E}`,
    });
  });

  it('says another person’s agent shared, a catalogue agent by its spec, a team run by its team', () => {
    const { lines } = homeSessionLinesOf(
      [
        session('S1', SHARED),
        session('S2', 'agent:writer'),
        session('S3', 'team:research'),
      ],
      named
    );
    expect(lines.map(line => [line.appName, line.kind, line.ownApp])).toEqual([
      [HOME_SESSIONS_WORDS.sharedApp, 'agent', ''],
      ['writer', 'agent', ''],
      ['research', 'team', ''],
    ]);
  });

  it('says a saved agent’s name unavailable, neither shared nor theirs, when the agents could not be read', () => {
    const { lines } = homeSessionLinesOf(
      [
        session('S1', REPORTS),
        session('S2', SHARED),
        session('S3', 'agent:writer'),
      ],
      { apps: [], appsRead: false }
    );
    expect(lines.map(line => [line.appName, line.ownApp])).toEqual([
      [HOME_SESSIONS_WORDS.unreadApp, ''],
      [HOME_SESSIONS_WORDS.unreadApp, ''],
      ['writer', ''],
    ]);
  });

  it('names a local runtime’s session by its agentspec, where it runs said', () => {
    const { lines } = homeSessionLinesOf(
      [
        session('L1', 'writer', {
          key: 'local:/p:L1',
          agent: 'Writer',
          place: {
            kind: 'local',
            folder: '/p',
            folderName: 'p',
            url: 'http://127.0.0.1:4000',
          },
          where: 'On this machine — p',
          turns: 4,
          heldIn: '/p',
        }),
      ],
      named
    );
    expect(lines[0].appName).toBe('Writer');
    expect(lines[0].groupKey).toBe('local:/p|writer');
    expect(lines[0].details).toBe(
      'bills-reviewer · 4 turns · On this machine — p'
    );
  });

  it('says, and does not list, a record in no known form', () => {
    const { lines, notListed } = homeSessionLinesOf(
      [session('S1', 'odd'), session('S2', REPORTS)],
      named
    );
    expect(lines).toHaveLength(1);
    expect(notListed).toContain('“odd”');
    expect(notListed).toContain('It is not listed.');
  });

  it('says nothing of where a paused session runs', () => {
    const { lines } = homeSessionLinesOf(
      [session('S1', REPORTS, { state: 'paused', turns: 0 })],
      named
    );
    expect(lines[0].details).toBe('bills-reviewer · 0 turns');
  });

  it('names a runtime by the agent it runs, else as agent-runtimes does', () => {
    expect(agentNameOf(agents[0], runtimeApps, apps)).toBe('reports-agent');
    expect(agentNameOf(agents[0], {}, apps)).toBe('always-on-01ABC009');
  });
});

describe('the groups', () => {
  it('groups by agent in the order of their first session, each saying where it stands', () => {
    const { lines } = homeSessionLinesOf(
      [
        session('S1', REPORTS),
        session('S2', SUPPORT, {
          state: 'paused',
          actions: ['open', 'resume'],
        }),
        session('S3', REPORTS),
        session('S4', SHARED, { runtimeUid: ELSEWHERE }),
        session('S5', 'team:research'),
      ],
      named
    );
    const groups = homeSessionGroupsOf(lines, { agents, runtimeApps, apps });
    expect(
      groups.map(group => [
        group.name,
        group.state,
        group.lines.map(line => line.session.uid),
        group.runtime?.uid ?? '',
      ])
    ).toEqual([
      ['reports-agent', 'running', ['S1', 'S3'], RUNTIME_E],
      ['support-agent', 'paused', ['S2'], RUNTIME_H],
      [HOME_SESSIONS_WORDS.sharedApp, 'stopped', ['S4'], ''],
      ['research', 'team', ['S5'], ''],
    ]);
  });

  it('finds a catalogue agent’s runtime by the runtime its sessions run on', () => {
    const { lines } = homeSessionLinesOf(
      [session('S1', 'agent:writer', { runtimeUid: RUNTIME_E.toUpperCase() })],
      named
    );
    const [group] = homeSessionGroupsOf(lines, { agents, runtimeApps, apps });
    expect(group.state).toBe('running');
    expect(group.runtime?.uid).toBe(RUNTIME_E);
  });

  it('lists a runtime that runs no listed session, with its actions', () => {
    const groups = homeSessionGroupsOf([], { agents, runtimeApps, apps });
    expect(
      groups.map(group => [
        group.key,
        group.name,
        group.ownApp,
        group.state,
        group.lines.length,
        group.runtime?.actions,
      ])
    ).toEqual([
      [
        `runtime:${RUNTIME_E}`,
        'reports-agent',
        REPORTS,
        'running',
        0,
        agents[0].actions,
      ],
      [
        `runtime:${RUNTIME_H}`,
        'support-agent',
        SUPPORT,
        'paused',
        0,
        agents[1].actions,
      ],
    ]);
    expect(agents[0].actions).toEqual(
      expect.arrayContaining(['new-session', 'pause', 'remove'])
    );
    // Its own sessions' group holds it: it is not listed twice.
    const { lines } = homeSessionLinesOf([session('S1', REPORTS)], named);
    expect(
      homeSessionGroupsOf(lines, { agents, runtimeApps, apps }).map(
        group => group.key
      )
    ).toEqual([`${REPORTS}|${RUNTIME_E}`, `runtime:${RUNTIME_H}`]);
  });

  it('says a runtime starting, pausing or resuming by its phase, never Running', () => {
    const changing = homeAgentsOf(
      ['starting', 'pausing', 'resuming'].map((phase, index) => ({
        uid: `01M0CHANGING000000000000${index}`,
        given_name: phase,
        kind: 'agent',
        phase,
        agent_uid: index === 0 ? REPORTS : '',
      }))
    );
    const starting = changing.find(agent => agent.phase === 'starting');
    const { lines } = homeSessionLinesOf(
      [session('S1', REPORTS, { runtimeUid: starting?.uid ?? '' })],
      named
    );
    const groups = homeSessionGroupsOf(lines, {
      agents: changing,
      runtimeApps: { [starting?.uid ?? '']: REPORTS },
      apps,
    });
    expect(groups[0].runtime).toBe(starting);
    expect(
      groups.map(group => [group.state, groupStateSaid(group)]).sort()
    ).toEqual([
      ['changing', 'Pausing'],
      ['changing', 'Resuming'],
      ['changing', 'Starting'],
    ]);
    expect(groups[0].lines).toHaveLength(1);
    expect(() =>
      groupStateSaid({ key: 'K', state: 'changing', runtime: undefined })
    ).toThrow('changes on no runtime');
  });

  it('runs a local session only where a runtime of this app holds it', () => {
    const local = {
      kind: 'local' as const,
      folder: '/p',
      folderName: 'p',
      url: 'u',
    };
    const { lines } = homeSessionLinesOf(
      [
        session('L1', 'writer', {
          key: 'local:/p:L1',
          place: local,
          where: 'On this machine — p',
          heldIn: '/p',
        }),
        // Paused, its own runtime gone: listed under the first runtime's place.
        session('L2', 'writer', {
          key: 'local:/p:L2',
          place: local,
          where: 'On this machine — p',
          state: 'paused',
        }),
        // Open in VS Code or a terminal: no runtime of this app holds it.
        session('L3', 'writer', {
          key: 'local:/p:L3',
          place: local,
          where: 'On this machine — p',
        }),
      ],
      named
    );
    const groups = homeSessionGroupsOf(lines, {
      agents: [],
      runtimeApps: {},
      apps,
    });
    expect(
      groups.map(group => [
        group.key,
        group.state,
        group.lines.map(line => line.session.uid),
      ])
    ).toEqual([
      ['local:/p|writer', 'running', ['L1']],
      ['local|writer', 'stopped', ['L2', 'L3']],
    ]);
    expect(lines[2].details).toBe('bills-reviewer · 1 turn');
  });

  it('lists a session under the runtime its record names, never another runtime of its agent', () => {
    const RUNNING_E = '01m0running000000000000000';
    const two = homeAgentsOf([
      {
        uid: RUNNING_E,
        given_name: 'second',
        kind: 'agent',
        phase: 'running',
        agent_uid: REPORTS,
      },
      {
        uid: RUNTIME_E,
        given_name: 'first',
        kind: 'agent',
        phase: 'paused',
        agent_uid: REPORTS,
      },
    ]);
    const twoApps = { [RUNNING_E]: REPORTS, [RUNTIME_E]: REPORTS };
    // Its sessions on the paused runtime only: the running one is its own row.
    const paused = homeSessionGroupsOf(
      homeSessionLinesOf(
        [
          session('S1', REPORTS, {
            state: 'paused',
            actions: ['open', 'resume'],
          }),
        ],
        named
      ).lines,
      { agents: two, runtimeApps: twoApps, apps }
    );
    expect(
      paused.map(group => [
        group.key,
        group.state,
        group.runtime?.uid,
        group.lines.length,
      ])
    ).toEqual([
      [`${REPORTS}|${RUNTIME_E}`, 'paused', RUNTIME_E, 1],
      [`runtime:${RUNNING_E}`, 'running', RUNNING_E, 0],
    ]);
    // A session on each: two rows, each with its own, no empty header.
    const both = homeSessionGroupsOf(
      homeSessionLinesOf(
        [
          session('S1', REPORTS, { runtimeUid: RUNNING_E.toUpperCase() }),
          session('S2', REPORTS, {
            state: 'paused',
            actions: ['open', 'resume'],
          }),
        ],
        named
      ).lines,
      { agents: two, runtimeApps: twoApps, apps }
    );
    expect(
      both.map(group => [
        group.state,
        group.runtime?.uid,
        group.lines.map(line => line.session.uid),
      ])
    ).toEqual([
      ['running', RUNNING_E, ['S1']],
      ['paused', RUNTIME_E, ['S2']],
    ]);
    // A runtime not listed is no runtime: never another of the agent's in its place.
    const unresolved = homeSessionGroupsOf(
      homeSessionLinesOf(
        [session('S1', REPORTS, { runtimeUid: ELSEWHERE })],
        named
      ).lines,
      { agents: two, runtimeApps: twoApps, apps }
    );
    expect(
      unresolved.map(group => [
        group.state,
        group.runtime?.uid ?? '',
        group.lines.length,
      ])
    ).toEqual([
      ['stopped', '', 1],
      ['running', RUNNING_E, 0],
      ['paused', RUNTIME_E, 0],
    ]);
  });

  it('lists a local session no runtime holds once, whichever runtimes listed it', () => {
    const at = (folder: string) => ({
      kind: 'local' as const,
      folder,
      folderName: folder,
      url: 'u',
    });
    const { lines } = homeSessionLinesOf(
      [
        session('L1', 'writer', { key: 'local:/a:L1', place: at('/a') }),
        session('L1', 'writer', { key: 'local:/b:L1', place: at('/b') }),
        session('L2', 'writer', { key: 'local:/b:L2', place: at('/b') }),
      ],
      named
    );
    expect(lines.map(line => line.session.key)).toEqual([
      'local:/a:L1',
      'local:/b:L2',
    ]);
  });

  it('counts a local agent on only where a runtime holds an open session of it', () => {
    const local = {
      kind: 'local' as const,
      folder: '/p',
      folderName: 'p',
      url: 'u',
    };
    const unheld = homeSessionLinesOf(
      [session('L1', 'writer', { key: 'local:/p:L1', place: local })],
      named
    ).lines;
    expect(
      nowSaid(
        { agents: [], runtimeApps: {} },
        homeSessionGroupsOf(unheld, { agents: [], runtimeApps: {}, apps })
      )
    ).toBe('0 agents on · 1 session open');
    // Held and unheld sessions of one agent: two groups, one agent on.
    const mixed = homeSessionLinesOf(
      [
        session('L1', 'writer', {
          key: 'local:/p:L1',
          place: local,
          heldIn: '/p',
        }),
        session('L2', 'writer', { key: 'local:/p:L2', place: local }),
      ],
      named
    ).lines;
    const groups = homeSessionGroupsOf(mixed, {
      agents: [],
      runtimeApps: {},
      apps,
    });
    expect(groups).toHaveLength(2);
    expect(nowSaid({ agents: [], runtimeApps: {} }, groups)).toBe(
      '1 agent on · 2 sessions open'
    );
  });

  it('says the agents on and the sessions open and paused', () => {
    const { lines } = homeSessionLinesOf(
      [
        session('S1', REPORTS),
        session('S2', REPORTS),
        session('S3', SUPPORT, { state: 'paused' }),
      ],
      named
    );
    const groups = homeSessionGroupsOf(lines, { agents, runtimeApps, apps });
    expect(nowSaid({ agents, runtimeApps }, groups)).toBe(
      '1 agent on · 2 sessions open · 1 paused'
    );
    expect(nowSaid({ agents: [], runtimeApps: {} }, [])).toBe(
      '0 agents on · 0 sessions open'
    );
  });
});

describe('the view', () => {
  it('opens by agent until one is chosen, and keeps the one chosen', () => {
    expect(DEFAULT_HOME_SESSIONS_VIEW).toBe('grouped');
    expect(keptHomeSessionsView(null)).toBe('grouped');
    expect(keptHomeSessionsView('nonsense')).toBe('grouped');
    expect(keptHomeSessionsView('separate')).toBe('separate');
  });

  it('refuses a place the switch does not have', () => {
    expect(homeSessionsViewAt(1)).toBe('separate');
    expect(() => homeSessionsViewAt(2)).toThrow('no place 2');
  });
});
