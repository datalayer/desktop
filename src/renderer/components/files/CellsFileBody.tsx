/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The editor of a `.cells` file: Datalayer Cells' own `SpreadsheetEditor`
 * over the workbook the file holds (`parseCellsFile`), saved back as the
 * workbook's JSON (`serializeCellsFile`, what `datalayer cells` writes).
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
    useImperativeHandle(
      ref,
      () => ({
        save: () =>
          editor.current ? editor.current.save() : Promise.resolve(false),
      }),
      []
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
        onSave={workbook => write(serializeCellsFile(workbook))}
        onStateChange={state => onDirty(state.dirty)}
      />
    );
  }
);
CellsFileBody.displayName = 'CellsFileBody';

export default CellsFileBody;
