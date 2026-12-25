/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The Spaces page over a stand-in for the main process: a space's decks
 * and spreadsheets listed as their own kinds beside its notebooks and
 * documents; a deck created from the platform's starter and a spreadsheet
 * from its first workbook; each renamed through the route of its kind, a
 * document still through its own; a deck opened in the page of a space
 * file.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('../../contexts/ServiceContext', () => ({ useService: () => null }));
vi.mock('../../components/lexical/LexicalDocument', () => ({
  default: () => null,
}));
vi.mock('../../files/starters', () => ({
  starterTextOf: vi.fn(async (kind: string) => `starter of ${kind}`),
}));
vi.mock('../SpaceFileEditor', async () => {
  const { createElement } = await import('react');
  return {
    default: (props: {
      file: { uid: string; kind: string; name: string };
      onClose: () => void;
    }) =>
      createElement(
        'button',
        {
          type: 'button',
          'data-testid': 'space-file-editor',
          'data-uid': props.file.uid,
          'data-kind': props.file.kind,
          onClick: props.onClose,
        },
        `editing ${props.file.name}`
      ),
  };
});

import Spaces from '../Spaces';

const client = {
  getMySpaces: vi.fn(),
  getSpaceItems: vi.fn(),
  createNotebook: vi.fn(),
  createLexical: vi.fn(),
  updateNotebook: vi.fn(),
  updateLexical: vi.fn(),
  deleteSpaceItem: vi.fn(),
  getContent: vi.fn(),
};
const spaceFiles = {
  list: vi.fn(),
  create: vi.fn(),
  read: vi.fn(),
  rename: vi.fn(),
};

beforeEach(() => {
  Object.values(client).forEach(mock => mock.mockReset());
  Object.values(spaceFiles).forEach(mock => mock.mockReset());
  client.getMySpaces.mockResolvedValue([
    { uid: 'sp', name: 'Library', handle: 'library', variant: 'default' },
  ]);
  client.getSpaceItems.mockResolvedValue([
    { id: 'n1', uid: 'n1', name: 'Analysis', type: 'notebook' },
    { id: 'l1', uid: 'l1', name: 'Notes', type: 'lexical' },
  ]);
  spaceFiles.list.mockResolvedValue([
    { uid: 'd1', kind: 'deck', name: 'Roadmap', description: 'Q1' },
    { uid: 's1', kind: 'spreadsheet', name: 'Budget', description: '' },
  ]);
  spaceFiles.create.mockResolvedValue({});
  spaceFiles.rename.mockResolvedValue(undefined);
  const page = window as unknown as {
    datalayerClient: unknown;
    desktopAPI: unknown;
  };
  page.datalayerClient = client;
  page.desktopAPI = { spaceFiles };
});

/** The section of a kind: its heading's block, with its list and its create button. */
const section = async (title: RegExp): Promise<HTMLElement> => {
  const heading = await screen.findByRole('heading', { name: title });
  return heading.parentElement?.parentElement?.parentElement as HTMLElement;
};

describe('Spaces', () => {
  it('lists decks and spreadsheets as their own kinds, beside notebooks and documents', async () => {
    render(<Spaces isAuthenticated />);
    const decks = await section(/^Decks \(1\)$/);
    expect(within(decks).getByText('Roadmap')).toBeInTheDocument();
    const sheets = await section(/^Spreadsheets \(1\)$/);
    expect(within(sheets).getByText('Budget')).toBeInTheDocument();
    const documents = await section(/^Documents \(1\)$/);
    expect(within(documents).getByText('Notes')).toBeInTheDocument();
    expect(within(documents).queryByText('Roadmap')).toBeNull();
    expect(await section(/^Notebooks \(1\)$/)).toBeTruthy();
    expect(spaceFiles.list).toHaveBeenCalledWith('sp');
  });

  it('creates a deck from the platform’s starter, a spreadsheet from its first workbook', async () => {
    const user = userEvent.setup();
    render(<Spaces isAuthenticated />);
    await section(/^Decks \(1\)$/);

    await user.click(screen.getByRole('button', { name: 'New deck' }));
    const name = screen.getByPlaceholderText('Enter deck name');
    await user.clear(name);
    await user.type(name, 'Launch');
    await user.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() =>
      expect(spaceFiles.create).toHaveBeenCalledWith({
        kind: 'deck',
        spaceUid: 'sp',
        name: 'Launch',
        description: '',
      })
    );
    await waitFor(() => expect(spaceFiles.list).toHaveBeenCalledTimes(2));

    await user.click(screen.getByRole('button', { name: 'New spreadsheet' }));
    const sheet = screen.getByPlaceholderText('Enter spreadsheet name');
    await user.clear(sheet);
    await user.type(sheet, 'Costs');
    await user.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() =>
      expect(spaceFiles.create).toHaveBeenLastCalledWith({
        kind: 'spreadsheet',
        spaceUid: 'sp',
        name: 'Costs',
        description: '',
        workbook: 'starter of cells',
      })
    );
    expect(client.createLexical).not.toHaveBeenCalled();
    expect(client.createNotebook).not.toHaveBeenCalled();
  });

  it('renames a deck through its own route, a document through the documents’', async () => {
    const user = userEvent.setup();
    render(<Spaces isAuthenticated />);
    const decks = await section(/^Decks \(1\)$/);

    await user.click(
      within(decks).getByRole('button', { name: 'Edit details' })
    );
    expect(screen.getByText('Edit Deck')).toBeInTheDocument();
    const name = screen.getByPlaceholderText('Enter name');
    await user.clear(name);
    await user.type(name, 'Plan');
    await user.click(screen.getByRole('button', { name: 'Update' }));
    await waitFor(() =>
      expect(spaceFiles.rename).toHaveBeenCalledWith({
        kind: 'deck',
        uid: 'd1',
        name: 'Plan',
        description: 'Q1',
      })
    );
    expect(client.updateLexical).not.toHaveBeenCalled();

    const documents = await section(/^Documents \(1\)$/);
    await user.click(
      within(documents).getByRole('button', { name: 'Edit details' })
    );
    const other = screen.getByPlaceholderText('Enter name');
    await user.clear(other);
    await user.type(other, 'Minutes');
    await user.click(screen.getByRole('button', { name: 'Update' }));
    await waitFor(() =>
      expect(client.updateLexical).toHaveBeenCalledWith('l1', 'Minutes', '')
    );
    expect(spaceFiles.rename).toHaveBeenCalledTimes(1);
  });

  it('opens a spreadsheet in the page of a space file, and comes back to the space', async () => {
    const user = userEvent.setup();
    render(<Spaces isAuthenticated />);
    const sheets = await section(/^Spreadsheets \(1\)$/);
    await user.click(within(sheets).getByRole('button', { name: 'Open' }));
    const editor = screen.getByTestId('space-file-editor');
    expect(editor.getAttribute('data-uid')).toBe('s1');
    expect(editor.getAttribute('data-kind')).toBe('spreadsheet');
    await user.click(editor);
    expect(await section(/^Spreadsheets \(1\)$/)).toBeTruthy();
  });
});
