/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The notebook file and the document file with their kernel source, over
 * stand-ins for jupyter-react's notebook and Datalayer Docs' editor: a
 * notebook opens with no source and starts nothing, is not unsaved by what
 * the editor writes on opening, is unsaved by an edit and saved again by
 * its undo, is saved as its model holds it, asks to pick a source when Run
 * is asked, and is rebuilt on the source picked from what it held; a
 * document keeps a manager with no server until a source is picked, then
 * takes the picked one.
 */

import type { ServiceManager } from '@jupyterlab/services';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Listener = () => void;

/** What the stand-ins were last given, and the notebook's model. */
const seen = vi.hoisted(() => ({
  notebook: null as null | Record<string, unknown>,
  notebooks: 0,
  docs: null as null | Record<string, unknown>,
  /** The app's Jupyter service manager, as jupyter-react's store holds it. */
  manager: undefined as unknown,
  /** What the notebook's model holds, and who listens to its changes. */
  held: null as unknown,
  listeners: [] as Listener[],
  /** What a source is mapped to. */
  service: vi.fn(),
}));

vi.mock('@datalayer/jupyter-react', async () => {
  const { useEffect } = await import('react');
  return {
    ServiceManagerLess: class {
      serverless = true;
    },
    jupyterReactStore: {
      getState: () => ({
        serviceManager: seen.manager,
        setServiceManager: (manager: unknown) => {
          seen.manager = manager;
        },
      }),
    },
    notebookStore: {
      subscribe: () => () => undefined,
      getState: () => ({
        notebooks: new Map(),
        run: vi.fn(),
        runAll: vi.fn(),
        interrupt: vi.fn(),
        delete: vi.fn(),
      }),
    },
    CellSidebarExtension: class {},
    CellSidebarButton: () => null,
    Notebook: (props: Record<string, unknown>) => {
      seen.notebook = props;
      const { nbformat, onNotebookModelChanged } = props;
      // As the real one: a model made of the content it is given, told once.
      useEffect(() => {
        seen.notebooks += 1;
        seen.held = nbformat;
        seen.listeners = [];
        (onNotebookModelChanged as (model: unknown) => void)({
          isDisposed: false,
          toJSON: () => seen.held,
          contentChanged: {
            connect: (listener: Listener) => seen.listeners.push(listener),
          },
        });
      }, [nbformat, onNotebookModelChanged]);
      return null;
    },
  };
});

vi.mock('@datalayer/docs/lib/embed', () => ({
  parseDocsFile: (text: string) => JSON.parse(text),
  serializeDocsFile: (file: unknown) => JSON.stringify(file),
  DocEditor: (props: Record<string, unknown>) => {
    seen.docs = props;
    return null;
  },
}));

vi.mock('@datalayer/docs/style/index.css', () => ({}));

vi.mock('../../../contexts/ServiceContext', () => ({
  useService: () => null,
}));

vi.mock('../../../services/kernelSources', () => ({
  KERNEL_SOURCE_DEPS: {},
  kernelServiceOf: seen.service,
}));

import {
  parseNotebookFile,
  serializeNotebookFile,
} from '../../../../shared/notebookFile';
import DocsFileBody from '../DocsFileBody';
import NotebookFileBody, { SETTLE_DELAY_MS } from '../NotebookFileBody';
import type { FileBodyHandle } from '../types';

const onDirty = vi.fn();

const FILE = {
  cells: [
    {
      cell_type: 'code',
      execution_count: null,
      id: 'a',
      metadata: {},
      outputs: [],
      source: ['x = 1\n', 'x'],
    },
  ],
  metadata: {},
  nbformat: 4,
  nbformat_minor: 5,
};

/** The notebook as the editor holds it, its one cell's source as given. */
const editorHolds = (source: string) => ({
  nbformat: 4,
  nbformat_minor: 5,
  metadata: {
    kernelspec: { name: 'python', display_name: 'Python (Pyodide)' },
    language_info: { name: 'python' },
  },
  cells: [
    {
      cell_type: 'code',
      execution_count: null,
      id: 'a',
      metadata: { editable: true },
      outputs: [],
      source,
    },
  ],
});

/** The model changed, to this. */
const change = (held: unknown) =>
  act(() => {
    seen.held = held;
    seen.listeners.forEach(listener => listener());
  });

const manager = (name: string) =>
  ({
    name,
    isDisposed: false,
    dispose: vi.fn(),
  }) as unknown as ServiceManager.IManager;

