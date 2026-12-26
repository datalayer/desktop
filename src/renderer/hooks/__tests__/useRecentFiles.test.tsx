/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The recent files over a stand-in for the main process: read when the page
 * is in front and when the list changes, never out of sight; a file
 * dropped from the list, the list read again; a refusal said.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { RecentFile } from '../../../shared/files';
import { useRecentFiles } from '../useRecentFiles';

const RECENT: RecentFile[] = [
  {
    path: '/home/ada/q4.deck',
    name: 'q4.deck',
    kind: 'deck',
    openedAt: '2026-01-02T00:00:00Z',
  },
];

const api = { recent: vi.fn(), forgetRecent: vi.fn() };
let recentChanged: () => void = () => undefined;

beforeEach(() => {
  api.recent.mockReset().mockResolvedValue(RECENT);
  api.forgetRecent.mockReset().mockResolvedValue([]);
  (window as unknown as { desktopAPI: unknown }).desktopAPI = {
    files: {
      ...api,
      onRecentChanged: (listener: () => void) => {
        recentChanged = listener;
        return () => undefined;
      },
    },
  };
});

describe('useRecentFiles', () => {
  it('reads the list when the page is in front, and when it changes', async () => {
    const { result } = renderHook(() => useRecentFiles(true));
    expect(result.current.recent).toBeNull();
    await waitFor(() => expect(result.current.recent).toEqual(RECENT));
    api.recent.mockResolvedValue([]);
    act(() => recentChanged());
    await waitFor(() => expect(result.current.recent).toEqual([]));
  });

  it('reads nothing out of sight', () => {
    renderHook(() => useRecentFiles(false));
    expect(api.recent).not.toHaveBeenCalled();
  });

  it('drops a file from the list and reads it again', async () => {
    const { result } = renderHook(() => useRecentFiles(true));
    await waitFor(() => expect(result.current.recent).toEqual(RECENT));
    api.recent.mockResolvedValue([]);
    await act(() => result.current.forget('/home/ada/q4.deck'));
    expect(api.forgetRecent).toHaveBeenCalledWith('/home/ada/q4.deck');
    expect(result.current.recent).toEqual([]);
  });

  it('says why the list was not read', async () => {
    api.recent.mockRejectedValue(new Error('The list is not readable.'));
    const { result } = renderHook(() => useRecentFiles(true));
    await waitFor(() =>
      expect(result.current.refused).toBe('The list is not readable.')
    );
  });
});
