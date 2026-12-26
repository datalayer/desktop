/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Home's recent files over a stand-in for the main process: the few files
 * opened last, each opened by its name; *All files* leading to Spaces; no
 * file manager on Home; a refusal said; nothing read out of sight.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RecentFile } from '../../../../shared/files';
import RecentFiles, {
  HOME_RECENT_FILES,
  type RecentFilesProps,
} from '../RecentFiles';

const file = (index: number): RecentFile => ({
  path: `/home/ada/talks/q${index}.deck`,
  name: `q${index}.deck`,
  kind: 'deck',
  openedAt: '2026-01-02T00:00:00Z',
});

const RECENT = [1, 2, 3, 4, 5, 6, 7].map(file);

const recent = vi.fn();

const props: RecentFilesProps = {
  active: true,
  said: '',
  onOpen: vi.fn(),
  onAll: vi.fn(),
};

beforeEach(() => {
  recent.mockReset().mockResolvedValue(RECENT);
  (window as unknown as { desktopAPI: unknown }).desktopAPI = {
    files: { recent, onRecentChanged: () => () => undefined },
  };
});

const rows = (): Array<string | null> =>
  Array.from(document.querySelectorAll('[data-recent-file]')).map(row =>
    row.getAttribute('data-recent-file')
  );

describe('RecentFiles', () => {
  it('lists the few files opened last, each with its kind and its folder', async () => {
    render(<RecentFiles {...props} />);
    await waitFor(() => expect(rows()).toHaveLength(HOME_RECENT_FILES));
    expect(rows()[0]).toBe('/home/ada/talks/q1.deck');
    const first = document.querySelector('[data-recent-file]') as HTMLElement;
    expect(within(first).getByText('/home/ada/talks')).toBeInTheDocument();
    expect(within(first).getByLabelText('Deck')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Recent files' })
    ).toBeInTheDocument();
  });

  it('opens a file by its name, and leads to all of them', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    const onAll = vi.fn();
    render(<RecentFiles {...props} onOpen={onOpen} onAll={onAll} />);
    await user.click(await screen.findByRole('button', { name: 'q2.deck' }));
    expect(onOpen).toHaveBeenCalledWith('/home/ada/talks/q2.deck');
    await user.click(screen.getByRole('button', { name: 'All files' }));
    expect(onAll).toHaveBeenCalledTimes(1);
  });

  it('manages no file: nothing is created, renamed or moved to the trash from Home', async () => {
    render(<RecentFiles {...props} />);
    await waitFor(() => expect(rows()).toHaveLength(HOME_RECENT_FILES));
    expect(
      screen
        .getAllByRole('button')
        .map(button => button.textContent)
        .filter(text => !text?.endsWith('.deck'))
    ).toEqual(['All files']);
  });

  it('says where a file is created when none was opened yet', async () => {
    recent.mockResolvedValue([]);
    render(<RecentFiles {...props} />);
    expect(
      await screen.findByText(
        'No file opened yet: create or open one in Spaces, under This machine.'
      )
    ).toBeInTheDocument();
  });

  it('says a refusal, and reads nothing out of sight', async () => {
    render(
      <RecentFiles
        {...props}
        active={false}
        said="q9.deck is not there any more."
      />
    );
    expect(screen.getByTestId('home-files-said').textContent).toContain(
      'q9.deck is not there any more.'
    );
    expect(recent).not.toHaveBeenCalled();
  });
});
