/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * A call to one of Datalayer's services with the token the main process
 * holds: signed, never made signed out, a refusal said with the service's
 * own `detail`. Apps, Agent Ready and Agent Server read through it; no
 * renderer holds the token.
 *
 * @module main/services/signed-fetch
 */

/** What a signed call needs of the world. */
export interface SignedDeps {
  /** The token, or null when nobody is signed in. */
  token: () => string | null;
  fetch: typeof fetch;
}

/**
 * A service's refusal in a sentence: its `detail` (a string, or its
 * `message`), else the status.
 *
 * @param response - The answer.
 * @param what - What was asked, for the sentence.
 *
 * @returns The sentence.
 */
export async function refusal(
  response: Response,
  what: string
): Promise<string> {
  try {
    const body = (await response.json()) as {
      detail?: unknown;
      message?: unknown;
    };
    const detail = body.detail;
    if (typeof detail === 'string' && detail) {
      return `${what}: ${detail}`;
    }
    if (detail && typeof detail === 'object') {
      const message = (detail as { message?: unknown }).message;
      if (typeof message === 'string' && message) {
        return `${what}: ${message}`;
      }
    }
    if (typeof body.message === 'string' && body.message) {
      return `${what}: ${body.message}`;
    }
  } catch {
    // The status says it.
  }
  return `${what} (${response.status}).`;
}

/** A signed call: the URL, what was asked (for a refusal's sentence), and a body when it changes something. */
export type SignedCall = (
  url: string,
  what: string,
  change?: { method: 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: unknown }
) => Promise<unknown>;

/**
 * The signed call over the given world.
 *
 * @param deps - The token and `fetch`.
 * @param signedOut - The sentence when nobody is signed in.
 *
 * @returns The call: the answer's JSON, or an error with the refusal's sentence.
 */
export function signedCall(deps: SignedDeps, signedOut: string): SignedCall {
  return async (url, what, change) => {
    const token = deps.token();
    if (!token) {
      throw new Error(signedOut);
    }
    const response = await deps.fetch(url, {
      ...(change ? { method: change.method } : {}),
      headers: {
        Authorization: `Bearer ${token}`,
        ...(change ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(change ? { body: JSON.stringify(change.body ?? {}) } : {}),
    });
    if (!response.ok) {
      throw new Error(await refusal(response, what));
    }
    return response.json();
  };
}
