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
 * sharing of the item the panel shows on Spacer, and the five reads of IAM
 * the panel finds people with, each by its own method — as it does for the
 * chats of applications. The view holds a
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
 *
 * Shaped as a JWT because core's IAM store decodes every token it keeps
 * (`storeToken`) and signs out on one it cannot read. It is unsigned
 * (`alg: none`, no signature) and holds nothing but its name
 * (`{"sub":"lent-by-the-main-process"}`), with no `exp`: IAM refuses it
 * by itself, and core never reads it as expired.
 */
export const LENT_TOKEN =
  'eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJzdWIiOiJsZW50LWJ5LXRoZS1tYWluLXByb2Nlc3MifQ.lent';

/** What is shared: an artifact of a space, or a space. */
export const SHARED_KINDS = [
  'notebook',
  'document',
  'deck',
  'spreadsheet',
  'board',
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
  board: 'Board',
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
  board: 'boards',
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

/** The item whose sharing the panel shows. */
export type SharedItem = Pick<ShareTarget, 'kind' | 'uid'>;

/** Whether a value names something that is shared. */
export const isSharedKind = (value: unknown): value is SharedKind =>
  (SHARED_KINDS as readonly unknown[]).includes(value);

/** Under an item's sharing address: itself, its invites, its links. */
const SHARING_REST = /^(\/(invites|links)(\/[^/]+)?)?$/;

/** How the panel reads and changes the sharing of the item it shows. */
const SHARING_METHODS: readonly string[] = [
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
];

/**
 * What the panel reads of IAM, each with the method it is read by: who the
 * person is, and who can be named. No other method of these routes.
 */
const IAM_READS: readonly (readonly [string, RegExp])[] = [
  ['GET', /^\/api\/iam\/v1\/whoami$/],
  ['GET', /^\/api\/iam\/v1\/principals\/shareable$/],
  ['POST', /^\/api\/iam\/v1\/principals\/search$/],
  ['POST', /^\/api\/iam\/v1\/users\/bulk$/],
  ['GET', /^\/api\/iam\/v1\/teams\/[^/]+$/],
];

/**
 * Whether a request of the view is one of the Share panel's, signed with
 * the person's token: over HTTPS, on Spacer's own origin the sharing of
 * the item the panel shows (and of no other item), or on IAM's own origin
 * one of the panel's reads by its own method. Nothing else of either
 * service is signed: no change of IAM, whatever its route.
 *
 * @param request - The request of the view.
 * @param request.url - Where it goes.
 * @param request.method - Its HTTP method.
 * @param services - Spacer's and IAM's addresses.
 * @param shown - The item the panel shows the sharing of, or nothing.
 *
 * @returns Whether the token goes with it.
 */
export function signsSharingRequest(
  request: { url: string; method: string },
  services: SharingServices,
  shown: SharedItem | undefined
): boolean {
  let target: URL;
  try {
    target = new URL(request.url);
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
  const method = request.method.toUpperCase();
  if (shown && SHARING_METHODS.includes(method) && on(services.spacerUrl)) {
    const sharing = new URL(sharingUrlOf(target.origin, shown.kind, shown.uid))
      .pathname;
    if (
      target.pathname.startsWith(sharing) &&
      SHARING_REST.test(target.pathname.slice(sharing.length))
    ) {
      return true;
    }
  }
  return (
    on(services.iamUrl) &&
    IAM_READS.some(
      ([read, route]) => read === method && route.test(target.pathname)
    )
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
