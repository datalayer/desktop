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
 * @module renderer/components/files/CellsFileBody
 */

import { forwardRef, useImperativeHandle, useMemo, useRef } from 'react';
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
  ({ text, stem, write, onDirty }, ref) => {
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
