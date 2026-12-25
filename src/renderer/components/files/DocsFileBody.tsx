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
 * The code cells run where the bar above the document says
 * (`RuntimeSelector`, `hooks/useKernelSource`): Pyodide in the app, a kernel
 * of this machine started in the file's folder, or a cloud runtime. A file
 * opens with no source, and its cells do not run. The editor's Jupyter
 * parts still look for a service manager, and with none they build one on
 * the configured Jupyter server, Datalayer's, and poll it, signed in or
 * not: a manager with no server behind it is published before the editor
 * is drawn, when the app has none, so that the editor takes that one and
 * nothing is called. Once a source is picked and started, its manager is
 * published in its place and the editor is rebuilt on it, from the state it
 * held: nothing typed is lost. The manager published is the app's, as the
 * editor's Jupyter parts read it: the document picked last says where the
 * cells of the documents open run.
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
import { NO_KERNEL_SOURCE } from '../../../shared/kernelSources';
import { useKernelSource } from '../../hooks/useKernelSource';
import { KernelSourceNotice } from '../runtime/KernelSourceNotice';
import { RuntimeSelector } from '../runtime/RuntimeSelector';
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
  ({ text, fileKey, folder, write, onDirty }, ref) => {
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
    // Whether the editor took the file in: a rebuild for another kernel
    // source is not the file read again.
    const taken = useRef(false);
    if (shown.current !== file) {
      shown.current = file;
      held.current = null;
      taken.current = false;
      saved.current = file ? JSON.stringify(file.content) : '';
    }
    const kernelSource = useKernelSource({ folder });
    // The source whose manager the app has for the editor to take; null
    // before any is published. The editor is drawn once one is, and
    // rebuilt when it changes.
    const [published, setPublished] = useState<string | null>(null);
    const { ready: sourceReady, manager, key: sourceKey } = kernelSource;
    useEffect(() => {
      const store = jupyterReactStore.getState();
      if (sourceReady && manager) {
        store.setServiceManager(manager);
        setPublished(sourceKey);
        return () => {
          // The source is left: nothing calls its server any more.
          const now = jupyterReactStore.getState();
          if (now.serviceManager === manager) {
            now.setServiceManager(new ServiceManagerLess());
          }
        };
      }
      if (store.serviceManager === undefined) {
        store.setServiceManager(new ServiceManagerLess());
      }
      setPublished(NO_KERNEL_SOURCE);
      return undefined;
    }, [sourceReady, manager, sourceKey]);
    // What the editor is built from: the file, then, at a rebuild, the
    // state it held.
    const built = useRef<{ on: string | null; content?: DocsFile['content'] }>({
      on: null,
    });
    if (file && published !== null && built.current.on !== published) {
      built.current = {
        on: published,
        content: held.current
          ? (held.current.toJSON() as unknown as DocsFile['content'])
          : (built.current.content ?? file.content),
      };
    }
    const dirtied = useRef(onDirty);
    dirtied.current = onDirty;
    // One array for the editor's life: a new one would rebuild the editor.
    const extensions = useMemo(
      () => [
        heldStateExtension({
          loaded: state => {
            if (!taken.current) {
              taken.current = true;
              saved.current = JSON.stringify(state.toJSON());
            }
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
    if (published === null) {
      return null;
    }
    return (
      <Box
        sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}
        data-testid="docs-file"
        data-kernel-source={published}
      >
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'flex-end',
            px: 2,
            py: 1,
            flexShrink: 0,
            borderBottom: '1px solid',
            borderColor: 'border.muted',
          }}
        >
          <RuntimeSelector
            selected={kernelSource.source}
            onSelected={kernelSource.pick}
            disabled={kernelSource.connecting}
          />
        </Box>
        <KernelSourceNotice state={kernelSource} asked={false} />
        <Box sx={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
          <DocEditor
            content={built.current.content}
            documentKey={`${fileKey}:${published}`}
            changeDelay={CHANGE_DELAY_MS}
            extensions={extensions}
            runtimeEnabled={published !== NO_KERNEL_SOURCE}
            onChange={content => {
              // Typing paused: whether the document is back to what was saved.
              onDirty(JSON.stringify(content) !== saved.current);
            }}
          />
        </Box>
      </Box>
    );
  }
);
DocsFileBody.displayName = 'DocsFileBody';

export default DocsFileBody;
