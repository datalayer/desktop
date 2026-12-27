/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The room of the document a page shows, for as long as it shows it.
 *
 * The room is joined here, not by the editor: the editor is rebuilt when
 * the place its code cells run changes, and the room stays. So the door is
 * asked once per document opened, and by the room when its token has to be
 * renewed; a render, an edit, a rename or another kernel ask nothing and
 * rejoin nothing. The room is left when the page goes or shows another
 * document.
 *
 * The CRDT is loaded when a document first has a room, not with the page.
 *
 * @module renderer/hooks/useDocumentRoom
 */

import { useEffect, useMemo, useState } from 'react';
import type { DocRoom } from '@datalayer/docs/lib/collaboration/room';
import {
  DocumentRoomRefusal,
  openDocumentRoom,
} from '../services/documentRoom';

/** Where a page stands with the room of its document. */
export interface DocumentRoom {
  /** The document's uid: the room's id. */
  id: string;
  /** The room, once the door answered: absent while it is asked. */
  room?: DocRoom;
  /** What the door said when it refused: shown in place of the document. */
  error?: string;
}

const sentenceOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/**
 * @param uid - The document's uid, or none.
 *
 * @returns Nothing without a document; else its id at once, its room once
 * the door answered, or what the door said when it refused.
 */
export function useDocumentRoom(
  uid: string | undefined
): DocumentRoom | undefined {
  const [answer, setAnswer] = useState<{ uid: string; value: DocumentRoom }>();
  useEffect(() => {
    if (!uid) {
      return;
    }
    let gone = false;
    let joined: DocRoom | undefined;
    const refuse = (error: unknown) => {
      if (gone) {
        return;
      }
      joined?.close();
      joined = undefined;
      setAnswer({ uid, value: { id: uid, error: sentenceOf(error) } });
    };
    Promise.all([
      openDocumentRoom(uid, {
        // The access was taken away while the document was open.
        onRefused: (refusal: DocumentRoomRefusal) => refuse(refusal),
      }),
      import('@datalayer/loro-sync'),
    ]).then(([options, { joinRoom }]) => {
      if (gone) {
        return;
      }
      joined = joinRoom({ ...options, kind: 'document' });
      setAnswer({ uid, value: { id: uid, room: joined } });
    }, refuse);
    return () => {
      gone = true;
      joined?.close();
    };
  }, [uid]);
  return useMemo(() => {
    if (!uid) {
      return undefined;
    }
    // What was answered for another document is not this room's.
    return answer && answer.uid === uid ? answer.value : { id: uid };
  }, [uid, answer]);
}

export default useDocumentRoom;
