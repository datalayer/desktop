/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The editor of a `.ipynb` file: jupyter-react's `Notebook` over the
 * notebook the file holds (`shared/notebookFile`), with nobody else in it:
 * no collaboration, no account.
 *
 * - **Where the code runs** is picked in the bar above the cells
 *   (`RuntimeSelector`): Pyodide in the app, a kernel of this machine
 *   started in the file's folder, or a cloud runtime. A file opens with no
 *   source, and nothing is started or called for it; Run then asks to pick
 *   one. The notebook is rebuilt when the source changes, from what the
 *   editor held: nothing typed is lost.
 * - **Save** writes the notebook's model as it is now, laid out as Jupyter
 *   writes a notebook.
 * - **Unsaved** is measured against the notebook as it was read or last
 *   saved, without what the editor writes by opening it (the kernel's name
 *   in the metadata, `editable` on every cell, a source as one string): a
 *   notebook just opened is not unsaved, and one edited back to what was
 *   saved is saved again.
 *
 * @module renderer/components/files/NotebookFileBody
 */

import {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { INotebookContent } from '@jupyterlab/nbformat';
import type { NotebookModel } from '@jupyterlab/notebook';
import {
  CellSidebarButton,
  CellSidebarExtension,
  Notebook,
} from '@datalayer/jupyter-react';
import { Box, Notice } from '@datalayer/primer-addons';
import { AlertIcon } from '@primer/octicons-react';
import type { KernelSource } from '../../../shared/kernelSources';
import {
  type NotebookFile,
  notebookHeld,
  parseNotebookFile,
  serializeNotebookFile,
} from '../../../shared/notebookFile';
import { useKernelSource } from '../../hooks/useKernelSource';
import { useNotebookHeight } from '../../hooks/useNotebookHeight';
import { NotebookControls } from '../notebook/NotebookControls';
import { KernelSourceNotice } from '../runtime/KernelSourceNotice';
import { RuntimeSelector } from '../runtime/RuntimeSelector';
import type { FileBodyHandle, FileBodyProps } from './types';

/** How long changes pause before an unsaved notebook is compared with what was saved, in ms. */
export const SETTLE_DELAY_MS = 250;

const NotebookFileBody = forwardRef<FileBodyHandle, FileBodyProps>(
  ({ text, fileKey, folder, write, onDirty }, ref) => {
    const read = useMemo(() => parseNotebookFile(text), [text]);
    const file = 'notebook' in read ? read.notebook : null;
    const kernelSource = useKernelSource({ folder });
    // What the notebook is built from: the file, then, when the source
    // changes, what the editor held.
    const [content, setContent] = useState<NotebookFile | null>(file);
    const model = useRef<NotebookModel | null>(null);
    // What "saved" is, and whether the editor holds something else.
    const saved = useRef(file ? notebookHeld(file) : '');
    const dirty = useRef(false);
    const settling = useRef<ReturnType<typeof setTimeout> | null>(null);
    const dirtied = useRef(onDirty);
    dirtied.current = onDirty;
    // Run was asked with nowhere to run: the picker is shown to.
    const [asked, setAsked] = useState(false);
    const picker = useRef<HTMLSelectElement>(null);
    const container = useRef<HTMLDivElement>(null);
    useNotebookHeight(container, fileKey);

    /** The notebook the editor holds now. */
    const held = useCallback((): NotebookFile | null => {
      const now = model.current;
      return now && !now.isDisposed
        ? (now.toJSON() as unknown as NotebookFile)
        : null;
    }, []);

    /** Whether the editor holds what was saved, told to the page. */
    const settle = useCallback(() => {
      settling.current = null;
      const now = held();
      if (!now) {
        return;
      }
      const next = notebookHeld(now) !== saved.current;
      if (next !== dirty.current) {
        dirty.current = next;
        dirtied.current(next);
      }
    }, [held]);

    // One function for the notebook's life: a new one would tell it again.
    const onModel = useCallback(
      (next: NotebookModel | null) => {
        model.current = next;
        if (!next) {
          return;
        }
        const changed = () => {
          if (settling.current) {
            clearTimeout(settling.current);
            settling.current = null;
          }
          if (!dirty.current) {
            // Unsaved from the first change that is one: a Save or a close
            // asked right after a key finds it.
            settle();
            return;
          }
          // Already unsaved: whether an undo brought it back is settled
          // once the changes pause.
          settling.current = setTimeout(settle, SETTLE_DELAY_MS);
        };
        next.contentChanged.connect(changed);
        next.metadataChanged?.connect(changed);
      },
      [settle]
    );

    const pick = useCallback(
      (source: KernelSource | null) => {
        // The notebook is rebuilt for the new source, from what it holds.
        const now = held();
        if (now) {
          setContent(now);
        }
        setAsked(false);
        kernelSource.pick(source);
      },
      [held, kernelSource.pick]
    );

    useImperativeHandle(
      ref,
      () => ({
        save: async () => {
          const now = held() ?? content;
          if (!now) {
            return false;
          }
          try {
            await write(serializeNotebookFile(now));
          } catch {
            // The page said why.
            return false;
          }
          saved.current = notebookHeld(now);
          if (settling.current) {
            clearTimeout(settling.current);
          }
          // A change made while the file was being written keeps it unsaved.
          const after = held();
          const next = after ? notebookHeld(after) !== saved.current : false;
          dirty.current = next;
          onDirty(next);
          return true;
        },
      }),
      [held, content, write, onDirty]
    );

    const extensions = useMemo(
      () => [new CellSidebarExtension({ factory: CellSidebarButton })],
      []
    );

    if (!file || !content) {
      return (
        <Notice tone="danger" icon={AlertIcon} sx={{ m: 3 }}>
          {'refusal' in read ? read.refusal : ''}
        </Notice>
      );
    }
    return (
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
          minHeight: 0,
        }}
        data-testid="notebook-file"
        data-kernel-source={kernelSource.key}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 2,
            px: 2,
            py: 2,
            flexShrink: 0,
            borderBottom: '1px solid',
            borderColor: 'border.muted',
          }}
        >
          <NotebookControls
            notebookId={fileKey}
            connected={kernelSource.ready}
            onPickSource={() => {
              setAsked(true);
              picker.current?.focus();
            }}
          />
          <Box sx={{ ml: 'auto' }}>
            <RuntimeSelector
              selected={kernelSource.source}
              onSelected={pick}
              disabled={kernelSource.connecting}
              selectRef={picker}
            />
          </Box>
        </Box>
        <KernelSourceNotice state={kernelSource} asked={asked} />
        <Box
          ref={container}
          sx={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            width: '100%',
            minHeight: 0,
          }}
        >
          {kernelSource.manager ? (
            <Notebook
              key={`${fileKey}-${kernelSource.key}`}
              id={fileKey}
              height="100%"
              maxHeight="100%"
              nbformat={content as unknown as INotebookContent}
              serviceManager={kernelSource.manager}
              startDefaultKernel={kernelSource.ready}
              readonly={false}
              cellSidebarMargin={120}
              extensions={extensions}
              onNotebookModelChanged={onModel}
            />
          ) : null}
        </Box>
      </Box>
    );
  }
);
NotebookFileBody.displayName = 'NotebookFileBody';

export default NotebookFileBody;
