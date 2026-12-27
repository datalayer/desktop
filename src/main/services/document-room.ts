/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The door of a document's room — the main process's side.
 *
 * The renderer asks (`document-room:door {uid}`); this process asks
 * Spacer's door with the token it holds and hands back the answer:
 * where the room is, the room's own token and what the person may do in
 * it. The person's token never reaches the renderer; the room's token
 * does, since the renderer holds the websocket.
 *
 * One request per call, nothing kept: the room asks again only when its
 * token has to be renewed.
 *
 * `DocumentRoomDeps` takes the token, Spacer's address and `fetch` so the
 * tests run without Electron or the network.
 *
 * @module main/services/document-room
 */

import { ipcMain } from 'electron';
import log from 'electron-log/main';
import { DEFAULT_PLANE_URLS } from '@datalayer/core/lib/config/planes';
import {
  DOCUMENT_ROOM_WORDS,
  documentRoomDoorUrl,
  documentRoomRefusalWords,
  type DocumentRoomDoorAnswer,
} from '../../shared/documentRoom';
import { IPC, readDocumentRoomUid } from '../../shared/types/ipc.types';
import { sdkBridge } from './datalayer-sdk-bridge';
import type { SignedDeps } from './signed-fetch';

/** What the door needs of the world. */
export interface DocumentRoomDeps extends SignedDeps {
  /** Spacer's address. */
  spacerUrl: () => string;
}

/** The door's own sentence for a refusal, when it gave one. */
async function detailOf(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: unknown };
    return typeof body.detail === 'string' ? body.detail : '';
  } catch {
    return '';
  }
}

/**
 * Asks the door of a document's room, as the signed-in person.
 *
 * @param deps - The token, Spacer's address, `fetch`.
 * @param uid - The document's uid.
 *
 * @returns The door's answer, or how it refused. Never throws.
 */
export async function askDocumentRoomDoor(
  deps: DocumentRoomDeps,
  uid: string
): Promise<DocumentRoomDoorAnswer> {
  const token = deps.token();
  if (!token) {
    return {
      ok: false,
      status: 401,
      message: DOCUMENT_ROOM_WORDS.signedOut,
    };
  }
  const doorUrl = documentRoomDoorUrl(deps.spacerUrl(), uid);
  let response: Response;
  try {
    response = await deps.fetch(doorUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
  } catch (error) {
    return {
      ok: false,
      status: 0,
      message: `${DOCUMENT_ROOM_WORDS.unreachable}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    };
  }
  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      message:
        (await detailOf(response)) || documentRoomRefusalWords(response.status),
    };
  }
  try {
    return { ok: true, doorUrl, door: await response.json() };
  } catch {
    return {
      ok: false,
      status: response.status,
      message: 'The door of this document did not answer a room.',
    };
  }
}

/** The app's world: the SDK bridge's token and Spacer address. */
const deps: DocumentRoomDeps = {
  token: () =>
    sdkBridge.isAuthenticated() ? sdkBridge.getConfig().token || null : null,
  spacerUrl: () =>
    sdkBridge.getConfig().spacerUrl || DEFAULT_PLANE_URLS.spacerUrl,
  fetch: (input, init) => fetch(input, init),
};

/** Registers `document-room:door`. Called once, after the app is ready. */
export function registerDocumentRoomIpc(): void {
  ipcMain.handle(IPC.documentRoomDoor, async (_event, argument: unknown) => {
    const uid = readDocumentRoomUid(argument);
    const answer = await askDocumentRoomDoor(deps, uid);
    if (!answer.ok) {
      // The status and the sentence: never the token, never the answer.
      log.warn('[Document room] the door refused:', {
        status: answer.status,
        message: answer.message,
      });
    }
    return answer;
  });
}
