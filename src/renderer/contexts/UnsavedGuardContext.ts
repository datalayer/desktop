/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The guard of unsaved changes (`hooks/useLocalFiles`), handed down to the
 * editors that are not on a page of their own in the app's list of open
 * files: a deck or a spreadsheet of a space joins it while it is shown, so
 * the window does not close over its changes unasked.
 *
 * @module renderer/contexts/UnsavedGuardContext
 */

import { createContext, useContext } from 'react';
import type { UnsavedGuard } from '../hooks/useLocalFiles';

/** The guard the app holds; null outside the app. */
export const UnsavedGuardContext = createContext<UnsavedGuard | null>(null);

/**
 * The guard of unsaved changes.
 *
 * @returns The guard.
 *
 * @throws When no guard is given: an editor's changes would be lost unasked.
 */
export function useUnsavedGuard(): UnsavedGuard {
  const guard = useContext(UnsavedGuardContext);
  if (!guard) {
    throw new Error(
      'No unsaved guard is given: an editor is drawn outside UnsavedGuardContext.'
    );
  }
  return guard;
}
