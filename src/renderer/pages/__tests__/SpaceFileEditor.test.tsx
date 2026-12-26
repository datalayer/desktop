/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The page of a space's deck or spreadsheet over a stand-in for the main
 * process and for the editors: the item read from the platform and drawn
 * in the editor of its kind; a read refused said; Save sends what the
 * editor holds; a save the platform refuses is said in its sentence and
 * the changes stay unsaved; leaving over unsaved changes asks first; the
 * page joins the guard of unsaved changes while it is shown, so the window
 * does not close over its changes unasked.
 */

import { createRef } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  act,
  render as renderBare,
  screen,
  waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { SpaceFile } from '../../../shared/spaceFiles';

const stubBody = vi.hoisted(() => async (kind: string) => {
  const { createElement, forwardRef, useImperativeHandle } =
    await import('react');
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
            'data-stem': props.stem,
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
vi.mock('../../components/files/NotebookFileBody', () => stubBody('ipynb'));
const installDeckPlugins = vi.hoisted(() => vi.fn());
vi.mock('../../plugins/desktopReactor', () => ({ installDeckPlugins }));

import { UnsavedGuardContext } from '../../contexts/UnsavedGuardContext';
import type { UnsavedGuest } from '../../hooks/useLocalFiles';
import SpaceFileEditor, {
  type SpaceFileEditorHandle,
} from '../SpaceFileEditor';

/** The guard as the app holds it: who joined, and what each last said. */
const joined = new Map<string, UnsavedGuest>();
const unsaved = new Map<string, boolean>();
const guard = {
  join: vi.fn((id: string, guest: UnsavedGuest) => {
    joined.set(id, guest);
    return () => {
      joined.delete(id);
      unsaved.delete(id);
    };
  }),
  setUnsaved: vi.fn((id: string, dirty: boolean) => {
    unsaved.set(id, dirty);
  }),
};

const render = (page: React.ReactElement) =>
  renderBare(
    <UnsavedGuardContext.Provider value={guard}>
      {page}
    </UnsavedGuardContext.Provider>
  );

const DECK: SpaceFile = {
  uid: 'd1',
  kind: 'deck',
  name: 'Roadmap',
  description: '',
};
const SHEET: SpaceFile = {
  uid: 's1',
  kind: 'spreadsheet',
  name: 'Budget',
  description: '',
};

const api = { read: vi.fn(), save: vi.fn() };
const onClose = vi.fn();

beforeEach(() => {
  api.read.mockReset();
  api.save.mockReset();
  onClose.mockReset();
  joined.clear();
  unsaved.clear();
  guard.join.mockClear();
  guard.setUnsaved.mockClear();
  installDeckPlugins.mockReset();
  installDeckPlugins.mockResolvedValue(undefined);
  api.read.mockResolvedValue('v1');
  api.save.mockResolvedValue(undefined);
  (window as unknown as { desktopAPI: unknown }).desktopAPI = {
    spaceFiles: api,
  };
});

describe('SpaceFileEditor', () => {
  it('reads a deck from the platform and draws it in the deck editor', async () => {
    render(<SpaceFileEditor file={DECK} onClose={onClose} />);
    expect(screen.getByText('Reading Roadmap…')).toBeInTheDocument();
    const body = await screen.findByTestId('body');
    expect(api.read).toHaveBeenCalledWith('deck', 'd1');
    expect(body.getAttribute('data-kind')).toBe('deck');
    expect(body.getAttribute('data-key')).toBe('space-d1');
    expect(screen.getByTestId('body-text').textContent).toBe('v1');
    expect(installDeckPlugins).toHaveBeenCalled();
    expect(screen.getByTestId('space-file-name').textContent).toBe('Roadmap');
    expect(screen.queryByTestId('space-file-unsaved')).toBeNull();
  });

  it('draws a spreadsheet in the spreadsheet editor', async () => {
    render(<SpaceFileEditor file={SHEET} onClose={onClose} />);
    const body = await screen.findByTestId('body');
    expect(api.read).toHaveBeenCalledWith('spreadsheet', 's1');
    expect(body.getAttribute('data-kind')).toBe('cells');
    expect(body.getAttribute('data-stem')).toBe('Budget');
  });

  it('says why an item was not read, and offers no save', async () => {
    api.read.mockRejectedValue(
      new Error(
        "Error invoking remote method 'space-files:read': Error: This item is not a deck."
      )
    );
    render(<SpaceFileEditor file={DECK} onClose={onClose} />);
    expect((await screen.findByTestId('space-file-not-read')).textContent).toBe(
      'Roadmap was not read: This item is not a deck.'
    );
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(screen.queryByTestId('body')).toBeNull();
  });

  it('marks unsaved changes, and saves what the editor holds to the platform', async () => {
    const user = userEvent.setup();
    render(<SpaceFileEditor file={DECK} onClose={onClose} />);
    await screen.findByTestId('body');
    await user.click(screen.getByRole('button', { name: 'type something' }));
    expect(screen.getByTestId('space-file-unsaved').textContent).toBe(
      'Not saved'
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.getByTestId('space-file-said').textContent).toBe(
        'Roadmap saved on Datalayer.'
      )
    );
    expect(api.save).toHaveBeenCalledWith({
      kind: 'deck',
      uid: 'd1',
      text: 'v1+',
    });
    expect(screen.queryByTestId('space-file-unsaved')).toBeNull();
  });

  it('says the platform’s sentence when a save is refused, and stays unsaved', async () => {
    const user = userEvent.setup();
    api.save.mockRejectedValue(
      new Error(
        "Error invoking remote method 'space-files:save': Error: The deck has no slides."
      )
    );
    render(<SpaceFileEditor file={DECK} onClose={onClose} />);
    await screen.findByTestId('body');
    await user.click(screen.getByRole('button', { name: 'type something' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.getByTestId('space-file-said').textContent).toBe(
        'Roadmap was not saved: The deck has no slides.'
      )
    );
    expect(screen.getByTestId('space-file-unsaved')).toBeInTheDocument();
  });

  it('goes back to the space at once when nothing is unsaved', async () => {
    const user = userEvent.setup();
    render(<SpaceFileEditor file={DECK} onClose={onClose} />);
    await screen.findByTestId('body');
    await user.click(
      screen.getByRole('button', { name: 'Back to Cloud spaces' })
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('is left from outside as its Back leaves it: at once when saved, asked first over unsaved changes', async () => {
    const user = userEvent.setup();
    const page = createRef<SpaceFileEditorHandle>();
    render(<SpaceFileEditor ref={page} file={DECK} onClose={onClose} />);
    await screen.findByTestId('body');
    await user.click(screen.getByRole('button', { name: 'type something' }));
    act(() => page.current?.leave());
    expect(screen.getByTestId('space-file-leave-confirm')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    await user.click(
      screen.getByRole('button', { name: 'Leave without saving' })
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('asks before leaving unsaved changes: stay, leave without saving, or save and leave', async () => {
    const user = userEvent.setup();
    render(<SpaceFileEditor file={DECK} onClose={onClose} />);
    await screen.findByTestId('body');
    await user.click(screen.getByRole('button', { name: 'type something' }));

    await user.click(
      screen.getByRole('button', { name: 'Back to Cloud spaces' })
    );
    expect(screen.getByTestId('space-file-leave-confirm').textContent).toBe(
      'Roadmap has changes that are not saved on Datalayer.'
    );
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).not.toHaveBeenCalled();

    // A save refused keeps the page.
    api.save.mockRejectedValueOnce(new Error('The deck has no slides.'));
    await user.click(
      screen.getByRole('button', { name: 'Back to Cloud spaces' })
    );
    await user.click(screen.getByRole('button', { name: 'Save and leave' }));
    await waitFor(() =>
      expect(screen.getByTestId('space-file-said').textContent).toContain(
        'The deck has no slides.'
      )
    );
    expect(onClose).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole('button', { name: 'Back to Cloud spaces' })
    );
    await user.click(screen.getByRole('button', { name: 'Save and leave' }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(api.save).toHaveBeenCalledTimes(2);

    await user.click(screen.getByRole('button', { name: 'type something' }));
    await user.click(
      screen.getByRole('button', { name: 'Back to Cloud spaces' })
    );
    await user.click(
      screen.getByRole('button', { name: 'Leave without saving' })
    );
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(api.save).toHaveBeenCalledTimes(2);
  });

  it('joins the guard of unsaved changes while it is shown: the window asks before it closes, and Save all saves it', async () => {
    const user = userEvent.setup();
    const { unmount } = render(
      <SpaceFileEditor file={DECK} onClose={onClose} />
    );
    await screen.findByTestId('body');
    expect([...joined.keys()]).toEqual(['space-deck-d1']);
    expect(joined.get('space-deck-d1')?.name).toBe('Roadmap');
    expect(unsaved.get('space-deck-d1') ?? false).toBe(false);

    await user.click(screen.getByRole('button', { name: 'type something' }));
    expect(unsaved.get('space-deck-d1')).toBe(true);

    // Save all, asked as the window closes: a save refused keeps it unsaved.
    api.save.mockRejectedValueOnce(new Error('The deck has no slides.'));
    let written: boolean | undefined;
    await act(async () => {
      written = await joined.get('space-deck-d1')?.save();
    });
    expect(written).toBe(false);
    expect(unsaved.get('space-deck-d1')).toBe(true);
    await act(async () => {
      written = await joined.get('space-deck-d1')?.save();
    });
    expect(written).toBe(true);
    expect(api.save).toHaveBeenLastCalledWith({
      kind: 'deck',
      uid: 'd1',
      text: 'v1+',
    });
    expect(unsaved.get('space-deck-d1')).toBe(false);

    // The page left: nothing of it is asked about any more.
    await user.click(screen.getByRole('button', { name: 'type something' }));
    unmount();
    expect(joined.size).toBe(0);
    expect(unsaved.has('space-deck-d1')).toBe(false);
  });

  it('is not drawn outside the guard: its changes would be lost unasked', () => {
    const error = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    expect(() =>
      renderBare(<SpaceFileEditor file={DECK} onClose={onClose} />)
    ).toThrow('No unsaved guard is given');
    error.mockRestore();
  });
});
