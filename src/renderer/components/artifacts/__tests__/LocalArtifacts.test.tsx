/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Spaces' local side over a stand-in for the main process: the files the
 * app remembers, by kind, each in its folder with its last change; a file
 * created, picked on disk, opened, renamed, moved to the trash, shown in
 * its folder and removed from the list; a deck copied to a space, only
 * while somebody is signed in and never a notebook or a document.
 */

import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '@primer/react';
import type { RecentFile } from '../../../../shared/files';
import LocalArtifacts, { type LocalArtifactsProps } from '../LocalArtifacts';

const RECENT: RecentFile[] = [
  {
    path: '/home/ada/talks/q4.deck',
    name: 'q4.deck',
    kind: 'deck',
    openedAt: '2026-01-02T00:00:00Z',
    changedAt: new Date().toISOString(),
  },
  {
    path: '/home/ada/notes.docs',
    name: 'notes.docs',
    kind: 'docs',
    openedAt: '2026-01-01T00:00:00Z',
  },
  {
    path: '/home/ada/trends.ipynb',
    name: 'trends.ipynb',
    kind: 'ipynb',
    openedAt: '2026-01-01T00:00:00Z',
  },
];

const api = {
  recent: vi.fn(),
  forgetRecent: vi.fn(),
  open: vi.fn(),
  close: vi.fn(),
  reveal: vi.fn(),
  getMySpaces: vi.fn(),
  create: vi.fn(),
  save: vi.fn(),
};

const files = (): LocalArtifactsProps['files'] => ({
  files: [],
  said: '',
  ask: vi.fn(),
  pick: vi.fn(async () => undefined),
  openPath: vi.fn(async () => undefined),
  askRename: vi.fn(),
  askTrash: vi.fn(),
});

beforeEach(() => {
  Object.values(api).forEach(mock => mock.mockReset());
  api.recent.mockResolvedValue(RECENT);
  api.forgetRecent.mockResolvedValue([]);
  api.open.mockResolvedValue({
    path: '/home/ada/talks/q4.deck',
    name: 'q4.deck',
    kind: 'deck',
    text: 'deck: {}\n',
    mtimeMs: 1,
  });
  api.getMySpaces.mockResolvedValue([
    { uid: 'sp', name: 'Library', handle: 'library' },
  ]);
  api.create.mockResolvedValue({ uid: 'd9' });
  const page = window as unknown as {
    datalayerClient: unknown;
    desktopAPI: unknown;
  };
  page.datalayerClient = { getMySpaces: api.getMySpaces };
  page.desktopAPI = {
    files: {
      recent: api.recent,
      forgetRecent: api.forgetRecent,
      open: api.open,
      close: api.close,
      onRecentChanged: () => () => undefined,
    },
    shell: { reveal: api.reveal },
    spaceFiles: { create: api.create, save: api.save },
  };
});

const shown = async (given: Partial<LocalArtifactsProps> = {}) => {
  const props: LocalArtifactsProps = {
    active: true,
    signedIn: false,
    files: files(),
    ...given,
  };
  render(
    <ThemeProvider>
      <LocalArtifacts {...props} />
    </ThemeProvider>
  );
  await screen.findByRole('button', { name: 'q4.deck' });
  return props;
};

const row = (path: string): HTMLElement =>
  document.querySelector(`[data-artifact="${path}"]`) as HTMLElement;

