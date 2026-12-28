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
 * does not close over its changes unasked. The item is edited in its room:
 * the editor is given it, nothing is drawn outside it, a door that refuses
 * is said, and a room that may only be viewed offers no save.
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
    collaboration?: { id: string };
    onViewOnly?: (viewOnly: boolean) => void;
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
            'data-room': props.collaboration?.id,
          },
          createElement('span', { 'data-testid': 'body-text' }, props.text),
          createElement(
            'button',
            { type: 'button', onClick: () => props.onDirty(true) },
            'type something'
          ),
          createElement(
            'button',
            { type: 'button', onClick: () => props.onViewOnly?.(true) },
            'the room says view only'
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
const rooms = vi.hoisted(() => ({ use: vi.fn() }));
vi.mock('../../hooks/useItemRoom', () => ({ useItemRoom: rooms.use }));
vi.mock('../../components/sharing/ShareControl', async () => {
  const { createElement } = await import('react');
  return {
    default: (props: { target?: { kind: string; uid: string } }) =>
      createElement('div', {
        'data-testid': 'share',
        'data-share': `${props.target?.kind}:${props.target?.uid}`,
      }),
  };
});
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

/** A room's options, the same object for an item: as the hook hands them. */
const held = new Map<string, { id: string; readOnly: boolean }>();
const roomOf = (uid: string, readOnly = false) => {
  const key = `${uid}:${readOnly}`;
  if (!held.has(key)) {
    held.set(key, { id: uid, readOnly });
  }
  return held.get(key);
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
  rooms.use.mockReset().mockImplementation((_kind: string, uid: string) => ({
    state: 'room',
    collaboration: roomOf(uid),
  }));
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

  it('asks for the room of the item beside its read, and gives it to the editor', async () => {
    render(<SpaceFileEditor file={DECK} onClose={onClose} />);
    const body = await screen.findByTestId('body');

    expect(rooms.use).toHaveBeenCalledWith('deck', 'd1');
    expect(body.getAttribute('data-room')).toBe('d1');
    expect(api.read).toHaveBeenCalledTimes(1);
  });

  it('draws no editor outside the room: not while the door is asked', async () => {
    rooms.use.mockReturnValue({ state: 'joining' });
    render(<SpaceFileEditor file={SHEET} onClose={onClose} />);
    await waitFor(() => expect(api.read).toHaveBeenCalled());
    await act(async () => undefined);

    expect(screen.getByText('Reading Budget…')).toBeInTheDocument();
    expect(screen.queryByTestId('body')).toBeNull();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('says a door that refused in place of the item', async () => {
    rooms.use.mockReturnValue({
      state: 'refused',
      error: 'You do not have access to this spreadsheet.',
    });
    render(<SpaceFileEditor file={SHEET} onClose={onClose} />);

    expect(
      (await screen.findByTestId('space-file-room-refused')).textContent
    ).toBe(
      'This spreadsheet cannot be opened: You do not have access to this spreadsheet.'
    );
    expect(screen.queryByTestId('body')).toBeNull();
  });

  it('offers no save where the door lets the person view only', async () => {
    rooms.use.mockImplementation((_kind: string, uid: string) => ({
      state: 'room',
      collaboration: roomOf(uid, true),
    }));
    render(<SpaceFileEditor file={DECK} onClose={onClose} />);
    await screen.findByTestId('body');

    expect(screen.getByTestId('space-file-view-only').textContent).toBe(
      'View only'
    );
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });

  it('offers no save once the room says view only, and saves nothing', async () => {
    const user = userEvent.setup();
    const page = createRef<SpaceFileEditorHandle>();
    render(<SpaceFileEditor ref={page} file={DECK} onClose={onClose} />);
    await screen.findByTestId('body');
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();

    await user.click(
      screen.getByRole('button', { name: 'the room says view only' })
    );

    expect(screen.getByTestId('space-file-view-only')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    expect(await joined.get('space-deck-d1')?.save()).toBe(false);
    expect(api.save).not.toHaveBeenCalled();
  });

  it('has the Share button of the item, the last of its header', async () => {
    render(<SpaceFileEditor file={SHEET} onClose={onClose} />);
    await screen.findByTestId('body');

    const share = screen.getByTestId('share');
    expect(share.dataset.share).toBe('spreadsheet:s1');
    expect(share.parentElement?.lastElementChild).toBe(share);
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
