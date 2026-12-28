/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The Profile page over a stand-in for the main process: signed in it
 * says who the person is, their account, their roles, their
 * organizations and teams, and leads to the web's profile; the name is
 * changed and the header told; a refusal is said; signed out it is
 * emptied, and a read that answers after the sign-out never shows the
 * person before to the next one.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Profile from '../Profile';
import type { Profile as Person } from '../../../shared/account';

const ADA: Person = {
  uid: '01ADA',
  handle: 'ada',
  firstName: 'Ada',
  lastName: 'Lovelace',
  displayName: 'Ada Lovelace',
  email: 'ada@example.com',
  avatarUrl: '',
  avatarIcon: '',
  origin: 'github',
  memberSince: '2026-03-02T09:00:00Z',
  roles: ['platform_member', 'platform_admin'],
  organizations: [
    { uid: 'o1', handle: 'acme', name: 'Acme', organizationHandle: '' },
  ],
  teams: [
    { uid: 't1', handle: 'data', name: 'Data', organizationHandle: 'acme' },
  ],
};

const GRACE: Person = {
  ...ADA,
  uid: '01GRACE',
  handle: 'grace',
  firstName: 'Grace',
  lastName: 'Hopper',
  displayName: 'Grace Hopper',
  email: 'grace@example.com',
  roles: ['platform_member'],
  organizations: [],
  teams: [],
};

const account = { profile: vi.fn(), rename: vi.fn() };

beforeEach(() => {
  Object.values(account).forEach(mock => mock.mockReset());
  account.profile.mockResolvedValue(ADA);
  (window as unknown as { desktopAPI: unknown }).desktopAPI = {
    shell: { landing: vi.fn().mockResolvedValue('https://datalayer.ai') },
    account,
  };
});

