/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The cloud spaces read for Spaces: a space from a model, its JSON or the
 * platform's record; the space a page opens on; a space's items and files
 * as artifacts, one of a kind the app does not edit left out; a refusal
 * said without Electron's prefix.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  artifactOfItem,
  artifactOfSpaceFile,
  defaultSpaceOf,
  readSpaceArtifacts,
  readSpaces,
  saidOf,
  spaceInfoOf,
} from '../spaces';

const library = { id: 'sp', uid: 'sp', name: 'Library', handle: 'library' };

describe('a space', () => {
  it('is read from a model, from its JSON, or from the platform’s record', () => {
    expect(
      spaceInfoOf({
        toJSON: () => ({ uid: 'a', name: 'Team', handle: 'team' }),
      })
    ).toMatchObject({ id: 'a', uid: 'a', name: 'Team', handle: 'team' });
    expect(
      spaceInfoOf({ uid: 'b', name: 'Plain', variant: 'default' })
    ).toEqual({
      id: 'b',
      uid: 'b',
      name: 'Plain',
      handle: undefined,
      variant: 'default',
    });
    expect(
      spaceInfoOf({
        toJSON: () => ({}),
        rawData: () => ({ uid: 'c', name_t: 'Raw', handle_s: 'raw' }),
      })
    ).toMatchObject({ uid: 'c', name: 'Raw', handle: 'raw' });
  });

  it('is the library or the default one first, else the first, else none', () => {
    const other = { id: 'o', uid: 'o', name: 'Other' };
    expect(defaultSpaceOf([other, library])).toBe(library);
    expect(defaultSpaceOf([other])).toBe(other);
    expect(defaultSpaceOf([])).toBeNull();
  });
});

describe('what a space holds', () => {
  it('is an artifact of its kind, in its space, with its last change when the platform says it', () => {
    expect(
      artifactOfItem(
        { uid: 'n1', name: 'Analysis', type: 'notebook', description: 'Q1' },
        library
      )
    ).toEqual({
      id: 'n1',
      kind: 'notebook',
      name: 'Analysis',
      where: 'Library',
      description: 'Q1',
    });
    expect(
      artifactOfItem(
        {
          uid: 'l1',
          name: 'Notes',
          type: 'lexical',
          updatedAt: 'Mon Jun 01 2026',
        },
        library
      )
    ).toEqual({
      id: 'l1',
      kind: 'document',
      name: 'Notes',
      where: 'Library',
      description: '',
      changedAt: 'Mon Jun 01 2026',
    });
    expect(
      artifactOfSpaceFile(
        { uid: 'd1', kind: 'deck', name: 'Roadmap', description: '' },
        library
      )
    ).toEqual({
      id: 'd1',
      kind: 'deck',
      name: 'Roadmap',
      where: 'Library',
      description: '',
    });
  });

  it('leaves out what the app does not edit, and what has no uid', () => {
    expect(artifactOfItem({ uid: 'x', type: 'dataset' }, library)).toBeNull();
    expect(artifactOfItem({ type: 'notebook' }, library)).toBeNull();
    expect(artifactOfItem(undefined, library)).toBeNull();
  });
});

describe('the reads', () => {
  const client = { getMySpaces: vi.fn(), getSpaceItems: vi.fn() };
  const spaceFiles = { list: vi.fn() };

  beforeEach(() => {
    client.getMySpaces.mockReset();
    client.getSpaceItems.mockReset();
    spaceFiles.list.mockReset();
    const page = window as unknown as {
      datalayerClient: unknown;
      desktopAPI: unknown;
    };
    page.datalayerClient = client;
    page.desktopAPI = { spaceFiles };
  });

  it('list the account’s spaces, one with no uid left out', async () => {
    client.getMySpaces.mockResolvedValue([library, { name: 'Broken' }]);
    expect((await readSpaces()).map(space => space.uid)).toEqual(['sp']);
    client.getMySpaces.mockResolvedValue(null);
    expect(await readSpaces()).toEqual([]);
  });

  it('list a space’s notebooks and documents, then its decks and spreadsheets', async () => {
    client.getSpaceItems.mockResolvedValue([
      { uid: 'n1', name: 'Analysis', type: 'notebook' },
      { uid: 'x1', name: 'Rows', type: 'dataset' },
    ]);
    spaceFiles.list.mockResolvedValue([
      { uid: 's1', kind: 'spreadsheet', name: 'Budget', description: '' },
    ]);
    const artifacts = await readSpaceArtifacts(library);
    expect(artifacts.map(one => [one.kind, one.name])).toEqual([
      ['notebook', 'Analysis'],
      ['spreadsheet', 'Budget'],
    ]);
    expect(client.getSpaceItems).toHaveBeenCalledWith('sp');
    expect(spaceFiles.list).toHaveBeenCalledWith('sp');
  });
});

describe('a refusal', () => {
  it('is said in its own sentence, without the channel Electron names', () => {
    expect(
      saidOf(
        new Error(
          "Error invoking remote method 'space-files:list': Error: No such space."
        )
      )
    ).toBe('No such space.');
    expect(saidOf('plain')).toBe('plain');
  });
});
