/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The window's Content Security Policy and what it lets through on
 * loopback: pure, read by the security manager.
 *
 * A document's policy is fixed when the document loads, and a local runtime
 * starts after that — at launch for the last folder, later for any other —
 * on a port of its own. A policy naming the runtimes running at load time
 * refused every one started since, so the installed app could not talk to a
 * session of this machine. The policy therefore admits loopback on any port
 * (`LOOPBACK_CONNECT_SOURCES`), and the main process, which knows the
 * runtimes as they start and stop, refuses the app's own pages every
 * loopback request that is not for one of them (`loopbackAdmitted`): each
 * running runtime's http and ws origin, and nothing else, as before.
 *
 * @module main/app/content-security
 */

/** What `connect-src` names on loopback: any port; the main process narrows it. */
export const LOOPBACK_CONNECT_SOURCES = [
  'http://127.0.0.1:*',
  'ws://127.0.0.1:*',
] as const;

/** The requests the main process narrows: http and ws on 127.0.0.1, any port. */
export const LOOPBACK_REQUEST_FILTER = {
  urls: ['http://127.0.0.1/*', 'ws://127.0.0.1/*'],
};

/**
 * The production policy.
 *
 * @param connectSources - What the renderer reaches beyond its own files:
 * the Datalayer domains and the configured services' origins.
 *
 * @returns The `Content-Security-Policy` header's value.
 */
export function contentSecurityPolicy(connectSources: string[]): string {
  const connect = [...connectSources, ...LOOPBACK_CONNECT_SOURCES].join(' ');
  return (
    "default-src 'self'; " +
    "script-src 'self' 'unsafe-eval' 'unsafe-inline' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com; " +
    "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com; " +
    "img-src 'self' data: https: blob:; " +
    `connect-src 'self' ${connect}; ` +
    "font-src 'self' data: https://cdn.jsdelivr.net; " +
    "worker-src 'self' blob:;"
  );
}

/**
 * Whether a request of one of the app's own pages goes through: anything
 * off loopback does (the policy judges it), and on loopback only a running
 * local runtime's origin.
 *
 * @param url - The request's URL.
 * @param pageUrl - The URL of the page asking; none for a request no page made.
 * @param runtimeSources - The running runtimes' origins (`localRuntimes.connectSources()`).
 *
 * @returns False for a loopback request, from an app page, to anything but a running runtime.
 */
export function loopbackAdmitted(
  url: string,
  pageUrl: string | undefined,
  runtimeSources: string[]
): boolean {
  // The sign-in window and the decks' window are pages of their own
  // servers, not the app's: the policy of the app's pages is not theirs.
  if (!pageUrl || !pageUrl.startsWith('file://')) {
    return true;
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.hostname !== '127.0.0.1') {
    return true;
  }
  return runtimeSources.includes(`${parsed.protocol}//${parsed.host}`);
}