describe('LocalArtifacts', () => {
  it('lists the files the app remembers by kind, each in its folder with its last change', async () => {
    await shown();
    expect(
      screen.getByRole('heading', { name: 'This machine' })
    ).toBeInTheDocument();
    const deck = row('/home/ada/talks/q4.deck');
    expect(deck.getAttribute('data-artifact-kind')).toBe('deck');
    expect(deck.querySelector('[data-artifact-where]')?.textContent).toBe(
      '/home/ada/talks · Changed today'
    );
    expect(
      row('/home/ada/notes.docs').querySelector('[data-artifact-where]')
        ?.textContent
    ).toBe('/home/ada');
    expect(
      row('/home/ada/trends.ipynb').getAttribute('data-artifact-kind')
    ).toBe('notebook');
  });

  it('creates a file of the kind picked, or picks one on disk', async () => {
    const user = userEvent.setup();
    const { files: given } = await shown();
    await user.click(screen.getByRole('button', { name: 'New' }));
    await user.click(screen.getByRole('menuitem', { name: 'New spreadsheet' }));
    expect(given.ask).toHaveBeenCalledWith('cells');
    await user.click(screen.getByRole('button', { name: 'New' }));
    await user.click(screen.getByRole('menuitem', { name: 'New document' }));
    expect(given.ask).toHaveBeenLastCalledWith('docs');
    await user.click(screen.getByRole('button', { name: 'Open a file…' }));
    expect(given.pick).toHaveBeenCalledTimes(1);
  });

  it('opens, renames and moves a file to the trash by its path', async () => {
    const user = userEvent.setup();
    const { files: given } = await shown();
    await user.click(screen.getByRole('button', { name: 'q4.deck' }));
    expect(given.openPath).toHaveBeenCalledWith('/home/ada/talks/q4.deck');
    await user.click(screen.getByRole('button', { name: 'Rename: q4.deck' }));
    expect(given.askRename).toHaveBeenCalledWith('/home/ada/talks/q4.deck');
    await user.click(
      screen.getByRole('button', { name: 'Move to the trash: q4.deck' })
    );
    expect(given.askTrash).toHaveBeenCalledWith('/home/ada/talks/q4.deck');
    expect(
      screen.queryByRole('button', { name: 'Delete: q4.deck' })
    ).toBeNull();
  });

  it('shows a file in its folder, removes it from the list, and reads the list again', async () => {
    const user = userEvent.setup();
    await shown();
    await user.click(
      screen.getByRole('button', { name: 'Show in folder: q4.deck' })
    );
    expect(api.reveal).toHaveBeenCalledWith('/home/ada/talks/q4.deck');
    api.recent.mockResolvedValue(RECENT.slice(1));
    await user.click(
      screen.getByRole('button', { name: 'Remove from the list: q4.deck' })
    );
    expect(api.forgetRecent).toHaveBeenCalledWith('/home/ada/talks/q4.deck');
    await waitFor(() => expect(row('/home/ada/talks/q4.deck')).toBeNull());
    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(api.recent).toHaveBeenCalledTimes(3);
  });

  it('says what the app refused about a file', async () => {
    await shown({
      files: { ...files(), said: 'q9.deck is not there any more.' },
    });
    expect(screen.getByTestId('artifacts-local-problem').textContent).toContain(
      'q9.deck is not there any more.'
    );
  });

  it('offers no copy to a space with nobody signed in', async () => {
    await shown();
    expect(
      screen.queryByRole('button', { name: 'Copy to a space…: q4.deck' })
    ).toBeNull();
    expect(api.getMySpaces).not.toHaveBeenCalled();
  });

  it('copies a deck to the space picked, as it is on disk, and stops watching a file that is not open', async () => {
    const user = userEvent.setup();
    await shown({ signedIn: true });
    // A notebook or a document file is not copied to a space.
    expect(
      screen.queryByRole('button', { name: 'Copy to a space…: notes.docs' })
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Copy to a space…: trends.ipynb' })
    ).toBeNull();
    await user.click(
      screen.getByRole('button', { name: 'Copy to a space…: q4.deck' })
    );
    await screen.findByRole('combobox', { name: 'Space' });
    await user.click(screen.getByRole('button', { name: 'Copy' }));
    await waitFor(() =>
      expect(api.save).toHaveBeenCalledWith({
        kind: 'deck',
        uid: 'd9',
        text: 'deck: {}\n',
      })
    );
    expect(api.create).toHaveBeenCalledWith({
      kind: 'deck',
      spaceUid: 'sp',
      name: 'q4',
      description: '',
    });
    expect(api.close).toHaveBeenCalledWith('/home/ada/talks/q4.deck');
    expect(
      (await screen.findByTestId('artifacts-local-done')).textContent
    ).toContain('q4.deck was copied to the space Library.');
  });

  it('keeps watching a file that is open in the app, and says why a copy was refused', async () => {
    const user = userEvent.setup();
    api.create.mockRejectedValue(new Error('The space is full.'));
    await shown({
      signedIn: true,
      files: {
        ...files(),
        files: [
          {
            file: {
              id: 'f1',
              path: '/home/ada/talks/q4.deck',
              name: 'q4.deck',
              kind: 'deck',
            },
            opened: {
              path: '/home/ada/talks/q4.deck',
              name: 'q4.deck',
              kind: 'deck',
              text: '',
              mtimeMs: 1,
            },
          },
        ],
      },
    });
    await user.click(
      within(row('/home/ada/talks/q4.deck')).getByRole('button', {
        name: 'Copy to a space…: q4.deck',
      })
    );
    await screen.findByRole('combobox', { name: 'Space' });
    await user.click(screen.getByRole('button', { name: 'Copy' }));
    expect(
      (await screen.findByTestId('artifacts-local-problem')).textContent
    ).toContain('q4.deck was not copied: The space is full.');
    expect(api.close).not.toHaveBeenCalled();
  });
});
