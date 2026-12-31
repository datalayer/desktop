/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Sharing: where the sharing of each kind is kept, which requests of the
 * view the main process signs (the sharing of the item shown and the
 * panel's reads of IAM by their own methods, nothing else of either
 * service), how the token takes the
 * stand-in's place, and what the Share button says.
 */

import { describe, expect, it } from 'vitest';
import { withLentToken } from '../appChat';
import {
  exposureWords,
  LENT_TOKEN,
  sharingUrlOf,
  signsSharingRequest,
} from '../sharing';

const SERVICES = {
  spacerUrl: 'https://spacer.example/',
  iamUrl: 'https://iam.example',
};

describe('where the sharing of something is kept', () => {
  it('is the route of its kind on Spacer: a spreadsheet is shared as a document is', () => {
    const at = (kind: Parameters<typeof sharingUrlOf>[1]) =>
      sharingUrlOf(SERVICES.spacerUrl, kind, 'u 1');

    expect(at('notebook')).toBe(
      'https://spacer.example/api/spacer/v1/notebooks/u%201/sharing'
    );
    expect(at('document')).toBe(
      'https://spacer.example/api/spacer/v1/lexicals/u%201/sharing'
    );
    expect(at('spreadsheet')).toBe(at('document'));
    expect(at('deck')).toBe(
      'https://spacer.example/api/spacer/v1/decks/u%201/sharing'
    );
    expect(at('space')).toBe(
      'https://spacer.example/api/spacer/v1/spaces/u%201/sharing'
    );
  });
});

describe('the requests the main process signs for the Share panel', () => {
  const DECK = { kind: 'deck', uid: '01J' } as const;
  const signs = (
    method: string,
    url: string,
    shown: Parameters<typeof signsSharingRequest>[2] = DECK
  ) => signsSharingRequest({ url, method }, SERVICES, shown);
  /** With no panel shown. */
  const signsUnshown = (method: string, url: string) =>
    signsSharingRequest({ url, method }, SERVICES, undefined);
  const SHARING = 'https://spacer.example/api/spacer/v1/decks/01J/sharing';
  const IAM = 'https://iam.example/api/iam/v1';

  it('signs the sharing of the item shown, its invites and its links, read and changed', () => {
    expect(signs('GET', SHARING)).toBe(true);
    expect(signs('put', SHARING)).toBe(true);
    expect(signs('PATCH', SHARING)).toBe(true);
    expect(signs('POST', `${SHARING}/invites`)).toBe(true);
    expect(signs('POST', `${SHARING}/links`)).toBe(true);
    expect(signs('DELETE', `${SHARING}/links/l1`)).toBe(true);
    expect(signs('DELETE', `${SHARING}/invites/i1`)).toBe(true);
  });

  it('signs the sharing of each kind where Spacer keeps it', () => {
    for (const [kind, collection] of [
      ['notebook', 'notebooks'],
      ['document', 'lexicals'],
      ['spreadsheet', 'lexicals'],
      ['deck', 'decks'],
      ['board', 'boards'],
      ['space', 'spaces'],
    ] as const) {
      const sharing = `https://spacer.example/api/spacer/v1/${collection}/01J/sharing`;
      expect(signs('GET', sharing, { kind, uid: '01J' })).toBe(true);
      expect(signs('GET', `${sharing}/links`, { kind, uid: '01J' })).toBe(true);
    }
  });

  it('signs the sharing of no other item, and of none while no panel is shown', () => {
    expect(
      signs('GET', 'https://spacer.example/api/spacer/v1/decks/01K/sharing')
    ).toBe(false);
    expect(
      signs('PUT', 'https://spacer.example/api/spacer/v1/notebooks/01J/sharing')
    ).toBe(false);
    expect(
      signs('GET', 'https://spacer.example/api/spacer/v1/decks/01JJ/sharing')
    ).toBe(false);
    expect(signs('GET', `${SHARING}s`)).toBe(false);
    expect(signs('GET', `${SHARING}/other`)).toBe(false);
    expect(signs('GET', `${SHARING}/links/a/b`)).toBe(false);
    expect(signsUnshown('GET', SHARING)).toBe(false);
    expect(signs('OPTIONS', SHARING)).toBe(false);
  });

  it('signs the reads of IAM the panel names people with, each by its own method', () => {
    expect(signs('GET', `${IAM}/whoami`)).toBe(true);
    expect(signs('GET', `${IAM}/principals/shareable`)).toBe(true);
    expect(signs('POST', `${IAM}/principals/search`)).toBe(true);
    expect(signs('POST', `${IAM}/users/bulk`)).toBe(true);
    expect(signs('GET', `${IAM}/teams/01JTEAM`)).toBe(true);
    // Read with no item shown too: who the person is.
    expect(signsUnshown('GET', `${IAM}/whoami`)).toBe(true);
  });

  it('signs no change of IAM: a read’s route by another method is not signed', () => {
    for (const method of ['DELETE', 'PATCH', 'PUT', 'POST']) {
      expect(signs(method, `${IAM}/teams/01JTEAM`)).toBe(false);
      expect(signs(method, `${IAM}/whoami`)).toBe(false);
      expect(signs(method, `${IAM}/principals/shareable`)).toBe(false);
    }
    for (const method of ['DELETE', 'PATCH', 'PUT', 'GET']) {
      expect(signs(method, `${IAM}/principals/search`)).toBe(false);
      expect(signs(method, `${IAM}/users/bulk`)).toBe(false);
    }
  });

  it('signs nothing else of Spacer or IAM, and nothing elsewhere', () => {
    for (const url of [
      'https://spacer.example/api/spacer/v1/decks/01J',
      'https://spacer.example/api/spacer/v1/sync/deck/01J',
      'https://spacer.example/api/spacer/v1/spaces',
      'https://iam.example/api/iam/v1/usage/credits',
      'https://iam.example/api/iam/v1/users/01J',
      'https://iam.example/api/iam/v1/whoami/x',
      'https://iam.example/api/iam/v1/teams/01T/members/01U',
      'https://iam.example/api/spacer/v1/decks/01J/sharing',
      'https://spacer.example/api/iam/v1/whoami',
      'https://evil.example/api/spacer/v1/decks/01J/sharing',
      'https://spacer.example.evil.test/api/spacer/v1/decks/01J/sharing',
      'http://spacer.example/api/spacer/v1/decks/01J/sharing',
      'https://u:p@spacer.example/api/spacer/v1/decks/01J/sharing',
      'http://iam.example/api/iam/v1/whoami',
      'not a url',
    ]) {
      expect(signs('GET', url)).toBe(false);
    }
    expect(
      signsSharingRequest(
        {
          url: 'http://localhost/api/spacer/v1/decks/01J/sharing',
          method: 'GET',
        },
        { spacerUrl: 'http://localhost', iamUrl: 'http://localhost' },
        DECK
      )
    ).toBe(false);
  });
});

