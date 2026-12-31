/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Home's *New document* split button: the kinds offered as Document,
 * Notebook, Spreadsheet, Deck; the main part creating the current kind; a
 * kind picked in the menu created at once and current after.
 */

import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '@primer/react';
import NewArtifactButton, { HOME_NEW_KINDS } from '../NewArtifactButton';

const draw = (onNew = vi.fn()) =>
  render(
    <ThemeProvider>
      <NewArtifactButton onNew={onNew} />
    </ThemeProvider>
  );

const caret = () =>
  screen.getByRole('button', { name: 'Choose what to create' });

describe('NewArtifactButton', () => {
  it('offers Document, Notebook, Spreadsheet, Deck and Board, in that order', async () => {
    draw();
    expect(HOME_NEW_KINDS).toEqual([
      'document',
      'notebook',
      'spreadsheet',
      'deck',
      'board',
    ]);
    await userEvent.click(caret());
    const items = await screen.findAllByRole('menuitemradio');
    expect(items.map(item => item.textContent)).toEqual([
      'Document',
      'Notebook',
      'Spreadsheet',
      'Deck',
      'Board',
    ]);
  });

  it('creates a document from the main part', async () => {
    const onNew = vi.fn();
    draw(onNew);
    await userEvent.click(screen.getByRole('button', { name: 'New document' }));
    expect(onNew).toHaveBeenCalledTimes(1);
    expect(onNew).toHaveBeenCalledWith('docs');
  });

  it('creates a picked kind at once, which the main part then creates', async () => {
    const onNew = vi.fn();
    draw(onNew);
    await userEvent.click(caret());
    await userEvent.click(
      await screen.findByRole('menuitemradio', { name: 'Spreadsheet' })
    );
    expect(onNew).toHaveBeenCalledTimes(1);
    expect(onNew).toHaveBeenCalledWith('cells');
    await userEvent.click(
      screen.getByRole('button', { name: 'New spreadsheet' })
    );
    expect(onNew).toHaveBeenLastCalledWith('cells');
    expect(onNew).toHaveBeenCalledTimes(2);
  });
});
