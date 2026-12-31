/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The room of an artifact of a space: what the main process answers the
 * renderer when it asked Spacer's door.
 *
 * A document, a deck, a spreadsheet and a notebook of a space are each
 * edited with others in a room of `@datalayer/loro-sync`, behind one door:
 * `GET <spacer>/api/spacer/v1/sync/<kind>/<uid>`, asked with the person's
 * token. It answers `{endpoint, kind, token, access}`, the token being the
 * room's own (short lived, good for that room only). The main process asks
 * the door, since it holds the person's token; the renderer is handed the
 * door's answer, checks it ({@link readItemRoomDoor}) and joins the room
 * itself, with the room's token.
 *
 * Pure: no Electron, no React.
 *
 * @module shared/documentRoom
 */

/** The kinds of room Spacer has, one per kind of artifact. */
export const ITEM_ROOM_KINDS = [
  'document',
  'deck',
  'spreadsheet',
  'notebook',
  'board',
] as const;

export type ItemRoomKind = (typeof ITEM_ROOM_KINDS)[number];

/** Whether a value names a kind of room. */
export const isItemRoomKind = (value: unknown): value is ItemRoomKind =>
  (ITEM_ROOM_KINDS as readonly unknown[]).includes(value);

/** What the door answered, or how it refused. */
export type ItemRoomDoorAnswer =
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

/** The door of an artifact's room. */
export const itemRoomDoorUrl = (
  spacerUrl: string,
  kind: ItemRoomKind,
  uid: string
): string =>
  `${spacerUrl.replace(
    /\/+$/,
    ''
  )}/api/spacer/v1/sync/${kind}/${encodeURIComponent(uid)}`;

/** The words of a refusal the door did not put in a sentence itself. */
export const itemRoomWords = (kind: ItemRoomKind) =>
  ({
    signedOut: `Sign in to Datalayer to open this ${kind}.`,
    forbidden: `You do not have access to this ${kind}.`,
    missing: `This ${kind} does not exist any more, or cannot be edited with others.`,
    unreachable: `The room of this ${kind} cannot be reached`,
    noRoom: `The door of this ${kind} did not answer a room.`,
  }) as const;

/** A refusal's sentence, when the door gave none. */
export const itemRoomRefusalWords = (
  kind: ItemRoomKind,
  status: number
): string => {
  const words = itemRoomWords(kind);
  switch (status) {
    case 401:
      return words.signedOut;
    case 403:
      return words.forbidden;
    case 404:
      return words.missing;
    default:
      return `The room of this ${kind} was refused (${status}).`;
  }
};

/** What a page says of the room of its artifact. */
export const ITEM_ROOM_WORDS = {
  viewOnly: 'View only',
  joining: (kind: ItemRoomKind): string => `Joining the ${kind}…`,
  notOpened: (kind: ItemRoomKind, why: string): string =>
    `This ${kind} cannot be opened: ${why}`,
  openElsewhere:
    'This notebook is open somewhere with the earlier collaboration. It opens here as soon as it is closed there.',
} as const;

/** A door's answer, checked: where the room is, its own token, what it allows. */
export type ItemRoomDoor = {
  /** The rooms' websocket base: the room is at `<endpoint>/<kind>/<uid>`. */
  endpoint: string;
  kind: ItemRoomKind;
  token: string;
  access: 'view' | 'update';
};

/**
 * The rooms' websocket base a door answered: a `ws(s)://` address is
 * itself, a path is on the door's own host (`http` answers `ws`, `https`
 * answers `wss`). Anything else is `undefined`.
 */
const endpointOf = (endpoint: unknown, doorUrl: string): string | undefined => {
  if (typeof endpoint !== 'string' || !endpoint) {
    return undefined;
  }
  if (/^wss?:\/\//.test(endpoint)) {
    return endpoint.replace(/\/+$/, '');
  }
  if (!endpoint.startsWith('/') || endpoint.startsWith('//')) {
    return undefined;
  }
  let door: URL;
  try {
    door = new URL(doorUrl);
  } catch {
    return undefined;
  }
  if (door.protocol !== 'http:' && door.protocol !== 'https:') {
    return undefined;
  }
  return `${door.protocol === 'https:' ? 'wss:' : 'ws:'}//${door.host}${endpoint.replace(/\/+$/, '')}`;
};

/**
 * A door's answer, checked: a room of the kind asked, with a token and an
 * access. Anything else is refused, said.
 *
 * @param kind - The kind of room asked for.
 * @param value - What the door answered, as it came.
 * @param doorUrl - Where the door was asked, for an endpoint given as a path.
 *
 * @returns The door.
 *
 * @throws When the answer is no room, or a room of another kind.
 */
export const readItemRoomDoor = (
  kind: ItemRoomKind,
  value: unknown,
  doorUrl: string
): ItemRoomDoor => {
  const door = (value && typeof value === 'object' ? value : {}) as Partial<
    Record<keyof ItemRoomDoor, unknown>
  >;
  const endpoint = endpointOf(door.endpoint, doorUrl);
  const { token, access } = door;
  if (
    !endpoint ||
    typeof token !== 'string' ||
    !token ||
    (access !== 'view' && access !== 'update')
  ) {
    throw new Error(itemRoomWords(kind).noRoom);
  }
  if (door.kind !== kind) {
    throw new Error(`The door opens a ${String(door.kind)}, not a ${kind}.`);
  }
  return { endpoint, kind, token, access };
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