describe('the token lent in the stand-in’s place', () => {
  it('replaces the stand-in, an empty bearer or no header, and keeps a bearer of the view’s own', () => {
    const signed = { Authorization: 'Bearer tok' };

    expect(
      withLentToken({ Authorization: `Bearer ${LENT_TOKEN}` }, 'tok')
    ).toEqual(signed);
    expect(
      withLentToken({ authorization: `bearer ${LENT_TOKEN}`, a: 'b' }, 'tok')
    ).toEqual({ a: 'b', ...signed });
    expect(withLentToken({}, 'tok')).toEqual(signed);
    expect(withLentToken({ Authorization: 'Bearer ' }, 'tok')).toEqual(signed);
    expect(withLentToken({ Authorization: 'Bearer other' }, 'tok')).toEqual({
      Authorization: 'Bearer other',
    });
  });

  it('lends nothing signed out: the stand-in opens nothing', () => {
    const sent = { Authorization: `Bearer ${LENT_TOKEN}` };
    expect(withLentToken(sent, null)).toBe(sent);
    expect(withLentToken(sent, undefined)).toBe(sent);
  });
});

describe('what the Share button says', () => {
  const exposure = {
    canManage: true,
    shares: 0,
    link: false,
    public: false,
    inherited: false,
  };

  it('says how far it is shared, the widest first', () => {
    expect(exposureWords(exposure)).toBe('Private');
    expect(exposureWords({ ...exposure, inherited: true })).toBe(
      'Shared with its space'
    );
    expect(exposureWords({ ...exposure, shares: 3 })).toBe('Shared with 3');
    expect(exposureWords({ ...exposure, shares: 3, link: true })).toBe(
      'Anyone with the link'
    );
    expect(exposureWords({ ...exposure, link: true, public: true })).toBe(
      'Public'
    );
    expect(exposureWords({ ...exposure, canManage: false, shares: 3 })).toBe(
      'Shared with you'
    );
  });
});
