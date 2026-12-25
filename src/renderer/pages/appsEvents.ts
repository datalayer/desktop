/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * How another part of the app asks Apps to open an application on a
 * section (*Open in Apps*) and the Sessions page to
 * open a session (a row of Apps' Activity, of Home) or to start a new one
 * on a running agent (Home's *New session*). Light on purpose: the
 * app shell and the session entries import it without Apps' page.
 *
 * @module renderer/pages/appsEvents
 */

/** The sections of an application, in their order. */
export const APPS_SECTIONS = [
  'build',
  'try',
  'activity',
  'deployments',
] as const;

/** One of them. */
export type AppsSection = (typeof APPS_SECTIONS)[number];

/** The event that brings the Apps tab to the front on an application. */
export const OPEN_APPS_EVENT = 'datalayer:open-apps';

/** The event that brings the Sessions tab to the front on a session. */
export const OPEN_SESSION_EVENT = 'datalayer:open-session';

/** What *Open in Apps* asks. */
export interface AppsOpenRequest {
  appUid: string;
  section: AppsSection;
}

let pending: AppsOpenRequest | null = null;

/**
 * Asks Apps to open an application on a section: kept until the page
 * takes it (it may not be mounted yet), and said to the app and the page.
 *
 * @param request - The application and the section.
 */
export function requestAppsOpen(request: AppsOpenRequest): void {
  pending = request;
  window.dispatchEvent(
    new CustomEvent<AppsOpenRequest>(OPEN_APPS_EVENT, { detail: request })
  );
}

/**
 * The request not yet taken, taken.
 *
 * @returns It, or null.
 */
export function takeAppsOpen(): AppsOpenRequest | null {
  const taken = pending;
  pending = null;
  return taken;
}

/** The event that asks the Sessions page for a new session on a running agent. */
export const NEW_SESSION_ON_AGENT_EVENT = 'datalayer:new-session-on-agent';

/** A running agent of Home, as the Sessions page finds the chat that talks to it. */
export interface NewSessionOnAgent {
  /** Its name, as Home lists it. */
  name: string;
  /** Its runtime's agent-runtimes address; `''` when the runtimes service gave none. */
  url: string;
}

let pendingNewSession: NewSessionOnAgent | null = null;

/**
 * Asks the Sessions page for a new session on a running agent (Home's
 * *New session*): kept until the page takes it (it may not be mounted
 * yet), and said to the app and the page.
 *
 * @param agent - The agent.
 */
export function requestNewSessionOn(agent: NewSessionOnAgent): void {
  pendingNewSession = agent;
  window.dispatchEvent(
    new CustomEvent<NewSessionOnAgent>(NEW_SESSION_ON_AGENT_EVENT, {
      detail: agent,
    })
  );
}

/**
 * The new session asked and not yet taken, taken.
 *
 * @returns It, or null.
 */
export function takeNewSessionOn(): NewSessionOnAgent | null {
  const taken = pendingNewSession;
  pendingNewSession = null;
  return taken;
}

/**
 * Asks the Sessions page to open a session.
 *
 * @param uid - The session.
 */
export function requestSessionOpen(uid: string): void {
  window.dispatchEvent(
    new CustomEvent<string>(OPEN_SESSION_EVENT, { detail: uid })
  );
}
