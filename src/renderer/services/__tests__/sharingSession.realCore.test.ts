/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The Share panel's session over core's real stores: IAM stands in as
 * `fetch`, answering a request the main process signs (the stand-in token
 * on one of the panel's IAM reads) and refusing every other one, as IAM
 * refuses the stand-in itself. The person signed in must be read, at the
 * first opening and at the next ones, and after a relaunch that finds the
 * stand-in left in the page's storage.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LENT_TOKEN } from '../../../shared/sharing';

const IAM = 'https://iam.example';
const SPACER = 'https://spacer.example';
const PERSON = {
  uid: 'u1',
  handle_s: 'ada',
  first_name_t: 'Ada',
  last_name_t: 'L',
};

/** The IAM reads the main process signs (`signsSharingRequest`). */
const SIGNED = [
  ['GET', /\/api\/iam\/v1\/whoami$/],
  ['GET', /\/api\/iam\/v1\/principals\/shareable$/],
] as const;

const seen: string[] = [];

const iamFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  const method = (init?.method ?? 'GET').toUpperCase();
  const headers = new Headers(init?.headers);
  const bearer = (headers.get('Authorization') ?? '').replace(
    /^Bearer\s+/i,
    ''
  );
  const path = new URL(url).pathname;
  const signed =
    bearer === LENT_TOKEN &&
    SIGNED.some(([m, r]) => m === method && r.test(path));
  seen.push(`${method} ${path} ${signed ? 'signed' : 'unsigned'}`);
  if (signed && /\/whoami$/.test(path)) {
    return new Response(JSON.stringify({ success: true, profile: PERSON }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  return new Response(
    JSON.stringify({ success: false, message: 'Unauthorized' }),
    {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    }
  );
});

beforeEach(() => {
  seen.length = 0;
  vi.stubGlobal('fetch', iamFetch);
  (window as unknown as { desktopAPI: unknown }).desktopAPI = {
    sharing: {
      services: vi.fn(async () => ({ iamUrl: IAM, spacerUrl: SPACER })),
    },
    account: {
      identity: vi.fn(async () => ({
        signedIn: true,
        person: {
          uid: 'u1',
          displayName: 'Ada L',
          handle: 'ada',
          email: '',
          avatarUrl: '',
        },
      })),
    },
  };
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const settle = () => new Promise(resolve => setTimeout(resolve, 50));

describe('openSharingSession over core’s stores', () => {
  it('reads the person at the first opening and at the next ones, and after a relaunch', async () => {
    window.localStorage.clear();
    vi.resetModules();
    const first = await import('../sharingSession');
    await settle();
    await expect(
      first.openSharingSession({ kind: 'deck', uid: 'k1' })
    ).resolves.toEqual({
      iamUrl: IAM,
      spacerUrl: SPACER,
    });
    await settle();
    await expect(
      first.openSharingSession({ kind: 'deck', uid: 'k1' })
    ).resolves.toBeTruthy();

    // A relaunch: the modules load again; the page's storage stays.
    vi.resetModules();
    const again = await import('../sharingSession');
    await settle();
    await expect(
      again.openSharingSession({ kind: 'deck', uid: 'k1' })
    ).resolves.toBeTruthy();
    // Nothing core's store does on its own afterwards signs the person out:
    // the panel's own requests carry the stand-in only while it holds them.
    await settle();
    const { iamStore } = await import('@datalayer/core/lib/state');
    expect(iamStore.getState().user?.uid).toBe('u1');
    expect(iamStore.getState().token).toBe(LENT_TOKEN);
  }, 120000);
});
