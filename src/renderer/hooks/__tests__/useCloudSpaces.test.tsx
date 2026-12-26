/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The cloud spaces over a stand-in for the main process: the account's
 * spaces and what the default one holds, read when the page first shows and
 * never before; another space picked; an artifact created, renamed and
 * deleted through the route of its kind, the space read again after each;
 * a refusal said in the platform's sentence; an account with no space.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

vi.mock('../../files/starters', () => ({
  starterTextOf: vi.fn(async (kind: string) => `starter of ${kind}`),
}));

import type { Artifact } from '../../../shared/artifacts';
import { useCloudSpaces } from '../useCloudSpaces';

const client = {
  getMySpaces: vi.fn(),
  getSpaceItems: vi.fn(),
  createNotebook: vi.fn(),
  createLexical: vi.fn(),
  updateNotebook: vi.fn(),
  updateLexical: vi.fn(),
  deleteSpaceItem: vi.fn(),
};
const spaceFiles = { list: vi.fn(), create: vi.fn(), rename: vi.fn() };

beforeEach(() => {
  Object.values(client).forEach(mock => mock.mockReset());
  Object.values(spaceFiles).forEach(mock => mock.mockReset());
  client.getMySpaces.mockResolvedValue([
    { uid: 'team', name: 'Team', handle: 'team' },
    { uid: 'sp', name: 'Library', handle: 'library' },
  ]);
  client.getSpaceItems.mockResolvedValue([
    { uid: 'n1', name: 'Analysis', type: 'notebook', description: 'Q1' },
    { uid: 'l1', name: 'Notes', type: 'lexical' },
  ]);
  spaceFiles.list.mockResolvedValue([
    { uid: 'd1', kind: 'deck', name: 'Roadmap', description: 'Plan' },
  ]);
  const page = window as unknown as {
    datalayerClient: unknown;
    desktopAPI: unknown;
  };
  page.datalayerClient = client;
  page.desktopAPI = { spaceFiles };
});

const ready = async () => {
  const hook = renderHook(() => useCloudSpaces(true));
  await waitFor(() => expect(hook.result.current.artifacts).toHaveLength(3));
  return hook;
};

const named = (artifacts: readonly Artifact[] | null, name: string): Artifact =>
  artifacts?.find(one => one.name === name) as Artifact;

