/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The Agent Server page over a stand-in for the main process: signed out
 * it asks nothing; signed in it reads the section the sidebar shows; a
 * waiting call is allowed through `server:resolve` and the list is read
 * again; a refusal is said; the list follows what the main process tells;
 * the notification is switched off on Approvals; *Add a website…* puts
 * the caret in the address.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AgentServer from '../AgentServer';
import type { ShieldHold } from '@datalayer/agent-server/client';

const HOLD: ShieldHold = {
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

const settings = {
  approvalNotifications: vi.fn(),
  setApprovalNotifications: vi.fn(),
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
    settings,
  };
  // Primer's switch announces its state through a `live-region` element the
  // test DOM does not upgrade: its one method stands in.
  (
    HTMLElement.prototype as unknown as { announceFromElement: () => unknown }
  ).announceFromElement = () =>
    Object.assign(Promise.resolve(), { cancel: () => undefined });
  settings.approvalNotifications.mockReset().mockResolvedValue(true);
  settings.setApprovalNotifications.mockReset().mockResolvedValue(undefined);
});

describe('AgentServer', () => {
  it('asks nothing signed out', async () => {
    render(<AgentServer isAuthenticated={false} section="traffic" />);
    expect(
      await screen.findByText(
        'Sign in to Datalayer to see what reaches your agents.'
      )
    ).toBeInTheDocument();
    expect(server.traffic).not.toHaveBeenCalled();
  });

  it('reads the traffic first, and says when nothing reached the agents', async () => {
    const { rerender } = render(
      <AgentServer isAuthenticated section="traffic" />
    );
    expect(
      await screen.findByText(
        'No request reached your published agents in this period.'
      )
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Traffic' })
    ).toBeInTheDocument();
    expect(server.traffic).toHaveBeenCalledTimes(1);
    expect(server.approvals).not.toHaveBeenCalled();

    // The sidebar shows another section: that one is read.
    server.approvals.mockResolvedValue([]);
    rerender(<AgentServer isAuthenticated section="approvals" />);
    expect(
      await screen.findByRole('heading', { name: 'Nothing waits for you' })
    ).toBeInTheDocument();
    expect(server.approvals).toHaveBeenCalledTimes(1);
  });

  it('drops what answers after the person signed out', async () => {
    let answer: (holds: ShieldHold[]) => void = () => undefined;
    server.approvals.mockReturnValueOnce(
      new Promise<ShieldHold[]>(resolve => {
        answer = resolve;
      })
    );
    const { rerender } = render(
      <AgentServer isAuthenticated section="approvals" />
    );
    // Signed out while the approvals are still being read.
    rerender(<AgentServer isAuthenticated={false} section="approvals" />);
    await act(async () => {
      answer([HOLD]);
    });
    // The next account, whose own approvals are not read yet.
    server.approvals.mockReturnValue(
      new Promise<ShieldHold[]>(() => undefined)
    );
    rerender(<AgentServer isAuthenticated section="approvals" />);
    await waitFor(() => expect(server.approvals).toHaveBeenCalledTimes(2));
    expect(screen.queryByText('Send a mail')).toBeNull();
  });

  it('allows a waiting call, says it, and reads the list again', async () => {
    server.approvals.mockResolvedValueOnce([HOLD]).mockResolvedValueOnce([]);
    server.resolve.mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<AgentServer isAuthenticated section="approvals" />);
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
      await screen.findByText('Nothing waits for you')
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
    render(<AgentServer isAuthenticated section="approvals" />);
    await user.click(await screen.findByRole('button', { name: 'Deny' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'it was settled elsewhere'
    );
    expect(screen.getByText('Send a mail')).toBeInTheDocument();
  });

  it('follows the calls the main process tells of', async () => {
    server.approvals.mockResolvedValue([]);
    const { rerender } = render(
      <AgentServer isAuthenticated section="approvals" waiting={null} />
    );
    expect(
      await screen.findByText('Nothing waits for you')
    ).toBeInTheDocument();
    rerender(
      <AgentServer isAuthenticated section="approvals" waiting={[HOLD]} />
    );
    expect(await screen.findByText('Send a mail')).toBeInTheDocument();
  });

  it('turns the notification off on Approvals, and back on when that is refused', async () => {
    server.approvals.mockResolvedValue([]);
    const user = userEvent.setup();
    render(<AgentServer isAuthenticated section="approvals" />);
    const toggle = await screen.findByRole('button', {
      name: /Notify me when a call waits for approval/,
    });
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await user.click(toggle);
    expect(settings.setApprovalNotifications).toHaveBeenCalledWith(false);
    expect(toggle).toHaveAttribute('aria-pressed', 'false');

    settings.setApprovalNotifications.mockRejectedValue(
      new Error('The settings could not be written.')
    );
    await user.click(toggle);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The settings could not be written.'
    );
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
  });

  it('puts the caret in the address when a website is to be added', async () => {
    server.sites.mockResolvedValue([]);
    render(
      <AgentServer
        isAuthenticated
        section="websites"
        intent={{ name: 'add-website', asked: 1 }}
      />
    );
    expect(
      await screen.findByRole('heading', { name: 'No website yet' })
    ).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /address/i })).toHaveFocus();
  });
});
