/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Home over a stand-in for the main process: the score today beside the
 * score with Agent Server, the steps with the next one's button, the
 * traffic, what waits, and the three products; a reading refused leaves
 * its own part saying so; nothing is asked signed out or out of sight.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { getColorPalette } from '@datalayer/primer-addons';
import Home, { type HomeProps } from '../Home';
import { productInksOf, RING_STEP_OF } from '../../navigation/ring';
import { useThemeStore } from '../../theme/themeStore';

// The agents and sessions block has its own test: Home's are the figures.
vi.mock('../../components/home/AgentsAndSessions', () => ({
  default: () => <section data-testid="home-agents" />,
}));

const api = {
  readySites: vi.fn(),
  deployments: vi.fn(),
  serverSites: vi.fn(),
  traffic: vi.fn(),
};

const SITE = {
  uid: 's1',
  url: 'https://example.com',
  domain: 'example.com',
  role: 'own',
  latest: {
    uid: 'a1',
    siteUid: 's1',
    url: 'https://example.com',
    domain: 'example.com',
    state: 'done',
    reason: '',
    score: 61,
    scoreWithAgentServer: 88,
    grade: 'C',
    createdAt: '2026-12-14T10:00:00.000Z',
  },
};

const TRAFFIC = {
  days: 30,
  until: '2026-12-15',
  perDay: [
    { day: '2026-12-14', turns: 4 },
    { day: '2026-12-15', turns: 8 },
  ],
  last7: { turns: 12, sessions: 3, stopped: 0, refused: 1 },
  agents: [],
  latest: [],
};

const props: HomeProps = {
  isAuthenticated: true,
  active: true,
  waiting: 0,
  onPlace: vi.fn(),
  onProduct: vi.fn(),
  // The files' card has its own test.
  files: null,
  onNewFile: vi.fn(),
};

beforeEach(() => {
  Object.values(api).forEach(mock => mock.mockReset());
  api.readySites.mockResolvedValue([SITE]);
  api.deployments.mockResolvedValue([]);
  api.serverSites.mockResolvedValue([]);
  api.traffic.mockResolvedValue(TRAFFIC);
  (window as unknown as { desktopAPI: unknown }).desktopAPI = {
    ready: { sites: api.readySites },
    apps: { deployments: api.deployments },
    server: { sites: api.serverSites, traffic: api.traffic },
  };
});

