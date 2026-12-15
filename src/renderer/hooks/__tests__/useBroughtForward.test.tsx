/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * What the main process brings forward: a place named by the tray or a
 * product's notification is gone to; a session's notification or tray
 * entry brings Sessions forward, where its conversation is; neither is
 * listened to once the app is gone.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useBroughtForward } from '../useBroughtForward';

let open: ((place: string) => void) | null = null;
let focus: ((uid: string) => void) | null = null;

beforeEach(() => {
  open = null;
  focus = null;
  (window as unknown as { desktopAPI: unknown }).desktopAPI = {
    shell: {
      onOpen: (callback: (place: string) => void) => {
        open = callback;
        return () => {
          open = null;
        };
      },
    },
    attention: {
      onFocus: (callback: (uid: string) => void) => {
        focus = callback;
        return () => {
          focus = null;
        };
      },
    },
  };
});

describe('useBroughtForward', () => {
  it('goes to the place the tray or a notification names, and to no other', () => {
    const go = vi.fn();
    renderHook(() => useBroughtForward(go));
    open?.('server/approvals');
    expect(go).toHaveBeenCalledWith('server/approvals');
    open?.('nowhere');
    expect(go).toHaveBeenCalledTimes(1);
  });

  it('brings Sessions forward when a session’s notification is clicked', () => {
    const go = vi.fn();
    renderHook(() => useBroughtForward(go));
    focus?.('01SESSION');
    expect(go).toHaveBeenCalledWith('studio/sessions');
  });

  it('stops listening once the app is gone', () => {
    const { unmount } = renderHook(() => useBroughtForward(vi.fn()));
    expect(open).not.toBeNull();
    expect(focus).not.toBeNull();
    unmount();
    expect(open).toBeNull();
    expect(focus).toBeNull();
  });
});
