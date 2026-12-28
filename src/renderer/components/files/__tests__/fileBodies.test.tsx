/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The editors of the three kinds of file over stand-ins for their
 * packages' editors: a document nobody touched is not unsaved, whatever
 * the editor makes of its file, and reaches no Jupyter server; it is
 * unsaved from the first key and a save
 * writes what the editor holds then, not the content it told last; a
 * change made while a file is being written keeps the file unsaved, said
 * before the save answers, whatever the package's editor says after; a
 * deck's "unsaved" is the editor's own measure.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, renderHook } from '@testing-library/react';
import { createRef } from 'react';

/** What each stand-in editor was last given, and how its save is asked. */
const seen = vi.hoisted(() => ({
  cells: null as null | Record<string, (...given: never[]) => unknown>,
  deck: null as null | Record<string, unknown>,
  deckHost: null as null | Record<string, unknown>,
  deckAsks: {} as { variant?: string; colorMode?: string },
  docs: null as null | Record<string, unknown>,
  /** What the spreadsheet's model was asked to tell of its room. */
  cellsRoom: null as null | ((state: unknown) => void),
  /** How many times the spreadsheet editor was told its workbook is the saved one. */
  cellsMarked: 0,
  /** The deck on screen, as the deck editor's handle answers it. */
  deckSpec: { slides: ['on screen'] } as unknown,
  /** Whether the deck on screen has errors. */
  deckInvalid: false,
  /** The app's Jupyter service manager, as jupyter-react's store holds it. */
  manager: undefined as unknown,
}));

vi.mock('@datalayer/jupyter-react', () => ({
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
}));

vi.mock('@datalayer/cells/editor', async () => {
  const { forwardRef, useImperativeHandle } = await import('react');
  return {
    parseCellsFile: (text: string) => JSON.parse(text),
    serializeCellsFile: (workbook: unknown) => JSON.stringify(workbook),
    SpreadsheetEditor: forwardRef<unknown, Record<string, never>>(
      (props, ref) => {
        seen.cells = props;
        useImperativeHandle(ref, () => ({
          // As the package's: the host's save, then "saved" whatever came meanwhile.
          save: async () => {
            await (seen.cells?.onSave as (workbook: unknown) => unknown)({
              sheets: ['now'],
            });
            return true;
          },
          model: () => ({
            subscribeCollaboration: (listener: (state: unknown) => void) => {
              seen.cellsRoom = listener;
              return () => {
                seen.cellsRoom = null;
              };
            },
          }),
          markSaved: () => {
            seen.cellsMarked += 1;
          },
        }));
        return null;
      }
    ),
  };
});

vi.mock('@datalayer/decks', async () => {
  const { forwardRef, useImperativeHandle } = await import('react');
  return {
    YAML_SPEC_TEXT: { parse: (text: string) => ({ value: JSON.parse(text) }) },
    deckSpecToYaml: (spec: unknown) => JSON.stringify(spec),
    validateDeckSpec: (spec: unknown) =>
      seen.deckInvalid
        ? { valid: false, issues: [{ where: 'slides', message: 'no' }] }
        : { valid: true, spec, issues: [] },
    DecksHostProvider: ({
      host,
      children,
    }: {
      host: Record<string, unknown>;
      children: React.ReactNode;
    }) => {
      seen.deckHost = host;
      return children;
    },
    useDeckThemeOverride: () => seen.deckAsks,
    DeckEditor: forwardRef<unknown, Record<string, unknown>>((props, ref) => {
      seen.deck = props;
      useImperativeHandle(ref, () => ({
        save: async () => {
          await (seen.deck?.onSave as (spec: unknown) => unknown)({
            slides: ['now'],
          });
          return true;
        },
        spec: () => seen.deckSpec,
      }));
      return null;
    }),
  };
});

vi.mock('@datalayer/decks/plugin', () => ({
  useDeckToolbarItems: () => [],
  useContributedDeckComponents: () => undefined,
}));

