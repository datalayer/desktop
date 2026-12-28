/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The account, pure: the person as IAM's `whoami` says them, their
 * organizations and teams among the principals they share with, the names
 * a person may send, and how a role and a day are said.
 */

import { describe, expect, it } from 'vitest';
import {
  ACCOUNT_WEB_LINKS,
  daySaid,
  groupsOf,
  identityOf,
  namesAsked,
  profileOf,
  roleSaid,
  SETTING_SWITCHES,
} from '../account';

const WHOAMI = {
  success: true,
  profile: {
    uid: '01ADA',
    handle_s: 'ada',
    first_name_t: 'Ada',
    last_name_t: 'Lovelace',
    email_s: 'ada@example.com',
    avatar_url_s: 'https://example.com/ada.png',
    avatar_icon_s: '@datalayer/icons-react:SpaceInvadersAlien1Icon',
    origin_s: 'github',
    join_ts_dt: '2026-03-02T09:00:00Z',
    creation_ts_dt: '2026-03-01T09:00:00Z',
    roles_ss: ['platform_member', '', 7, 'platform_admin'],
  },
};

describe('the person', () => {
  it('is read from whoami: names, handle, email, picture, origin, since when, roles', () => {
    expect(profileOf(WHOAMI)).toEqual({
      uid: '01ADA',
      handle: 'ada',
      firstName: 'Ada',
      lastName: 'Lovelace',
      displayName: 'Ada Lovelace',
      email: 'ada@example.com',
      avatarUrl: 'https://example.com/ada.png',
      avatarIcon: '@datalayer/icons-react:SpaceInvadersAlien1Icon',
      origin: 'github',
      memberSince: '2026-03-02T09:00:00Z',
      roles: ['platform_member', 'platform_admin'],
      organizations: null,
      teams: null,
    });
  });

  it('is named by the handle with no name, and says nothing IAM does not', () => {
    const person = profileOf({ profile: { uid: 'u', handle_s: 'ada' } });
    expect(person.displayName).toBe('ada');
    expect(person.email).toBe('');
    expect(person.avatarIcon).toBe('');
    expect(person.origin).toBe('');
    expect(person.memberSince).toBe('');
    expect(person.roles).toEqual([]);
  });

  it('is refused when IAM answers without a profile', () => {
    expect(() => profileOf({ success: true })).toThrow(
      'IAM answered without a profile.'
    );
    expect(() => profileOf(null)).toThrow('IAM answered without a profile.');
  });
});

describe('who is signed in, as the renderer is answered', () => {
  const user = {
    uid: '01ADA',
    firstName: 'Ada',
    lastName: 'Lovelace',
    displayName: 'ada-l',
    handle: 'ada',
    email: 'ada@example.com',
    avatarUrl: 'https://example.com/ada.png',
    emoji: '',
  };

  it('is the person and nothing else: never the token of the session', () => {
    const identity = identityOf({
      isAuthenticated: true,
      user,
      token: 'person-token',
      runUrl: 'https://iam.example',
    } as Parameters<typeof identityOf>[0]);

    expect(identity).toEqual({
      signedIn: true,
      person: {
        uid: '01ADA',
        displayName: 'Ada Lovelace',
        handle: 'ada',
        email: 'ada@example.com',
        avatarUrl: 'https://example.com/ada.png',
      },
    });
    expect(JSON.stringify(identity)).not.toContain('person-token');
  });

  it('names the person by their display name with no first or last name', () => {
    expect(
      identityOf({
        isAuthenticated: true,
        user: { ...user, firstName: '', lastName: '' },
      }).person?.displayName
    ).toBe('ada-l');
  });

  it('is nobody signed out, or with no uid', () => {
    const nobody = { signedIn: false, person: null };
    expect(identityOf({ isAuthenticated: false, user })).toEqual(nobody);
    expect(identityOf({ isAuthenticated: true, user: null })).toEqual(nobody);
    expect(
      identityOf({ isAuthenticated: true, user: { ...user, uid: '' } })
    ).toEqual(nobody);
  });
});

describe('the organizations and the teams', () => {
  it('are the principals of those kinds, the person and the agents left out', () => {
    expect(
      groupsOf({
        principals: [
          { kind: 'user', uid: 'u', handle: 'ada' },
          { kind: 'organization', uid: 'o1', handle: 'acme', name: 'Acme' },
          {
            kind: 'team',
            uid: 't1',
            handle: 'data',
            name: '',
            organization_handle: 'acme',
          },
          { kind: 'agent', uid: 'a1', handle: 'desk' },
          null,
        ],
      })
    ).toEqual({
      organizations: [
        { uid: 'o1', handle: 'acme', name: 'Acme', organizationHandle: '' },
      ],
      teams: [
        { uid: 't1', handle: 'data', name: 'data', organizationHandle: 'acme' },
      ],
    });
  });

  it('are none when the answer lists nothing', () => {
    expect(groupsOf({})).toEqual({ organizations: [], teams: [] });
    expect(groupsOf(undefined)).toEqual({ organizations: [], teams: [] });
  });
});

describe('the names a person sends', () => {
  it('are trimmed', () => {
    expect(namesAsked({ firstName: ' Ada ', lastName: 'Lovelace ' })).toEqual({
      ok: true,
      names: { firstName: 'Ada', lastName: 'Lovelace' },
    });
  });

  it('are refused empty or too long', () => {
    expect(namesAsked({ firstName: '', lastName: 'Lovelace' })).toEqual({
      ok: false,
      sentence: 'Type a first name and a last name.',
    });
    expect(
      namesAsked({ firstName: 'A'.repeat(61), lastName: 'Lovelace' })
    ).toEqual({ ok: false, sentence: 'A name is at most 60 characters.' });
  });
});

describe('the words', () => {
  it('say a role and a day', () => {
    expect(roleSaid('platform_member')).toBe('Platform member');
    expect(roleSaid('admin')).toBe('Admin');
    expect(daySaid('2026-03-02T09:00:00Z')).toBe('2 Mar 2026');
    expect(daySaid('')).toBe('');
    expect(daySaid('not a date')).toBe('');
  });

  it('name the switches of the settings file and the account’s pages on the web', () => {
    expect([...SETTING_SWITCHES]).toEqual([
      'approvalNotifications',
      'attentionSound',
    ]);
    expect(ACCOUNT_WEB_LINKS.map(link => link.path)).toEqual([
      '/settings/identity-providers',
      '/settings/api-keys',
      '/settings/secrets',
      '/settings/organizations',
      '/settings/plans',
    ]);
  });
});
