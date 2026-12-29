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
 * where its agent stands; the details line; the line beside the heading; the
 * view kept, the default until one is chosen.
 */

import { describe, expect, it } from 'vitest';
import { homeAgentsOf } from '@datalayer/agent-runtimes/lib/portable/agentsHome';
import type { HomeSessionListed } from '../../../../shared/types/ipc.types';
import {
  agentNameOf,
  DEFAULT_HOME_SESSIONS_VIEW,
  HOME_SESSIONS_WORDS,
  homeSessionGroupsOf,
  homeSessionLinesOf,
  homeSessionsViewAt,
  keptHomeSessionsView,
  nowSaid,
} from '../homeSessions';

const ELOUGES = '01MAVTJ536ESQ995ENYBKW7ENX';
const HENSIES = '01MAVTJHG85RAQ3A5MAYKK2T1C';
const SHARED = '01MSHARED00000000000000000';
const RUNTIME_E = '01maz0trfmz7w8hb7nt395wqgq';
const RUNTIME_H = '01max7n7rcwaycppq469mhpxk7';

const apps = [
  { uid: ELOUGES, name: 'pharmaciens-bayart-elouges' },
  { uid: HENSIES, name: 'pharmaciens-bayart-hensies' },
];

const agents = homeAgentsOf([
  {
    uid: RUNTIME_E,
    given_name: 'always-on-01MAVV09',
    kind: 'agent',
    phase: 'running',
    always_on: true,
    agent_uid: ELOUGES,
  },
  {
    uid: RUNTIME_H,
    given_name: 'always-on-01MAVV6A',
    kind: 'agent',
    phase: 'paused',
    always_on: true,
    agent_uid: HENSIES,
  },
]);

const runtimeApps = { [RUNTIME_E]: ELOUGES, [RUNTIME_H]: HENSIES };

const session = (
  uid: string,
  application: string,
  over: Partial<HomeSessionListed> = {}
): HomeSessionListed => ({
  key: `datalayer:${uid}`,
  address: `A:${uid}`,
  uid,
  agentUid: 'A',
  title: `Talk ${uid}`,
  agent: application,
  state: 'open',
  turn: '',
  place: { kind: 'datalayer' },
  where: 'On Datalayer',
  runtimeUid: application === HENSIES ? RUNTIME_H : RUNTIME_E,
  moment: '2026-12-29T10:00:00Z',
  actions: ['open', 'pause', 'remove'],
  resumeAgent: '',
  why: '',
  application,
  agentSaid: 'bills-reviewer',
  turns: 1,
  lineageSaid: '',
  startedAt: '2026-12-29T03:00:00Z',
  ...over,
});

describe('the names', () => {
  it('names a session’s agent as Agent Studio does, never by a ULID', () => {
    const { lines, notListed } = homeSessionLinesOf(
      [session('S1', ELOUGES)],
      apps
    );
    expect(notListed).toBe('');
    expect(lines[0]).toMatchObject({
      appName: 'pharmaciens-bayart-elouges',
      ownApp: ELOUGES,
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
      apps
    );
    expect(lines.map(line => [line.appName, line.kind, line.ownApp])).toEqual([
      [HOME_SESSIONS_WORDS.sharedApp, 'agent', ''],
      ['writer', 'agent', ''],
      ['research', 'team', ''],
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
        }),
      ],
      apps
    );
    expect(lines[0].appName).toBe('Writer');
    expect(lines[0].groupKey).toBe('local:/p|writer');
    expect(lines[0].details).toBe(
      'bills-reviewer · 4 turns · On this machine — p'
    );
  });

  it('says, and does not list, a record in no known form', () => {
    const { lines, notListed } = homeSessionLinesOf(
      [session('S1', 'odd'), session('S2', ELOUGES)],
      apps
    );
    expect(lines).toHaveLength(1);
    expect(notListed).toContain('“odd”');
    expect(notListed).toContain('It is not listed.');
  });

  it('says nothing of where a paused session runs', () => {
    const { lines } = homeSessionLinesOf(
      [session('S1', ELOUGES, { state: 'paused', turns: 0 })],
      apps
    );
    expect(lines[0].details).toBe('bills-reviewer · 0 turns');
  });

  it('names a runtime by the agent it runs, else as agent-runtimes does', () => {
    expect(agentNameOf(agents[0], runtimeApps, apps)).toBe(
      'pharmaciens-bayart-elouges'
    );
    expect(agentNameOf(agents[0], {}, apps)).toBe('always-on-01MAVV09');
  });
});

describe('the groups', () => {
  it('groups by agent in the order of their first session, each saying where it stands', () => {
    const { lines } = homeSessionLinesOf(
      [
        session('S1', ELOUGES),
        session('S2', HENSIES, {
          state: 'paused',
          actions: ['open', 'resume'],
        }),
        session('S3', ELOUGES),
        session('S4', SHARED),
        session('S5', 'team:research'),
      ],
      apps
    );
    const groups = homeSessionGroupsOf(lines, agents, runtimeApps);
    expect(
      groups.map(group => [
        group.name,
        group.state,
        group.lines.map(line => line.session.uid),
        group.runtime?.uid ?? '',
      ])
    ).toEqual([
      ['pharmaciens-bayart-elouges', 'running', ['S1', 'S3'], RUNTIME_E],
      ['pharmaciens-bayart-hensies', 'paused', ['S2'], RUNTIME_H],
      [HOME_SESSIONS_WORDS.sharedApp, 'stopped', ['S4'], ''],
      ['research', 'team', ['S5'], ''],
    ]);
  });

  it('finds a catalogue agent’s runtime by the runtime its sessions run on', () => {
    const { lines } = homeSessionLinesOf(
      [session('S1', 'agent:writer', { runtimeUid: RUNTIME_E.toUpperCase() })],
      apps
    );
    const [group] = homeSessionGroupsOf(lines, agents, runtimeApps);
    expect(group.state).toBe('running');
    expect(group.runtime?.uid).toBe(RUNTIME_E);
  });

  it('says the agents on and the sessions open and paused', () => {
    const { lines } = homeSessionLinesOf(
      [
        session('S1', ELOUGES),
        session('S2', ELOUGES),
        session('S3', HENSIES, { state: 'paused' }),
      ],
      apps
    );
    const groups = homeSessionGroupsOf(lines, agents, runtimeApps);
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
