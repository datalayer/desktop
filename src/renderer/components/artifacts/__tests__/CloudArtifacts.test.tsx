/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Spaces' cloud side over a stand-in for the main process: the space
 * picked and its artifacts by kind; each kind opened in its own editor; an
 * artifact created under a name, renamed, deleted only once confirmed (its
 * editor then closed), and copied to this machine as a file of its kind.
 */

import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '@primer/react';

vi.mock('../../../files/starters', () => ({
  starterTextOf: vi.fn(async (kind: string) => `starter of ${kind}`),
}));

import CloudArtifacts, { type CloudArtifactsProps } from '../CloudArtifacts';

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

const props = (): CloudArtifactsProps => ({
  active: true,
  onNotebook: vi.fn(),
  onDocument: vi.fn(),
  onSpaceFile: vi.fn(),
  onCopyToMachine: vi.fn(async () => undefined),
  onGone: vi.fn(),
  onRenamed: vi.fn(),
});

beforeEach(() => {
  Object.values(client).forEach(mock => mock.mockReset());
  Object.values(spaceFiles).forEach(mock => mock.mockReset());
  client.getMySpaces.mockResolvedValue([
    { uid: 'sp', name: 'Library', handle: 'library' },
    { uid: 'team', name: 'Team', handle: 'team' },
  ]);
  client.getSpaceItems.mockResolvedValue([
    { uid: 'n1', name: 'Analysis', type: 'notebook' },
    { uid: 'l1', name: 'Notes', type: 'lexical' },
  ]);
  spaceFiles.list.mockResolvedValue([
    { uid: 'd1', kind: 'deck', name: 'Roadmap', description: 'Q1' },
    { uid: 's1', kind: 'spreadsheet', name: 'Budget', description: '' },
  ]);
  const page = window as unknown as {
    datalayerClient: unknown;
    desktopAPI: unknown;
  };
  page.datalayerClient = client;
  page.desktopAPI = { spaceFiles };
});

const shown = async (given: CloudArtifactsProps) => {
  render(
    <ThemeProvider>
      <CloudArtifacts {...given} />
    </ThemeProvider>
  );
  await screen.findByRole('button', { name: 'Roadmap' });
};

const group = (kind: string): HTMLElement =>
  document.querySelector(`[data-artifact-group="${kind}"]`) as HTMLElement;

describe('CloudArtifacts', () => {
  it('lists what the space picked holds, by kind, and picks another space', async () => {
    const user = userEvent.setup();
    await shown(props());
    expect(
      screen.getByRole('heading', { name: 'Cloud spaces' })
    ).toBeInTheDocument();
    expect(within(group('document')).getByText('Notes')).toBeInTheDocument();
    expect(within(group('notebook')).getByText('Analysis')).toBeInTheDocument();
    expect(within(group('deck')).getByText('Roadmap')).toBeInTheDocument();
    expect(
      within(group('spreadsheet')).getByText('Budget')
    ).toBeInTheDocument();
    const picker = screen.getByRole('combobox', { name: 'Space' });
    expect((picker as HTMLSelectElement).value).toBe('sp');
    client.getSpaceItems.mockResolvedValue([]);
    spaceFiles.list.mockResolvedValue([]);
    await user.selectOptions(picker, 'team');
    await waitFor(() =>
      expect(client.getSpaceItems).toHaveBeenLastCalledWith('team')
    );
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Roadmap' })).toBeNull()
    );
  });

  it('offers Share for the space picked, and asks nothing for it', async () => {
    await shown(props());

    const share = screen.getByTestId('share-button');
    expect(share.dataset.shareKind).toBe('space');
    expect(share).toBeEnabled();
    expect(share).toHaveAccessibleName('Share');
  });

  it('opens each kind in its own editor', async () => {
    const user = userEvent.setup();
    const given = props();
    await shown(given);
    await user.click(screen.getByRole('button', { name: 'Analysis' }));
    expect(given.onNotebook).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'n1', name: 'Analysis' })
    );
    await user.click(screen.getByRole('button', { name: 'Notes' }));
    expect(given.onDocument).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'l1', name: 'Notes' })
    );
    await user.click(screen.getByRole('button', { name: 'Budget' }));
    expect(given.onSpaceFile).toHaveBeenCalledWith({
      uid: 's1',
      kind: 'spreadsheet',
      name: 'Budget',
      description: '',
    });
  });

  it('creates an artifact under the name asked', async () => {
    const user = userEvent.setup();
    await shown(props());
    await user.click(screen.getByRole('button', { name: 'New' }));
    await user.click(screen.getByRole('menuitem', { name: 'New deck' }));
    expect(
      screen.getByText('The deck is created in the space Library.')
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText('The new deck’s name'), 'Launch');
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
  });

  it('renames an artifact through the route of its kind, and tells the app once it is', async () => {
    const user = userEvent.setup();
    const given = props();
    await shown(given);
    await user.click(screen.getByRole('button', { name: 'Rename: Roadmap' }));
    const name = screen.getByLabelText('Its new name');
    await user.clear(name);
    await user.type(name, 'Plan');
    await user.click(screen.getByRole('button', { name: 'Rename' }));
    await waitFor(() =>
      expect(spaceFiles.rename).toHaveBeenCalledWith({
        kind: 'deck',
        uid: 'd1',
        name: 'Plan',
        description: 'Q1',
      })
    );
    expect(client.updateLexical).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(given.onRenamed).toHaveBeenCalledWith('d1', 'Plan')
    );
  });

  it('tells the app of no rename the platform refused', async () => {
    const user = userEvent.setup();
    spaceFiles.rename.mockRejectedValue(new Error('You may not rename it.'));
    const given = props();
    await shown(given);
    await user.click(screen.getByRole('button', { name: 'Rename: Roadmap' }));
    const name = screen.getByLabelText('Its new name');
    await user.clear(name);
    await user.type(name, 'Plan');
    await user.click(screen.getByRole('button', { name: 'Rename' }));
    await screen.findByText(/You may not rename it\./);
    expect(given.onRenamed).not.toHaveBeenCalled();
  });

  it('deletes from the space only once confirmed, then closes its editor', async () => {
    const user = userEvent.setup();
    const given = props();
    await shown(given);
    await user.click(screen.getByRole('button', { name: 'Delete: Notes' }));
    expect(screen.getByTestId('artifact-delete-confirm').textContent).toContain(
      'Notes is deleted from the space Library'
    );
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(client.deleteSpaceItem).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Delete: Notes' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() =>
      expect(client.deleteSpaceItem).toHaveBeenCalledWith('sp', 'l1')
    );
    await waitFor(() => expect(given.onGone).toHaveBeenCalledWith('l1'));
  });

  it('copies an artifact to this machine as a file of its kind', async () => {
    const user = userEvent.setup();
    const given = props();
    spaceFiles.read.mockResolvedValue('deck: {}\n');
    await shown(given);
    await user.click(
      screen.getByRole('button', { name: 'Copy to this machine: Roadmap' })
    );
    await waitFor(() =>
      expect(given.onCopyToMachine).toHaveBeenCalledWith(
        'deck',
        'Roadmap',
        'deck: {}\n'
      )
    );
  });

  it('says why a copy was refused', async () => {
    const user = userEvent.setup();
    spaceFiles.read.mockRejectedValue(new Error('The deck is gone.'));
    await shown(props());
    await user.click(
      screen.getByRole('button', { name: 'Copy to this machine: Roadmap' })
    );
    expect(
      (await screen.findByTestId('artifacts-cloud-problem')).textContent
    ).toContain('Roadmap was not copied: The deck is gone.');
  });
});
