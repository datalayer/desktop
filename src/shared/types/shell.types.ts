/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The shell's IPC shapes: sign-in and the menu,
 * between the main process and the renderer.
 *
 * - `sign-in:start {provider}` → `SignInStarted`; `sign-in:failed`
 *   (main → renderer) carries the sentence a sign-in ended in;
 * - `menu-action` (main → renderer) carries a `MenuActionId`;
 *   `menu:state {sessionInFront?, fileInFront?}` tells the menu what the
 *   renderer shows.
 *
 * @module types/shell
 */

/** The providers IAM signs in with. */
export type SignInProvider = 'github' | 'google' | 'linkedin' | 'okta';

/** What `sign-in:start` answers: the page is showing, or why not. */
export type SignInStarted = { ok: true } | { ok: false; sentence: string };

/** The entries of the app menu the renderer answers. */
export type MenuActionId =
  | 'work-in-folder'
  | 'new-datalayer-session'
  | 'import-session'
  | 'stop-local-runtime'
  | 'resume-last-session'
  | 'export-session'
  | 'open-in-apps'
  /** A command of `shared/commands.ts`, by its id: a product, a section, a product action. */
  | `command:${string}`
  /** The command palette, opened. */
  | 'command-palette'
  | 'sign-out';

/** What the renderer tells the menu about what it shows: each page says its own part. */
export interface MenuRendererState {
  /** A session is open in the chat. */
  sessionInFront?: boolean;
  /** A deck, a spreadsheet or a document of this machine is in front. */
  fileInFront?: boolean;
}

/**
 * `menu:state`, read at the boundary: the parts said, each a boolean. A
 * part left out is left as the menu has it.
 *
 * @param value - What the page sent.
 *
 * @returns The parts that changed.
 */
export function readMenuState(value: unknown): MenuRendererState {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(
      `menu:state takes an object, not ${JSON.stringify(value)}.`
    );
  }
  const read: MenuRendererState = {};
  for (const name of ['sessionInFront', 'fileInFront'] as const) {
    const part = (value as Record<string, unknown>)[name];
    if (part === undefined) {
      continue;
    }
    if (typeof part !== 'boolean') {
      throw new Error(`menu:state takes ${name} as true or false.`);
    }
    read[name] = part;
  }
  return read;
}

/** The sign-in API the preload exposes. */
export interface SignInAPI {
  /** Opens the provider's sign-in page in the sign-in window. */
  start: (provider: SignInProvider) => Promise<SignInStarted>;
  /** The sentence a sign-in ended in, when it did not sign the person in. */
  onFailed: (callback: (sentence: string) => void) => void;
  removeFailedListener: () => void;
}

/** The menu API the preload exposes, beside `electronAPI.onMenuAction`. */
export interface MenuAPI {
  /** Tells the menu what the renderer shows, so its entries enable. */
  setState: (state: MenuRendererState) => Promise<void>;
}
