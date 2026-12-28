/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The room of an artifact of a space, from its door.
 *
 * A document, a deck, a spreadsheet and a notebook of a space are each
 * edited with others in a room of `@datalayer/loro-sync`. What is
 * Desktop's own is how the door is asked: by the main process, with the
 * token it holds (`desktopAPI.itemRoom.door`). The renderer never asks for
 * the person's token here: it is handed the room's own, which opens that
 * room for an hour and nothing else, and it opens the websocket itself
 * (the window's `connect-src` names Spacer's websocket origin).
 *
 * What comes out of {@link openItemRoom} is what every editor package
 * takes as its `collaboration` — `{url, id, user, readOnly, token}`, the
 * options of `joinRoom` less the kind, which each package says itself.
 *
 * What it costs: the door is asked once when the artifact opens, and
 * again by the room only when it connects again (its token is renewed,
 * and the access may have changed). A door that refused for good (no
 * access, no such artifact) is not asked again.
 *
 * Types only are taken from `@datalayer/loro-sync` here: importing this
 * module loads no editor and no CRDT.
 *
 * @module renderer/services/documentRoom
 */

import type { PresenceUser } from '@datalayer/loro-sync';
import { collaboratorColor } from '@datalayer/primer-addons/lib/components/appearance/CollaboratorPalette';
import {
  type ItemRoomDoor,
  type ItemRoomKind,
  itemRoomWords,
  readItemRoomDoor,
} from '../../shared/documentRoom';

/** A door that did not open. */
export class ItemRoomRefusal extends Error {
  /** The HTTP status; 0 when the door could not be reached. */
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ItemRoomRefusal';
    this.status = status;
  }

  /** Asking again would answer the same: no access, no such artifact. */
  get final(): boolean {
    return this.status === 403 || this.status === 404;
  }
}

/** Who somebody is in a room: the same in every app and on every device. */
export type ItemRoomUser = PresenceUser;

/**
 * What it takes to join a room: the `collaboration` of `@datalayer/docs`,
 * `@datalayer/cells` and `@datalayer/decks` alike, and what a notebook's
 * provider is told. `token` is called by the room at each connection.
 */
export interface ItemRoomOptions {
  /** The rooms' websocket base: the room is at `<url>/<kind>/<id>`. */
  url: string;
  /** The artifact's uid: the room's id. */
  id: string;
  user: ItemRoomUser;
  /** The door let the person view only. */
  readOnly: boolean;
  token: () => Promise<string>;
}

/** The signed-in person, as the auth state has them. */
type SignedInUser = {
  uid?: string;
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
export function itemRoomUserOf(
  user: SignedInUser | null | undefined
): ItemRoomUser | undefined {
  const id = user?.uid;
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

/** Asks the door through the main process; rejects with an {@link ItemRoomRefusal}. */
async function askDoor(kind: ItemRoomKind, uid: string): Promise<ItemRoomDoor> {
  const answer = await window.desktopAPI.itemRoom.door(kind, uid);
  if (!answer.ok) {
    throw new ItemRoomRefusal(answer.status, answer.message);
  }
  return readItemRoomDoor(kind, answer.door, answer.doorUrl);
}

export interface OpenItemRoomOptions {
  /** Told once when the door refuses for good at a later connection. */
  onRefused?: (refusal: ItemRoomRefusal) => void;
}

/**
 * Asks the door of an artifact once and answers what it takes to join its
 * room.
 *
 * The token of that first answer opens the first connection; each later
 * connection asks the door again, for a token that is still good. The
 * person is read beside the door, not before it.
 *
 * @param kind - The kind of room: the artifact's.
 * @param uid - The artifact's uid: the room's id.
 * @param options - What to tell when the door refuses later.
 *
 * @returns The room's options.
 *
 * @throws An {@link ItemRoomRefusal} when the door refuses or nobody is signed in.
 */
export async function openItemRoom(
  kind: ItemRoomKind,
  uid: string,
  options: OpenItemRoomOptions = {}
): Promise<ItemRoomOptions> {
  let refused: ItemRoomRefusal | undefined;
  const door = async (): Promise<ItemRoomDoor> => {
    // A door that refused for good is left alone.
    if (refused) {
      throw refused;
    }
    try {
      return await askDoor(kind, uid);
    } catch (error) {
      if (error instanceof ItemRoomRefusal && error.final) {
        refused = error;
        options.onRefused?.(error);
      }
      throw error;
    }
  };
  const [auth, opened] = await Promise.all([
    window.datalayerClient.getAuthState(),
    door(),
  ]);
  const user = itemRoomUserOf(auth.user);
  if (!user) {
    throw new ItemRoomRefusal(401, itemRoomWords(kind).signedOut);
  }
  let first: ItemRoomDoor | undefined = opened;
  return {
    url: opened.endpoint,
    id: uid,
    user,
    readOnly: opened.access === 'view',
    token: async () => {
      const answer = first ?? (await door());
      first = undefined;
      return answer.token;
    },
  };
}
