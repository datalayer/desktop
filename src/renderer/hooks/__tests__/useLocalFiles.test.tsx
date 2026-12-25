/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The open files over a stand-in for the main process: a file opened by its
 * path comes forward and is not opened twice; a refusal is said as the main
 * process said it; a new file is created from its title with its kind's
 * starter; the main process hears which files hold unsaved changes; a close
 * over unsaved changes is asked; Save all answers once every file is written;
 * a file the OS asked for is opened.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { LocalFile } from '../../../shared/types/ipc.types';

vi.mock('../../files/starters', () => ({
  starterTextOf: vi.fn(
    async (kind: string, title: string) => `starter of ${kind}: ${title}`
  ),
}));

import { useLocalFiles } from '../useLocalFiles';

const read = (path: string): LocalFile => {
  const name = path.slice(path.lastIndexOf('/') + 1);
  const extension = name.slice(name.lastIndexOf('.') + 1);
  return {
    path,
    name,
    kind: extension as LocalFile['kind'],
    text: `text of ${name}`,
    mtimeMs: 100,
  };
};

const api = {
  open: vi.fn(),
  pick: vi.fn(),
  create: vi.fn(),
  unsaved: vi.fn(),
  asked: vi.fn(),
  savedAll: vi.fn(),
};

let openAsked: (path: string) => void = () => undefined;
let saveAll: () => void = () => undefined;

const host = { onFront: vi.fn(), onClosed: vi.fn() };

const DECK = '/home/ada/talks/q4.deck';
const CELLS = '/home/ada/budget.cells';

const mounted = async () => {
  const hook = renderHook(() => useLocalFiles(host));
  await waitFor(() => expect(api.asked).toHaveBeenCalled());
  return hook;
};

beforeEach(() => {
  Object.values(api).forEach(mock => mock.mockReset());
  host.onFront.mockReset();
  host.onClosed.mockReset();
  api.open.mockImplementation(async (path: string) => read(path));
  api.asked.mockResolvedValue([]);
  api.unsaved.mockResolvedValue(undefined);
  api.savedAll.mockResolvedValue(undefined);
  (window as unknown as { desktopAPI: unknown }).desktopAPI = {
    files: {
      ...api,
      onOpenAsked: (listener: (path: string) => void) => {
        openAsked = listener;
        return () => undefined;
      },
      onSaveAll: (listener: () => void) => {
        saveAll = listener;
        return () => undefined;
      },
    },
  };
});

