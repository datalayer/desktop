/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * What the Share panel is given before it is drawn, over stand-ins for
 * core's stores and the main process: the services' addresses in core's
 * store, the person read once by the IAM store with the stand-in in the
 * token's place, nothing read again while they stay signed in, the
 * store's credits poll and second read turned off, and signed out said.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

const world = vi.hoisted(() => {
  const iam = {
    state: {} as Record<string, unknown>,
    getState: () => iam.state,
    setState: (change: Record<string, unknown>) => {
      iam.state = { ...iam.state, ...change };
    },
  };
  const setConfiguration = vi.fn();
  return {
    iam,
    setConfiguration,
    core: { getState: () => ({ setConfiguration }) },
    whoami: vi.fn(),
    services: vi.fn(),
    identity: vi.fn(),
  };
});

vi.mock('@datalayer/core/lib/state', () => ({
  coreStore: world.core,
  iamStore: world.iam,
}));

import { LENT_TOKEN } from '../../../shared/sharing';
import { openSharingSession } from '../sharingSession';

const SERVICES = {
  spacerUrl: 'https://spacer.example',
  iamUrl: 'https://iam.example',
};

const DECK = { kind: 'deck', uid: 'k1' } as const;

const signedIn = (uid: string) => ({
  signedIn: true,
  person: { uid, displayName: '', handle: '', email: '', avatarUrl: '' },
});

beforeEach(() => {
  world.setConfiguration.mockReset();
  world.services.mockReset().mockResolvedValue(SERVICES);
  world.identity.mockReset().mockResolvedValue(signedIn('u1'));
  // As core's store: the person is who IAM says the token is.
  world.whoami.mockReset().mockImplementation(async (token: string) => {
    world.iam.setState({ token, user: { uid: 'u1' } });
  });
  world.iam.state = {
    iamUrl: 'https://core1.datalayer.run',
    token: undefined,
    user: undefined,
    refreshCredits: vi.fn(),
    refreshUser: vi.fn(),
    refreshUserByToken: world.whoami,
  };
  Object.assign(window, {
    desktopAPI: {
      sharing: { services: world.services },
      account: { identity: world.identity },
    },
  });
});

describe('the session of the Share panel', () => {
  it('gives core the services’ addresses and reads the person once, with the stand-in', async () => {
    // As the panel's target: only its kind and uid are told.
    const roadmap = { ...DECK, name: 'Roadmap' };
    expect(await openSharingSession(roadmap)).toEqual(SERVICES);

    // The main process is told the item, by kind and uid, in the one call.
    expect(world.services).toHaveBeenCalledTimes(1);
    expect(world.services).toHaveBeenCalledWith(DECK);
    expect(world.identity).toHaveBeenCalledTimes(1);

    expect(world.setConfiguration).toHaveBeenCalledWith({
      iamUrl: SERVICES.iamUrl,
      spacerUrl: SERVICES.spacerUrl,
    });
    expect(world.whoami).toHaveBeenCalledTimes(1);
    expect(world.whoami).toHaveBeenCalledWith(LENT_TOKEN);
    expect(world.iam.state.iamUrl).toBe(SERVICES.iamUrl);
    // The store holds the stand-in: no token was answered to hold.
    expect(world.iam.state.token).toBe(LENT_TOKEN);
  });

  it('reads nothing again while the person stays signed in', async () => {
    await openSharingSession(DECK);
    await openSharingSession(DECK);
    await openSharingSession(DECK);

    expect(world.whoami).toHaveBeenCalledTimes(1);
  });

  it('reads the person again when somebody else signed in', async () => {
    await openSharingSession(DECK);
    world.identity.mockResolvedValue(signedIn('u2'));
    world.whoami.mockImplementation(async (token: string) => {
      world.iam.setState({ token, user: { uid: 'u2' } });
    });

    await openSharingSession(DECK);

    expect(world.whoami).toHaveBeenCalledTimes(2);
    expect(world.iam.state.user).toEqual({ uid: 'u2' });
  });

  it('turns off the store’s credits poll and its second read of the person', async () => {
    const { refreshCredits, refreshUser } = world.iam.state as Record<
      string,
      ReturnType<typeof vi.fn>
    >;
    await openSharingSession(DECK);

    const held = world.iam.state as Record<string, () => Promise<void>>;
    await held.refreshCredits();
    await held.refreshUser();
    expect(refreshCredits).not.toHaveBeenCalled();
    expect(refreshUser).not.toHaveBeenCalled();
  });

  it('refuses signed out, and reads nothing', async () => {
    world.identity.mockResolvedValue({ signedIn: false, person: null });

    await expect(openSharingSession(DECK)).rejects.toThrow(
      'Sign in to Datalayer to share.'
    );
    expect(world.whoami).not.toHaveBeenCalled();
    expect(world.setConfiguration).not.toHaveBeenCalled();
  });

  it('refuses when IAM does not say the person is who is signed in', async () => {
    // As core's store on a refusal: signed out.
    world.whoami.mockImplementation(async () => {
      world.iam.setState({ token: undefined, user: undefined });
    });

    await expect(openSharingSession(DECK)).rejects.toThrow(
      'Sign in to Datalayer to share.'
    );
  });
});
