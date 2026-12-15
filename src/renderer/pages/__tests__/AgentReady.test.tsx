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
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AgentReady from '../AgentReady';
import type {
  ReadyAudit,
  ReadyAuditSummary,
  ReadySite,
} from '@datalayer/agent-ready/client';

const AUDIT: ReadyAudit = {
  uid: 'local-1',
  siteUid: '',
  url: 'http://localhost:3000',
  domain: 'localhost',
  state: 'done',
  reason: '',
  score: 61,
  scoreWithAgentServer: 88,
  grade: 'C',
  trigger: 'person',
  createdAt: '2026-12-15T10:00:00.000Z',
  finishedAt: '2026-12-15T10:00:00.000Z',
  report: {
    score: 61,
    grade: 'C',
    verdict: 'Partly ready',
    summary: '',
    notes: [],
    layers: [
      {
        id: 'discovery',
        name: 'Discovery',
        question: 'Can agents find it?',
        weight: 0.3,
        percent: 80,
        checks: [
          {
            id: 'llms',
            name: 'llms.txt',
            status: 'fail',
            score: 0,
            maxScore: 1,
            details: 'Missing.',
            recommendation: '',
            estScoreGain: 6.5,
          },
        ],
      },
    ],
  },
  layers: [
    {
      key: 'discovery',
      name: 'Discovery',
      question: 'Can agents find it?',
      weight: 0.3,
      percent: 80,
    },
  ],
  fixes: [
    {
      id: 'llms',
      layer: 'discovery',
      name: 'Publish llms.txt',
      status: 'fail',
      gain: 6.5,
      recommendation: 'Serve /llms.txt.',
      bonus: false,
      specUrl: '',
      closedByAgentServer: true,
    },
  ],
};

const SITE: ReadySite = {
  uid: 's1',
  url: 'https://example.com',
  domain: 'example.com',
  role: 'own',
  target: null,
  createdAt: '2026-12-01T09:00:00Z',
  auditStartedAt: null,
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
  it('audits on this machine without asking Datalayer, and draws the score, the fix and the finding', async () => {
    ready.localAudit.mockResolvedValue(AUDIT);
    const user = userEvent.setup();
    render(<AgentReady isAuthenticated={false} section="audit" />);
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
    render(<AgentReady isAuthenticated={false} section="audit" />);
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
    const { rerender } = render(<AgentReady isAuthenticated section="audit" />);
    expect(
      screen.getByRole('heading', {
        name: 'Type a website’s address to audit it',
      })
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
    // Past audits lists the website, picked, with every audit of it.
    rerender(<AgentReady isAuthenticated section="past" />);
    expect(
      screen.getByRole('heading', { name: 'Past audits', level: 2 })
    ).toBeInTheDocument();
    expect(document.querySelector('[data-site-row="s1"]')).toBeInTheDocument();
    expect(
      await screen.findByText('No audit of this website yet.')
    ).toBeInTheDocument();
  });

  it('says so when no website was audited yet, and leads to Audit', async () => {
    ready.sites.mockResolvedValue([]);
    const onAudit = vi.fn();
    const user = userEvent.setup();
    render(<AgentReady isAuthenticated section="past" onAudit={onAudit} />);
    expect(
      await screen.findByRole('heading', { name: 'No audit yet' })
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Audit a website' }));
    expect(onAudit).toHaveBeenCalledTimes(1);
  });

  it('drops the websites that answer after the person signed out', async () => {
    let answer: (sites: ReadySite[]) => void = () => undefined;
    ready.sites.mockReturnValueOnce(
      new Promise<ReadySite[]>(resolve => {
        answer = resolve;
      })
    );
    const { rerender } = render(<AgentReady isAuthenticated section="past" />);
    // Signed out while the websites are still being read.
    rerender(<AgentReady isAuthenticated={false} section="past" />);
    await act(async () => {
      answer([SITE]);
    });
    // The next account, whose own websites are not read yet.
    ready.sites.mockReturnValue(new Promise<ReadySite[]>(() => undefined));
    rerender(<AgentReady isAuthenticated section="past" />);
    await waitFor(() => expect(ready.sites).toHaveBeenCalledTimes(2));
    expect(document.querySelector('[data-site-row="s1"]')).toBeNull();
  });

  it('keeps the report and the past audits of the website picked again', async () => {
    const summary: ReadyAuditSummary = { ...AUDIT, uid: 'a1', siteUid: 's1' };
    ready.sites.mockResolvedValue([{ ...SITE, latest: summary }]);
    ready.audits.mockResolvedValue([summary]);
    ready.audit.mockResolvedValue({ ...AUDIT, uid: 'a1', siteUid: 's1' });
    const user = userEvent.setup();
    render(<AgentReady isAuthenticated section="past" />);
    const row = await waitFor(() => {
      const found = document.querySelector('[data-site-row="s1"]');
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    await user.click(row);
    expect(await screen.findByLabelText('Score')).toHaveTextContent('61');
    expect(
      document.querySelector('[data-past-audit-row="a1"]')
    ).toBeInTheDocument();
    // Picked again: nothing is emptied, nothing is asked again.
    await user.click(row);
    expect(screen.getByLabelText('Score')).toHaveTextContent('61');
    expect(
      document.querySelector('[data-past-audit-row="a1"]')
    ).toBeInTheDocument();
    expect(ready.audits).toHaveBeenCalledTimes(1);
    expect(ready.audit).toHaveBeenCalledTimes(1);
  });

  it('says why the newest audit failed, for a website with no earlier one', async () => {
    const failed: ReadyAuditSummary = {
      ...AUDIT,
      uid: 'a2',
      siteUid: 's1',
      state: 'failed',
      reason: 'The website did not answer.',
      score: null,
      scoreWithAgentServer: null,
      grade: '',
    };
    ready.sites.mockResolvedValue([{ ...SITE, latest: failed }]);
    ready.audits.mockResolvedValue([failed]);
    const user = userEvent.setup();
    render(<AgentReady isAuthenticated section="past" />);
    const row = await waitFor(() => {
      const found = document.querySelector('[data-site-row="s1"]');
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    await user.click(row);
    expect(await screen.findByTestId('ready-latest-failed')).toHaveTextContent(
      'Failed: The website did not answer.'
    );
    expect(ready.audit).not.toHaveBeenCalled();
  });

  it('puts the caret in the address when an audit is asked for', () => {
    ready.sites.mockResolvedValue([]);
    render(
      <AgentReady
        isAuthenticated
        section="audit"
        intent={{ name: 'audit-website', asked: 1 }}
      />
    );
    expect(
      screen.getByRole('textbox', { name: 'A website’s address' })
    ).toHaveFocus();
  });
});
