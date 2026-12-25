/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Home's agents and sessions over a stand-in for the main process: the
 * agents with always-on as a mark and no pod name, the sessions cut to the
 * first three and the last three with *show all*, a pause asked of the main
 * process, a removal asked only once confirmed, a new session asked of the
 * Sessions page with the agent's runtime address, nothing read out of sight.
 *
 * Needs agent-runtimes with `portable/agentsHome` (after 1.13.83).
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  homeAgentsOf,
  HOME_WORDS,
  type HomeSession,
} from '@datalayer/agent-runtimes/lib/portable/agentsHome';
import type { AgentsHomeRead } from '../../../../shared/types/ipc.types';
import { SESSIONS_PLACE } from '../../../../shared/navigation';
import { takeNewSessionOn } from '../../../pages/appsEvents';
import AgentsAndSessions from '../AgentsAndSessions';

const RUNNING = '01KRUNNING0000000000000000';

const agents = homeAgentsOf([
  {
    uid: RUNNING,
    runtime_name: 'runtime-pod-abc-123',
    given_name: 'Writer',
    kind: 'agent',
    phase: 'running',
    always_on: true,
    agent_spec_id: 'writer',
    sessions: 8,
    ingress: 'https://run1.datalayer.run/jupyter/server/runtime-x',
  },
  {
    uid: '01KPAUSED00000000000000000',
    kind: 'agent',
    phase: 'paused',
    agent_spec_id: 'analyst',
  },
]);

const session = (index: number): HomeSession => ({
  key: `datalayer:S${index}`,
  address: `A:S${index}`,
  uid: `S${index}`,
  agentUid: 'A',
  title: `Talk ${index}`,
  agent: 'Writer',
  state: 'open',
  turn: '',
  place: { kind: 'datalayer' },
  where: 'On Datalayer',
  runtimeUid: RUNNING,
  moment: `2026-12-2${index}T10:00:00Z`,
  actions: ['open', 'pause', 'remove'],
  resumeAgent: '',
  why: '',
});

const read = (said = ''): AgentsHomeRead => ({
  signedIn: true,
  agents,
  sessions: [1, 2, 3, 4, 5, 6, 7, 8].map(session),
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
});

const shown = async () => {
  render(<AgentsAndSessions isAuthenticated active onPlace={onPlace} />);
  await waitFor(() => expect(screen.getByText('Writer')).toBeInTheDocument());
};

describe('Home’s agents and sessions', () => {
  it('lists the agents, always-on as a mark, by name and never by pod', async () => {
    await shown();
    const block = screen.getByTestId('home-agents');
    expect(within(block).getByText(HOME_WORDS.alwaysOn)).toBeInTheDocument();
    expect(within(block).getByText('analyst')).toBeInTheDocument();
    expect(block.textContent).not.toContain('runtime-pod');
    expect(block.textContent).not.toMatch(/\bkept\b/i);
  });

  it('cuts the sessions to the first three and the last three, and shows all when asked', async () => {
    await shown();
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

  it('removes an agent only once confirmed', async () => {
    await shown();
    await userEvent.click(screen.getByLabelText('Remove Writer'));
    expect(api.act).not.toHaveBeenCalled();
    expect(screen.getByTestId('home-remove-confirm').textContent).toBe(
      HOME_WORDS.confirmRemoveAgent(agents[0])
    );
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(api.act).not.toHaveBeenCalled();
    await userEvent.click(screen.getByLabelText('Remove Writer'));
    await userEvent.click(
      screen.getByRole('button', { name: HOME_WORDS.actions.remove })
    );
    expect(api.act).toHaveBeenCalledWith({
      target: 'agent',
      uid: RUNNING,
      action: 'remove',
    });
  });

  it('asks the Sessions page for a new session on that agent, by its runtime’s address', async () => {
    await shown();
    await userEvent.click(screen.getByLabelText('New session Writer'));
    expect(onPlace).toHaveBeenCalledWith(SESSIONS_PLACE);
    expect(takeNewSessionOn()).toEqual({
      name: 'Writer',
      url: 'https://run1.datalayer.run/agent-runtimes/runtime-x',
    });
    expect(api.act).not.toHaveBeenCalled();
  });

  it('reads nothing out of sight', () => {
    render(
      <AgentsAndSessions isAuthenticated active={false} onPlace={onPlace} />
    );
    expect(api.agents).not.toHaveBeenCalled();
    expect(api.onChanged).not.toHaveBeenCalled();
  });
});
