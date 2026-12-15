/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * What a page reads belongs to the sign-in it was asked under.
 *
 * The pages stay mounted when the person signs out: a read still in
 * flight would answer after the page was emptied, put the account's data
 * back, and show it to whoever signs in next. A page takes a mark before
 * it reads and asks the mark once the answer is there; the mark says no
 * when the person signed out or in meanwhile, or the page is gone.
 *
 * ```ts
 * const begin = useAccountReads(isAuthenticated);
 * const current = begin();
 * const sites = await window.desktopAPI.ready.sites();
 * if (current()) {
 *   setSites(sites);
 * }
 * ```
 *
 * @module renderer/hooks/useAccountReads
 */

import { useCallback, useEffect, useRef } from 'react';

/** Whether the answer of a read still belongs to the sign-in it was asked under. */
export type ReadMark = () => boolean;

/**
 * The marks of a page's reads.
 *
 * @param isAuthenticated - Whether the person is signed in.
 *
 * @returns Takes a mark, before a read.
 */
export function useAccountReads(isAuthenticated: boolean): () => ReadMark {
  const signIn = useRef(0);
  const signedIn = useRef(isAuthenticated);
  // In the render that sees the change, before any effect of the page: a
  // read that answers from now on is of the sign-in before.
  if (signedIn.current !== isAuthenticated) {
    signedIn.current = isAuthenticated;
    signIn.current += 1;
  }
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return useCallback(() => {
    const asked = signIn.current;
    return () =>
      mounted.current && signedIn.current && asked === signIn.current;
  }, []);
}
