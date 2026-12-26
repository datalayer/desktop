/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The open files over a stand-in for the main process: a file opened by its
 * path comes forward and is not opened twice; a refusal is said as the main
 * process said it; a new file is created from its title with its kind's
 * starter; the main process hears which files hold unsaved changes; a close
 * over unsaved changes is asked; Save all answers once every file is written
 * and none holds a change made meanwhile; a file the OS asked for is
 * opened, also when the effects are replayed; a file closed is not watched
 * any more; Save as… is told when its place is another open file's; the
 * save keys save the file in front and go no further; a file renamed goes
 * on open under its new name, one that is not open is renamed too, and a
 * refusal is said on the file's page; a file moved to the trash is asked
 * about first, then closed; a new file written with a text given (a copy
 * of an artifact of a space).
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StrictMode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { LocalFile } from '../../../shared/types/ipc.types';

vi.mock('../../files/starters', () => ({
  starterTextOf: vi.fn(
    async (kind: string, title: string) => `starter of ${kind}: ${title}`
  ),
}));

import { saveKeyOf, useLocalFiles } from '../useLocalFiles';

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
  close: vi.fn(),
  rename: vi.fn(),
  trash: vi.fn(),
};

let openAsked: (path: string) => void = () => undefined;
let saveAll: () => void = () => undefined;

const front: { id: string | null } = { id: null };
const host = { onFront: vi.fn(), onClosed: vi.fn(), front: () => front.id };

