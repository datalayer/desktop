/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The Share button and the panel it opens, over a stand-in for core's
 * panel and for the main process: nothing is asked until the button is
 * pressed; the panel is given the sharing address of the item, with
 * invites and links; the button says what the panel read; a space is
 * shared with people, teams and organizations; signed out is said in the
 * panel's place.
 */

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const world = vi.hoisted(() => ({
  panel: vi.fn(),
  session: vi.fn(),
  closed: vi.fn(),
}));

vi.mock(
  '@datalayer/core/lib/components/sharing/ShareAccessComponent',
  async () => {
    const { createElement } = await import('react');
    return {
      ShareAccessComponent: (props: {
        requestUrl: string;
        resourceLabel: string;
        resourceName: string;
        onExposureChange: (exposure: unknown) => void;
        onClose: () => void;
      }) => {
        world.panel(props);
        return createElement(
          'div',
          { 'data-testid': 'share-panel', 'data-url': props.requestUrl },
          createElement(
            'button',
            {
              type: 'button',
              onClick: () =>
                props.onExposureChange({
                  canManage: true,
                  shares: 2,
                  link: false,
                  public: false,
                  inherited: false,
                }),
            },
            'read the sharing'
          ),
          createElement(
            'button',
            { type: 'button', onClick: props.onClose },
            'close the panel'
          )
        );
      },
    };
  }
);
vi.mock('../../../services/sharingSession', () => ({
  openSharingSession: world.session,
}));

import ShareControl from '../ShareControl';

const DECK = { kind: 'deck' as const, uid: 'k1', name: 'Roadmap' };

// The panel is loaded on the first press: here before the first test, so
// none waits on the transform of its modules.
beforeAll(async () => {
  await import('../ShareDialog');
}, 60_000);

beforeEach(() => {
  world.closed.mockReset().mockResolvedValue(undefined);
  Object.assign(window, { desktopAPI: { sharing: { closed: world.closed } } });
  world.panel.mockReset();
  world.session.mockReset().mockResolvedValue({
    spacerUrl: 'https://spacer.example',
    iamUrl: 'https://iam.example',
  });
});

describe('ShareControl', () => {
  it('asks nothing until Share is pressed', () => {
    render(<ShareControl target={DECK} />);

    expect(screen.getByRole('button', { name: 'Share' })).toBeEnabled();
    expect(world.session).not.toHaveBeenCalled();
    expect(screen.queryByTestId('share-panel')).toBeNull();
  });

  it('opens core’s panel on the sharing of the item, with invites and links', async () => {
    const user = userEvent.setup();
    render(<ShareControl target={DECK} />);

    await user.click(screen.getByRole('button', { name: 'Share' }));

    const panel = await screen.findByTestId('share-panel');
    expect(panel.dataset.url).toBe(
      'https://spacer.example/api/spacer/v1/decks/k1/sharing'
    );
    expect(world.session).toHaveBeenCalledTimes(1);
    expect(world.session).toHaveBeenCalledWith({ kind: 'deck', uid: 'k1' });
    expect(world.closed).not.toHaveBeenCalled();
    expect(world.panel).toHaveBeenLastCalledWith(
      expect.objectContaining({
        isOpen: true,
        resourceLabel: 'Deck',
        resourceName: 'Roadmap',
        defaultAccessLevel: 'view',
        allowInvites: true,
        allowLinks: true,
      })
    );
    expect(world.panel.mock.lastCall?.[0]).not.toHaveProperty('principalKinds');
  });

  it('says on the button what the panel read, and closes the panel', async () => {
    const user = userEvent.setup();
    render(<ShareControl target={DECK} />);
    await user.click(screen.getByRole('button', { name: 'Share' }));
    await user.click(
      await screen.findByRole('button', { name: 'read the sharing' })
    );

    const button = screen.getByTestId('share-button');
    expect(button.dataset.shareExposure).toBe('Shared with 2');
    expect(button).toHaveAccessibleName(/Share.*shared with 2/);

    await user.click(screen.getByRole('button', { name: 'close the panel' }));
    expect(screen.queryByTestId('share-panel')).toBeNull();
    // What the panel said stays on the button; nothing was asked again.
    expect(screen.getByTestId('share-button').dataset.shareExposure).toBe(
      'Shared with 2'
    );
    expect(world.session).toHaveBeenCalledTimes(1);
    // The main process is told the panel closed: its sharing is signed no longer.
    expect(world.closed).toHaveBeenCalledTimes(1);
    expect(world.closed).toHaveBeenCalledWith({ kind: 'deck', uid: 'k1' });
  });

  it('shares a space with people, teams and organizations', async () => {
    const user = userEvent.setup();
    render(
      <ShareControl target={{ kind: 'space', uid: 'sp1', name: 'Finance' }} />
    );
    await user.click(screen.getByRole('button', { name: 'Share' }));

    const panel = await screen.findByTestId('share-panel');
    expect(panel.dataset.url).toBe(
      'https://spacer.example/api/spacer/v1/spaces/sp1/sharing'
    );
    expect(world.panel).toHaveBeenLastCalledWith(
      expect.objectContaining({
        resourceLabel: 'Space',
        principalKinds: ['personal', 'team', 'organization'],
      })
    );
  });

  it('says why sharing cannot be opened, in the panel’s place', async () => {
    world.session.mockRejectedValue(
      new Error('Sign in to Datalayer to share.')
    );
    const user = userEvent.setup();
    render(<ShareControl target={DECK} />);
    await user.click(screen.getByRole('button', { name: 'Share' }));

    await waitFor(() =>
      expect(screen.getByTestId('share-not-opened')).toHaveTextContent(
        'Sharing cannot be opened: Sign in to Datalayer to share.'
      )
    );
    expect(screen.queryByTestId('share-panel')).toBeNull();
  });

  it('is disabled with nothing to share', () => {
    render(<ShareControl target={undefined} />);

    expect(screen.getByRole('button', { name: 'Share' })).toBeDisabled();
  });
});
