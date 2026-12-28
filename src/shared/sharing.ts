/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Sharing an artifact or a space: where its sharing is kept, which of the
 * view's requests the main process signs for it, and what the Share
 * button says.
 *
 * The Share panel is `@datalayer/core`'s (`ShareAccessComponent`), the one
 * of the web application: who has access and at what level, people added
 * by name or handle, somebody without an account invited by email, a
 * view-only link. It sends its requests itself, so the main process lends
 * the person's token to exactly those ({@link signsSharingRequest}) — the
 * sharing of one item on Spacer, and the four reads of IAM the panel finds
 * people with — as it does for the chats of applications. The view holds a
 * stand-in ({@link LENT_TOKEN}), never the token.
 *
 * Pure: no Electron, no React.
 *
 * @module shared/sharing
 */

/**
 * What the view sends where the person's token goes: a request that
 * carries it under an address the main process signs leaves with the
 * token in its place, and anywhere else it opens nothing.
 */
export const LENT_TOKEN = 'lent-by-the-main-process';

/** What is shared: an artifact of a space, or a space. */
export const SHARED_KINDS = [
  'notebook',
  'document',
  'deck',
  'spreadsheet',
  'space',
] as const;

export type SharedKind = (typeof SHARED_KINDS)[number];

/** Something to share. */
export interface ShareTarget {
  kind: SharedKind;
  uid: string;
  name: string;
}

/** How each kind is said in the panel's title. */
export const SHARED_LABELS: Record<SharedKind, string> = {
  notebook: 'Notebook',
  document: 'Document',
  deck: 'Deck',
  spreadsheet: 'Spreadsheet',
  space: 'Space',
};

/**
 * Where Spacer keeps each kind: a spreadsheet is a lexical item, shared as
 * the documents are.
 */
const COLLECTIONS: Record<SharedKind, string> = {
  notebook: 'notebooks',
  document: 'lexicals',
  spreadsheet: 'lexicals',
  deck: 'decks',
  space: 'spaces',
};

const base = (url: string): string => url.replace(/\/+$/, '');

/**
 * The address of the sharing of an artifact or a space on Spacer.
 *
 * @param spacerUrl - Spacer's address.
 * @param kind - What is shared.
 * @param uid - Its uid.
 *
 * @returns `<spacer>/api/spacer/v1/<collection>/<uid>/sharing`.
 */
export function sharingUrlOf(
  spacerUrl: string,
  kind: SharedKind,
  uid: string
): string {
  return `${base(spacerUrl)}/api/spacer/v1/${COLLECTIONS[kind]}/${encodeURIComponent(uid)}/sharing`;
}

/** The services the Share panel talks to. */
export interface SharingServices {
  spacerUrl: string;
  iamUrl: string;
}

/** The sharing of one item on Spacer: itself, its invites, its links. */
const SPACER_SHARING =
  /^\/api\/spacer\/v1\/(notebooks|lexicals|decks|spaces)\/[^/]+\/sharing(\/(invites|links)(\/[^/]+)?)?$/;

/** What the panel reads of IAM: who the person is, and who can be named. */
const IAM_READS =
  /^\/api\/iam\/v1\/(whoami|principals\/shareable|principals\/search|users\/bulk|teams\/[^/]+)$/;

/**
 * Whether a request of the view is one of the Share panel's, signed with
 * the person's token: an HTTPS address on Spacer's own origin that is the
 * sharing of one item, or on IAM's own origin one of the panel's reads.
 * Nothing else of either service is signed.
 *
 * @param url - Where the request goes.
 * @param services - Spacer's and IAM's addresses.
 *
 * @returns Whether the token goes with it.
 */
export function signsSharingRequest(
  url: string,
  services: SharingServices
): boolean {
  let target: URL;
  try {
    target = new URL(url);
  } catch {
    return false;
  }
  if (target.protocol !== 'https:' || target.username || target.password) {
    return false;
  }
  const on = (service: string): boolean => {
    try {
      const parsed = new URL(service);
      return parsed.protocol === 'https:' && parsed.origin === target.origin;
    } catch {
      return false;
    }
  };
  return (
    (on(services.spacerUrl) && SPACER_SHARING.test(target.pathname)) ||
    (on(services.iamUrl) && IAM_READS.test(target.pathname))
  );
}

/** How far something is shared, as the Share panel last said. */
export interface ShareExposure {
  /** Whether the person may change who has access. */
  canManage: boolean;
  /** The people, teams, organizations and pending invites named on it. */
  shares: number;
  /** A link opens it without an account. */
  link: boolean;
  /** Anyone opens it. */
  public: boolean;
  /** It is in a space whose people open it too. */
  inherited: boolean;
}

/**
 * An exposure in a few words: what the Share button's tooltip says.
 *
 * @param exposure - What the panel last said.
 *
 * @returns The words.
 */
export function exposureWords(exposure: ShareExposure): string {
  if (exposure.public) {
    return 'Public';
  }
  if (exposure.link) {
    return 'Anyone with the link';
  }
  if (!exposure.canManage) {
    return 'Shared with you';
  }
  if (exposure.shares > 0) {
    return `Shared with ${exposure.shares}`;
  }
  return exposure.inherited ? 'Shared with its space' : 'Private';
}

/** What Share says. */
export const SHARING_WORDS = {
  share: 'Share',
  /** For somebody who can open it but not change who has access. */
  shared: 'Shared',
  signedOut: 'Sign in to Datalayer to share.',
  opening: 'Opening sharing…',
  notOpened: (why: string): string => `Sharing cannot be opened: ${why}`,
} as const;
