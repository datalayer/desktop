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
 * was saved (an undo).
 *
 * The code cells do not run here: a file of this machine has no runtime.
 * The editor's Jupyter parts still look for a service manager, and with
 * none they build one on the configured Jupyter server, Datalayer's, and
 * poll it, signed in or not. A manager with no server behind it is
 * published before the editor is drawn, when the app has none, so that the
 * editor takes that one.
 *
 * "Unsaved" is measured against the document as the editor wrote it out
 * when it took the file in, not against the file's own JSON: the editor
 * writes every default a file may leave out, so the two differ for a
 * document nobody touched.
 *
 * @module renderer/components/files/DocsFileBody
 */

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { HISTORY_MERGE_TAG, defineExtension, type EditorState } from 'lexical';
import {
  ServiceManagerLess,
  jupyterReactStore,
} from '@datalayer/jupyter-react';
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

/** What the editor's state is handed out to. */
export type HeldStateListener = {
  /** The file's content was put in the empty editor: the state it made of it. */
  loaded: (state: EditorState) => void;
  /**
   * The content changed, to this state. `edited` is false for a change the
   * editor made by itself (a node it put in order as one of its parts
   * started), which is not somebody's edit.
   */
  changed: (state: EditorState, edited: boolean) => void;
};

/**
 * An extension that hands the editor's state out at every change of the
 * content, at once. A selection move is not a change: only updates with
 * dirty nodes count. The file's own content put in the empty editor is told
 * apart (`loaded`), and so is a change the editor made by itself, which
 * Lexical merges into the history instead of making it a step of its own.
 *
 * @param listener - Given the state the editor holds now.
 *
 * @returns The extension.
 */
export const heldStateExtension = (listener: HeldStateListener) =>
  defineExtension({
    name: '@datalayer/desktop/files/HeldState',
    register: editor =>
      editor.registerUpdateListener(
        ({
          editorState,
          prevEditorState,
          dirtyElements,
          dirtyLeaves,
          tags,
        }) => {
          if (dirtyElements.size === 0 && dirtyLeaves.size === 0) {
            return;
          }
          if (prevEditorState.isEmpty()) {
            listener.loaded(editorState);
            return;
          }
          listener.changed(editorState, !tags.has(HISTORY_MERGE_TAG));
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
    // first one), the edits counted, and what "saved" is, as text: the
    // document as the editor wrote it out when it took the file in, then
    // each content saved.
    const held = useRef<EditorState | null>(null);
    const changes = useRef(0);
    const saved = useRef<string>('');
    const shown = useRef<DocsFile | null | undefined>(undefined);
    if (shown.current !== file) {
      shown.current = file;
      held.current = null;
      saved.current = file ? JSON.stringify(file.content) : '';
    }
    // Drawn once the app has a service manager for the editor to take.
    const [ready, setReady] = useState(
      () => jupyterReactStore.getState().serviceManager !== undefined
    );
    useEffect(() => {
      const store = jupyterReactStore.getState();
      if (store.serviceManager === undefined) {
        store.setServiceManager(new ServiceManagerLess());
      }
      setReady(true);
    }, []);
    const dirtied = useRef(onDirty);
    dirtied.current = onDirty;
    // One array for the editor's life: a new one would rebuild the editor.
    const extensions = useMemo(
      () => [
        heldStateExtension({
          loaded: state => {
            saved.current = JSON.stringify(state.toJSON());
          },
          changed: (state, edited) => {
            held.current = state;
            // A change of the editor's own is settled when the content is
            // told: unsaved only if the document is not what was saved.
            if (edited) {
              changes.current += 1;
              dirtied.current(true);
            }
          },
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
          const state = held.current;
          const content = state
            ? (state.toJSON() as unknown as DocsFile['content'])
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
          // Nothing changed: the file is written as it was read, and what
          // "saved" is stays the editor's own writing of it.
          if (state) {
            saved.current = JSON.stringify(content);
          }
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
    if (!ready) {
      return null;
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