describe('useLocalFiles', () => {
  it('opens a file by its path, brings it forward, and does not open it twice', async () => {
    const { result } = await mounted();
    await act(() => result.current.openPath(DECK));
    expect(result.current.files).toHaveLength(1);
    const { file, opened } = result.current.files[0];
    expect(file).toMatchObject({ path: DECK, name: 'q4.deck', kind: 'deck' });
    expect(opened.text).toBe('text of q4.deck');
    expect(host.onFront).toHaveBeenLastCalledWith(file.id);
    await act(() => result.current.openPath(DECK));
    expect(api.open).toHaveBeenCalledTimes(1);
    expect(result.current.files).toHaveLength(1);
    expect(host.onFront).toHaveBeenCalledTimes(2);
  });

  it('says a refusal as the main process said it', async () => {
    api.open.mockRejectedValueOnce(
      new Error(
        "Error invoking remote method 'files:open': Error: notes.dlex is not opened: a document file is .docs now"
      )
    );
    const { result } = await mounted();
    await act(() => result.current.openPath('/home/ada/notes.dlex'));
    expect(result.current.said).toBe(
      'notes.dlex is not opened: a document file is .docs now'
    );
    expect(result.current.files).toHaveLength(0);
    // The next open starts from nothing said.
    await act(() => result.current.openPath(DECK));
    expect(result.current.said).toBe('');
  });

  it('picks a file in the dialog; a dialog declined opens nothing', async () => {
    api.pick.mockResolvedValueOnce(null).mockResolvedValueOnce(read(CELLS));
    const { result } = await mounted();
    await act(() => result.current.pick());
    expect(result.current.files).toHaveLength(0);
    await act(() => result.current.pick('cells'));
    expect(api.pick).toHaveBeenLastCalledWith('cells');
    expect(result.current.files[0].file.kind).toBe('cells');
  });

  it('creates a file from its title, with the starter of its kind', async () => {
    api.create.mockResolvedValue(read('/home/ada/q4-results.deck'));
    const { result } = await mounted();
    act(() => result.current.run({ act: 'new', file: 'deck' }, null));
    expect(result.current.asking).toBe('deck');
    await act(() => result.current.answer('  Q4 results '));
    expect(result.current.asking).toBeNull();
    expect(api.create).toHaveBeenCalledWith(
      'deck',
      'q4-results.deck',
      'starter of deck: Q4 results'
    );
    expect(result.current.files[0].file.name).toBe('q4-results.deck');
    // A title declined creates nothing.
    act(() => result.current.ask('docs'));
    await act(() => result.current.answer(undefined));
    expect(api.create).toHaveBeenCalledTimes(1);
  });

  it('tells the main process which files hold unsaved changes', async () => {
    const { result } = await mounted();
    await act(() => result.current.openPath(DECK));
    await act(() => result.current.openPath(CELLS));
    const [deck, cells] = result.current.files.map(one => one.file.id);
    act(() => result.current.setUnsaved(cells, true));
    await waitFor(() =>
      expect(api.unsaved).toHaveBeenLastCalledWith(['budget.cells'])
    );
    act(() => result.current.setUnsaved(deck, true));
    await waitFor(() =>
      expect(api.unsaved).toHaveBeenLastCalledWith(['q4.deck', 'budget.cells'])
    );
    act(() => result.current.setUnsaved(cells, false));
    await waitFor(() =>
      expect(api.unsaved).toHaveBeenLastCalledWith(['q4.deck'])
    );
  });

  it('closes a file at once when nothing is unsaved', async () => {
    const { result } = await mounted();
    await act(() => result.current.openPath(DECK));
    await act(() => result.current.openPath(CELLS));
    const [deck, cells] = result.current.files.map(one => one.file);
    act(() => result.current.close(deck.id));
    expect(result.current.closing).toBeNull();
    expect(result.current.files.map(one => one.file.id)).toEqual([cells.id]);
    expect(host.onClosed).toHaveBeenCalledWith(deck.id, [cells]);
  });

  it('asks before it closes over unsaved changes: kept, saved, or dropped', async () => {
    const { result } = await mounted();
    await act(() => result.current.openPath(DECK));
    const { id } = result.current.files[0].file;
    const save = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
    act(() => {
      result.current.handle(id, { save, saveAs: vi.fn() });
      result.current.setUnsaved(id, true);
    });

    act(() => result.current.close(id));
    expect(result.current.closing?.id).toBe(id);
    await act(() => result.current.confirmClose('cancel'));
    expect(result.current.closing).toBeNull();
    expect(result.current.files).toHaveLength(1);

    // A save that wrote nothing keeps the file open, in front.
    act(() => result.current.close(id));
    await act(() => result.current.confirmClose('save'));
    expect(result.current.files).toHaveLength(1);
    expect(host.onFront).toHaveBeenLastCalledWith(id);

    act(() => result.current.close(id));
    await act(() => result.current.confirmClose('save'));
    expect(save).toHaveBeenCalledTimes(2);
    expect(result.current.files).toHaveLength(0);
    expect(result.current.unsaved.size).toBe(0);
    expect(host.onClosed).toHaveBeenCalledWith(id, []);
  });

  it('closes without saving when the person says so', async () => {
    const { result } = await mounted();
    await act(() => result.current.openPath(DECK));
    const { id } = result.current.files[0].file;
    const save = vi.fn();
    act(() => {
      result.current.handle(id, { save, saveAs: vi.fn() });
      result.current.setUnsaved(id, true);
    });
    act(() => result.current.close(id));
    await act(() => result.current.confirmClose('discard'));
    expect(save).not.toHaveBeenCalled();
    expect(result.current.files).toHaveLength(0);
  });

  it('runs Save and Save as… on the file in front, Open on the dialog', async () => {
    api.pick.mockResolvedValue(null);
    const { result } = await mounted();
    await act(() => result.current.openPath(DECK));
    const { id } = result.current.files[0].file;
    const page = {
      save: vi.fn().mockResolvedValue(true),
      saveAs: vi.fn().mockResolvedValue(true),
    };
    act(() => result.current.handle(id, page));
    act(() => result.current.run({ act: 'save' }, id));
    act(() => result.current.run({ act: 'save-as' }, id));
    act(() => result.current.run({ act: 'save' }, null));
    expect(page.save).toHaveBeenCalledTimes(1);
    expect(page.saveAs).toHaveBeenCalledTimes(1);
    await act(async () => result.current.run({ act: 'open' }, null));
    expect(api.pick).toHaveBeenCalledWith(undefined);
  });

  it('goes on under the new name after Save as…', async () => {
    const { result } = await mounted();
    await act(() => result.current.openPath(DECK));
    const { id } = result.current.files[0].file;
    act(() => result.current.moved(id, '/home/ada/copy.deck'));
    expect(result.current.files[0].file).toEqual({
      id,
      path: '/home/ada/copy.deck',
      name: 'copy.deck',
      kind: 'deck',
    });
  });

  it('saves all when the window closes, and answers whether all were written', async () => {
    const { result } = await mounted();
    await act(() => result.current.openPath(DECK));
    await act(() => result.current.openPath(CELLS));
    const [deck, cells] = result.current.files.map(one => one.file.id);
    const deckSave = vi.fn().mockResolvedValue(true);
    const cellsSave = vi
      .fn()
      .mockResolvedValueOnce(false)
      .mockResolvedValue(true);
    act(() => {
      result.current.handle(deck, { save: deckSave, saveAs: vi.fn() });
      result.current.handle(cells, { save: cellsSave, saveAs: vi.fn() });
      result.current.setUnsaved(deck, true);
      result.current.setUnsaved(cells, true);
    });
    await act(async () => saveAll());
    await waitFor(() => expect(api.savedAll).toHaveBeenLastCalledWith(false));
    await act(async () => saveAll());
    await waitFor(() => expect(api.savedAll).toHaveBeenLastCalledWith(true));
    expect(deckSave).toHaveBeenCalledTimes(2);
  });

  it('opens what the OS asked for, before the page listened and after', async () => {
    api.asked.mockResolvedValue([DECK]);
    const { result } = await mounted();
    await waitFor(() => expect(result.current.files).toHaveLength(1));
    await act(async () => openAsked(CELLS));
    await waitFor(() => expect(result.current.files).toHaveLength(2));
    expect(result.current.files.map(one => one.file.path)).toEqual([
      DECK,
      CELLS,
    ]);
  });
});
