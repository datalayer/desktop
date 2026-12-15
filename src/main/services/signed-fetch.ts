/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * What a call to one of Datalayer's services needs from the main process
 * — the token it holds, `fetch` — and a service's refusal in a sentence.
 * No renderer holds the token.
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
