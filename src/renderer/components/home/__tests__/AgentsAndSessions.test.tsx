/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Home's sessions over a stand-in for the main process, as the web's Home
 * draws them: by agent by default, each agent named as Agent Studio names
 * it (never its runtime's given name nor a ULID, never a pod) with its
 * count and where it stands, each session with its state, its details and
 * its ways on — *Chat* the Sessions page's chat on it, *Audits* its agent's
 * Activity, a pause asked of the main process, a removal asked only once
 * confirmed — *See all sessions* the Sessions page; the switch to the two
 * lists kept, the sessions there cut to the first three and the last three
 * with *show all*; a new session asked of the Sessions page with the
 * agent's runtime address; nothing read out of sight.
 *
 * Needs agent-runtimes with `portable/agentsHome` (after 1.13.83).
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  homeAgentsOf,
  HOME_WORDS,
} from '@datalayer/agent-runtimes/lib/portable/agentsHome';
import type {
  AgentsHomeRead,
  HomeSessionListed,
} from '../../../../shared/types/ipc.types';
import { SESSIONS_PLACE } from '../../../../shared/navigation';
import {
  OPEN_APPS_EVENT,
  OPEN_SESSION_EVENT,
  takeAppsOpen,
  takeNewSessionOn,
} from '../../../pages/appsEvents';
import AgentsAndSessions from '../AgentsAndSessions';
import { HOME_SESSIONS_VIEW_KEY, HOME_SESSIONS_WORDS } from '../homeSessions';

const RUNNING = '01KRUNNING0000000000000000';
const APP = '01ABC0DEF0GHJ0KMN0PQR0ST01';
/** The agent's group: its sessions on the runtime their records name. */
const GROUP = `${APP}|${RUNNING.toLowerCase()}`;

const agents = homeAgentsOf([
  {
    uid: RUNNING,
    runtime_name: 'runtime-pod-abc-123',
    given_name: 'always-on-01ABC009',
    kind: 'agent',
    phase: 'running',
    always_on: true,
    agent_spec_id: 'writer',
    agent_uid: APP,
    sessions: 8,
    ingress: 'https://run1.datalayer.run/jupyter/server/runtime-x',
  },
  {
    uid: '01K0PAUSED0000000000000000',
    kind: 'agent',
    phase: 'paused',
    agent_spec_id: 'analyst',
  },
]);

const session = (index: number): HomeSessionListed => ({
  key: `datalayer:S${index}`,
  address: `A:S${index}`,
  uid: `S${index}`,
  agentUid: 'A',
  name: `Talk ${index}`,
  agent: APP,
  state: 'open',
  mode: index % 2 ? 'team' : 'session',
  turn: '',
  place: { kind: 'datalayer' },
  where: 'On Datalayer',
  runtimeUid: RUNNING,
  moment: `2026-12-2${index}T10:00:00Z`,
  actions: ['open', 'pause', 'remove'],
  resumeAgent: '',
  why: '',
  application: APP,
  agentSaid: 'bills-reviewer',
  turns: index,
  lineageSaid: '',
  startedAt: `2026-12-2${index}T09:00:00Z`,
  heldIn: '',
});

const read = (said = ''): AgentsHomeRead => ({
  signedIn: true,
  agents,
  sessions: [1, 2, 3, 4, 5, 6, 7, 8].map(session),
  apps: [{ uid: APP, name: 'reports-agent' }],
  appsRead: true,
  runtimeApps: { [RUNNING]: APP },
  problems: [],
  said,
});

const api = {
  agents: vi.fn(),
  act: vi.fn(),
  onChanged: vi.fn(),
};

const onPlace = vi.fn();

beforeEach(() => {
  Object.values(api).forEach(mock => mock.mockReset());
  onPlace.mockReset();
  window.localStorage.removeItem(HOME_SESSIONS_VIEW_KEY);
  api.agents.mockResolvedValue(read());
  api.act.mockResolvedValue(
    read('Talk 1 is paused: its agent runs on, with its other sessions.')
  );
  api.onChanged.mockReturnValue(() => undefined);
  (window as unknown as { desktopAPI: unknown }).desktopAPI = {
    home: { agents: api.agents, act: api.act },
    sessions: { onChanged: api.onChanged },
  };
  takeNewSessionOn();
  takeAppsOpen();
});

const shown = async () => {
  render(<AgentsAndSessions isAuthenticated active onPlace={onPlace} />);
  await waitFor(() =>
    expect(screen.getAllByText('reports-agent').length).toBeGreaterThan(0)
  );
};

const toSeparate = async () => {
  await userEvent.click(
    screen.getByRole('button', {
      name: HOME_SESSIONS_WORDS.view.views.separate.label,
    })
  );
};

