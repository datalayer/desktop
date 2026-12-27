/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The room of a space's document: what the main process answers the
 * renderer when it asked Spacer's door.
 *
 * A document of a space is edited with others in a `document` room of
 * `@datalayer/loro-sync`. Its door is
 * `GET <spacer>/api/spacer/v1/sync/document/<uid>`, asked with the person's
 * token: it answers `{endpoint, kind, token, access}`, the token being the
 * room's own (short lived, good for that room only). The main process asks
 * the door, since it holds the person's token; the renderer is handed the
 * door's answer and joins the room itself, with the room's token.
 *
 * Pure: no Electron, no React.
 *
 * @module shared/documentRoom
 */

/** What the door answered, or how it refused. */
export type DocumentRoomDoorAnswer =
  | {
      ok: true;
      /** Where the door was asked: a relative `endpoint` is on its host. */
      doorUrl: string;
      /** The door's answer, as it came: the renderer checks it. */
      door: unknown;
    }
  | {
      ok: false;
      /** The HTTP status; 401 when nobody is signed in, 0 when unreachable. */
      status: number;
      /** Why, in a sentence. */
      message: string;
    };

/** The door of a document's room. */
export const documentRoomDoorUrl = (spacerUrl: string, uid: string): string =>
  `${spacerUrl.replace(
    /\/+$/,
    ''
  )}/api/spacer/v1/sync/document/${encodeURIComponent(uid)}`;

/** The words of a refusal the door did not put in a sentence itself. */
export const DOCUMENT_ROOM_WORDS = {
  signedOut: 'Sign in to Datalayer to open this document.',
  forbidden: 'You do not have access to this document.',
  missing:
    'This document does not exist any more, or cannot be edited with others.',
  unreachable: 'The room of this document cannot be reached',
} as const;

/** A refusal's sentence, when the door gave none. */
export const documentRoomRefusalWords = (status: number): string => {
  switch (status) {
    case 401:
      return DOCUMENT_ROOM_WORDS.signedOut;
    case 403:
      return DOCUMENT_ROOM_WORDS.forbidden;
    case 404:
      return DOCUMENT_ROOM_WORDS.missing;
    default:
      return `The room of this document was refused (${status}).`;
  }
};

/**
 * The websocket origin of a service's HTTPS address (`https://host` →
 * `wss://host`), or `""` for anything else: what the window's
 * `connect-src` names for the rooms of a Spacer that is not on a Datalayer
 * domain.
 */
export const websocketOriginOf = (url: string | undefined): string => {
  try {
    const parsed = new URL(url || '');
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password
      ? `wss://${parsed.host}`
      : '';
  } catch {
    return '';
  }
};
