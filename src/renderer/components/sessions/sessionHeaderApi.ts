/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Where a Datalayer session's title bar reads and changes it, in Desktop:
 * its sharing, its invites, its information and an ended session's rename
 * through the main process, which holds the token; a live session's rename on the
 * runtime that holds it (`PUT …/sessions/{uid}`), whose requests the main
 * process signs.
 *
 * @module renderer/components/sessions/sessionHeaderApi
 */

import { agentSessionsClient } from '@datalayer/agent-runtimes/lib/portable/sessions';
import { sessionInfoOf } from '@datalayer/agent-runtimes/lib/portable/sessionInfo';
import {
  checkedSessionName,
  sessionUidOf,
} from '../../../shared/sessionSharing';
import type { SessionSharingApi } from './sessionChatHeader';

/**
 * The title bar's calls for a session on Datalayer.
 *
 * @param where - The runtime that holds it, its agent's ULID, and whether it ended.
 *
 * @returns The calls `useSessionChatHeader` makes.
 */
export function desktopSessionApi(where: {
  runtimeUrl: string;
  agentUid: string;
  ended: boolean;
}): SessionSharingApi {
  const calls = window.desktopAPI.sessionSharing;
  return {
    read: calls.read,
    save: calls.save,
    invites: {
      list: calls.invites,
      invite: calls.invite,
      revoke: calls.revokeInvite,
    },
    info: async address => sessionInfoOf(await calls.info(address)),
    rename: async (address, name) => {
      if (where.ended) {
        return calls.renameEnded(address, name);
      }
      const renamed = await agentSessionsClient({
        baseUrl: where.runtimeUrl,
        agentUid: where.agentUid,
        // The main process signs the runtime's requests: none is held here.
        getAccessToken: () => undefined,
        fetch: (input, init) => window.fetch(input, init),
      }).rename(sessionUidOf(address), checkedSessionName(name));
      return renamed.name;
    },
  };
}
