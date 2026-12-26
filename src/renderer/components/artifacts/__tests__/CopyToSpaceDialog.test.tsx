/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * *Copy to a space…* over a stand-in for the main process: the account's
 * spaces read, the default one picked, another chosen; declined; no copy
 * offered when the spaces are not read or the account has none.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CopyToSpaceDialog from '../CopyToSpaceDialog';

const getMySpaces = vi.fn();

beforeEach(() => {
  getMySpaces.mockReset().mockResolvedValue([
    { uid: 'team', name: 'Team', handle: 'team' },
    { uid: 'sp', name: 'Library', handle: 'library' },
  ]);
  (window as unknown as { datalayerClient: unknown }).datalayerClient = {
    getMySpaces,
  };
});

describe('CopyToSpaceDialog', () => {
  it('picks the default space, and answers the one chosen', async () => {
    const user = userEvent.setup();
    const onAnswer = vi.fn();
    render(<CopyToSpaceDialog name="q4.deck" onAnswer={onAnswer} />);
    expect(screen.getByText('Copy q4.deck to a space')).toBeInTheDocument();
    const picker = await screen.findByRole('combobox', { name: 'Space' });
    expect((picker as HTMLSelectElement).value).toBe('sp');
    await user.selectOptions(picker, 'team');
    await user.click(screen.getByRole('button', { name: 'Copy' }));
    expect(onAnswer).toHaveBeenCalledWith(
      expect.objectContaining({ uid: 'team', name: 'Team' })
    );
  });

  it('answers nothing when declined', async () => {
    const user = userEvent.setup();
    const onAnswer = vi.fn();
    render(<CopyToSpaceDialog name="q4.deck" onAnswer={onAnswer} />);
    await screen.findByRole('combobox', { name: 'Space' });
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onAnswer).toHaveBeenCalledWith(undefined);
  });

  it('offers no copy when the account has no space', async () => {
    getMySpaces.mockResolvedValue([]);
    render(<CopyToSpaceDialog name="q4.deck" onAnswer={vi.fn()} />);
    expect(
      await screen.findByText('Your account has no space yet.')
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy' })).toBeDisabled();
  });

  it('says why the spaces were not read', async () => {
    getMySpaces.mockRejectedValue(new Error('Spacer is away.'));
    render(<CopyToSpaceDialog name="q4.deck" onAnswer={vi.fn()} />);
    expect(
      await screen.findByText('Your spaces were not read: Spacer is away.')
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy' })).toBeDisabled();
  });
});
