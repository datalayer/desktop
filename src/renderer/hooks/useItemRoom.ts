/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The room of the deck, the spreadsheet or the notebook a page shows, for
 * as long as it shows it: what the editor of its kind takes as its
 * `collaboration`, and joins itself.
 *
 * - The door is asked once per artifact opened, and once more by the room
 *   each time it connects again. A render, an edit, a rename or a presence
 *   change ask nothing and rejoin nothing.
 * - `collaboration` is the same object for as long as the room is the
 *   same: an editor given it again joins nothing.
 * - A door that refuses (no access, no such artifact) is said in place of
 *   the artifact, not retried; one that refuses at a later connection (the
 *   access was taken away) takes the room away with it.
 *
 * A document's room is joined by its page instead (`useDocumentRoom`): its
 * editor is rebuilt when the place its code runs changes, and the room
 * stays.
 *
 * @module renderer/hooks/useItemRoom
 */

import { useEffect, useMemo, useState } from 'react';
import type { ItemRoomKind } from '../../shared/documentRoom';
import {
  type ItemRoomOptions,
  type ItemRoomRefusal,
  openItemRoom,
} from '../services/documentRoom';

/** Where a page stands with the room of its artifact. */
export type ItemRoom =
  /** No artifact: nothing is asked. */
  | { state: 'off' }
  /** The door is being asked: nothing to type in yet. */
  | { state: 'joining' }
  /** The room is there to join: `collaboration` goes to the editor as it is. */
  | { state: 'room'; collaboration: ItemRoomOptions }
  /** The door did not open: said in place of the artifact. */
  | { state: 'refused'; error: string };

const OFF: ItemRoom = { state: 'off' };
const JOINING: ItemRoom = { state: 'joining' };

const sentenceOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/**
 * @param kind - The kind of room: the artifact's.
 * @param uid - The artifact's uid, or none.
 *
 * @returns Where the page stands with the room.
 */
export function useItemRoom(
  kind: ItemRoomKind,
  uid: string | undefined
): ItemRoom {
  const [answer, setAnswer] = useState<{ key: string; value: ItemRoom }>();
  const key = uid ? `${kind}\n${uid}` : '';
  useEffect(() => {
    if (!key || !uid) {
      return;
    }
    let gone = false;
    const refuse = (error: unknown) => {
      if (!gone) {
        setAnswer({
          key,
          value: { state: 'refused', error: sentenceOf(error) },
        });
      }
    };
    openItemRoom(kind, uid, {
      // The access was taken away while the artifact was open.
      onRefused: (refusal: ItemRoomRefusal) => refuse(refusal),
    }).then(collaboration => {
      if (!gone) {
        setAnswer({ key, value: { state: 'room', collaboration } });
      }
    }, refuse);
    return () => {
      gone = true;
    };
  }, [key, kind, uid]);
  return useMemo(() => {
    if (!key) {
      return OFF;
    }
    // What was answered for another artifact is not this room's.
    return answer && answer.key === key ? answer.value : JOINING;
  }, [key, answer]);
}

export default useItemRoom;
