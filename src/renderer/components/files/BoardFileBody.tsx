/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The editor of a `.board` file: Datalayer Boards' own `BoardEditor` over
 * the board the file holds (`parseBoardYaml`), saved back as the board's
 * YAML (`boardToYaml`, what `boards` writes).
 *
 * The editor has no save of its own: it tells the board after each change,
 * and the save asked here writes the last one. "Unsaved" is said by what
 * the board is, not by counting: the board as it would be written, against
 * what was last read or written. A change undone leaves nothing to save.
 *
 * A board of a space is given its room (`collaboration`): the editor joins
 * it (the CRDT is loaded then, not with this module), the board is the
 * room's, the people on it are in the editor's header, and a room that may
 * only be viewed makes it read only. What the room brings when it is first
 * synced is the board already kept: it is no change to save. A comment
 * made here is signed with the person's name in the room.
 *
 * @module renderer/components/files/BoardFileBody
 */

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import { Notice } from '@datalayer/primer-addons';
import { AlertIcon } from '@primer/octicons-react';
import {
  BoardEditor,
  type BoardSpec,
  boardToYaml,
  parseBoardYaml,
} from '@datalayer/boards';
import type { FileBodyHandle, FileBodyProps } from './types';

/** The board a `.board` file's text holds, or why it is none. */
export function boardOfText(
  text: string
): { spec: BoardSpec } | { refusal: string } {
  try {
    return { spec: parseBoardYaml(text) };
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    return { refusal: `This is not a board file: ${why}` };
  }
}

const BoardFileBody = forwardRef<FileBodyHandle, FileBodyProps>(
  ({ text, fileKey, write, onDirty, collaboration, onViewOnly }, ref) => {
    const read = useMemo(() => boardOfText(text), [text]);
    // The board on screen as it would be written, and what was last read or
    // written, written the same way.
    const kept = useMemo(
      () => ('spec' in read ? boardToYaml(read.spec) : ''),
      [read]
    );
    const now = useRef(kept);
    const saved = useRef(kept);
    useImperativeHandle(
      ref,
      () => ({
        save: async () => {
          if ('refusal' in read) {
            return false;
          }
          const taken = now.current;
          await write(taken);
          saved.current = taken;
          onDirty(now.current !== saved.current);
          return true;
        },
      }),
      [onDirty, read, write]
    );
    // What the door said: the room's own word makes the editor read only.
    const viewOnly = collaboration?.readOnly;
    useEffect(() => {
      if (viewOnly !== undefined) {
        onViewOnly?.(viewOnly);
      }
    }, [viewOnly, onViewOnly]);
    if ('refusal' in read) {
      return (
        <Notice tone="danger" icon={AlertIcon} sx={{ m: 3 }}>
          {read.refusal}
        </Notice>
      );
    }
    return (
      <BoardEditor
        key={fileKey}
        defaultValue={read.spec}
        {...(collaboration
          ? {
              collaboration,
              readOnly: collaboration.readOnly,
              author: collaboration.user.name,
            }
          : {})}
        onChange={board => {
          now.current = boardToYaml(board);
          onDirty(now.current !== saved.current);
        }}
      />
    );
  }
);
BoardFileBody.displayName = 'BoardFileBody';

export default BoardFileBody;