vi.mock('@datalayer/docs/lib/embed', () => ({
  parseDocsFile: (text: string) => JSON.parse(text),
  serializeDocsFile: (file: unknown) => JSON.stringify(file),
  DocEditor: (props: Record<string, unknown>) => {
    seen.docs = props;
    return null;
  },
}));

vi.mock('@datalayer/docs/style/index.css', () => ({}));

import CellsFileBody from '../CellsFileBody';
import DeckFileBody, { useDesktopDeckTheme } from '../DeckFileBody';
import { useThemeStore } from '../../../theme/themeStore';
import DocsFileBody from '../DocsFileBody';
import type { FileBodyHandle } from '../types';

const onDirty = vi.fn();

/** A write that ends when the test says. */
const slowWrite = () => {
  const texts: string[] = [];
  const ends: (() => void)[] = [];
  const write = vi.fn(
    (text: string) =>
      new Promise<void>(resolve => {
        texts.push(text);
        ends.push(resolve);
      })
  );
  return { write, texts, end: () => ends.shift()?.() };
};

beforeEach(() => {
  onDirty.mockReset();
  seen.cells = null;
  seen.deck = null;
  seen.deckHost = null;
  seen.deckAsks = {};
  seen.docs = null;
  seen.manager = undefined;
  seen.cellsRoom = null;
  seen.cellsMarked = 0;
  seen.deckSpec = { slides: ['on screen'] };
  seen.deckInvalid = false;
});

/** The room of a space's artifact, as its door answered. */
const roomOf = (id: string, readOnly = false) => ({
  url: 'wss://spacer.example/api/spacer/v1/sync',
  id,
  user: { id: 'u1', name: 'Ada', color: '#8250df' },
  readOnly,
  token: async () => 'room-token',
});

