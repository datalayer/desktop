/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The marks of a page's reads: an answer is taken while the person stays
 * signed in; one that comes back after a sign-out, after another sign-in,
 * or once the page is gone, is not.
 */

import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useAccountReads } from '../useAccountReads';

const mounted = (isAuthenticated: boolean) =>
  renderHook(({ signedIn }) => useAccountReads(signedIn), {
    initialProps: { signedIn: isAuthenticated },
  });

describe('useAccountReads', () => {
  it('takes the answer of a read while the person stays signed in', () => {
    const { result, rerender } = mounted(true);
    const current = result.current();
    rerender({ signedIn: true });
    expect(current()).toBe(true);
  });

  it('drops the answer that comes back after the person signed out', () => {
    const { result, rerender } = mounted(true);
    const current = result.current();
    rerender({ signedIn: false });
    expect(current()).toBe(false);
  });

  it('drops the answer of the account before once another one signed in', () => {
    const { result, rerender } = mounted(true);
    const before = result.current();
    rerender({ signedIn: false });
    rerender({ signedIn: true });
    expect(before()).toBe(false);
    expect(result.current()()).toBe(true);
  });

  it('takes nothing signed out, nor once the page is gone', () => {
    const { result, rerender, unmount } = mounted(false);
    expect(result.current()()).toBe(false);
    rerender({ signedIn: true });
    const current = result.current();
    expect(current()).toBe(true);
    unmount();
    expect(current()).toBe(false);
  });

  it('keeps the same function across renders, so a read is not started again', () => {
    const { result, rerender } = mounted(true);
    const begin = result.current;
    rerender({ signedIn: false });
    expect(result.current).toBe(begin);
  });
});
