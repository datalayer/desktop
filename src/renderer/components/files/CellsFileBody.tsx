/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The editor of a `.cells` file: Datalayer Cells' own `SpreadsheetEditor`
 * over the workbook the file holds (`parseCellsFile`), saved back as the
 * workbook's JSON (`serializeCellsFile`, what `datalayer cells` writes).
 *
 * The editor says the workbook is saved once its save is back, whatever
 * was typed meanwhile: the changes are counted here (`onChange`), and one
 * made while the file was being written keeps the file unsaved.
 *
 * A spreadsheet of a space is given its room (`collaboration`): the grid
 * joins it (the CRDT is loaded then, not with this module), the people in
 * it are at the end of the grid's toolbar, and the grid says itself when
 * it is view only or offline. What the room brings when it is first synced
 * is what is kept, not a change to save.
 *
 * @module renderer/components/files/CellsFileBody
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
  parseCellsFile,
  serializeCellsFile,
  SpreadsheetEditor,
  type SpreadsheetEditorHandle,
} from '@datalayer/cells/editor';
import type { FileBodyHandle, FileBodyProps } from './types';

type Workbook = ReturnType<typeof parseCellsFile>;

/** The workbook a `.cells` file's text holds, or why it is none. */
export function workbookOfText(
  text: string
): { workbook: Workbook } | { refusal: string } {
  try {
    return { workbook: parseCellsFile(text) };
  } catch (error) {
    return { refusal: error instanceof Error ? error.message : String(error) };
  }
}

const CellsFileBody = forwardRef<FileBodyHandle, FileBodyProps>(
  ({ text, stem, write, onDirty, collaboration, onViewOnly }, ref) => {
    const read = useMemo(() => workbookOfText(text), [text]);
    const editor = useRef<SpreadsheetEditorHandle>(null);
    // The changes of the workbook, counted; the count the last write took;
    // and whether a change came while that write was under way.
    const changes = useRef(0);
    const written = useRef(0);
    const changedSince = useRef(false);
    useImperativeHandle(
      ref,
      () => ({
        save: async () => {
          if (!editor.current || !(await editor.current.save())) {
            return false;
          }
          changedSince.current = changes.current !== written.current;
          onDirty(changedSince.current);
          return true;
        },
      }),
      [onDirty]
    );
    // In a room: told when the room's state changes, never on a cell edit.
    const inRoom = collaboration !== undefined;
    const refused = 'refusal' in read;
    useEffect(() => {
      const model = inRoom && !refused ? editor.current?.model() : undefined;
      if (!model) {
        return;
      }
      let synced = false;
      let settled: ReturnType<typeof setTimeout> | undefined;
      const stop = model.subscribeCollaboration(state => {
        // Only a synced room says what the person may do: connecting or
        // cut off, what was last known (the door's, or the room's) stays.
        if (state?.synced) {
          onViewOnly?.(Boolean(state.readOnly));
        }
        if (state?.synced && !synced) {
          synced = true;
          // The room says it is synced, then hands the model its workbook:
          // "nothing to save" is said once that has landed.
          settled = setTimeout(() => {
            written.current = changes.current;
            changedSince.current = false;
            editor.current?.markSaved();
            onDirty(false);
          }, 0);
        }
      });
      return () => {
        clearTimeout(settled);
        stop();
      };
    }, [inRoom, refused, onDirty, onViewOnly]);
    if ('refusal' in read) {
      return (
        <Notice tone="danger" icon={AlertIcon} sx={{ m: 3 }}>
          {read.refusal}
        </Notice>
      );
    }
    return (
      <SpreadsheetEditor
        ref={editor}
        defaultValue={read.workbook}
        {...(collaboration ? { collaboration } : {})}
        fileName={stem}
        height="100%"
        hideSave
        onChange={() => {
          changes.current += 1;
        }}
        onSave={workbook => {
          written.current = changes.current;
          return write(serializeCellsFile(workbook));
        }}
        onStateChange={state => onDirty(state.dirty || changedSince.current)}
      />
    );
  }
);
CellsFileBody.displayName = 'CellsFileBody';

export default CellsFileBody;
