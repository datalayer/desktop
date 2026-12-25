/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The editor of a `.docs` file: Datalayer Docs' own `DocEditor` over the
 * document the file holds (`parseDocsFile`: `{title?, content}`, or an
 * editor state alone), saved back as `datalayer docs` writes it
 * (`serializeDocsFile`), its title kept.
 *
 * The editor tells its content a moment after typing stops
 * (`CHANGE_DELAY_MS`), which is too late for a Save or a close asked right
 * after a key: an extension of this module's (`heldStateExtension`) holds
 * the editor's state at every change. The file is unsaved from the first
 * key, and a save writes the state held then, not the content last told.
 * The content told later only settles whether the document is back to what
 * was saved (an undo). The code cells do not run here: a file of this
 * machine has no runtime.
 *
 * @module renderer/components/files/DocsFileBody
 */

import { forwardRef, useImperativeHandle, useMemo, useRef } from 'react';
import { defineExtension, type EditorState } from 'lexical';
import { Box, Notice } from '@datalayer/primer-addons';
import { AlertIcon } from '@primer/octicons-react';
import {
  DocEditor,
  type DocsFile,
  parseDocsFile,
  serializeDocsFile,
} from '@datalayer/docs/lib/embed';
import '@datalayer/docs/style/index.css';
import type { FileBodyHandle, FileBodyProps } from './types';

/** How long typing pauses before the editor tells its content, in ms. */
export const CHANGE_DELAY_MS = 250;

/**
 * An extension that hands the editor's state out at every change of the
 * content, at once. A selection move is not a change: only updates with
 * dirty nodes count; nor is the file's own content put in the empty editor.
 *
 * @param changed - Given the state the editor holds now.
 *
 * @returns The extension.
 */
export const heldStateExtension = (changed: (state: EditorState) => void) =>
  defineExtension({
    name: '@datalayer/desktop/files/HeldState',
    register: editor =>
      editor.registerUpdateListener(
        ({ editorState, prevEditorState, dirtyElements, dirtyLeaves }) => {
          if (
            !prevEditorState.isEmpty() &&
            (dirtyElements.size > 0 || dirtyLeaves.size > 0)
          ) {
            changed(editorState);
          }
        }
      ),
  });

/** The document a `.docs` file's text holds, or why it is none. */
export function documentOfText(
  text: string
): { file: DocsFile } | { refusal: string } {
  try {
    return { file: parseDocsFile(text) };
  } catch (error) {
    return { refusal: error instanceof Error ? error.message : String(error) };
  }
}

const DocsFileBody = forwardRef<FileBodyHandle, FileBodyProps>(
  ({ text, fileKey, write, onDirty }, ref) => {
    const read = useMemo(() => documentOfText(text), [text]);
    const file = 'file' in read ? read.file : null;
    // The state the editor holds since its last change (none before the
    // first one), the changes counted, and the content last saved, as text.
    const held = useRef<EditorState | null>(null);
    const changes = useRef(0);
    const saved = useRef<string>('');
    const shown = useRef<DocsFile | null | undefined>(undefined);
    if (shown.current !== file) {
      shown.current = file;
      held.current = null;
      saved.current = file ? JSON.stringify(file.content) : '';
    }
    const dirtied = useRef(onDirty);
    dirtied.current = onDirty;
    // One array for the editor's life: a new one would rebuild the editor.
    const extensions = useMemo(
      () => [
        heldStateExtension(state => {
          held.current = state;
          changes.current += 1;
          dirtied.current(true);
        }),
      ],
      []
    );
    useImperativeHandle(
      ref,
      () => ({
        save: async () => {
          if (!file) {
            return false;
          }
          const at = changes.current;
          const content = held.current
            ? (held.current.toJSON() as unknown as DocsFile['content'])
            : file.content;
          try {
            await write(
              serializeDocsFile(
                file.title === undefined
                  ? { content }
                  : { title: file.title, content }
              )
            );
          } catch {
            // The page said why.
            return false;
          }
          saved.current = JSON.stringify(content);
          // A key pressed while the file was being written keeps it unsaved.
          onDirty(changes.current !== at);
          return true;
        },
      }),
      [file, write, onDirty]
    );
    if (!file) {
      return (
        <Notice tone="danger" icon={AlertIcon} sx={{ m: 3 }}>
          {'refusal' in read ? read.refusal : ''}
        </Notice>
      );
    }
    return (
      <Box sx={{ height: '100%', overflow: 'auto' }}>
        <DocEditor
          content={file.content}
          documentKey={fileKey}
          changeDelay={CHANGE_DELAY_MS}
          extensions={extensions}
          onChange={content => {
            // Typing paused: whether the document is back to what was saved.
            onDirty(JSON.stringify(content) !== saved.current);
          }}
        />
      </Box>
    );
  }
);
DocsFileBody.displayName = 'DocsFileBody';

export default DocsFileBody;