describe('Home', () => {
  it('offers a new artifact among the page actions, out of the sessions card', async () => {
    const onNewFile = vi.fn();
    render(<Home {...props} isAuthenticated={false} onNewFile={onNewFile} />);
    const button = screen.getByRole('button', { name: 'New document' });
    expect(screen.getByTestId('home-agents')).not.toContainElement(button);
    await userEvent.click(button);
    expect(onNewFile).toHaveBeenCalledWith('docs');
  });

  it('asks nothing signed out, nor out of sight', () => {
    const { rerender } = render(<Home {...props} isAuthenticated={false} />);
    rerender(<Home {...props} active={false} />);
    expect(api.readySites).not.toHaveBeenCalled();
    expect(api.traffic).not.toHaveBeenCalled();
  });

  it('drops what answers after the person signed out, and shows the next account its own', async () => {
    let answer: (sites: unknown[]) => void = () => undefined;
    api.readySites.mockReturnValueOnce(
      new Promise<unknown[]>(resolve => {
        answer = resolve;
      })
    );
    const { rerender } = render(<Home {...props} />);
    // Signed out while the websites are still being read.
    rerender(<Home {...props} isAuthenticated={false} />);
    await act(async () => {
      answer([SITE]);
    });
    const score = within(screen.getByTestId('home-score'));
    expect(score.queryByText('61')).toBeNull();
    // The next account, with no website: nothing of the one before.
    api.readySites.mockResolvedValue([]);
    rerender(<Home {...props} />);
    expect(await score.findByText('Not measured yet')).toBeInTheDocument();
    expect(score.queryByText('61')).toBeNull();
  });

  it('shows the score today beside the score with Agent Server', async () => {
    render(<Home {...props} />);
    const score = within(await screen.findByTestId('home-score'));
    expect(await score.findByText('61')).toBeInTheDocument();
    expect(score.getByText('88')).toBeInTheDocument();
    expect(score.getByText('+27 points')).toBeInTheDocument();
    expect(
      score.getByText('example.com · measured 14 Dec 2026')
    ).toBeInTheDocument();
  });

  it('lists the steps, the next one with its button', async () => {
    const onPlace = vi.fn();
    const user = userEvent.setup();
    render(<Home {...props} onPlace={onPlace} />);
    const setup = within(screen.getByTestId('home-setup'));
    expect(await setup.findByText('1 of 3 done')).toBeInTheDocument();
    const states = Array.from(
      document.querySelectorAll('[data-setup-step]')
    ).map(step => [
      step.getAttribute('data-setup-step'),
      step.getAttribute('data-state'),
    ]);
    expect(states).toEqual([
      ['measure', 'done'],
      ['publish', 'todo'],
      ['website', 'todo'],
    ]);
    expect(setup.getAllByRole('button')).toHaveLength(1);
    await user.click(setup.getByRole('button', { name: 'Open your agents' }));
    expect(onPlace).toHaveBeenCalledWith('studio/agents', undefined);
  });

  it('offers the audit when no website is measured', async () => {
    api.readySites.mockResolvedValue([]);
    const onPlace = vi.fn();
    const user = userEvent.setup();
    render(<Home {...props} onPlace={onPlace} />);
    const score = within(screen.getByTestId('home-score'));
    expect(await score.findByText('Not measured yet')).toBeInTheDocument();
    await user.click(score.getByRole('button', { name: 'Audit a website' }));
    expect(onPlace).toHaveBeenCalledWith('ready/audit', 'audit-website');
  });

  it('draws the ring below the agents and sessions, each step opening its product in the app', async () => {
    const onProduct = vi.fn();
    const user = userEvent.setup();
    render(<Home {...props} onProduct={onProduct} />);
    const ring = screen.getByTestId('home-ring');
    expect(ring).toHaveAccessibleName(
      'Ready, Studio, Serve: one loop around your agent'
    );
    // After the agents and sessions, before the score.
    expect(
      ring.compareDocumentPosition(screen.getByTestId('home-agents')) &
        Node.DOCUMENT_POSITION_PRECEDING
    ).toBeTruthy();
    expect(
      ring.compareDocumentPosition(screen.getByTestId('home-score')) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();

    const drawing = ring.querySelector('[data-agents-ring]');
    expect(drawing).toHaveAttribute('data-agents-ring', 'all');
    expect(drawing?.querySelector('[data-agents-ring-marker]')).not.toBeNull();
    const steps = Array.from(drawing?.querySelectorAll('a[data-step]') ?? []);
    expect(steps.map(step => step.getAttribute('data-step'))).toEqual([
      'ready',
      'studio',
      'serve',
    ]);
    for (const step of steps) {
      // A link the app answers itself: never followed.
      const followed = !step.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true })
      );
      expect(followed).toBe(true);
    }
    expect(onProduct.mock.calls.map(([product]) => product)).toEqual([
      'ready',
      'studio',
      'server',
    ]);

    onProduct.mockClear();
    const said = within(ring);
    expect(
      Array.from(ring.querySelectorAll('[data-ring-step]')).map(step =>
        step.getAttribute('data-ring-step')
      )
    ).toEqual(['ready', 'studio', 'server']);
    await user.click(
      said.getByRole('button', { name: 'Serve · Agent Server' })
    );
    expect(onProduct).toHaveBeenCalledWith('server');
    expect(
      said.getByText('Then back to Ready: what you serve is measured again.')
    ).toBeInTheDocument();
  });

  it('says each product in the colour of its step on the ring', () => {
    useThemeStore.setState({ colorMode: 'dark', theme: 'agent' });
    render(<Home {...props} />);
    const inks = productInksOf(getColorPalette('agent', 'dark'));
    expect(new Set(Object.values(inks)).size).toBe(3);
    for (const product of ['ready', 'studio', 'server'] as const) {
      const stroke = document
        .querySelector(
          `a[data-step="${RING_STEP_OF[product]}"] circle[fill="none"]`
        )
        ?.getAttribute('stroke');
      expect(stroke).toBe(inks[product]);
    }
  });

  it('shows the traffic and each product’s own line', async () => {
    const onProduct = vi.fn();
    const user = userEvent.setup();
    render(<Home {...props} onProduct={onProduct} />);
    const traffic = within(screen.getByTestId('home-traffic'));
    expect(await traffic.findByText('Requests, 7 days')).toBeInTheDocument();
    expect(
      traffic.getByRole('img', { name: 'Requests a day, the last 30 days' })
    ).toBeInTheDocument();
    expect(
      document.querySelector('[data-product-line="server"]')
    ).toHaveTextContent('12 requests in 7 days');
    expect(
      document.querySelector('[data-product-line="ready"]')
    ).toHaveTextContent('1 website');
    await user.click(
      document.querySelector('[data-product-card="server"]') as HTMLElement
    );
    expect(onProduct).toHaveBeenCalledWith('server');
  });

  it('says first what waits for an approval, and leads to it', async () => {
    const onPlace = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(<Home {...props} onPlace={onPlace} />);
    expect(screen.queryByTestId('home-waiting')).toBeNull();
    rerender(<Home {...props} onPlace={onPlace} waiting={2} />);
    const waiting = within(screen.getByTestId('home-waiting'));
    expect(
      waiting.getByText('2 calls wait for your approval.')
    ).toBeInTheDocument();
    await user.click(waiting.getByRole('button', { name: 'Open approvals' }));
    expect(onPlace).toHaveBeenCalledWith('server/approvals');
  });

  it('leaves a part that was refused saying so, the rest drawn', async () => {
    api.traffic.mockRejectedValue(new Error('refused'));
    api.deployments.mockRejectedValue(new Error('refused'));
    render(<Home {...props} />);
    expect(
      await within(screen.getByTestId('home-traffic')).findByText(
        'Could not be read'
      )
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId('home-score')).getByText('61')
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId('home-setup')).getByText(
        '1 of 3 done; some could not be checked.'
      )
    ).toBeInTheDocument();
  });
});
