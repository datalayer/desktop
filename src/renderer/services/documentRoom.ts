/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The room of a space's document, from its door.
 *
 * A document of a space is edited with others in a `document` room of
 * `@datalayer/loro-sync`. The room construct is the one of
 * `@datalayer/docs` (`doorRoomOptions`, `readDocRoomDoor`); what is
 * Desktop's own is how the door is asked: by the main process, with the
 * token it holds (`desktopAPI.documentRoom.door`). The renderer never has
 * the person's token: it is handed the room's own, which opens that room
 * for an hour and nothing else, and it opens the websocket itself (the
 * window's `connect-src` names Spacer's websocket origin).
 *
 * What it costs: the door is asked once when the document opens, and
 * again by the room only when its token has to be renewed. A door that
 * refused for good (no access, no such document) is not asked again.
 *
 * Only the room module of `@datalayer/docs` is imported here: it loads no
 * editor and no CRDT.
 *
 * @module renderer/services/documentRoom
 */

import {
  doorRoomOptions,
  readDocRoomDoor,
  type DocRoomDoor,
  type DocRoomOptions,
  type DocRoomUser,
} from '@datalayer/docs/lib/collaboration/room';
import { collaboratorColor } from '@datalayer/primer-addons/lib/components/appearance/CollaboratorPalette';
import { DOCUMENT_ROOM_WORDS } from '../../shared/documentRoom';

/** A door that did not open. */
export class DocumentRoomRefusal extends Error {
  /** The HTTP status; 0 when the door could not be reached. */
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'DocumentRoomRefusal';
    this.status = status;
  }

  /** Asking again would answer the same: no access, no such document. */
  get final(): boolean {
    return this.status === 403 || this.status === 404;
  }
}

/** The signed-in person, as the auth state has them. */
type SignedInUser = {
  uid?: string;
  id?: string;
  handle?: string;
  email?: string;
  displayName?: string;
  firstName?: string;
  lastName?: string;
  avatarUrl?: string;
};

/**
 * Who the person is in a room: the same in every app and on every device.
 * The id is their uid, so two apps of one person are one collaborator; the
 * colour is made from it.
 *
 * @param user - The signed-in person, or nobody.
 *
 * @returns The room's user, or undefined when nobody is signed in.
 */
export function documentRoomUserOf(
  user: SignedInUser | null | undefined
): DocRoomUser | undefined {
  const id = user?.uid || user?.id;
  if (!user || !id) {
    return undefined;
  }
  const name =
    [user.firstName, user.lastName].filter(Boolean).join(' ') ||
    user.displayName ||
    user.handle ||
    user.email ||
    'Someone';
  return {
    id,
    name,
    color: collaboratorColor(id),
    ...(user.avatarUrl ? { avatarUrl: user.avatarUrl } : {}),
  };
}

/** Asks the door through the main process; rejects with a {@link DocumentRoomRefusal}. */
async function askDoor(uid: string): Promise<DocRoomDoor> {
  const answer = await window.desktopAPI.documentRoom.door(uid);
  if (!answer.ok) {
    throw new DocumentRoomRefusal(answer.status, answer.message);
  }
  return readDocRoomDoor(answer.door, answer.doorUrl);
}

export interface OpenDocumentRoomOptions {
  /** Told once when the door refuses for good at a token renewal. */
  onRefused?: (refusal: DocumentRoomRefusal) => void;
}

/**
 * Asks the door of a document once and answers what it takes to join its
 * room: `{url, id, user, readOnly, token}`, the `collaboration` of the
 * editor of `@datalayer/docs`, or the options of `joinRoom` less the kind.
 *
 * The person is read beside the door, not before it.
 *
 * @param uid - The document's uid: the room's id.
 * @param options - What to tell when the door refuses later.
 *
 * @returns The room's options.
 *
 * @throws A {@link DocumentRoomRefusal} when the door refuses or nobody is signed in.
 */
export async function openDocumentRoom(
  uid: string,
  options: OpenDocumentRoomOptions = {}
): Promise<DocRoomOptions> {
  let refused: DocumentRoomRefusal | undefined;
  const door = async (): Promise<DocRoomDoor> => {
    // A door that refused for good is left alone.
    if (refused) {
      throw refused;
    }
    try {
      return await askDoor(uid);
    } catch (error) {
      if (error instanceof DocumentRoomRefusal && error.final) {
        refused = error;
        options.onRefused?.(error);
      }
      throw error;
    }
  };
  const nobody: DocRoomUser = { id: '', name: '', color: '' };
  const [auth, room] = await Promise.all([
    window.datalayerClient.getAuthState(),
    doorRoomOptions(door, uid, nobody),
  ]);
  const user = documentRoomUserOf(auth.user);
  if (!user) {
    throw new DocumentRoomRefusal(401, DOCUMENT_ROOM_WORDS.signedOut);
  }
  return { ...room, user };
}