describe('a document', () => {
  /** The editor as the extension sees it: its update listeners. */
  const editorOf = (extensions: unknown) => {
    const listeners: ((update: unknown) => void)[] = [];
    const [extension] = extensions as [
      { register: (editor: unknown) => () => void },
    ];
    extension.register({
      registerUpdateListener: (listener: (update: unknown) => void) => {
        listeners.push(listener);
        return () => undefined;
      },
    });
    const state = (content: unknown, empty = false) => ({
      toJSON: () => content,
      isEmpty: () => empty,
    });
    return {
      /** A key: the content changed, from what it was. */
      type: (content: unknown, before: unknown = {}) =>
        listeners.forEach(listener =>
          listener({
            editorState: state(content),
            prevEditorState: state(before),
            dirtyElements: new Map([['root', true]]),
            dirtyLeaves: new Set(),
            tags: new Set(),
          })
        ),
      /** The editor put a node in order by itself, merged into the history. */
      settle: (content: unknown, before: unknown = {}) =>
        listeners.forEach(listener =>
          listener({
            editorState: state(content),
            prevEditorState: state(before),
            dirtyElements: new Map([['root', true]]),
            dirtyLeaves: new Set(),
            tags: new Set(['history-merge']),
          })
        ),
      /** The caret moved: nothing of the content changed. */
      select: (content: unknown) =>
        listeners.forEach(listener =>
          listener({
            editorState: state(content),
            prevEditorState: state(content),
            dirtyElements: new Map(),
            dirtyLeaves: new Set(),
            tags: new Set(),
          })
        ),
      /** The file's content put in the editor as it is built. */
      fill: (content: unknown) =>
        listeners.forEach(listener =>
          listener({
            editorState: state(content),
            prevEditorState: state(null, true),
            dirtyElements: new Map([['root', true]]),
            dirtyLeaves: new Set(),
            tags: new Set(['history-merge']),
          })
        ),
    };
  };

  const shown = (write: (text: string) => Promise<void>) => {
    const ref = createRef<FileBodyHandle>();
    render(
      <DocsFileBody
        ref={ref}
        text={JSON.stringify({ title: 'Notes', content: { v: 1 } })}
        fileKey="d1"
        stem="notes"
        write={write}
        onDirty={onDirty}
      />
    );
    return { ref, editor: editorOf(seen.docs?.extensions) };
  };

  it('is not unsaved when nobody touched it, though the editor writes more than the file holds', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    const { ref, editor } = shown(write);
    // The editor writes the defaults the file left out.
    editor.fill({ v: 1, direction: null });
    expect(onDirty).not.toHaveBeenCalled();
    // The content it tells a moment later is the file as it took it in.
    (seen.docs?.onChange as (content: unknown) => void)({
      v: 1,
      direction: null,
    });
    expect(onDirty).not.toHaveBeenCalledWith(true);
    // Saved untouched, the file is written as it was read, and stays saved.
    await act(async () => {
      await ref.current?.save();
    });
    expect(write).toHaveBeenCalledWith(
      JSON.stringify({ title: 'Notes', content: { v: 1 } })
    );
    (seen.docs?.onChange as (content: unknown) => void)({
      v: 1,
      direction: null,
    });
    expect(onDirty).not.toHaveBeenCalledWith(true);
    // A real edit is still one.
    editor.type({ v: 2, direction: null });
    expect(onDirty).toHaveBeenLastCalledWith(true);
  });

  it('is not unsaved by a change the editor made by itself, unless the content differs', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    const { ref, editor } = shown(write);
    editor.fill({ v: 1 });
    // A node put in order as a part of the editor started: the same content.
    editor.settle({ v: 1 });
    expect(onDirty).not.toHaveBeenCalled();
    (seen.docs?.onChange as (content: unknown) => void)({ v: 1 });
    expect(onDirty).toHaveBeenLastCalledWith(false);
    // One that changed the content is unsaved once the content is told,
    // and a save writes it.
    editor.settle({ v: 1, tidy: true });
    (seen.docs?.onChange as (content: unknown) => void)({ v: 1, tidy: true });
    expect(onDirty).toHaveBeenLastCalledWith(true);
    await act(async () => {
      await ref.current?.save();
    });
    expect(write).toHaveBeenCalledWith(
      JSON.stringify({ title: 'Notes', content: { v: 1, tidy: true } })
    );
    expect(onDirty).toHaveBeenLastCalledWith(false);
  });

  it('gives the editor a service manager with no server when the app has none', () => {
    shown(vi.fn());
    expect(seen.manager).toEqual({ serverless: true });
    expect(seen.docs).not.toBeNull();
  });

  it('leaves the service manager the app already has', () => {
    const runtime = { runtime: true };
    seen.manager = runtime;
    shown(vi.fn());
    expect(seen.manager).toBe(runtime);
    expect(seen.docs).not.toBeNull();
  });

  it('is unsaved from the first key, and saves what the editor holds, not what it told last', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    const { ref, editor } = shown(write);
    editor.fill({ v: 1 });
    editor.select({ v: 1 });
    expect(onDirty).not.toHaveBeenCalled();
    // A key, then Save at once: the editor has told nothing yet.
    editor.type({ v: 2 });
    expect(onDirty).toHaveBeenLastCalledWith(true);
    let written = false;
    await act(async () => {
      written = (await ref.current?.save()) ?? false;
    });
    expect(written).toBe(true);
    expect(write).toHaveBeenCalledWith(
      JSON.stringify({ title: 'Notes', content: { v: 2 } })
    );
    expect(onDirty).toHaveBeenLastCalledWith(false);
    // The content told a moment later is the one saved: still nothing unsaved.
    (seen.docs?.onChange as (content: unknown) => void)({ v: 2 });
    expect(onDirty).toHaveBeenLastCalledWith(false);
  });

  it('saves the file as it was read when nothing was typed', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    const { ref } = shown(write);
    await act(async () => {
      await ref.current?.save();
    });
    expect(write).toHaveBeenCalledWith(
      JSON.stringify({ title: 'Notes', content: { v: 1 } })
    );
  });

  it('stays unsaved for a key pressed while it is written', async () => {
    const { write, texts, end } = slowWrite();
    const { ref, editor } = shown(write);
    editor.type({ v: 2 });
    let saving: Promise<boolean> | undefined;
    act(() => {
      saving = ref.current?.save();
    });
    editor.type({ v: 3 });
    end();
    await act(async () => {
      expect(await saving).toBe(true);
    });
    expect(texts).toEqual([
      JSON.stringify({ title: 'Notes', content: { v: 2 } }),
    ]);
    expect(onDirty).toHaveBeenLastCalledWith(true);
    // Typing paused: what is held is not what was saved.
    (seen.docs?.onChange as (content: unknown) => void)({ v: 3 });
    expect(onDirty).toHaveBeenLastCalledWith(true);
    // An undo back to what was saved settles it.
    (seen.docs?.onChange as (content: unknown) => void)({ v: 2 });
    expect(onDirty).toHaveBeenLastCalledWith(false);
  });

  it('answers a write refused with false, the file still unsaved', async () => {
    const write = vi.fn().mockRejectedValue(new Error('changed on disk'));
    const { ref, editor } = shown(write);
    editor.type({ v: 2 });
    await act(async () => {
      expect(await ref.current?.save()).toBe(false);
    });
    expect(onDirty).toHaveBeenLastCalledWith(true);
  });
});

