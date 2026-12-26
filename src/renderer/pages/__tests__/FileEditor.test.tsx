/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * A file's page over a stand-in for the main process and for the editor of
 * its kind: Save writes with the time the file was read at; a save refused
 * because the disk changed says so and writes only once the person keeps
 * their changes; a change on disk is read again at once when nothing is
 * unsaved, asked about otherwise; the app's own save is no change; a file
 * gone is written again; Save as… goes on at the new place, never at
 * another open file's; a change made while a changed file is read again is
 * kept; the watch outlives the page's effects replayed; a deck is opened
 * with the deck agent once saved.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React, { createRef, StrictMode } from 'react';
import type { FileChanged, LocalFile } from '../../../shared/types/ipc.types';

const stubBody = vi.hoisted(() => async (kind: string) => {
  const { forwardRef, useImperativeHandle } = await import('react');
  const { createElement } = await import('react');
  interface Props {
    text: string;
    fileKey: string;
    stem: string;
    write: (text: string) => Promise<void>;
    onDirty: (dirty: boolean) => void;
  }
  return {
    default: forwardRef<{ save: () => Promise<boolean> }, Props>(
      (props, ref) => {
        useImperativeHandle(ref, () => ({
          save: async () => {
            try {
              await props.write(`${props.text}+`);
            } catch {
              return false;
            }
            props.onDirty(false);
            return true;
          },
        }));
        return createElement(
          'div',
          {
            'data-testid': 'body',
            'data-kind': kind,
            'data-key': props.fileKey,
          },
          createElement('span', { 'data-testid': 'body-text' }, props.text),
          createElement(
            'button',
            { type: 'button', onClick: () => props.onDirty(true) },
            'type something'
          )
        );
      }
    ),
  };
});

vi.mock('../../components/files/DeckFileBody', () => stubBody('deck'));
vi.mock('../../components/files/CellsFileBody', () => stubBody('cells'));
vi.mock('../../components/files/DocsFileBody', () => stubBody('docs'));
const installDeckPlugins = vi.hoisted(() => vi.fn());
vi.mock('../../plugins/desktopReactor', () => ({ installDeckPlugins }));

import FileEditor, {
  type FileEditorHandle,
  type OpenFile,
} from '../FileEditor';

const PATH = '/home/ada/talks/q4.deck';

const opened: LocalFile = {
  path: PATH,
  name: 'q4.deck',
  kind: 'deck',
  text: 'v1',
  mtimeMs: 100,
};

const file: OpenFile = { id: 'f1', path: PATH, name: 'q4.deck', kind: 'deck' };

const api = {
  open: vi.fn(),
  save: vi.fn(),
  pickSaveAs: vi.fn(),
  close: vi.fn(),
  reveal: vi.fn(),
  openFile: vi.fn(),
};

let changed: (change: FileChanged) => void = () => undefined;

const onDirty = vi.fn();
const onMoved = vi.fn();
const onRename = vi.fn();
const onTrash = vi.fn();
const taken = vi.fn();

const shown = async (
  over: { file?: OpenFile; opened?: LocalFile } = {}
): Promise<React.RefObject<FileEditorHandle | null>> => {
  const ref = createRef<FileEditorHandle>();
  render(
    <FileEditor
      ref={ref}
      file={over.file ?? file}
      opened={over.opened ?? opened}
      onDirty={onDirty}
      onMoved={onMoved}
      onRename={onRename}
      onTrash={onTrash}
      taken={taken}
    />
  );
  await screen.findByTestId('body');
  return ref;
};

beforeEach(() => {
  Object.values(api).forEach(mock => mock.mockReset());
  onDirty.mockReset();
  onMoved.mockReset();
  taken.mockReset();
  taken.mockReturnValue(false);
  installDeckPlugins.mockReset();
  installDeckPlugins.mockResolvedValue(undefined);
  api.save.mockResolvedValue({ saved: true, mtimeMs: 200 });
  api.close.mockResolvedValue(undefined);
  api.open.mockResolvedValue({ ...opened, text: 'v2', mtimeMs: 300 });
  (window as unknown as { desktopAPI: unknown }).desktopAPI = {
    files: {
      open: api.open,
      save: api.save,
      pickSaveAs: api.pickSaveAs,
      close: api.close,
      onChanged: (listener: (change: FileChanged) => void) => {
        changed = listener;
        return () => undefined;
      },
    },
    shell: { reveal: api.reveal },
    decks: { openFile: api.openFile },
  };
});