describe('Home’s sessions, by agent', () => {
  it('groups the sessions under their agent, named as Agent Studio names it', async () => {
    await shown();
    const block = screen.getByTestId('home-agents');
    expect(block.getAttribute('data-home-sessions-view')).toBe('grouped');
    const group = block.querySelector(
      `[data-home-group="${GROUP}"]`
    ) as HTMLElement;
    expect(group).not.toBeNull();
    expect(within(group).getByText('reports-agent')).toBeInTheDocument();
    expect(
      within(group).getByText(HOME_SESSIONS_WORDS.groupKind.agent)
    ).toBeInTheDocument();
    expect(within(group).getByText('8')).toBeInTheDocument();
    expect(
      within(group).getByText(HOME_SESSIONS_WORDS.groupState.running)
    ).toBeInTheDocument();
    expect(group.querySelectorAll('[data-home-session]')).toHaveLength(8);
    expect(block.textContent).not.toContain('always-on-01ABC009');
    expect(block.textContent).not.toContain(`${APP} ·`);
    expect(block.textContent).not.toContain('runtime-pod');
    expect(block.textContent).not.toMatch(/\bkept\b/i);
  });

  it('says what is on beside the heading, and each session’s state, details and start', async () => {
    await shown();
    expect(document.querySelector('[data-home-now-said]')?.textContent).toBe(
      '1 agent on · 8 sessions open'
    );
    const row = document.querySelector(
      '[data-home-session="datalayer:S1"]'
    ) as HTMLElement;
    expect(
      within(row).getByText(HOME_SESSIONS_WORDS.states.open)
    ).toBeInTheDocument();
    expect(row.querySelector('[data-home-session-details]')?.textContent).toBe(
      `bills-reviewer · 1 turn · On Datalayer runtime ${RUNNING}`
    );
    // Its mode, from the row already read.
    expect(
      row
        .querySelector('[data-session-mode]')
        ?.getAttribute('data-session-mode')
    ).toBe('team');
    expect(
      document
        .querySelector('[data-home-session="datalayer:S2"] [data-session-mode]')
        ?.getAttribute('aria-label')
    ).toMatch(/^Session mode: /);
    expect(
      Date.parse(
        row.querySelector('relative-time')?.getAttribute('datetime') ?? ''
      )
    ).toBe(Date.parse('2026-12-21T09:00:00Z'));
  });

  it('opens a session in the Sessions page’s chat, its agent’s audits in Agent Studio, every session on the Sessions page', async () => {
    await shown();
    const opened = vi.fn();
    const apps = vi.fn();
    window.addEventListener(OPEN_SESSION_EVENT, opened);
    window.addEventListener(OPEN_APPS_EVENT, apps);
    try {
      await userEvent.click(
        screen.getByLabelText(`${HOME_SESSIONS_WORDS.chat} Talk 1`)
      );
      expect((opened.mock.calls[0][0] as CustomEvent<string>).detail).toBe(
        'S1'
      );
      await userEvent.click(
        screen.getAllByLabelText(
          `${HOME_SESSIONS_WORDS.audits} reports-agent`
        )[0]
      );
      expect(takeAppsOpen()).toEqual({ appUid: APP, section: 'activity' });
      expect(apps).toHaveBeenCalledTimes(1);
      await userEvent.click(screen.getByText(HOME_SESSIONS_WORDS.allSessions));
      expect(onPlace).toHaveBeenCalledWith(SESSIONS_PLACE);
      expect(api.act).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener(OPEN_SESSION_EVENT, opened);
      window.removeEventListener(OPEN_APPS_EVENT, apps);
    }
  });

  it('pauses a session through the main process, and says what was done', async () => {
    await shown();
    await userEvent.click(screen.getByLabelText('Pause Talk 1'));
    expect(api.act).toHaveBeenCalledWith({
      target: 'session',
      key: 'datalayer:S1',
      action: 'pause',
    });
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toContain(
        'Talk 1 is paused'
      )
    );
  });

  it('offers no chat while a pause is asked', async () => {
    let done: (value: AgentsHomeRead) => void = () => undefined;
    api.act.mockReturnValue(
      new Promise<AgentsHomeRead>(resolve => {
        done = resolve;
      })
    );
    await shown();
    const chat = () =>
      screen.getByLabelText(`${HOME_SESSIONS_WORDS.chat} Talk 2`);
    expect(chat()).not.toBeDisabled();
    await userEvent.click(screen.getByLabelText('Pause Talk 1'));
    expect(chat()).toBeDisabled();
    done(read('Talk 1 is paused.'));
    await waitFor(() => expect(chat()).not.toBeDisabled());
  });

  it('says a name unavailable, not shared, when the agents could not be read', async () => {
    api.agents.mockResolvedValue({
      ...read(),
      apps: [],
      appsRead: false,
      problems: ['Your agents’ names could not be read: refused'],
    });
    render(<AgentsAndSessions isAuthenticated active onPlace={onPlace} />);
    const group = await waitFor(() => {
      const found = document.querySelector(`[data-home-group="${GROUP}"]`);
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    expect(
      within(group).getAllByText(HOME_SESSIONS_WORDS.unreadApp).length
    ).toBeGreaterThan(0);
    expect(group.textContent).not.toContain(HOME_SESSIONS_WORDS.sharedApp);
    expect(group.querySelector('[data-home-session-link="audits"]')).toBeNull();
  });

  it('removes an agent only once confirmed, named as Agent Studio names it', async () => {
    await shown();
    await userEvent.click(screen.getByLabelText('Remove reports-agent'));
    expect(api.act).not.toHaveBeenCalled();
    expect(screen.getByTestId('home-remove-confirm').textContent).toBe(
      HOME_WORDS.confirmRemoveAgent({
        ...agents[0],
        name: 'reports-agent',
      })
    );
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(api.act).not.toHaveBeenCalled();
    await userEvent.click(screen.getByLabelText('Remove reports-agent'));
    await userEvent.click(
      screen.getByRole('button', { name: HOME_WORDS.actions.remove })
    );
    expect(api.act).toHaveBeenCalledWith({
      target: 'agent',
      uid: RUNNING,
      action: 'remove',
    });
  });

  it('lists an agent with no session, with its actions', async () => {
    await shown();
    const group = document.querySelector(
      '[data-home-group="runtime:01K0PAUSED0000000000000000"]'
    ) as HTMLElement;
    expect(group).not.toBeNull();
    expect(within(group).getByText('analyst')).toBeInTheDocument();
    expect(within(group).getByText('0')).toBeInTheDocument();
    expect(
      within(group).getByText(HOME_SESSIONS_WORDS.groupState.paused)
    ).toBeInTheDocument();
    expect(group.querySelectorAll('[data-home-session]')).toHaveLength(0);
    await userEvent.click(within(group).getByLabelText('Resume analyst'));
    expect(api.act).toHaveBeenCalledWith({
      target: 'agent',
      uid: '01K0PAUSED0000000000000000',
      action: 'resume',
    });
  });

  it('says an agent starting by its phase, not Running', async () => {
    api.agents.mockResolvedValue({
      ...read(),
      agents: homeAgentsOf([
        { uid: RUNNING, kind: 'agent', phase: 'starting', agent_uid: APP },
      ]),
    });
    await shown();
    const group = document.querySelector(
      `[data-home-group="${GROUP}"]`
    ) as HTMLElement;
    const state = group.querySelector('[data-home-group-state]');
    expect(state?.getAttribute('data-home-group-state')).toBe('changing');
    expect(state?.textContent).toBe('Starting');
    expect(group.textContent).not.toContain(
      HOME_SESSIONS_WORDS.groupState.running
    );
  });

  it('asks the Sessions page for a new session on that agent, by its runtime’s address', async () => {
    await shown();
    await userEvent.click(screen.getByLabelText('New session reports-agent'));
    expect(onPlace).toHaveBeenCalledWith(SESSIONS_PLACE);
    expect(takeNewSessionOn()).toEqual({
      name: 'reports-agent',
      url: 'https://run1.datalayer.run/agent-runtimes/runtime-x',
    });
    expect(api.act).not.toHaveBeenCalled();
  });
});

describe('Home’s sessions, separate', () => {
  it('keeps the choice, and lists the agents by name, always-on as a mark', async () => {
    await shown();
    await toSeparate();
    expect(window.localStorage.getItem(HOME_SESSIONS_VIEW_KEY)).toBe(
      'separate'
    );
    const block = screen.getByTestId('home-agents');
    expect(block.getAttribute('data-home-sessions-view')).toBe('separate');
    const agentRow = block.querySelector(
      `[data-home-agent="${RUNNING}"]`
    ) as HTMLElement;
    expect(within(agentRow).getByText('reports-agent')).toBeInTheDocument();
    expect(within(agentRow).getByText(HOME_WORDS.alwaysOn)).toBeInTheDocument();
    expect(within(block).getByText('analyst')).toBeInTheDocument();
    expect(block.textContent).not.toContain('always-on-01ABC009');
    expect(block.textContent).not.toContain('runtime-pod');
  });

  it('opens on the view kept', async () => {
    window.localStorage.setItem(HOME_SESSIONS_VIEW_KEY, 'separate');
    await shown();
    expect(
      screen.getByTestId('home-agents').getAttribute('data-home-sessions-view')
    ).toBe('separate');
  });

  it('cuts the sessions to the first three and the last three, and shows all when asked', async () => {
    await shown();
    await toSeparate();
    const rows = () =>
      [...document.querySelectorAll('[data-home-session]')].map(row =>
        row.getAttribute('data-home-session')
      );
    expect(rows()).toEqual([
      'datalayer:S1',
      'datalayer:S2',
      'datalayer:S3',
      'datalayer:S6',
      'datalayer:S7',
      'datalayer:S8',
    ]);
    await userEvent.click(screen.getByText(HOME_WORDS.hidden(2)));
    expect(rows()).toHaveLength(8);
    await userEvent.click(screen.getByText(HOME_WORDS.showFewer));
    expect(rows()).toHaveLength(6);
  });
});

it('reads nothing out of sight', () => {
  render(
    <AgentsAndSessions isAuthenticated active={false} onPlace={onPlace} />
  );
  expect(api.agents).not.toHaveBeenCalled();
  expect(api.onChanged).not.toHaveBeenCalled();
});
