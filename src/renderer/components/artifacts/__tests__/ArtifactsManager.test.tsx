/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The artifacts manager: the artifacts grouped by kind, each with its
 * name, where it is and when it last changed; one kind alone when filtered
 * on; *New* for each of the five kinds; *Open*, *Rename*, the side's own
 * delete and its own actions on a row; *Refresh*; a refusal said; a
 * spinner while the list is read.
 */

import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '@primer/react';
import { CopyIcon } from '@primer/octicons-react';
import type { Artifact } from '../../../../shared/artifacts';
import ArtifactsManager, {
  type ArtifactsManagerProps,
} from '../ArtifactsManager';

const ARTIFACTS: Artifact[] = [
  { id: 'd1', kind: 'deck', name: 'Roadmap', where: 'Library' },
  {
    id: 'l1',
    kind: 'document',
    name: 'Notes',
    where: 'Library',
    changedAt: '2026-06-15T09:00:00',
  },
  { id: 'n1', kind: 'notebook', name: 'Analysis', where: 'Library' },
];

const props = (): ArtifactsManagerProps => ({
  side: 'cloud',
  title: 'Cloud spaces',
  says: 'The spaces of your account.',
  artifacts: ARTIFACTS,
  onNew: vi.fn(),
  onOpen: vi.fn(),
  onRename: vi.fn(),
  deleteLabel: 'Delete',
  onDelete: vi.fn(),
  onRefresh: vi.fn(),
  now: new Date(2026, 5, 20, 12),
});

/** The manager under the theme its *New* menu is drawn with. */
const shown = (manager: React.ReactElement) =>
  render(<ThemeProvider>{manager}</ThemeProvider>);

const groups = (): Array<string | null> =>
  Array.from(document.querySelectorAll('[data-artifact-group]')).map(group =>
    group.getAttribute('data-artifact-group')
  );

const group = (kind: string): HTMLElement =>
  document.querySelector(`[data-artifact-group="${kind}"]`) as HTMLElement;

const row = (id: string): HTMLElement =>
  document.querySelector(`[data-artifact="${id}"]`) as HTMLElement;