describe('FileEditor', () => {
  it('shows the file in the editor of its kind, the decks’ plugins installed first', async () => {
    await shown();
    expect(installDeckPlugins).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('file-name').textContent).toBe('q4.deck');
    expect(screen.getByTestId('body').getAttribute('data-kind')).toBe('deck');
    expect(screen.getByTestId('body').getAttribute('data-key')).toBe('f1');
    expect(screen.getByTestId('body-text').textContent).toBe('v1');
    expect(screen.queryByTestId('file-unsaved')).toBeNull();
    // What was read at opening is shown: the file is not read twice.
    expect(api.open).not.toHaveBeenCalled();
  });

  it('opens a spreadsheet and a document in their own editors, with no deck agent', async () => {
    await shown({
      file: { id: 'c1', path: '/a/b.cells', name: 'b.cells', kind: 'cells' },
      opened: { ...opened, path: '/a/b.cells', name: 'b.cells', kind: 'cells' },
    });
    expect(screen.getByTestId('body').getAttribute('data-kind')).toBe('cells');
    expect(installDeckPlugins).not.toHaveBeenCalled();
    expect(
      screen.queryByRole('button', { name: 'Open with the deck agent' })
    ).toBeNull();
  });

  it('saves with the time the file was read at, and says so', async () => {
    const user = userEvent.setup();
    await shown();
    await user.click(screen.getByRole('button', { name: 'type something' }));
    expect(screen.getByTestId('file-unsaved')).toBeInTheDocument();
    expect(onDirty).toHaveBeenLastCalledWith(true);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(api.save).toHaveBeenCalledWith({
      path: PATH,
      text: 'v1+',
      mtimeMs: 100,
    });
    expect((await screen.findByTestId('file-said')).textContent).toContain(
      'q4.deck saved.'
    );
    expect(screen.queryByTestId('file-unsaved')).toBeNull();
    expect(onDirty).toHaveBeenLastCalledWith(false);
    // The next save is checked against the time the first one wrote.
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(api.save.mock.calls[1][0].mtimeMs).toBe(200);
  });

  it('writes nothing over a file that changed on disk until the person keeps their changes', async () => {
    const user = userEvent.setup();
    api.save.mockResolvedValueOnce({ saved: false, why: 'changed' });
    await shown();
    await user.click(screen.getByRole('button', { name: 'type something' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect((await screen.findByTestId('file-changed')).textContent).toContain(
      'q4.deck changed on disk while you have changes that are not saved.'
    );
    expect(screen.getByTestId('file-unsaved')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Keep my changes' }));
    expect(screen.queryByTestId('file-changed')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(api.save.mock.calls[1][0]).toEqual({
      path: PATH,
      text: 'v1+',
      mtimeMs: null,
    });
  });

  it('reads a file again at once when it changed on disk and nothing is unsaved', async () => {
    await shown();
    act(() => changed({ path: PATH, mtimeMs: 300 }));
    await waitFor(() =>
      expect(screen.getByTestId('body-text').textContent).toBe('v2')
    );
    expect(api.open).toHaveBeenCalledWith(PATH);
    expect(screen.getByTestId('file-said').textContent).toContain(
      'q4.deck changed on disk: it was read again.'
    );
  });

  it('asks before it reads again over unsaved changes; Reload from disk drops them', async () => {
    const user = userEvent.setup();
    await shown();
    await user.click(screen.getByRole('button', { name: 'type something' }));
    act(() => changed({ path: PATH, mtimeMs: 300 }));
    expect(await screen.findByTestId('file-changed')).toBeInTheDocument();
    expect(api.open).not.toHaveBeenCalled();
    expect(screen.getByTestId('body-text').textContent).toBe('v1');
    await user.click(screen.getByRole('button', { name: 'Reload from disk' }));
    await waitFor(() =>
      expect(screen.getByTestId('body-text').textContent).toBe('v2')
    );
    expect(screen.queryByTestId('file-changed')).toBeNull();
    expect(screen.queryByTestId('file-unsaved')).toBeNull();
  });

  it('keeps a change made while the file is read again, and asks', async () => {
    const user = userEvent.setup();
    let read: (file: LocalFile) => void = () => undefined;
    api.open.mockImplementationOnce(
      () =>
        new Promise<LocalFile>(resolve => {
          read = resolve;
        })
    );
    await shown();
    // Nothing unsaved when the change is told: the file is read again…
    act(() => changed({ path: PATH, mtimeMs: 300 }));
    expect(api.open).toHaveBeenCalledWith(PATH);
    // …and a key is pressed before the read is back.
    await user.click(screen.getByRole('button', { name: 'type something' }));
    await act(async () => read({ ...opened, text: 'v2', mtimeMs: 300 }));
    expect(await screen.findByTestId('file-changed')).toBeInTheDocument();
    expect(screen.getByTestId('body-text').textContent).toBe('v1');
    expect(screen.getByTestId('file-unsaved')).toBeInTheDocument();
    expect(screen.queryByTestId('file-said')).toBeNull();
    // The save still says the time the page read the file at: refused by
    // the main process until the person chooses.
    api.save.mockResolvedValueOnce({ saved: false, why: 'changed' });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(api.save.mock.calls[0][0]).toMatchObject({ mtimeMs: 100 });
    // Reload from disk is the person's word: read again, the change dropped.
    await user.click(screen.getByRole('button', { name: 'Reload from disk' }));
    await waitFor(() =>
      expect(screen.getByTestId('body-text').textContent).toBe('v2')
    );
    expect(screen.queryByTestId('file-unsaved')).toBeNull();
  });

  it('takes its own save, and another file’s change, for no change', async () => {
    const user = userEvent.setup();
    await shown();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    act(() => changed({ path: PATH, mtimeMs: 200 }));
    act(() => changed({ path: '/home/ada/other.deck', mtimeMs: 999 }));
    expect(api.open).not.toHaveBeenCalled();
    expect(screen.queryByTestId('file-changed')).toBeNull();
  });

  it('says a file is gone, and writes it again where it was', async () => {
    const user = userEvent.setup();
    await shown();
    act(() => changed({ path: PATH, mtimeMs: null }));
    expect((await screen.findByTestId('file-gone')).textContent).toContain(
      'q4.deck was moved or deleted.'
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(api.save).toHaveBeenCalledWith({
      path: PATH,
      text: 'v1+',
      mtimeMs: null,
    });
    await waitFor(() => expect(screen.queryByTestId('file-gone')).toBeNull());
  });

  it('saves as: the place asked, written there, and goes on there', async () => {
    api.pickSaveAs.mockResolvedValue({ path: '/home/ada/copy.deck' });
    const ref = await shown();
    let written = false;
    await act(async () => {
      written = (await ref.current?.saveAs()) ?? false;
    });
    expect(written).toBe(true);
    expect(api.pickSaveAs).toHaveBeenCalledWith(PATH);
    expect(api.save).toHaveBeenCalledWith({
      path: '/home/ada/copy.deck',
      text: 'v1+',
      mtimeMs: null,
    });
    expect(onMoved).toHaveBeenCalledWith('/home/ada/copy.deck');
    expect(api.close).toHaveBeenCalledWith(PATH);
    // The next save goes there, checked against what was written.
    await act(async () => {
      await ref.current?.save();
    });
    expect(api.save.mock.calls[1][0]).toMatchObject({
      path: '/home/ada/copy.deck',
      mtimeMs: 200,
    });
  });

  it('does not save as onto another file open in the app', async () => {
    api.pickSaveAs.mockResolvedValue({ path: '/home/ada/talks/q3.deck' });
    taken.mockImplementation(
      (path: string) => path === '/home/ada/talks/q3.deck'
    );
    const ref = await shown();
    await act(async () => {
      expect(await ref.current?.saveAs()).toBe(false);
    });
    expect(taken).toHaveBeenCalledWith('/home/ada/talks/q3.deck');
    expect(api.save).not.toHaveBeenCalled();
    expect(onMoved).not.toHaveBeenCalled();
    expect(screen.getByTestId('file-said').textContent).toBe(
      'q3.deck is open in the app: nothing was written over it. Close it first, or save under another name.'
    );
    // The page is still at its own file.
    await act(async () => {
      await ref.current?.save();
    });
    expect(api.save.mock.calls[0][0]).toMatchObject({
      path: PATH,
      mtimeMs: 100,
    });
    // Its own place is no other file's: Save as… there writes.
    api.pickSaveAs.mockResolvedValue({ path: PATH });
    taken.mockReturnValue(true);
    await act(async () => {
      expect(await ref.current?.saveAs()).toBe(true);
    });
  });

  it('stays where it was when Save as… is declined or not written', async () => {
    api.pickSaveAs.mockResolvedValueOnce(null);
    const ref = await shown();
    await act(async () => {
      expect(await ref.current?.saveAs()).toBe(false);
    });
    expect(api.save).not.toHaveBeenCalled();
    api.pickSaveAs.mockResolvedValueOnce({ path: '/ro/copy.deck' });
    api.save.mockRejectedValueOnce(new Error('EACCES: permission denied'));
    await act(async () => {
      expect(await ref.current?.saveAs()).toBe(false);
    });
    expect(onMoved).not.toHaveBeenCalled();
    expect(screen.getByTestId('file-said').textContent).toContain('EACCES');
    await act(async () => {
      await ref.current?.save();
    });
    expect(api.save.mock.calls[1][0]).toMatchObject({
      path: PATH,
      mtimeMs: 100,
    });
  });

  it('opens a saved deck with the deck agent, and says a refusal as it was said', async () => {
    const user = userEvent.setup();
    api.openFile.mockResolvedValueOnce({ folderName: 'talks' });
    await shown();
    const withAgent = screen.getByRole('button', {
      name: 'Open with the deck agent',
    });
    await user.click(withAgent);
    expect(api.openFile).toHaveBeenCalledWith(PATH);
    await waitFor(() =>
      expect(screen.getByTestId('file-said').textContent).toContain(
        'on the decks server of talks'
      )
    );
    api.openFile.mockRejectedValueOnce(
      new Error(
        "Error invoking remote method 'decks:open-file': Error: `decks` was not found on this machine"
      )
    );
    await user.click(withAgent);
    await waitFor(() =>
      expect(screen.getByTestId('file-said').textContent).toBe(
        '`decks` was not found on this machine'
      )
    );
    await user.click(screen.getByRole('button', { name: 'type something' }));
    expect(withAgent).toBeDisabled();
  });

  it('asks to be renamed or moved to the trash; renamed, it saves at its new name and says a refusal', async () => {
    const user = userEvent.setup();
    const ref = await shown();
    await user.click(screen.getByRole('button', { name: 'Rename…' }));
    expect(onRename).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Move to the trash' }));
    expect(onTrash).toHaveBeenCalledTimes(1);

    const to = '/home/ada/talks/keynote.deck';
    act(() =>
      ref.current?.renamed({
        path: to,
        name: 'keynote.deck',
        mtimeMs: 150,
        mtimeMsBefore: 100,
      })
    );
    expect(screen.getByTestId('file-said').textContent).toBe(
      'q4.deck is keynote.deck now.'
    );
    await act(async () => {
      await ref.current?.save();
    });
    expect(api.save).toHaveBeenLastCalledWith({
      path: to,
      text: 'v1+',
      mtimeMs: 150,
    });
    // A change told of the old path is not this file's any more.
    act(() => changed({ path: PATH, mtimeMs: 999 }));
    expect(api.open).not.toHaveBeenCalled();

    act(() => ref.current?.refused('There is already a file named x.deck.'));
    expect(screen.getByTestId('file-said').textContent).toBe(
      'There is already a file named x.deck.'
    );
  });

  it('keeps a change on disk asked about across a rename: Save writes nothing over it until the person chose', async () => {
    const user = userEvent.setup();
    const ref = await shown();
    await user.click(screen.getByRole('button', { name: 'type something' }));
    // Another program wrote the file: asked about, not answered yet.
    act(() => changed({ path: PATH, mtimeMs: 300 }));
    expect(screen.getByTestId('file-changed')).toBeInTheDocument();

    const to = '/home/ada/talks/keynote.deck';
    act(() =>
      ref.current?.renamed({
        path: to,
        name: 'keynote.deck',
        mtimeMs: 350,
        mtimeMsBefore: 300,
      })
    );
    expect(screen.getByTestId('file-changed')).toBeInTheDocument();
    // A save says the time the page read the file at, not the renamed file's.
    api.save.mockResolvedValueOnce({ saved: false, why: 'changed' });
    await act(async () => {
      await ref.current?.save();
    });
    expect(api.save).toHaveBeenLastCalledWith({
      path: to,
      text: 'v1+',
      mtimeMs: 100,
    });
    expect(screen.getByTestId('file-changed')).toBeInTheDocument();

    // Keep my changes: the next save writes whatever is there, at the new name.
    await user.click(screen.getByRole('button', { name: 'Keep my changes' }));
    await act(async () => {
      await ref.current?.save();
    });
    expect(api.save).toHaveBeenLastCalledWith({
      path: to,
      text: 'v1+',
      mtimeMs: null,
    });
  });

  it('asks about a file another program wrote just before the rename, the change not told yet', async () => {
    const user = userEvent.setup();
    const ref = await shown();
    await user.click(screen.getByRole('button', { name: 'type something' }));
    expect(screen.queryByTestId('file-changed')).toBeNull();
    const to = '/home/ada/talks/keynote.deck';
    act(() =>
      ref.current?.renamed({
        path: to,
        name: 'keynote.deck',
        mtimeMs: 350,
        mtimeMsBefore: 300,
      })
    );
    expect(screen.getByTestId('file-changed')).toBeInTheDocument();
    // Reload from disk reads the file at its new name.
    api.open.mockResolvedValue({
      path: to,
      name: 'keynote.deck',
      kind: 'deck',
      text: 'theirs',
      mtimeMs: 350,
    });
    await user.click(screen.getByRole('button', { name: 'Reload from disk' }));
    await waitFor(() =>
      expect(screen.getByTestId('body-text').textContent).toBe('theirs')
    );
    expect(api.open).toHaveBeenCalledWith(to);
    expect(screen.queryByTestId('file-changed')).toBeNull();
  });

  it('reads a file another program wrote before the rename at once when nothing is unsaved, and keeps "write whatever is there" across a rename', async () => {
    const user = userEvent.setup();
    const ref = await shown();
    const to = '/home/ada/talks/keynote.deck';
    api.open.mockResolvedValue({
      path: to,
      name: 'keynote.deck',
      kind: 'deck',
      text: 'theirs',
      mtimeMs: 350,
    });
    act(() =>
      ref.current?.renamed({
        path: to,
        name: 'keynote.deck',
        mtimeMs: 350,
        mtimeMsBefore: 300,
      })
    );
    await waitFor(() =>
      expect(screen.getByTestId('body-text').textContent).toBe('theirs')
    );
    expect(screen.getByTestId('file-said').textContent).toBe(
      'keynote.deck changed on disk: it was read again.'
    );

    // The person keeps their changes over a later change, then renames.
    await user.click(screen.getByRole('button', { name: 'type something' }));
    act(() => changed({ path: to, mtimeMs: 400 }));
    await user.click(screen.getByRole('button', { name: 'Keep my changes' }));
    const again = '/home/ada/talks/final.deck';
    act(() =>
      ref.current?.renamed({
        path: again,
        name: 'final.deck',
        mtimeMs: 450,
        mtimeMsBefore: 400,
      })
    );
    expect(screen.queryByTestId('file-changed')).toBeNull();
    await act(async () => {
      await ref.current?.save();
    });
    expect(api.save).toHaveBeenLastCalledWith({
      path: again,
      text: 'theirs+',
      mtimeMs: null,
    });
  });

  it('drops the answer of a save that was out while the file was renamed: the old path is not written again, and the change stays unsaved', async () => {
    const user = userEvent.setup();
    const ref = await shown();
    await user.click(screen.getByRole('button', { name: 'type something' }));
    onDirty.mockClear();
    // A save waits behind the rename in the main process.
    let answer: (result: unknown) => void = () => undefined;
    api.save.mockReturnValueOnce(
      new Promise(resolve => {
        answer = resolve;
      })
    );
    let written: Promise<boolean> | undefined;
    act(() => {
      written = ref.current?.save();
    });
    await waitFor(() =>
      expect(api.save).toHaveBeenLastCalledWith({
        path: PATH,
        text: 'v1+',
        mtimeMs: 100,
      })
    );
    const to = '/home/ada/talks/keynote.deck';
    act(() =>
      ref.current?.renamed({
        path: to,
        name: 'keynote.deck',
        mtimeMs: 150,
        mtimeMsBefore: 100,
      })
    );
    // The save is judged after the rename: nothing is at the old path.
    await act(async () => {
      answer({ saved: false, why: 'gone' });
      expect(await written).toBe(false);
    });
    expect(screen.queryByTestId('file-gone')).toBeNull();
    expect(screen.getByTestId('file-said').textContent).toBe(
      'keynote.deck was not saved: the file was renamed while it was being saved. Save again to write it under its new name.'
    );
    // Still unsaved.
    expect(onDirty).not.toHaveBeenCalledWith(false);
    expect(screen.getByTestId('file-unsaved')).toBeInTheDocument();

    // The next save goes to the new name, with the renamed file's time.
    await act(async () => {
      expect(await ref.current?.save()).toBe(true);
    });
    expect(api.save).toHaveBeenLastCalledWith({
      path: to,
      text: 'v1+',
      mtimeMs: 150,
    });
    expect(api.save).toHaveBeenCalledTimes(2);
    expect(screen.queryByTestId('file-unsaved')).toBeNull();

    // A save answered as written for the path left is not taken either.
    await user.click(screen.getByRole('button', { name: 'type something' }));
    api.save.mockReturnValueOnce(
      new Promise(resolve => {
        answer = resolve;
      })
    );
    act(() => {
      written = ref.current?.save();
    });
    await waitFor(() => expect(api.save).toHaveBeenCalledTimes(3));
    const again = '/home/ada/talks/final.deck';
    act(() =>
      ref.current?.renamed({
        path: again,
        name: 'final.deck',
        mtimeMs: 250,
        mtimeMsBefore: 200,
      })
    );
    await act(async () => {
      answer({ saved: true, mtimeMs: 999 });
      expect(await written).toBe(false);
    });
    await act(async () => {
      await ref.current?.save();
    });
    expect(api.save).toHaveBeenLastCalledWith({
      path: again,
      text: 'v1+',
      mtimeMs: 250,
    });
  });

  it('stays watched when its effects are replayed, and when the page goes: the list of open files ends the watch', async () => {
    const { unmount } = render(
      <StrictMode>
        <FileEditor
          file={file}
          opened={opened}
          onDirty={onDirty}
          onMoved={onMoved}
          onRename={onRename}
          onTrash={onTrash}
          taken={taken}
        />
      </StrictMode>
    );
    await screen.findByTestId('body');
    expect(api.close).not.toHaveBeenCalled();
    // Still told of a change on disk.
    act(() => changed({ path: PATH, mtimeMs: 300 }));
    await waitFor(() =>
      expect(screen.getByTestId('body-text').textContent).toBe('v2')
    );
    unmount();
    expect(api.close).not.toHaveBeenCalled();
  });
});
