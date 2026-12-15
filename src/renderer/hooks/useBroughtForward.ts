/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * What the main process brings forward, shown: the tray or a product's
 * notification clicked names a place (`shell:open`), and a session's
 * notification or tray entry names the session (`attention:focus`) — the
 * Sessions page puts that conversation in front, and the app goes to
 * Sessions, where it is: from Home or another product the window would
 * otherwise come forward on a page that does not show it.
 *
 * @module renderer/hooks/useBroughtForward
 */

import { useEffect } from 'react';
import { isPlace, type PlaceId } from '../../shared/navigation';

/** Where a session is shown. */
export const SESSIONS_PLACE: PlaceId = 'studio/sessions';

/**
 * Goes where the main process says.
 *
 * @param go - Goes to a place of the app.
 */
export function useBroughtForward(go: (place: PlaceId) => void): void {
  useEffect(() => {
    const offOpen = window.desktopAPI.shell.onOpen(to => {
      if (isPlace(to)) {
        go(to);
      }
    });
    const offFocus = window.desktopAPI.attention.onFocus(() =>
      go(SESSIONS_PLACE)
    );
    return () => {
      offOpen();
      offFocus();
    };
  }, [go]);
}
