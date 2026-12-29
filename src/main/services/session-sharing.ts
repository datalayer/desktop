/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * A session's sharing — the main process's side.
 *
 * The renderer asks for the sharing of the session its chat shows
 * (`session-sharing:read {address}`) and saves it from the *Share* dialog
 * (`session-sharing:save {address, sharing}`), reads its information when
 * its (i) opens (`session-info:read`) and renames it once it ended
 * (`session-rename:ended`); this process asks AI Agents
 * (and IAM for the names) with the token it holds. The token never reaches
 * the renderer. One read per session shown, one request per change: nothing
 * is kept here.
 *
 * @module main/services/session-sharing
 */

import { ipcMain } from 'electron';
import log from 'electron-log/main';
import { DEFAULT_PLANE_URLS } from '@datalayer/core/lib/config/planes';
import {
  readSessionInfo,
  readSessionSharing,
  renameEndedSession,
  saveSessionSharing,
  type SessionSharingDeps,
} from '../../shared/sessionSharing';
import {
  IPC,
  readSessionInfoAddress,
  readSessionRename,
  readSessionSharingAddress,
  readSessionSharingSave,
} from '../../shared/types/ipc.types';
import { servicesOf } from './app-chat';
import { sdkBridge } from './datalayer-sdk-bridge';

/**
 * The app's world at the time of a call: ai-agents' and IAM's addresses,
 * the token the SDK bridge holds, `fetch`.
 *
 * @returns What a read or a save needs.
 */
export function sessionSharingDeps(): SessionSharingDeps {
  const config = sdkBridge.getConfig();
  return {
    aiAgentsUrl: servicesOf().aiAgentsUrl,
    iamUrl: config.iamUrl || DEFAULT_PLANE_URLS.iamUrl,
    token: sdkBridge.isAuthenticated() ? config.token || null : null,
    me: sdkBridge.isAuthenticated()
      ? String(sdkBridge.getAuthState().user?.uid ?? '')
      : '',
    fetch: (input, init) => fetch(input, init),
  };
}

/**
 * Registers `session-sharing:read`, `session-sharing:save`,
 * `session-info:read` and `session-rename:ended`. Called once, after the
 * app is ready.
 */
export function registerSessionSharingIpc(): void {
  ipcMain.handle(IPC.sessionSharingRead, async (_event, argument: unknown) => {
    const address = readSessionSharingAddress(argument);
    const read = await readSessionSharing(sessionSharingDeps(), address);
    if (!read.ok) {
      // The sentence only: never the token.
      log.warn('[Session sharing] not read:', {
        address,
        message: read.message,
      });
    }
    return read;
  });
  ipcMain.handle(IPC.sessionSharingSave, async (_event, argument: unknown) => {
    const { address, sharing } = readSessionSharingSave(argument);
    await saveSessionSharing(sessionSharingDeps(), address, sharing);
  });
  ipcMain.handle(IPC.sessionInfoRead, async (_event, argument: unknown) =>
    readSessionInfo(sessionSharingDeps(), readSessionInfoAddress(argument))
  );
  ipcMain.handle(IPC.sessionRenameEnded, async (_event, argument: unknown) => {
    const { address, title } = readSessionRename(argument);
    return renameEndedSession(sessionSharingDeps(), address, title);
  });
}