describe('useCloudSpaces', () => {
  it('reads the account’s spaces and what the default one holds', async () => {
    const { result } = await ready();
    expect(result.current.spaces?.map(space => space.name)).toEqual([
      'Team',
      'Library',
    ]);
    expect(result.current.space?.uid).toBe('sp');
    expect(
      result.current.artifacts?.map(one => [one.kind, one.name, one.where])
    ).toEqual([
      ['notebook', 'Analysis', 'Library'],
      ['document', 'Notes', 'Library'],
      ['deck', 'Roadmap', 'Library'],
    ]);
    expect(client.getSpaceItems).toHaveBeenCalledWith('sp');
  });

  it('reads nothing before the page shows', () => {
    renderHook(() => useCloudSpaces(false));
    expect(client.getMySpaces).not.toHaveBeenCalled();
  });

  it('reads the space again each time the page comes back to the front', async () => {
    const { result, rerender } = renderHook(
      ({ active }) => useCloudSpaces(active),
      { initialProps: { active: true } }
    );
    await waitFor(() => expect(result.current.artifacts).toHaveLength(3));
    expect(client.getSpaceItems).toHaveBeenCalledTimes(1);
    rerender({ active: false });
    rerender({ active: true });
    await waitFor(() => expect(client.getSpaceItems).toHaveBeenCalledTimes(2));
    expect(client.getMySpaces).toHaveBeenCalledTimes(1);
  });

  it('reads another space when it is picked', async () => {
    const { result } = await ready();
    client.getSpaceItems.mockResolvedValue([]);
    spaceFiles.list.mockResolvedValue([]);
    act(() => result.current.pick('team'));
    expect(result.current.artifacts).toBeNull();
    await waitFor(() => expect(result.current.artifacts).toEqual([]));
    expect(result.current.space?.name).toBe('Team');
    expect(client.getSpaceItems).toHaveBeenLastCalledWith('team');
  });

  it('creates each kind through its own route, then reads the space again', async () => {
    const { result } = await ready();
    await act(() => result.current.create('notebook', 'Trends'));
    expect(client.createNotebook).toHaveBeenCalledWith('sp', 'Trends', '');
    await act(() => result.current.create('document', 'Minutes'));
    expect(client.createLexical).toHaveBeenCalledWith('sp', 'Minutes', '');
    await act(() => result.current.create('deck', 'Launch'));
    expect(spaceFiles.create).toHaveBeenLastCalledWith({
      kind: 'deck',
      spaceUid: 'sp',
      name: 'Launch',
      description: '',
    });
    await act(() => result.current.create('spreadsheet', 'Costs'));
    expect(spaceFiles.create).toHaveBeenLastCalledWith({
      kind: 'spreadsheet',
      spaceUid: 'sp',
      name: 'Costs',
      description: '',
      workbook: 'starter of cells',
    });
    expect(client.getSpaceItems).toHaveBeenCalledTimes(5);
  });

  it('renames each kind through its own route, its description left as it is', async () => {
    const { result } = await ready();
    const { artifacts } = result.current;
    await act(() => result.current.rename(named(artifacts, 'Analysis'), 'Q1'));
    expect(client.updateNotebook).toHaveBeenCalledWith('n1', 'Q1', 'Q1');
    await act(() => result.current.rename(named(artifacts, 'Notes'), 'Memo'));
    expect(client.updateLexical).toHaveBeenCalledWith('l1', 'Memo', '');
    await act(() => result.current.rename(named(artifacts, 'Roadmap'), 'Plan'));
    expect(spaceFiles.rename).toHaveBeenCalledWith({
      kind: 'deck',
      uid: 'd1',
      name: 'Plan',
      description: 'Plan',
    });
  });

  it('deletes an artifact from the space picked, and answers that it did', async () => {
    const { result } = await ready();
    let removed = false;
    await act(async () => {
      removed = await result.current.remove(
        named(result.current.artifacts, 'Roadmap')
      );
    });
    expect(removed).toBe(true);
    expect(client.deleteSpaceItem).toHaveBeenCalledWith('sp', 'd1');
  });

  it('says a refusal in the platform’s sentence, and reads nothing again', async () => {
    const { result } = await ready();
    client.deleteSpaceItem.mockRejectedValue(
      new Error(
        "Error invoking remote method 'datalayer:delete-space-item': Error: You may not delete it."
      )
    );
    let removed = true;
    await act(async () => {
      removed = await result.current.remove(
        named(result.current.artifacts, 'Notes')
      );
    });
    expect(removed).toBe(false);
    expect(result.current.problem).toBe(
      'Notes was not deleted: You may not delete it.'
    );
    expect(client.getSpaceItems).toHaveBeenCalledTimes(1);
  });

  it('says why a space was not read', async () => {
    client.getSpaceItems.mockRejectedValue(new Error('Spacer is away.'));
    const { result } = renderHook(() => useCloudSpaces(true));
    await waitFor(() =>
      expect(result.current.problem).toBe(
        'The space Library was not read: Spacer is away.'
      )
    );
    expect(result.current.artifacts).toEqual([]);
  });

  it('lists nothing for an account with no space', async () => {
    client.getMySpaces.mockResolvedValue([]);
    const { result } = renderHook(() => useCloudSpaces(true));
    await waitFor(() => expect(result.current.artifacts).toEqual([]));
    expect(result.current.space).toBeNull();
    expect(client.getSpaceItems).not.toHaveBeenCalled();
  });

  it('reads the spaces again on Refresh after a read of them failed', async () => {
    client.getMySpaces.mockRejectedValueOnce(new Error('IAM is away.'));
    const { result } = renderHook(() => useCloudSpaces(true));
    await waitFor(() =>
      expect(result.current.problem).toContain('IAM is away.')
    );
    expect(result.current.space).toBeNull();

    await act(() => result.current.refresh());

    expect(client.getMySpaces).toHaveBeenCalledTimes(2);
    expect(result.current.space?.uid).toBe('sp');
    expect(result.current.artifacts).toHaveLength(3);
    expect(result.current.problem).toBe('');
  });

  it('finds on Refresh a space added to an account that had none', async () => {
    client.getMySpaces.mockResolvedValueOnce([]);
    const { result } = renderHook(() => useCloudSpaces(true));
    await waitFor(() => expect(result.current.artifacts).toEqual([]));

    await act(() => result.current.refresh());

    expect(result.current.spaces).toHaveLength(2);
    expect(result.current.space?.uid).toBe('sp');
    expect(result.current.artifacts).toHaveLength(3);
  });

  it('reads the spaces once when Refresh is asked twice at once', async () => {
    client.getMySpaces.mockResolvedValueOnce([]);
    const { result } = renderHook(() => useCloudSpaces(true));
    await waitFor(() => expect(result.current.artifacts).toEqual([]));

    await act(async () => {
      await Promise.all([result.current.refresh(), result.current.refresh()]);
    });

    expect(client.getMySpaces).toHaveBeenCalledTimes(2);
  });

  it('does not read a space over another picked while an action in it was under way', async () => {
    const { result } = await ready();
    let created: () => void = () => undefined;
    client.createNotebook.mockReturnValue(
      new Promise<void>(resolve => {
        created = resolve;
      })
    );
    client.getSpaceItems.mockImplementation(async (uid: string) =>
      uid === 'team'
        ? [{ uid: 't1', name: 'Team plan', type: 'notebook' }]
        : [{ uid: 'n1', name: 'Analysis', type: 'notebook' }]
    );
    spaceFiles.list.mockResolvedValue([]);
    let creating: Promise<boolean> = Promise.resolve(false);
    act(() => {
      creating = result.current.create('notebook', 'Trends');
    });
    act(() => result.current.pick('team'));
    await waitFor(() =>
      expect(result.current.artifacts?.map(one => one.name)).toEqual([
        'Team plan',
      ])
    );
    const reads = client.getSpaceItems.mock.calls.length;

    await act(async () => {
      created();
      expect(await creating).toBe(true);
    });

    expect(client.getSpaceItems).toHaveBeenCalledTimes(reads);
    expect(result.current.space?.uid).toBe('team');
    expect(result.current.artifacts?.map(one => one.name)).toEqual([
      'Team plan',
    ]);
  });
});
