/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Sharing: where the sharing of each kind is kept, which requests of the
 * view the main process signs (the sharing of one item and the panel's
 * reads of IAM, nothing else of either service), how the token takes the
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
  const signs = (url: string) => signsSharingRequest(url, SERVICES);

  it('signs the sharing of one item, its invites and its links', () => {
    for (const collection of ['notebooks', 'lexicals', 'decks', 'spaces']) {
      const sharing = `https://spacer.example/api/spacer/v1/${collection}/01J/sharing`;
      expect(signs(sharing)).toBe(true);
      expect(signs(`${sharing}/invites`)).toBe(true);
      expect(signs(`${sharing}/links`)).toBe(true);
      expect(signs(`${sharing}/links/l1`)).toBe(true);
    }
  });

  it('signs the reads of IAM the panel names people with', () => {
    for (const path of [
      'whoami',
      'principals/shareable',
      'principals/search',
      'users/bulk',
      'teams/01JTEAM',
    ]) {
      expect(signs(`https://iam.example/api/iam/v1/${path}`)).toBe(true);
    }
  });

  it('signs nothing else of Spacer or IAM, and nothing elsewhere', () => {
    for (const url of [
      'https://spacer.example/api/spacer/v1/notebooks/01J',
      'https://spacer.example/api/spacer/v1/notebooks/01J/sharing/other',
      'https://spacer.example/api/spacer/v1/sync/notebook/01J',
      'https://spacer.example/api/spacer/v1/spaces',
      'https://iam.example/api/iam/v1/usage/credits',
      'https://iam.example/api/iam/v1/users/01J',
      'https://iam.example/api/spacer/v1/notebooks/01J/sharing',
      'https://spacer.example/api/iam/v1/whoami',
      'https://evil.example/api/spacer/v1/notebooks/01J/sharing',
      'https://spacer.example.evil.test/api/spacer/v1/notebooks/01J/sharing',
      'http://spacer.example/api/spacer/v1/notebooks/01J/sharing',
      'https://u:p@spacer.example/api/spacer/v1/notebooks/01J/sharing',
      'not a url',
    ]) {
      expect(signs(url)).toBe(false);
    }
    expect(
      signsSharingRequest(
        'http://localhost/api/spacer/v1/notebooks/01J/sharing',
        { spacerUrl: 'http://localhost', iamUrl: 'http://localhost' }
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