const pick = (value: string) =>
  fireEvent.change(screen.getByTestId('kernel-source'), { target: { value } });

beforeEach(() => {
  onDirty.mockReset();
  seen.notebook = null;
  seen.notebooks = 0;
  seen.docs = null;
  seen.manager = undefined;
  seen.held = null;
  seen.listeners = [];
  seen.service.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('a notebook file', () => {
  const shown = (write: (text: string) => Promise<void>) => {
    const ref = createRef<FileBodyHandle>();
    render(
      <NotebookFileBody
        ref={ref}
        text={JSON.stringify(FILE)}
        fileKey="n1"
        stem="analysis"
        folder="/home/ada/work"
        write={write}
        onDirty={onDirty}
      />
    );
    return ref;
  };

  it('opens with no source: its cells shown, no kernel started, nothing asked', () => {
    shown(vi.fn());
    expect(seen.notebook).toMatchObject({
      id: 'n1',
      nbformat: FILE,
      startDefaultKernel: false,
    });
    // Nobody else in it.
    expect(seen.notebook?.collaborationProvider).toBeUndefined();
    expect(seen.service).not.toHaveBeenCalled();
    expect(
      screen.getByTestId('notebook-file').getAttribute('data-kernel-source')
    ).toBe('none');
  });

  it('is not unsaved by what the editor writes on opening', () => {
    shown(vi.fn());
    // The kernel named, the cell editable, the source as one string.
    change(editorHolds('x = 1\nx'));
    expect(onDirty).not.toHaveBeenCalled();
  });

  it('is unsaved from the first edit, and saved again once it is undone', () => {
    vi.useFakeTimers();
    shown(vi.fn());
    change(editorHolds('x = 2\nx'));
    expect(onDirty).toHaveBeenLastCalledWith(true);
    // The undo is settled once the changes pause.
    change(editorHolds('x = 1\nx'));
    expect(onDirty).toHaveBeenCalledTimes(1);
    act(() => {
      vi.advanceTimersByTime(SETTLE_DELAY_MS);
    });
    expect(onDirty).toHaveBeenLastCalledWith(false);
  });

  it('saves the notebook its model holds, as Jupyter writes one, and is saved', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    const ref = shown(write);
    change(editorHolds('x = 2\nx'));
    await act(async () => {
      expect(await ref.current?.save()).toBe(true);
    });
    const [text] = write.mock.calls[0];
    expect(text).toBe(serializeNotebookFile(editorHolds('x = 2\nx') as never));
    const read = parseNotebookFile(text);
    expect('notebook' in read && read.notebook.cells[0].source).toEqual([
      'x = 2\n',
      'x',
    ]);
    expect(onDirty).toHaveBeenLastCalledWith(false);
    // Edited back to what the file held before: unsaved against this save.
    change(editorHolds('x = 1\nx'));
    expect(onDirty).toHaveBeenLastCalledWith(true);
  });

  it('stays unsaved when the write is refused', async () => {
    const ref = shown(vi.fn().mockRejectedValue(new Error('changed on disk')));
    change(editorHolds('x = 2\nx'));
    await act(async () => {
      expect(await ref.current?.save()).toBe(false);
    });
    expect(onDirty).toHaveBeenLastCalledWith(true);
  });

  it('asks to pick where the code runs when Run is asked with no source', () => {
    shown(vi.fn());
    expect(screen.queryByTestId('kernel-source-ask')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Run cell' }));
    expect(screen.getByTestId('kernel-source-ask').textContent).toContain(
      'Pick where the code runs first'
    );
    expect(document.activeElement).toBe(screen.getByTestId('kernel-source'));
  });

  it('is rebuilt on the source picked, from what it held, in the file’s folder', async () => {
    const lite = manager('lite');
    seen.service.mockResolvedValue({ manager: lite, dispose: vi.fn() });
    shown(vi.fn());
    change(editorHolds('x = 2\nx'));
    pick('pyodide');
    await waitFor(() => expect(seen.notebook?.serviceManager).toBe(lite));
    expect(seen.service).toHaveBeenCalledWith(
      { type: 'pyodide' },
      { folder: '/home/ada/work' },
      expect.anything()
    );
    expect(seen.notebook).toMatchObject({
      nbformat: editorHolds('x = 2\nx'),
      startDefaultKernel: true,
    });
    expect(
      screen.getByTestId('notebook-file').getAttribute('data-kernel-source')
    ).toBe('pyodide');
    // Still the edit made before the source was picked: unsaved.
    expect(onDirty).toHaveBeenLastCalledWith(true);
  });

  it('says why a source did not start, and keeps the notebook', async () => {
    seen.service.mockRejectedValue(
      new Error(
        'No Jupyter is installed on this machine: run `pip install jupyter_server ipykernel`.'
      )
    );
    shown(vi.fn());
    pick('local');
    await waitFor(() =>
      expect(screen.getByTestId('kernel-source-error').textContent).toContain(
        'pip install jupyter_server ipykernel'
      )
    );
    await waitFor(() =>
      expect(seen.notebook).toMatchObject({ startDefaultKernel: false })
    );
    expect(
      screen.getByTestId('notebook-file').getAttribute('data-kernel-source')
    ).toBe('none');
  });

  it('refuses a file that is not a notebook, in a sentence', () => {
    render(
      <NotebookFileBody
        text='{"nbformat": 3}'
        fileKey="n2"
        stem="old"
        write={vi.fn()}
        onDirty={onDirty}
      />
    );
    expect(screen.getByText(/the app opens nbformat 4/)).toBeTruthy();
    expect(seen.notebook).toBeNull();
  });
});

describe('a document file', () => {
  const shown = () =>
    render(
      <DocsFileBody
        text={JSON.stringify({ title: 'Notes', content: { v: 1 } })}
        fileKey="d1"
        stem="notes"
        folder="/home/ada/work"
        write={vi.fn()}
        onDirty={onDirty}
      />
    );

  it('opens with no source: a manager with no server, its cells not run', () => {
    shown();
    expect(seen.manager).toMatchObject({ serverless: true });
    expect(seen.docs).toMatchObject({
      content: { v: 1 },
      documentKey: 'd1:none',
      runtimeEnabled: false,
    });
    expect(seen.service).not.toHaveBeenCalled();
  });

  it('takes the manager of the source picked, and runs its cells on it', async () => {
    const local = manager('local');
    seen.service.mockResolvedValue({ manager: local, dispose: vi.fn() });
    const { unmount } = shown();
    pick('local');
    await waitFor(() => expect(seen.manager).toBe(local));
    expect(seen.service).toHaveBeenCalledWith(
      { type: 'local' },
      { folder: '/home/ada/work' },
      expect.anything()
    );
    await waitFor(() =>
      expect(seen.docs).toMatchObject({
        content: { v: 1 },
        documentKey: 'd1:local',
        runtimeEnabled: true,
      })
    );
    // The document closed: nothing is left calling the source's server.
    unmount();
    expect(seen.manager).toMatchObject({ serverless: true });
  });

  it('is rebuilt on the source picked from what was typed, and stays unsaved', async () => {
    seen.service.mockResolvedValue({
      manager: manager('lite'),
      dispose: vi.fn(),
    });
    shown();
    // The editor as the body's extension sees it: its update listener.
    const updates: ((update: unknown) => void)[] = [];
    const [extension] = seen.docs?.extensions as [
      { register: (editor: unknown) => () => void },
    ];
    extension.register({
      registerUpdateListener: (listener: (update: unknown) => void) => {
        updates.push(listener);
        return () => undefined;
      },
    });
    const state = (content: unknown, empty = false) => ({
      toJSON: () => content,
      isEmpty: () => empty,
    });
    const tell = (content: unknown, before: unknown) =>
      updates.forEach(listener =>
        listener({
          editorState: state(content),
          prevEditorState: before,
          dirtyElements: new Map([['root', true]]),
          dirtyLeaves: new Set(),
          tags: new Set(),
        })
      );
    // The file taken in, then a key.
    tell({ v: 1 }, state(null, true));
    tell({ v: 2 }, state({ v: 1 }));
    expect(onDirty).toHaveBeenLastCalledWith(true);
    pick('pyodide');
    await waitFor(() =>
      expect(seen.docs).toMatchObject({
        content: { v: 2 },
        documentKey: 'd1:pyodide',
        runtimeEnabled: true,
      })
    );
    // The rebuilt editor takes that content in: not the file read again.
    tell({ v: 2 }, state(null, true));
    (seen.docs?.onChange as (content: unknown) => void)({ v: 2 });
    expect(onDirty).toHaveBeenLastCalledWith(true);
  });
});
