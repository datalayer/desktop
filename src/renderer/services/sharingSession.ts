/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * What the Share panel of `@datalayer/core` needs before it is drawn: the
 * services' addresses in core's store, and the person in its IAM store.
 *
 * The panel reads its token and its user from core's IAM store and sends
 * its requests itself. Here the store holds a stand-in in the token's
 * place (`LENT_TOKEN`): the main process puts the person's token on the
 * panel's requests as they leave (`signsSharingRequest`), and on nothing
 * else. The person is read by the store's own `refreshUserByToken`
 * (`whoami`, signed the same way).
 *
 * What it costs: one call to the main process for the addresses and one
 * for who is signed in (neither leaves the app), and one `whoami` the
 * first time the panel opens for a person — not again while they stay
 * signed in. Core's store would also read the credits every minute and
 * the person again at each address change: both are turned off here, the
 * main process holds the session and nothing in Desktop draws credits
 * from this store.
 *
 * Loaded with the panel, on its first opening: never with the app.
 *
 * @module renderer/services/sharingSession
 */

import { coreStore, iamStore } from '@datalayer/core/lib/state';
import {
  LENT_TOKEN,
  SHARING_WORDS,
  type SharingServices,
} from '../../shared/sharing';

const nothing = async (): Promise<void> => undefined;

/**
 * Makes core's stores ready for the Share panel, for the person signed in
 * now.
 *
 * @returns Spacer's and IAM's addresses.
 *
 * @throws When nobody is signed in, or IAM does not say who the person is.
 */
export async function openSharingSession(): Promise<SharingServices> {
  const [services, auth] = await Promise.all([
    window.desktopAPI.sharing.services(),
    window.datalayerClient.getAuthState(),
  ]);
  const uid = auth.isAuthenticated ? auth.user?.uid : undefined;
  if (!uid) {
    throw new Error(SHARING_WORDS.signedOut);
  }
  // No poll and no second read from this store: see the module's notes.
  iamStore.setState({ refreshCredits: nothing, refreshUser: nothing });
  coreStore.getState().setConfiguration({
    iamUrl: services.iamUrl,
    spacerUrl: services.spacerUrl,
  });
  const held = iamStore.getState();
  if (
    held.iamUrl !== services.iamUrl ||
    held.token !== LENT_TOKEN ||
    held.user?.uid !== uid
  ) {
    iamStore.setState({ iamUrl: services.iamUrl });
    await held.refreshUserByToken(LENT_TOKEN);
  }
  if (iamStore.getState().user?.uid !== uid) {
    // The store signs out on a refusal: nothing of another person stays.
    throw new Error(SHARING_WORDS.signedOut);
  }
  return services;
}