describe('a spreadsheet', () => {
  const shown = (write: (text: string) => Promise<void>) => {
    const ref = createRef<FileBodyHandle>();
    render(
      <CellsFileBody
        ref={ref}
        text={JSON.stringify({ sheets: [] })}
        fileKey="c1"
        stem="budget"
        write={write}
        onDirty={onDirty}
      />
    );
    return ref;
  };
  const said = (state: { dirty: boolean; saving: boolean }) =>
    (seen.cells?.onStateChange as (state: unknown) => void)(state);
  const edit = () => (seen.cells?.onChange as () => void)();

  it('saves through the editor, and says nothing unsaved before it answers', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    const ref = shown(write);
    edit();
    said({ dirty: true, saving: false });
    expect(onDirty).toHaveBeenLastCalledWith(true);
    await act(async () => {
      expect(await ref.current?.save()).toBe(true);
    });
    expect(write).toHaveBeenCalledWith(JSON.stringify({ sheets: ['now'] }));
    expect(onDirty).toHaveBeenLastCalledWith(false);
  });

  it('stays unsaved for a cell changed while it is written, whatever the editor says after', async () => {
    const { write, end } = slowWrite();
    const ref = shown(write);
    edit();
    said({ dirty: true, saving: false });
    let saving: Promise<boolean> | undefined;
    act(() => {
      saving = ref.current?.save();
    });
    edit();
    end();
    await act(async () => {
      expect(await saving).toBe(true);
    });
    expect(onDirty).toHaveBeenLastCalledWith(true);
    // The package's editor says "saved" once its save is back.
    said({ dirty: false, saving: false });
    expect(onDirty).toHaveBeenLastCalledWith(true);
    // The next save, nothing changed meanwhile, settles it.
    const again = ref.current?.save();
    end();
    await act(async () => {
      expect(await again).toBe(true);
    });
    expect(onDirty).toHaveBeenLastCalledWith(false);
    said({ dirty: false, saving: false });
    expect(onDirty).toHaveBeenLastCalledWith(false);
  });
});