describe('Profile', () => {
  it('says who is signed in: the name, the handle, the email, the account, the roles', async () => {
    render(<Profile isAuthenticated active />);
    const identity = within(await screen.findByTestId('profile-identity'));
    expect(
      identity.getByRole('heading', { name: 'Ada Lovelace' })
    ).toBeInTheDocument();
    expect(identity.getByText('@ada')).toBeInTheDocument();
    expect(identity.getByText('ada@example.com')).toBeInTheDocument();
    const facts = within(screen.getByTestId('profile-account'));
    expect(facts.getByText('github')).toBeInTheDocument();
    expect(facts.getByText('2 Mar 2026')).toBeInTheDocument();
    expect(facts.getByText('01ADA')).toBeInTheDocument();
    expect(facts.getByText('Platform member')).toBeInTheDocument();
    expect(facts.getByText('Platform admin')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Profile', level: 2 })
    ).toBeInTheDocument();
  });

  it('draws the avatar the person chose, before their picture and their initial, and tells the header', async () => {
    const onRead = vi.fn();
    const { rerender } = render(
      <Profile isAuthenticated active onRead={onRead} />
    );
    const identity = await screen.findByTestId('profile-identity');
    // Nothing chosen, no picture: the initial.
    expect(within(identity).getByRole('img')).toHaveTextContent('A');
    expect(onRead).toHaveBeenCalledWith(ADA);

    const chosen = {
      ...ADA,
      avatarUrl: 'https://example.com/ada.png',
      avatarIcon: '@datalayer/icons-react:SpaceInvadersAlien1Icon',
    };
    account.profile.mockResolvedValue(chosen);
    rerender(<Profile isAuthenticated active={false} onRead={onRead} />);
    rerender(<Profile isAuthenticated active onRead={onRead} />);
    await waitFor(() => expect(onRead).toHaveBeenLastCalledWith(chosen));
    const avatar = within(screen.getByTestId('profile-identity')).getByRole(
      'img'
    );
    expect(avatar).not.toHaveTextContent('A');
    expect(avatar.querySelector('img')).toBeNull();
    expect(account.profile).toHaveBeenCalledTimes(2);
  });

  it('lists the organizations and the teams, and says when there is none or they were not read', async () => {
    const { rerender } = render(<Profile isAuthenticated active />);
    const organizations = within(
      await screen.findByTestId('profile-organizations')
    );
    expect(organizations.getByText('Acme')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('profile-teams')).getByText(/acme\/data/)
    ).toBeInTheDocument();

    account.profile.mockResolvedValue({
      ...ADA,
      organizations: [],
      teams: null,
    });
    rerender(<Profile isAuthenticated active={false} />);
    rerender(<Profile isAuthenticated active />);
    expect(
      await screen.findByText('You belong to no organization.')
    ).toBeInTheDocument();
    expect(
      screen.getByText('Your organizations and teams could not be read.')
    ).toBeInTheDocument();
  });

  it('leads to the web’s profile for what the app does not change', async () => {
    render(<Profile isAuthenticated active />);
    const link = await screen.findByRole('button', { name: 'Open on the web' });
    expect(link).toHaveAttribute(
      'data-web-url',
      'https://datalayer.ai/settings/profile'
    );
  });

  it('changes the name, says it, and tells the header', async () => {
    const renamed = { ...ADA, lastName: 'Byron', displayName: 'Ada Byron' };
    account.rename.mockResolvedValue(renamed);
    const onRenamed = vi.fn();
    const user = userEvent.setup();
    render(<Profile isAuthenticated active onRenamed={onRenamed} />);
    const last = await screen.findByRole('textbox', { name: 'Last name' });
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    await user.clear(last);
    await user.type(last, 'Byron');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(account.rename).toHaveBeenCalledWith({
        firstName: 'Ada',
        lastName: 'Byron',
      })
    );
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Your name is saved.'
    );
    expect(
      screen.getByRole('heading', { name: 'Ada Byron' })
    ).toBeInTheDocument();
    expect(onRenamed).toHaveBeenCalledWith(renamed);
  });

  it('does not send an empty name, and says IAM’s refusal', async () => {
    account.rename.mockRejectedValue(
      new Error('Your name could not be saved: The last name is not accepted.')
    );
    const user = userEvent.setup();
    render(<Profile isAuthenticated active />);
    const last = await screen.findByRole('textbox', { name: 'Last name' });
    await user.clear(last);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Type a first name and a last name.'
    );
    expect(account.rename).not.toHaveBeenCalled();
    await user.type(last, 'x');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The last name is not accepted.'
    );
    expect(
      screen.getByRole('heading', { name: 'Ada Lovelace' })
    ).toBeInTheDocument();
  });

  it('says why the profile could not be read', async () => {
    account.profile.mockRejectedValue(
      new Error('Your profile could not be read (500).')
    );
    render(<Profile isAuthenticated active />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your profile could not be read (500).'
    );
  });

  it('asks nothing signed out, nor out of sight', () => {
    const { rerender } = render(<Profile isAuthenticated={false} active />);
    expect(
      screen.getByText('Sign in to Datalayer to see your profile.')
    ).toBeInTheDocument();
    rerender(<Profile isAuthenticated active={false} />);
    expect(account.profile).not.toHaveBeenCalled();
  });

  it('is emptied at sign-out, and the next person sees their own profile alone', async () => {
    const { rerender } = render(<Profile isAuthenticated active />);
    expect(
      await screen.findByRole('heading', { name: 'Ada Lovelace' })
    ).toBeInTheDocument();
    rerender(<Profile isAuthenticated={false} active />);
    expect(screen.queryByText('Ada Lovelace')).toBeNull();
    expect(screen.queryByText('ada@example.com')).toBeNull();
    expect(screen.queryByTestId('profile-identity')).toBeNull();

    // The next person's profile is still being read: nothing of Ada's.
    let answer: (person: Person) => void = () => undefined;
    account.profile.mockReturnValue(
      new Promise<Person>(resolve => {
        answer = resolve;
      })
    );
    rerender(<Profile isAuthenticated active />);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Reading your profile…'
    );
    expect(screen.queryByText('Ada Lovelace')).toBeNull();
    await act(async () => {
      answer(GRACE);
    });
    expect(
      screen.getByRole('heading', { name: 'Grace Hopper' })
    ).toBeInTheDocument();
    expect(screen.queryByText('ada@example.com')).toBeNull();
  });

  it('drops a profile that answers after the person signed out', async () => {
    let answer: (person: Person) => void = () => undefined;
    account.profile.mockReturnValueOnce(
      new Promise<Person>(resolve => {
        answer = resolve;
      })
    );
    const { rerender } = render(<Profile isAuthenticated active />);
    // Signed out while the profile is still being read.
    rerender(<Profile isAuthenticated={false} active />);
    await act(async () => {
      answer(ADA);
    });
    expect(screen.queryByText('Ada Lovelace')).toBeNull();
    // The next person, whose own profile is not read yet.
    account.profile.mockReturnValue(new Promise<Person>(() => undefined));
    rerender(<Profile isAuthenticated active />);
    await waitFor(() => expect(account.profile).toHaveBeenCalledTimes(2));
    expect(screen.queryByText('Ada Lovelace')).toBeNull();
    expect(screen.queryByTestId('profile-identity')).toBeNull();
  });

  it('drops a name saved after the person signed out', async () => {
    let answer: (person: Person) => void = () => undefined;
    account.rename.mockReturnValue(
      new Promise<Person>(resolve => {
        answer = resolve;
      })
    );
    const onRenamed = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <Profile isAuthenticated active onRenamed={onRenamed} />
    );
    const last = await screen.findByRole('textbox', { name: 'Last name' });
    await user.type(last, 'x');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    rerender(<Profile isAuthenticated={false} active onRenamed={onRenamed} />);
    await act(async () => {
      answer({ ...ADA, lastName: 'Lovelacex' });
    });
    expect(onRenamed).not.toHaveBeenCalled();
    expect(screen.queryByTestId('profile-identity')).toBeNull();
  });
});
