/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The files of this machine the app opened or saved lately, the newest
 * first, as the main process remembers them (`files:recent`): read when
 * the page that lists them comes to the front, when the list changes, and
 * when the person asks. Shared by Spaces' *This machine* and Home's recent
 * files.
 *
 * @module renderer/hooks/useRecentFiles
 */

import { useCallback, useEffect, useState } from 'react';
import type { RecentFile } from '../../shared/files';
import { saidOf } from '../utils/spaces';

/** The recent files and what is done with the list. */
export interface RecentFilesState {
  /** The files; null until they are read. */
  recent: readonly RecentFile[] | null;
  /** Why the list was not read; `''` for nothing. */
  refused: string;
  refresh: () => Promise<void>;
  /** Drops a file from the list; the file stays on disk. */
  forget: (path: string) => Promise<void>;
}

/**
 * The recent files of this machine.
 *
 * @param active - Whether the page that lists them is in front.
 *
 * @returns The files and the list's actions.
 */
export function useRecentFiles(active: boolean): RecentFilesState {
  const [recent, setRecent] = useState<readonly RecentFile[] | null>(null);
  const [refused, setRefused] = useState('');

  const refresh = useCallback(async () => {
    try {
      setRecent(await window.desktopAPI.files.recent());
      setRefused('');
    } catch (error) {
      setRefused(saidOf(error));
    }
  }, []);

  useEffect(() => {
    if (active) {
      void refresh();
    }
  }, [active, refresh]);

  useEffect(
    () => window.desktopAPI.files.onRecentChanged(() => void refresh()),
    [refresh]
  );

  const forget = useCallback(
    async (path: string) => {
      try {
        await window.desktopAPI.files.forgetRecent(path);
        await refresh();
      } catch (error) {
        setRefused(saidOf(error));
      }
    },
    [refresh]
  );

  return { recent, refused, refresh, forget };
}
