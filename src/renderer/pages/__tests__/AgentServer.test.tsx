/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The Agent Server page over a stand-in for the main process: signed out
 * it asks nothing; signed in it reads the section shown; a waiting call is
 * allowed through `server:resolve` and the list is read again; a refusal
 * is said.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AgentServer from '../AgentServer';
import type { ServerHold } from '../../../shared/server';

const HOLD: ServerHold = {
  id: 'h1',
  kind: 'defer',
  tool: 'send_mail',
  title: 'Send a mail',
  reason: '',
  agentName: 'Desk',
  createdAt: '',
  expiresAt: '',
};

const server = {
  traffic: vi.fn(),
  sites: vi.fn(),
  addSite: vi.fn(),
  checkSite: vi.fn(),
  actions: vi.fn(),
  permissions: vi.fn(),
  setPermission: vi.fn(),
  approvals: vi.fn(),
  resolve: vi.fn(),
};

beforeEach(() => {
  // Its own stand-ins alone: the setup's `matchMedia` stays.
  Object.values(server).forEach(mock => mock.mockReset());
  server.traffic.mockResolvedValue({
    days: 30,
    until: '2026-12-15',
    perDay: [{ day: '2026-12-15', turns: 0 }],
    last7: { turns: 0, sessions: 0, stopped: 0, refused: 0 },
    agents: [],
    latest: [],
  });
  (window as unknown as { desktopAPI: unknown }).desktopAPI = {
    shell: { landing: vi.fn().mockResolvedValue('https://datalayer.ai') },
    server,
  };
});

describe('AgentServer', () => {
  it('asks nothing signed out', async () => {
    render(<AgentServer isAuthenticated={false} />);
    expect(
      await screen.findByText(
        'Sign in to Datalayer to see what reaches your agents.'
      )
    ).toBeInTheDocument();
    expect(server.traffic).not.toHaveBeenCalled();
  });

  it('reads the traffic first, and says when nothing reached the agents', async () => {
    render(<AgentServer isAuthenticated />);
    expect(
      await screen.findByText(
        'No request reached your published agents in this period.'
      )
    ).toBeInTheDocument();
    expect(server.traffic).toHaveBeenCalledTimes(1);
    expect(server.approvals).not.toHaveBeenCalled();
  });

  it('allows a waiting call, says it, and reads the list again', async () => {
    server.approvals.mockResolvedValueOnce([HOLD]).mockResolvedValueOnce([]);
    server.resolve.mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<AgentServer isAuthenticated />);
    await user.click(screen.getByRole('button', { name: 'Approvals' }));
    expect(await screen.findByText('Send a mail')).toBeInTheDocument();
    expect(screen.getByText('Asked by Desk')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Allow' }));
    await waitFor(() =>
      expect(server.resolve).toHaveBeenCalledWith({
        id: 'h1',
        outcome: 'allow',
      })
    );
    expect(
      await screen.findByText('Nothing waits for you.')
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Send a mail is allowed'
    );
  });

  it('says a refusal, and keeps the call listed', async () => {
    server.approvals.mockResolvedValue([HOLD]);
    server.resolve.mockRejectedValue(
      new Error('The call could not be denied: it was settled elsewhere.')
    );
    const user = userEvent.setup();
    render(<AgentServer isAuthenticated />);
    await user.click(screen.getByRole('button', { name: 'Approvals' }));
    await user.click(await screen.findByRole('button', { name: 'Deny' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'it was settled elsewhere'
    );
    expect(screen.getByText('Send a mail')).toBeInTheDocument();
  });
});
