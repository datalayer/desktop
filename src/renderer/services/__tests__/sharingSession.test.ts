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
    getAuthState: vi.fn(),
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

const signedIn = (uid: string) => ({
  isAuthenticated: true,
  token: 'person-token',
  runUrl: SERVICES.iamUrl,
  user: { uid },
});

beforeEach(() => {
  world.setConfiguration.mockReset();
  world.services.mockReset().mockResolvedValue(SERVICES);
  world.getAuthState.mockReset().mockResolvedValue(signedIn('u1'));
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
    desktopAPI: { sharing: { services: world.services } },
    datalayerClient: { getAuthState: world.getAuthState },
  });
});

describe('the session of the Share panel', () => {
  it('gives core the services’ addresses and reads the person once, with the stand-in', async () => {
    expect(await openSharingSession()).toEqual(SERVICES);

    expect(world.setConfiguration).toHaveBeenCalledWith({
      iamUrl: SERVICES.iamUrl,
      spacerUrl: SERVICES.spacerUrl,
    });
    expect(world.whoami).toHaveBeenCalledTimes(1);
    expect(world.whoami).toHaveBeenCalledWith(LENT_TOKEN);
    expect(world.iam.state.iamUrl).toBe(SERVICES.iamUrl);
    // The person's token never reaches core's store.
    expect(JSON.stringify(world.iam.state)).not.toContain('person-token');
  });

  it('reads nothing again while the person stays signed in', async () => {
    await openSharingSession();
    await openSharingSession();
    await openSharingSession();

    expect(world.whoami).toHaveBeenCalledTimes(1);
  });

  it('reads the person again when somebody else signed in', async () => {
    await openSharingSession();
    world.getAuthState.mockResolvedValue(signedIn('u2'));
    world.whoami.mockImplementation(async (token: string) => {
      world.iam.setState({ token, user: { uid: 'u2' } });
    });

    await openSharingSession();

    expect(world.whoami).toHaveBeenCalledTimes(2);
    expect(world.iam.state.user).toEqual({ uid: 'u2' });
  });

  it('turns off the store’s credits poll and its second read of the person', async () => {
    const { refreshCredits, refreshUser } = world.iam.state as Record<
      string,
      ReturnType<typeof vi.fn>
    >;
    await openSharingSession();

    const held = world.iam.state as Record<string, () => Promise<void>>;
    await held.refreshCredits();
    await held.refreshUser();
    expect(refreshCredits).not.toHaveBeenCalled();
    expect(refreshUser).not.toHaveBeenCalled();
  });

  it('refuses signed out, and reads nothing', async () => {
    world.getAuthState.mockResolvedValue({
      isAuthenticated: false,
      token: null,
      runUrl: '',
      user: null,
    });

    await expect(openSharingSession()).rejects.toThrow(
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

    await expect(openSharingSession()).rejects.toThrow(
      'Sign in to Datalayer to share.'
    );
  });
});
