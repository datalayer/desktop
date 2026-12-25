/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Home's files over a stand-in for the main process: the recent decks,
 * spreadsheets and documents, each opened by its path, shown in its folder
 * or removed from the list; a new file of each kind; nothing read out of
 * sight; a refusal said.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RecentFile } from '../../../../shared/files';
import LocalFiles, { type LocalFilesProps } from '../LocalFiles';

const RECENT: RecentFile[] = [
  {
    path: '/home/ada/talks/q4.deck',
    name: 'q4.deck',
    kind: 'deck',
    openedAt: '2026-01-02T00:00:00Z',
  },
  {
    path: '/home/ada/budget.cells',
    name: 'budget.cells',
    kind: 'cells',
    openedAt: '2026-01-01T00:00:00Z',
  },
];

const api = {
  recent: vi.fn(),
  forgetRecent: vi.fn(),
  reveal: vi.fn(),
};

let recentChanged: () => void = () => undefined;

const props: LocalFilesProps = {
  active: true,
  said: '',
  onNew: vi.fn(),
  onPick: vi.fn(),
  onOpen: vi.fn(),
  onRename: vi.fn(),
  onTrash: vi.fn(),
};

beforeEach(() => {
  Object.values(api).forEach(mock => mock.mockReset());
  api.recent.mockResolvedValue(RECENT);
  api.forgetRecent.mockResolvedValue([RECENT[1]]);
  (window as unknown as { desktopAPI: unknown }).desktopAPI = {
    files: {
      recent: api.recent,
      forgetRecent: api.forgetRecent,
      onRecentChanged: (listener: () => void) => {
        recentChanged = listener;
        return () => undefined;
      },
    },
    shell: { reveal: api.reveal },
  };
});

const rows = (): Array<string | null> =>
  Array.from(document.querySelectorAll('[data-recent-file]')).map(row =>
    row.getAttribute('data-recent-file')
  );

describe('LocalFiles', () => {
  it('lists the recent files, each with its kind and its folder', async () => {
    render(<LocalFiles {...props} />);
    await waitFor(() => expect(rows()).toHaveLength(2));
    expect(rows()).toEqual([
      '/home/ada/talks/q4.deck',
      '/home/ada/budget.cells',
    ]);
    const deck = document.querySelector(
      '[data-recent-file="/home/ada/talks/q4.deck"]'
    ) as HTMLElement;
    expect(deck.getAttribute('data-file-kind')).toBe('deck');
    expect(within(deck).getByText('/home/ada/talks')).toBeInTheDocument();
    expect(within(deck).getByLabelText('Deck')).toBeInTheDocument();
  });

  it('opens a file by its path, shows it in its folder, removes it from the list', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(<LocalFiles {...props} onOpen={onOpen} />);
    await user.click(await screen.findByRole('button', { name: 'q4.deck' }));
    expect(onOpen).toHaveBeenCalledWith('/home/ada/talks/q4.deck');
    await user.click(
      screen.getByRole('button', { name: 'Show in folder: q4.deck' })
    );
    expect(api.reveal).toHaveBeenCalledWith('/home/ada/talks/q4.deck');
    await user.click(
      screen.getByRole('button', { name: 'Remove from the list: q4.deck' })
    );
    expect(api.forgetRecent).toHaveBeenCalledWith('/home/ada/talks/q4.deck');
    await waitFor(() => expect(rows()).toEqual(['/home/ada/budget.cells']));
  });

  it('creates a file of each kind, or picks one on disk', async () => {
    const user = userEvent.setup();
    const onNew = vi.fn();
    const onPick = vi.fn();
    render(<LocalFiles {...props} onNew={onNew} onPick={onPick} />);
    await user.click(screen.getByRole('button', { name: 'New deck file…' }));
    await user.click(screen.getByRole('button', { name: 'New spreadsheet…' }));
    await user.click(screen.getByRole('button', { name: 'New document…' }));
    expect(onNew.mock.calls.map(call => call[0])).toEqual([
      'deck',
      'cells',
      'docs',
    ]);
    await user.click(screen.getByRole('button', { name: 'Open a file…' }));
    expect(onPick).toHaveBeenCalledTimes(1);
  });

  it('says there is none yet, and why a file was not opened', async () => {
    api.recent.mockResolvedValue([]);
    render(
      <LocalFiles
        {...props}
        said="notes.dlex is not opened: a document file is .docs now"
      />
    );
    expect(
      await screen.findByText(/No file opened yet: create one/)
    ).toBeInTheDocument();
    expect(screen.getByTestId('home-files-said').textContent).toContain(
      'a document file is .docs now'
    );
  });

  it('reads nothing out of sight, and again when the list changes', async () => {
    const { rerender } = render(<LocalFiles {...props} active={false} />);
    expect(api.recent).not.toHaveBeenCalled();
    rerender(<LocalFiles {...props} />);
    await waitFor(() => expect(api.recent).toHaveBeenCalledTimes(1));
    recentChanged();
    await waitFor(() => expect(api.recent).toHaveBeenCalledTimes(2));
  });

  it('asks to rename a recent file, and to move it to the trash', async () => {
    const user = userEvent.setup();
    const onRename = vi.fn();
    const onTrash = vi.fn();
    render(<LocalFiles {...props} onRename={onRename} onTrash={onTrash} />);
    await waitFor(() => expect(rows()).toHaveLength(2));
    await user.click(screen.getByRole('button', { name: 'Rename…: q4.deck' }));
    expect(onRename).toHaveBeenCalledWith('/home/ada/talks/q4.deck');
    await user.click(
      screen.getByRole('button', { name: 'Move to the trash: budget.cells' })
    );
    expect(onTrash).toHaveBeenCalledWith('/home/ada/budget.cells');
  });
});
