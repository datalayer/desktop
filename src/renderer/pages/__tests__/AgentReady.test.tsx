/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The Agent Ready page over a stand-in for the main process: signed out,
 * an audit on this machine still runs and its score, fixes and findings
 * are drawn; signed in, an audit on Datalayer adds the website the person
 * does not have yet and starts its audit; a refusal is said.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AgentReady from '../AgentReady';
import type { ReadyAudit, ReadySite } from '../../../shared/ready';

const AUDIT: ReadyAudit = {
  uid: 'local-1',
  place: 'local',
  url: 'http://localhost:3000',
  domain: 'localhost',
  state: 'done',
  reason: '',
  score: 61,
  scoreWithAgentServer: 88,
  grade: 'C',
  createdAt: '2026-12-15T10:00:00.000Z',
  verdict: 'Partly ready',
  summary: '',
  layers: [
    {
      key: 'discovery',
      name: 'Discovery',
      question: 'Can agents find it?',
      percent: 80,
      checks: [
        {
          id: 'llms',
          name: 'llms.txt',
          status: 'fail',
          details: 'Missing.',
          recommendation: '',
        },
      ],
    },
  ],
  fixes: [
    {
      id: 'llms',
      layer: 'discovery',
      name: 'Publish llms.txt',
      gain: 6.5,
      recommendation: 'Serve /llms.txt.',
      closedByAgentServer: true,
    },
  ],
};

const SITE: ReadySite = {
  uid: 's1',
  url: 'https://example.com',
  domain: 'example.com',
  role: 'own',
  latest: null,
};

const ready = {
  sites: vi.fn(),
  addSite: vi.fn(),
  startAudit: vi.fn(),
  audits: vi.fn(),
  audit: vi.fn(),
  localAudit: vi.fn(),
};

beforeEach(() => {
  Object.values(ready).forEach(mock => mock.mockReset());
  (window as unknown as { desktopAPI: unknown }).desktopAPI = {
    shell: { landing: vi.fn().mockResolvedValue('') },
    ready,
  };
});

describe('AgentReady', () => {
  it('audits on this machine signed out, and draws the score, the fix and the finding', async () => {
    ready.localAudit.mockResolvedValue(AUDIT);
    const user = userEvent.setup();
    render(<AgentReady isAuthenticated={false} />);
    expect(
      screen.getByRole('button', { name: 'Audit on Datalayer' })
    ).toBeDisabled();
    await user.type(
      screen.getByRole('textbox', { name: 'A website’s address' }),
      'localhost:3000'
    );
    await user.click(
      screen.getByRole('button', { name: 'Audit on this machine' })
    );
    expect(ready.localAudit).toHaveBeenCalledWith('localhost:3000');
    expect(await screen.findByLabelText('Score')).toHaveTextContent('61');
    expect(screen.getByText('88 with an Agent Server')).toBeInTheDocument();
    expect(screen.getByText('Publish llms.txt')).toBeInTheDocument();
    expect(screen.getByText('An Agent Server closes it')).toBeInTheDocument();
    expect(screen.getByText('Missing.')).toBeInTheDocument();
    expect(ready.sites).not.toHaveBeenCalled();
  });

  it('says why an audit on this machine did not run', async () => {
    ready.localAudit.mockRejectedValue(
      new Error('Datalayer Desktop needs agent on this machine.')
    );
    const user = userEvent.setup();
    render(<AgentReady isAuthenticated={false} />);
    await user.type(
      screen.getByRole('textbox', { name: 'A website’s address' }),
      'example.com'
    );
    await user.click(
      screen.getByRole('button', { name: 'Audit on this machine' })
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'needs agent on this machine'
    );
  });

  it('signed in, adds the website it does not have and starts its audit', async () => {
    ready.sites.mockResolvedValueOnce([]).mockResolvedValue([SITE]);
    ready.addSite.mockResolvedValue(SITE);
    ready.startAudit.mockResolvedValue({ uid: 'a1', state: 'running' });
    ready.audits.mockResolvedValue([]);
    const user = userEvent.setup();
    render(<AgentReady isAuthenticated />);
    expect(
      await screen.findByText(
        'No website yet: type an address above and audit it.'
      )
    ).toBeInTheDocument();
    await user.type(
      screen.getByRole('textbox', { name: 'A website’s address' }),
      'example.com'
    );
    await user.click(
      screen.getByRole('button', { name: 'Audit on Datalayer' })
    );
    await waitFor(() => expect(ready.startAudit).toHaveBeenCalledWith('s1'));
    expect(ready.addSite).toHaveBeenCalledWith('https://example.com');
    expect(
      await screen.findByRole('heading', { name: 'example.com' })
    ).toBeInTheDocument();
    expect(
      await screen.findByText('No audit of this website yet.')
    ).toBeInTheDocument();
  });
});