describe('a spreadsheet of a space, in its room', () => {
  const onViewOnly = vi.fn();
  const shown = () => {
    const room = roomOf('s1');
    onViewOnly.mockReset();
    render(
      <CellsFileBody
        text={JSON.stringify({ sheets: [] })}
        fileKey="space-s1"
        stem="Budget"
        write={vi.fn()}
        onDirty={onDirty}
        collaboration={room}
        onViewOnly={onViewOnly}
      />
    );
    return room;
  };

  it('gives the grid the room as its door answered it, and the workbook an empty room starts from', () => {
    const room = shown();

    expect(seen.cells?.collaboration).toBe(room);
    expect(seen.cells?.defaultValue).toEqual({ sheets: [] });
  });

  it('joins no room for a file of this machine', () => {
    render(
      <CellsFileBody
        text={JSON.stringify({ sheets: [] })}
        fileKey="c1"
        stem="budget"
        write={vi.fn()}
        onDirty={onDirty}
      />
    );

    expect(seen.cells).not.toHaveProperty('collaboration');
    expect(seen.cellsRoom).toBeNull();
  });

  it('takes what the room brings when it is first synced as kept, not as a change to save', async () => {
    vi.useFakeTimers();
    try {
      shown();
      // The room's workbook lands in the model: a change, as any other.
      (seen.cells?.onChange as () => void)();
      (seen.cells?.onStateChange as (state: unknown) => void)({ dirty: true });
      expect(onDirty).toHaveBeenLastCalledWith(true);

      act(() => seen.cellsRoom?.({ synced: true, readOnly: false }));
      await act(async () => {
        vi.runAllTimers();
      });

      expect(seen.cellsMarked).toBe(1);
      expect(onDirty).toHaveBeenLastCalledWith(false);
      // Synced again after a reconnection: what was typed since stays unsaved.
      (seen.cells?.onStateChange as (state: unknown) => void)({ dirty: true });
      act(() => seen.cellsRoom?.({ synced: true, readOnly: false }));
      await act(async () => {
        vi.runAllTimers();
      });
      expect(seen.cellsMarked).toBe(1);
      expect(onDirty).toHaveBeenLastCalledWith(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('tells the page when the room lets the person view only', () => {
    shown();

    // Not synced yet: the room has said nothing, the door's word stays.
    act(() => seen.cellsRoom?.({ synced: false, readOnly: false }));
    act(() => seen.cellsRoom?.(null));
    expect(onViewOnly).not.toHaveBeenCalled();
    act(() => seen.cellsRoom?.({ synced: true, readOnly: true }));
    expect(onViewOnly).toHaveBeenLastCalledWith(true);
    // Cut off, then connecting again: view only until the room says otherwise.
    act(() => seen.cellsRoom?.(null));
    act(() => seen.cellsRoom?.({ synced: false, readOnly: false }));
    expect(onViewOnly).toHaveBeenCalledTimes(1);
    act(() => seen.cellsRoom?.({ synced: true, readOnly: false }));
    expect(onViewOnly).toHaveBeenLastCalledWith(false);
  });
});

describe('a deck of a space, in its room', () => {
  const onViewOnly = vi.fn();
  const shown = (
    write: (text: string) => Promise<void>,
    room = roomOf('k1')
  ) => {
    const ref = createRef<FileBodyHandle>();
    onViewOnly.mockReset();
    render(
      <DeckFileBody
        ref={ref}
        text={JSON.stringify({ deck: {}, slides: [] })}
        fileKey="space-k1"
        stem="Roadmap"
        write={write}
        onDirty={onDirty}
        collaboration={room}
        onViewOnly={onViewOnly}
      />
    );
    return { ref, room };
  };
  const edit = () => (seen.deck?.onChange as () => void)();

  it('gives the editor the room as its door answered it, and the deck an empty room starts from', () => {
    const { room } = shown(vi.fn());

    expect(seen.deck?.collaboration).toBe(room);
    expect(seen.deck?.defaultValue).toEqual({ deck: {}, slides: [] });
    expect(onViewOnly).toHaveBeenLastCalledWith(false);
  });

  it('counts the person’s own changes as unsaved: the editor has nothing to save in a room', () => {
    shown(vi.fn());
    // In a room the editor always says "saved".
    (seen.deck?.onStateChange as (state: unknown) => void)({ dirty: false });
    expect(onDirty).not.toHaveBeenCalled();

    edit();
    expect(onDirty).toHaveBeenLastCalledWith(true);
    (seen.deck?.onStateChange as (state: unknown) => void)({ dirty: false });
    expect(onDirty).toHaveBeenLastCalledWith(true);
  });

  it('saves the deck on screen as the copy the space keeps, not through the editor', async () => {
    const { write, texts, end } = slowWrite();
    const { ref } = shown(write);
    edit();
    const saving = ref.current?.save();
    edit();
    end();
    await act(async () => {
      expect(await saving).toBe(true);
    });

    expect(texts).toEqual([JSON.stringify({ slides: ['on screen'] })]);
    // A change made while it was written is still unsaved.
    expect(onDirty).toHaveBeenLastCalledWith(true);
    const again = ref.current?.save();
    end();
    await act(async () => {
      expect(await again).toBe(true);
    });
    expect(onDirty).toHaveBeenLastCalledWith(false);
  });

  it('writes nothing of a deck with errors', async () => {
    seen.deckInvalid = true;
    const write = vi.fn();
    const { ref } = shown(write);
    edit();

    expect(await ref.current?.save()).toBe(false);
    expect(write).not.toHaveBeenCalled();
    expect(onDirty).toHaveBeenLastCalledWith(true);
  });

  it('tells the page what the door said: view only', () => {
    shown(vi.fn(), roomOf('k1', true));

    expect(onViewOnly).toHaveBeenLastCalledWith(true);
  });
});

describe('a deck', () => {
  const shown = (write: (text: string) => Promise<void>) => {
    const ref = createRef<FileBodyHandle>();
    render(
      <DeckFileBody
        ref={ref}
        text={JSON.stringify({ deck: {}, slides: [] })}
        fileKey="k1"
        stem="talk"
        write={write}
        onDirty={onDirty}
      />
    );
    return ref;
  };
  const edit = () => (seen.deck?.onChange as () => void)();

  it('leaves "unsaved" to the editor: the deck it started from, then each one it saved', () => {
    shown(vi.fn());
    expect(seen.deck?.defaultValue).toEqual({ deck: {}, slides: [] });
    // A host's own "saved" deck would never follow the saves.
    expect(seen.deck?.savedValue).toBeUndefined();
    (seen.deck?.onStateChange as (state: unknown) => void)({ dirty: true });
    expect(onDirty).toHaveBeenLastCalledWith(true);
  });

  it('says nothing unsaved before a save answers, or a change made while it was written', async () => {
    const { write, end } = slowWrite();
    const ref = shown(write);
    edit();
    let saving = ref.current?.save();
    end();
    await act(async () => {
      expect(await saving).toBe(true);
    });
    expect(onDirty).toHaveBeenLastCalledWith(false);
    edit();
    saving = ref.current?.save();
    edit();
    end();
    await act(async () => {
      expect(await saving).toBe(true);
    });
    expect(onDirty).toHaveBeenLastCalledWith(true);
  });
});

describe('the theme a deck wears', () => {
  it("follows its host: the app's theme and colour mode", () => {
    useThemeStore.setState({ theme: 'agent', colorMode: 'dark' });
    const { result } = renderHook(() => useDesktopDeckTheme());
    expect(result.current).toEqual({ theme: 'agent', colorMode: 'dark' });
  });

  it("is the deck's own where the deck asks for one", () => {
    useThemeStore.setState({ theme: 'agent', colorMode: 'dark' });
    seen.deckAsks = { variant: 'matrix', colorMode: 'light' };
    const { result } = renderHook(() => useDesktopDeckTheme());
    expect(result.current).toEqual({ theme: 'matrix', colorMode: 'light' });
  });

  it("is given to the deck editor as its host's theme", () => {
    render(
      <DeckFileBody
        fileKey="a.deck"
        stem="a"
        text={JSON.stringify({ deck: {}, slides: [] })}
        write={async () => undefined}
        onDirty={() => undefined}
      />
    );
    expect(seen.deckHost?.useTheme).toBe(useDesktopDeckTheme);
  });

  it('opens with the thumbnails closed and the buttons as their marks alone', () => {
    render(
      <DeckFileBody
        fileKey="a.deck"
        stem="a"
        text={JSON.stringify({ deck: {}, slides: [] })}
        write={async () => undefined}
        onDirty={() => undefined}
      />
    );
    expect(seen.deck?.thumbnailsOpen).toBe(false);
    expect(seen.deck?.markControls).toBe(true);
  });
});