describe('ArtifactsManager', () => {
  it('groups the artifacts by kind, an empty kind saying so', () => {
    shown(<ArtifactsManager {...props()} />);
    expect(groups()).toEqual([
      'document',
      'notebook',
      'spreadsheet',
      'deck',
      'board',
    ]);
    expect(
      screen.getByRole('heading', { name: 'Documents' })
    ).toBeInTheDocument();
    expect(group('document').textContent).toContain('Documents1');
    expect(group('spreadsheet').textContent).toContain('Spreadsheets0');
    expect(screen.getByText('No spreadsheet yet.')).toBeInTheDocument();
    expect(row('d1').getAttribute('data-artifact-kind')).toBe('deck');
    expect(within(row('d1')).getByLabelText('Deck')).toBeInTheDocument();
  });

  it('offers to create one where a kind has none, when one can be', async () => {
    const user = userEvent.setup();
    const given = props();
    const { unmount } = shown(<ArtifactsManager {...given} />);
    await user.click(
      within(group('spreadsheet')).getByRole('button', {
        name: 'New spreadsheet',
      })
    );
    expect(given.onNew).toHaveBeenCalledWith('spreadsheet');
    unmount();
    shown(<ArtifactsManager {...given} canCreate={false} />);
    expect(
      within(group('spreadsheet')).queryByRole('button', {
        name: 'New spreadsheet',
      })
    ).toBeNull();
  });

  it('opens an artifact from anywhere on its row: its name is stretched over it', () => {
    shown(<ArtifactsManager {...props()} />);
    const name = within(row('d1')).getByRole('button', { name: 'Roadmap' });
    expect(row('d1').contains(name)).toBe(true);
    // The row's other buttons sit above the stretched name.
    const actions = row('d1').querySelector('[data-artifact-actions]');
    expect(
      within(actions as HTMLElement).getByRole('button', {
        name: 'Rename: Roadmap',
      })
    ).toBeInTheDocument();
    expect((actions as HTMLElement).contains(name)).toBe(false);
  });

  it('says where each is, and when it last changed when that is known', () => {
    shown(<ArtifactsManager {...props()} />);
    expect(row('l1').querySelector('[data-artifact-where]')?.textContent).toBe(
      'Library · Changed 5 days ago'
    );
    expect(row('d1').querySelector('[data-artifact-where]')?.textContent).toBe(
      'Library'
    );
  });

  it('shows one kind alone when filtered on, and all again', async () => {
    const user = userEvent.setup();
    shown(<ArtifactsManager {...props()} />);
    const filter = screen.getByRole('list', { name: 'Kind' });
    expect(
      within(filter)
        .getAllByRole('button')
        .map(button => button.textContent)
    ).toEqual([
      'All',
      'Documents',
      'Notebooks',
      'Spreadsheets',
      'Decks',
      'Boards',
    ]);
    await user.click(within(filter).getByRole('button', { name: 'Decks' }));
    expect(groups()).toEqual(['deck']);
    await user.click(within(filter).getByRole('button', { name: 'All' }));
    expect(groups()).toHaveLength(5);
  });

  it('creates one of the five kinds from New', async () => {
    const user = userEvent.setup();
    const given = props();
    shown(<ArtifactsManager {...given} />);
    await user.click(screen.getByRole('button', { name: 'New' }));
    expect(
      screen.getAllByRole('menuitem').map(item => item.textContent)
    ).toEqual([
      'New document',
      'New notebook',
      'New spreadsheet',
      'New deck',
      'New board',
    ]);
    await user.click(screen.getByRole('menuitem', { name: 'New notebook' }));
    expect(given.onNew).toHaveBeenCalledWith('notebook');
  });

  it('creates nothing while no artifact can be', () => {
    shown(<ArtifactsManager {...props()} canCreate={false} />);
    expect(screen.getByRole('button', { name: 'New' })).toBeDisabled();
  });

  it('opens, renames and deletes an artifact, under the side’s word for deleting', async () => {
    const user = userEvent.setup();
    const given = props();
    shown(<ArtifactsManager {...given} deleteLabel="Move to the trash" />);
    await user.click(screen.getByRole('button', { name: 'Roadmap' }));
    expect(given.onOpen).toHaveBeenCalledWith(ARTIFACTS[0]);
    await user.click(screen.getByRole('button', { name: 'Rename: Roadmap' }));
    expect(given.onRename).toHaveBeenCalledWith(ARTIFACTS[0]);
    await user.click(
      screen.getByRole('button', { name: 'Move to the trash: Roadmap' })
    );
    expect(given.onDelete).toHaveBeenCalledWith(ARTIFACTS[0]);
    expect(
      screen.queryByRole('button', { name: 'Delete: Roadmap' })
    ).toBeNull();
  });

  it('offers the side’s own actions on the rows they are for', async () => {
    const user = userEvent.setup();
    const run = vi.fn();
    shown(
      <ArtifactsManager
        {...props()}
        more={[
          {
            key: 'copy',
            label: 'Copy to this machine',
            icon: CopyIcon,
            run,
            offered: artifact => artifact.kind === 'deck',
          },
        ]}
      />
    );
    expect(
      screen.queryByRole('button', { name: 'Copy to this machine: Notes' })
    ).toBeNull();
    await user.click(
      screen.getByRole('button', { name: 'Copy to this machine: Roadmap' })
    );
    expect(run).toHaveBeenCalledWith(ARTIFACTS[0]);
  });

  it('refreshes, says a refusal and what was done, and the side’s tools', async () => {
    const user = userEvent.setup();
    const given = props();
    shown(
      <ArtifactsManager
        {...given}
        side="local"
        problem="q4.deck is not there any more."
        done="q4.deck was copied."
        tools={<button type="button">Open a file…</button>}
      />
    );
    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(given.onRefresh).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('artifacts-local-problem').textContent).toContain(
      'q4.deck is not there any more.'
    );
    expect(screen.getByTestId('artifacts-local-done').textContent).toContain(
      'q4.deck was copied.'
    );
    expect(
      screen.getByRole('button', { name: 'Open a file…' })
    ).toBeInTheDocument();
  });

  it('says it is reading while the list is not known', () => {
    shown(<ArtifactsManager {...props()} artifacts={null} />);
    expect(screen.getByText('Reading…')).toBeInTheDocument();
    expect(groups()).toEqual([]);
  });
});