/** A page's handle that does nothing: a test gives what it looks at. */
const PAGE = {
  save: vi.fn(),
  saveAs: vi.fn(),
  renamed: vi.fn(),
  refused: vi.fn(),
};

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
  front.id = null;
  api.close.mockResolvedValue(undefined);
  api.trash.mockResolvedValue(undefined);
  Object.values(PAGE).forEach(mock => mock.mockReset());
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

  it('writes a new file with a given text, opens it, and throws a refusal to the one who asked', async () => {
    api.create.mockResolvedValueOnce(read('/home/ada/roadmap.deck'));
    const { result } = await mounted();
    await act(() => result.current.createWith('deck', 'Roadmap', 'deck: {}'));
    expect(api.create).toHaveBeenCalledWith('deck', 'roadmap.deck', 'deck: {}');
    expect(result.current.files[0].file.name).toBe('roadmap.deck');
    // The dialog declined: nothing is opened.
    api.create.mockResolvedValueOnce(null);
    await act(() => result.current.createWith('cells', 'Budget', '{}'));
    expect(result.current.files).toHaveLength(1);
    api.create.mockRejectedValueOnce(new Error('The folder is read-only.'));
    await expect(
      result.current.createWith('cells', 'Budget', '{}')
    ).rejects.toThrow('The folder is read-only.');
    expect(result.current.said).toBe('');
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
    // Closed: not watched any more; the other one still is.
    expect(api.close.mock.calls).toEqual([[DECK]]);
  });

  it('ends the watch where Save as… put the file', async () => {
    const { result } = await mounted();
    await act(() => result.current.openPath(DECK));
    const { id } = result.current.files[0].file;
    act(() => result.current.moved(id, '/home/ada/copy.deck'));
    act(() => result.current.close(id));
    expect(api.close.mock.calls).toEqual([['/home/ada/copy.deck']]);
  });

  it('asks before it closes over unsaved changes: kept, saved, or dropped', async () => {
    const { result } = await mounted();
    await act(() => result.current.openPath(DECK));
    const { id } = result.current.files[0].file;
    // A page that wrote its file says at once it holds nothing unsaved.
    const save = vi
      .fn()
      .mockResolvedValueOnce(false)
      .mockImplementation(async () => {
        result.current.setUnsaved(id, false);
        return true;
      });
    act(() => {
      result.current.handle(id, { ...PAGE, save });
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

  it('keeps a file open when it was changed while Save and close wrote it', async () => {
    const { result } = await mounted();
    await act(() => result.current.openPath(DECK));
    const { id } = result.current.files[0].file;
    // Written, and the page says a key was pressed meanwhile.
    const save = vi.fn(async () => {
      result.current.setUnsaved(id, true);
      return true;
    });
    act(() => {
      result.current.handle(id, { ...PAGE, save });
      result.current.setUnsaved(id, true);
    });
    act(() => result.current.close(id));
    await act(() => result.current.confirmClose('save'));
    expect(save).toHaveBeenCalledTimes(1);
    expect(result.current.files).toHaveLength(1);
    expect(result.current.unsaved.has(id)).toBe(true);
    expect(host.onFront).toHaveBeenLastCalledWith(id);
    expect(api.close).not.toHaveBeenCalled();
  });

  it('closes without saving when the person says so', async () => {
    const { result } = await mounted();
    await act(() => result.current.openPath(DECK));
    const { id } = result.current.files[0].file;
    const save = vi.fn();
    act(() => {
      result.current.handle(id, { ...PAGE, save });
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
      ...PAGE,
      save: vi.fn().mockResolvedValue(true),
      saveAs: vi.fn().mockResolvedValue(true),
    };
    act(() => result.current.handle(id, page));
    act(() => result.current.run({ act: 'save' }, id));
    act(() => result.current.run({ act: 'save-as' }, id));
    act(() => result.current.run({ act: 'save' }, null));
    expect(page.save).toHaveBeenCalledTimes(1);
    // One at a time a file: Save as… waits for the save under way.
    expect(page.saveAs).not.toHaveBeenCalled();
    await act(async () => undefined);
    act(() => result.current.run({ act: 'save-as' }, id));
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

  it('says whether a place is another open file’s', async () => {
    const { result } = await mounted();
    await act(() => result.current.openPath(DECK));
    await act(() => result.current.openPath('/home/ada/talks/q3.deck'));
    const [q4, q3] = result.current.files.map(one => one.file.id);
    expect(result.current.holds(DECK, q3)).toBe(true);
    expect(result.current.holds(DECK, q4)).toBe(false);
    expect(result.current.holds('/home/ada/new.deck', q3)).toBe(false);
    // Once Save as… moved a file, its new place is taken and its old one free.
    act(() => result.current.moved(q4, '/home/ada/copy.deck'));
    expect(result.current.holds('/home/ada/copy.deck', q3)).toBe(true);
    expect(result.current.holds(DECK, q3)).toBe(false);
  });

  it('saves all when the window closes, and answers whether all were written', async () => {
    const { result } = await mounted();
    await act(() => result.current.openPath(DECK));
    await act(() => result.current.openPath(CELLS));
    const [deck, cells] = result.current.files.map(one => one.file.id);
    const deckSave = vi.fn(async () => {
      result.current.setUnsaved(deck, false);
      return true;
    });
    const cellsSave = vi
      .fn()
      .mockResolvedValueOnce(false)
      .mockImplementation(async () => {
        result.current.setUnsaved(cells, false);
        return true;
      });
    act(() => {
      result.current.handle(deck, { ...PAGE, save: deckSave });
      result.current.handle(cells, { ...PAGE, save: cellsSave });
      result.current.setUnsaved(deck, true);
      result.current.setUnsaved(cells, true);
    });
    await act(async () => saveAll());
    await waitFor(() => expect(api.savedAll).toHaveBeenLastCalledWith(false));
    await act(async () => saveAll());
    await waitFor(() => expect(api.savedAll).toHaveBeenLastCalledWith(true));
    // Only what is unsaved is written: the deck once, the spreadsheet twice.
    expect(deckSave).toHaveBeenCalledTimes(1);
    expect(cellsSave).toHaveBeenCalledTimes(2);
  });

  it('does not let the window close over a change made while Save all wrote', async () => {
    const { result } = await mounted();
    await act(() => result.current.openPath(DECK));
    await act(() => result.current.openPath(CELLS));
    const [deck, cells] = result.current.files.map(one => one.file.id);
    const typed = { during: true };
    // The deck is written, then says a key was pressed meanwhile.
    const deckSave = vi.fn(async () => {
      result.current.setUnsaved(deck, typed.during);
      return true;
    });
    act(() => {
      result.current.handle(deck, { ...PAGE, save: deckSave });
      result.current.setUnsaved(deck, true);
    });
    await act(async () => saveAll());
    await waitFor(() => expect(api.savedAll).toHaveBeenCalledTimes(1));
    expect(api.savedAll).toHaveBeenLastCalledWith(false);

    // A file that came to hold a change after the list was taken, too.
    typed.during = false;
    deckSave.mockImplementationOnce(async () => {
      result.current.setUnsaved(deck, false);
      result.current.setUnsaved(cells, true);
      return true;
    });
    await act(async () => saveAll());
    await waitFor(() => expect(api.savedAll).toHaveBeenCalledTimes(2));
    expect(api.savedAll).toHaveBeenLastCalledWith(false);
    expect(result.current.unsaved.has(cells)).toBe(true);
  });

  it('guards an editor that is no file of this machine: named to the main process, saved by Save all, gone when it leaves', async () => {
    const { result } = await mounted();
    await act(() => result.current.openPath(DECK));
    const deck = result.current.files[0].file.id;
    const deckSave = vi.fn(async () => {
      result.current.setUnsaved(deck, false);
      return true;
    });
    act(() => result.current.handle(deck, { ...PAGE, save: deckSave }));
    const { guard } = result.current;
    const guestSave = vi.fn(async () => false);
    let leave: () => void = () => undefined;
    act(() => {
      leave = guard.join('space-deck-d1', { name: 'Roadmap', save: guestSave });
    });
    // Nothing unsaved yet: nothing named.
    expect(api.unsaved).toHaveBeenLastCalledWith([]);
    act(() => {
      guard.setUnsaved('space-deck-d1', true);
      result.current.setUnsaved(deck, true);
    });
    await waitFor(() =>
      expect(api.unsaved).toHaveBeenLastCalledWith(['q4.deck', 'Roadmap'])
    );
    // The same id is one editor: a second one is refused.
    expect(() =>
      guard.join('space-deck-d1', { name: 'Roadmap', save: guestSave })
    ).toThrow('An editor is already open under the id space-deck-d1.');

    // Save all saves it too; not written, the window stays.
    await act(async () => saveAll());
    await waitFor(() => expect(api.savedAll).toHaveBeenLastCalledWith(false));
    expect(guestSave).toHaveBeenCalledTimes(1);
    expect(deckSave).toHaveBeenCalledTimes(1);
    guestSave.mockImplementation(async () => {
      guard.setUnsaved('space-deck-d1', false);
      return true;
    });
    await act(async () => saveAll());
    await waitFor(() => expect(api.savedAll).toHaveBeenLastCalledWith(true));
    expect(guestSave).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(api.unsaved).toHaveBeenLastCalledWith([]));

    // Left with changes not saved (the person chose): not asked about any more.
    act(() => guard.setUnsaved('space-deck-d1', true));
    await waitFor(() =>
      expect(api.unsaved).toHaveBeenLastCalledWith(['Roadmap'])
    );
    act(() => leave());
    await waitFor(() => expect(api.unsaved).toHaveBeenLastCalledWith([]));
    api.savedAll.mockClear();
    await act(async () => saveAll());
    await waitFor(() => expect(api.savedAll).toHaveBeenLastCalledWith(true));
    expect(guestSave).toHaveBeenCalledTimes(2);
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

  it('opens what the OS asked for when the effects are replayed: asked once', async () => {
    // The main process forgets what it told: a second ask gets nothing.
    api.asked.mockResolvedValueOnce([DECK]).mockResolvedValue([]);
    const { result } = renderHook(() => useLocalFiles(host), {
      wrapper: StrictMode,
    });
    await waitFor(() => expect(result.current.files).toHaveLength(1));
    expect(api.asked).toHaveBeenCalledTimes(1);
    expect(api.open).toHaveBeenCalledTimes(1);
    expect(result.current.files[0].file.path).toBe(DECK);
  });
});

describe('the save keys', () => {
  const press = (init: KeyboardEventInit): KeyboardEvent => {
    const event = new KeyboardEvent('keydown', {
      bubbles: true,
      cancelable: true,
      ...init,
    });
    document.body.dispatchEvent(event);
    return event;
  };

  it('reads ⌘S and Ctrl+S as Save, with Shift as Save as…, and nothing else', () => {
    const key = (over: Partial<KeyboardEvent>) =>
      saveKeyOf({
        key: 's',
        metaKey: false,
        ctrlKey: false,
        altKey: false,
        shiftKey: false,
        ...over,
      });
    expect(key({ ctrlKey: true })).toBe('save');
    expect(key({ metaKey: true, key: 'S' })).toBe('save');
    expect(key({ ctrlKey: true, shiftKey: true, key: 'S' })).toBe('save-as');
    expect(key({})).toBeNull();
    expect(key({ ctrlKey: true, altKey: true })).toBeNull();
    expect(key({ ctrlKey: true, key: 'a' })).toBeNull();
  });

  it('save the file in front, and never reach the editors’ own listeners on window', async () => {
    // What each editor does, the hidden ones too: save on the key, on window.
    const editors = vi.fn();
    window.addEventListener('keydown', editors);
    try {
      const { result } = await mounted();
      // No file open: the keys are not the files’.
      press({ key: 's', ctrlKey: true });
      expect(editors).toHaveBeenCalledTimes(1);
      editors.mockClear();

      await act(() => result.current.openPath(DECK));
      await act(() => result.current.openPath(CELLS));
      const [deck, cells] = result.current.files.map(one => one.file.id);
      const pages = [deck, cells].map(id => {
        const page = {
          ...PAGE,
          save: vi.fn().mockResolvedValue(true),
          saveAs: vi.fn().mockResolvedValue(true),
        };
        act(() => result.current.handle(id, page));
        return page;
      });

      front.id = cells;
      const saved = press({ key: 's', ctrlKey: true });
      expect(pages[1].save).toHaveBeenCalledTimes(1);
      expect(pages[0].save).not.toHaveBeenCalled();
      expect(saved.defaultPrevented).toBe(true);
      await act(async () => undefined);

      press({ key: 'S', metaKey: true, shiftKey: true });
      expect(pages[1].saveAs).toHaveBeenCalledTimes(1);
      expect(pages[1].save).toHaveBeenCalledTimes(1);
      expect(pages[0].saveAs).not.toHaveBeenCalled();
      await act(async () => undefined);

      // Another page in front: no file is saved, the hidden ones neither.
      front.id = null;
      const elsewhere = press({ key: 's', ctrlKey: true });
      expect(elsewhere.defaultPrevented).toBe(false);
      expect(pages[0].save).not.toHaveBeenCalled();
      expect(pages[1].save).toHaveBeenCalledTimes(1);
      expect(editors).not.toHaveBeenCalled();

      // Another key is everybody’s.
      press({ key: 'a', ctrlKey: true });
      expect(editors).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener('keydown', editors);
    }
  });

  it('renames an open file from the title asked: its page goes on at the new name', async () => {
    const renamed = {
      path: '/home/ada/talks/keynote.deck',
      name: 'keynote.deck',
      mtimeMs: 200,
      mtimeMsBefore: 100,
    };
    api.rename.mockResolvedValue(renamed);
    const { result } = await mounted();
    await act(() => result.current.openPath(DECK));
    const { id } = result.current.files[0].file;
    const page = { ...PAGE, renamed: vi.fn() };
    act(() => result.current.handle(id, page));

    act(() => result.current.run({ act: 'rename' }, id));
    expect(result.current.renaming).toEqual({
      path: DECK,
      name: 'q4.deck',
      kind: 'deck',
    });
    await act(() => result.current.answerRename(' Keynote '));

    expect(api.rename).toHaveBeenCalledWith(DECK, 'keynote.deck');
    expect(page.renamed).toHaveBeenCalledWith(renamed);
    expect(result.current.renaming).toBeNull();
    expect(result.current.files[0].file).toEqual({
      id,
      path: renamed.path,
      name: 'keynote.deck',
      kind: 'deck',
    });
  });

  it('renames a file that is not open, and asks nothing for the same name or none', async () => {
    api.rename.mockResolvedValue({
      path: '/home/ada/costs.cells',
      name: 'costs.cells',
      mtimeMs: 5,
      mtimeMsBefore: 4,
    });
    const { result } = await mounted();
    act(() => result.current.askRename(CELLS));
    await act(() => result.current.answerRename('costs'));
    expect(api.rename).toHaveBeenCalledWith(CELLS, 'costs.cells');
    expect(result.current.files).toHaveLength(0);

    act(() => result.current.askRename(CELLS));
    await act(() => result.current.answerRename('budget'));
    act(() => result.current.askRename(CELLS));
    await act(() => result.current.answerRename(undefined));
    expect(api.rename).toHaveBeenCalledTimes(1);
    expect(result.current.renaming).toBeNull();
  });

  it('says a refused rename on the file’s page when it is open, else where the files are listed', async () => {
    api.rename.mockRejectedValue(
      new Error(
        "Error invoking remote method 'files:rename': Error: There is already a file named other.deck in this folder: nothing was renamed."
      )
    );
    const sentence =
      'There is already a file named other.deck in this folder: nothing was renamed.';
    const { result } = await mounted();
    act(() => result.current.askRename(DECK));
    await act(() => result.current.answerRename('other'));
    expect(result.current.said).toBe(sentence);

    await act(() => result.current.openPath(DECK));
    const { id } = result.current.files[0].file;
    const page = { ...PAGE, refused: vi.fn() };
    act(() => result.current.handle(id, page));
    act(() => result.current.askRename(DECK));
    await act(() => result.current.answerRename('other'));
    expect(page.refused).toHaveBeenCalledWith(sentence);
    expect(result.current.said).toBe('');
    expect(result.current.files[0].file.path).toBe(DECK);
  });

  it('moves a file to the trash once confirmed, and closes it', async () => {
    const { result } = await mounted();
    await act(() => result.current.openPath(DECK));
    const { id } = result.current.files[0].file;
    act(() => result.current.setUnsaved(id, true));

    act(() => result.current.run({ act: 'trash' }, id));
    expect(result.current.trashing).toEqual({
      path: DECK,
      name: 'q4.deck',
      kind: 'deck',
      unsaved: true,
    });
    await act(() => result.current.confirmTrash(false));
    expect(api.trash).not.toHaveBeenCalled();
    expect(result.current.files).toHaveLength(1);

    act(() => result.current.askTrash(DECK));
    await act(() => result.current.confirmTrash(true));
    expect(api.trash).toHaveBeenCalledWith(DECK);
    expect(result.current.files).toHaveLength(0);
    expect(result.current.unsaved.size).toBe(0);
    expect(host.onClosed).toHaveBeenCalledWith(id, []);
  });

  it('keeps a file open when the trash refuses it, and trashes one that is not open', async () => {
    api.trash.mockRejectedValueOnce(new Error('no trash here'));
    const { result } = await mounted();
    await act(() => result.current.openPath(DECK));
    act(() => result.current.askTrash(DECK));
    await act(() => result.current.confirmTrash(true));
    expect(result.current.files).toHaveLength(1);
    expect(result.current.said).toBe('no trash here');

    act(() => result.current.askTrash(CELLS));
    expect(result.current.trashing?.unsaved).toBe(false);
    await act(() => result.current.confirmTrash(true));
    expect(api.trash).toHaveBeenLastCalledWith(CELLS);
  });

  it('says there is no file in front when one is asked to be renamed or trashed', async () => {
    const { result } = await mounted();
    act(() => result.current.run({ act: 'rename' }, null));
    expect(result.current.renaming).toBeNull();
    expect(result.current.said).toMatch(/^No file of this machine is in front/);
  });
});
