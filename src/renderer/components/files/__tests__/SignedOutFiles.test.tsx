/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The files of this machine with nobody signed in: the bar lists the open
 * files, the one in front and the unsaved ones marked, each brought
 * forward or closed, with *Open a file…* and the way to the sign-in; the
 * Login page says the files still open and leads back to them, and says
 * why a file was not opened.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { OpenFileRow } from '../../app/ProductSidebar';
import { SignedOutFilesBar, SignedOutFilesNotice } from '../SignedOutFiles';

const files: OpenFileRow[] = [
  {
    id: 'a',
    name: 'q4.deck',
    description: '/home/ada/talks/q4.deck',
    kind: 'deck',
    unsaved: false,
  },
  {
    id: 'b',
    name: 'budget.cells',
    description: '/home/ada/budget.cells',
    kind: 'cells',
    unsaved: true,
  },
];

const on = {
  onFront: vi.fn(),
  onClose: vi.fn(),
  onPick: vi.fn(),
  onSignIn: vi.fn(),
};

beforeEach(() => {
  Object.values(on).forEach(mock => mock.mockReset());
});

describe('SignedOutFilesBar', () => {
  it('lists the open files, the one in front and the unsaved one marked', () => {
    render(<SignedOutFilesBar files={files} frontId="b" said="" {...on} />);
    const bar = screen.getByRole('navigation', { name: 'Your files' });
    const deck = within(bar).getByRole('button', { name: 'q4.deck' });
    const cells = within(bar).getByRole('button', { name: 'budget.cells •' });
    expect(deck.getAttribute('aria-current')).toBeNull();
    expect(cells.getAttribute('aria-current')).toBe('page');
    expect(
      within(bar).getByText('The files of this machine need no account.')
    ).toBeInTheDocument();
    expect(screen.queryByTestId('files-said')).toBeNull();
  });

  it('brings a file forward, closes one, opens another, and leads to the sign-in', async () => {
    const user = userEvent.setup();
    render(<SignedOutFilesBar files={files} frontId="b" said="" {...on} />);
    await user.click(screen.getByRole('button', { name: 'q4.deck' }));
    expect(on.onFront).toHaveBeenCalledWith('a');
    await user.click(
      screen.getByRole('button', { name: 'Close budget.cells' })
    );
    expect(on.onClose).toHaveBeenCalledWith('b');
    await user.click(screen.getByRole('button', { name: 'Open a file…' }));
    expect(on.onPick).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(on.onSignIn).toHaveBeenCalledTimes(1);
  });

  it('says why a file was not opened', () => {
    render(
      <SignedOutFilesBar
        files={files}
        frontId="a"
        said="notes.dlex is not opened: a document file is .docs now"
        {...on}
      />
    );
    expect(screen.getByTestId('files-said').textContent).toContain(
      'notes.dlex is not opened'
    );
  });
});

describe('SignedOutFilesNotice', () => {
  it('shows nothing on the Login page with no file open and nothing refused', () => {
    const { container } = render(
      <SignedOutFilesNotice open={0} said="" onBack={vi.fn()} />
    );
    expect(container.textContent).toBe('');
  });

  it('says the files still open, and leads back to them', async () => {
    const user = userEvent.setup();
    const onBack = vi.fn();
    const { rerender } = render(
      <SignedOutFilesNotice open={1} said="" onBack={onBack} />
    );
    expect(screen.getByTestId('files-open').textContent).toContain(
      'One file of this machine is open.'
    );
    rerender(<SignedOutFilesNotice open={2} said="" onBack={onBack} />);
    expect(screen.getByTestId('files-open').textContent).toContain(
      '2 files of this machine are open.'
    );
    await user.click(
      screen.getByRole('button', { name: 'Back to your files' })
    );
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('says why a file was not opened, with none open', () => {
    render(
      <SignedOutFilesNotice
        open={0}
        said="talk.yaml is not a file the app edits"
        onBack={vi.fn()}
      />
    );
    expect(screen.getByTestId('files-said').textContent).toContain(
      'talk.yaml is not a file the app edits'
    );
    expect(screen.queryByTestId('files-open')).toBeNull();
  });
});
