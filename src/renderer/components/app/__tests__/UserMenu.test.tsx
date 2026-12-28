/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The person's menu under the avatar: closed it draws the avatar alone;
 * opened by a click, the keyboard or the pointer coming over it, it says
 * who is signed in (the name, the handle, the email) and offers Profile,
 * Settings and, after a divider, Sign out; each entry does its one thing
 * and closes the menu; Escape closes it and gives the focus back.
 *
 * @module renderer/components/app/UserMenu.test
 */

import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '@primer/react';
import UserMenu from '../UserMenu';
import type { User } from '../../../../shared/types';

const USER: User = {
  id: 'user-123',
  uid: 'uid-123',
  firstName: 'Ada',
  lastName: 'Lovelace',
  displayName: 'Ada Lovelace',
  email: 'ada@example.com',
  avatarUrl: '',
  handle: 'ada',
};

const actions = {
  onProfile: vi.fn(),
  onSettings: vi.fn(),
  onLogout: vi.fn(),
};

/** The menu with its open state kept, as the header keeps it. */
const Host: React.FC<{ user?: User; open?: boolean }> = ({
  user = USER,
  open = false,
}) => {
  const [isOpen, setIsOpen] = useState(open);
  // Primer's overlay reads the theme.
  return (
    <ThemeProvider>
      <UserMenu
        user={user}
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        {...actions}
      />
    </ThemeProvider>
  );
};

const avatar = () => screen.getByRole('button', { name: /user menu for/i });
const entries = () =>
  screen.getAllByRole('menuitem').map(item => item.textContent);

beforeEach(() => {
  Object.values(actions).forEach(mock => mock.mockReset());
});

afterEach(() => {
  vi.useRealTimers();
});

describe('UserMenu', () => {
  it('draws the avatar alone when closed, named after the person', () => {
    render(<Host />);
    expect(avatar()).toHaveAccessibleName('User menu for Ada Lovelace');
    expect(avatar()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('is named after the handle when the person has no name', () => {
    render(<Host user={{ ...USER, displayName: '' }} />);
    expect(avatar()).toHaveAccessibleName('User menu for ada');
  });

  it('opens on a click with who is signed in, then Profile, Settings and Sign out', async () => {
    const user = userEvent.setup();
    render(<Host />);
    await user.click(avatar());
    expect(avatar()).toHaveAttribute('aria-expanded', 'true');
    const identity = within(screen.getByTestId('user-menu-identity'));
    expect(identity.getByText('Ada Lovelace')).toBeInTheDocument();
    expect(identity.getByText('@ada')).toBeInTheDocument();
    expect(identity.getByText('ada@example.com')).toBeInTheDocument();
    expect(entries()).toEqual(['Profile', 'Settings', 'Sign out']);
    // The divider sits before Sign out.
    const menu = screen.getByRole('menu');
    const order = Array.from(menu.children).map(one =>
      one.getAttribute('role') === 'menuitem' ? one.textContent : 'divider'
    );
    expect(order).toEqual(['Profile', 'Settings', 'divider', 'Sign out']);
  });

  it('leaves the email out when the person has none', () => {
    render(<Host user={{ ...USER, email: '' }} open />);
    expect(screen.queryByText('ada@example.com')).toBeNull();
    expect(screen.getByText('@ada')).toBeInTheDocument();
  });

  it('goes to Profile and closes', async () => {
    const user = userEvent.setup();
    render(<Host open />);
    await user.click(screen.getByRole('menuitem', { name: 'Profile' }));
    expect(actions.onProfile).toHaveBeenCalledTimes(1);
    expect(actions.onSettings).not.toHaveBeenCalled();
    expect(actions.onLogout).not.toHaveBeenCalled();
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('goes to Settings and closes', async () => {
    const user = userEvent.setup();
    render(<Host open />);
    await user.click(screen.getByRole('menuitem', { name: 'Settings' }));
    expect(actions.onSettings).toHaveBeenCalledTimes(1);
    expect(actions.onProfile).not.toHaveBeenCalled();
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('signs out and closes', async () => {
    const user = userEvent.setup();
    render(<Host open />);
    await user.click(screen.getByRole('menuitem', { name: 'Sign out' }));
    expect(actions.onLogout).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('draws the avatar the person chose in place of their initial, on the button and in the menu', () => {
    const { unmount } = render(<Host open />);
    expect(within(avatar()).getByRole('img')).toHaveTextContent('A');
    unmount();

    render(
      <Host
        open
        user={{
          ...USER,
          avatarIcon: '@datalayer/icons-react:SpaceInvadersAlien1Icon',
        }}
      />
    );
    const drawn = [
      within(avatar()).getByRole('img'),
      within(screen.getByTestId('user-menu-identity')).getByRole('img'),
    ];
    drawn.forEach(one => expect(one).not.toHaveTextContent('A'));
  });

  it('is reached with the keyboard: Tab comes to the avatar, Enter opens the menu, an entry is chosen with Enter', async () => {
    const user = userEvent.setup();
    render(<Host />);
    await user.tab();
    expect(avatar()).toHaveFocus();
    expect(avatar()).toHaveAttribute('aria-haspopup', 'true');
    await user.keyboard('{Enter}');
    expect(screen.getByRole('menu')).toBeInTheDocument();
    // Each entry takes the focus and answers Enter.
    const settings = screen.getByRole('menuitem', { name: 'Settings' });
    settings.focus();
    expect(settings).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(actions.onSettings).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('closes on Escape, choosing nothing', async () => {
    const user = userEvent.setup();
    render(<Host />);
    await user.click(avatar());
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(actions.onProfile).not.toHaveBeenCalled();
    expect(actions.onLogout).not.toHaveBeenCalled();
  });

  it('opens when the pointer comes over the avatar, and closes a moment after it left', () => {
    vi.useFakeTimers();
    render(<Host />);
    fireEvent.mouseEnter(avatar());
    expect(screen.getByRole('menu')).toBeInTheDocument();
    // Crossing to the menu keeps it open.
    fireEvent.mouseLeave(avatar());
    fireEvent.mouseEnter(screen.getByTestId('user-menu'));
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.getByRole('menu')).toBeInTheDocument();
    fireEvent.mouseLeave(screen.getByTestId('user-menu'));
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
