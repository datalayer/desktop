/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * An artifact copied between the two sides of Spaces: what a space holds
 * as the text of a file of its kind — a deck and a spreadsheet as they are,
 * a notebook as nbformat, a document under its name — and one that is not
 * what its kind holds refused; a deck and a spreadsheet file created in a
 * space with what they hold, a notebook or a document file refused.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Artifact } from '../../../shared/artifacts';
import {
  cloudArtifactText,
  COPIED_TO_A_SPACE,
  copyTextToSpace,
} from '../artifactCopies';

const client = { getContent: vi.fn() };
const spaceFiles = { read: vi.fn(), create: vi.fn(), save: vi.fn() };

const artifact = (kind: Artifact['kind']): Artifact => ({
  id: `${kind}-1`,
  kind,
  name: 'Plan',
  where: 'Library',
});

beforeEach(() => {
  client.getContent.mockReset();
  Object.values(spaceFiles).forEach(mock => mock.mockReset());
  const page = window as unknown as {
    datalayerClient: unknown;
    desktopAPI: unknown;
  };
  page.datalayerClient = client;
  page.desktopAPI = { spaceFiles };
});

describe('to this machine', () => {
  it('reads a deck and a spreadsheet as the platform holds them', async () => {
    spaceFiles.read.mockResolvedValue('deck: {}\n');
    expect(await cloudArtifactText(artifact('deck'))).toBe('deck: {}\n');
    expect(spaceFiles.read).toHaveBeenCalledWith('deck', 'deck-1');
    spaceFiles.read.mockResolvedValue('{"sheets":[]}');
    expect(await cloudArtifactText(artifact('spreadsheet'))).toBe(
      '{"sheets":[]}'
    );
    expect(client.getContent).not.toHaveBeenCalled();
  });

  it('writes a notebook as nbformat 4', async () => {
    client.getContent.mockResolvedValue({
      nbformat: 4,
      nbformat_minor: 5,
      metadata: {},
      cells: [{ cell_type: 'code', source: 'print(1)', metadata: {} }],
    });
    const text = await cloudArtifactText(artifact('notebook'));
    expect(JSON.parse(text)).toMatchObject({
      nbformat: 4,
      cells: [{ cell_type: 'code', source: ['print(1)'] }],
    });
    expect(client.getContent).toHaveBeenCalledWith('notebook-1');
  });

  it('refuses what is not a notebook', async () => {
    client.getContent.mockResolvedValue({ root: {} });
    await expect(cloudArtifactText(artifact('notebook'))).rejects.toThrow(
      'what the space holds is not a notebook Jupyter reads.'
    );
  });

  it('writes a document’s editor state under its name', async () => {
    const root = { children: [], type: 'root', version: 1 };
    client.getContent.mockResolvedValue({ root });
    const text = await cloudArtifactText(artifact('document'));
    expect(JSON.parse(text)).toEqual({ title: 'Plan', content: { root } });
  });

  it('refuses what is not a document', async () => {
    client.getContent.mockResolvedValue({ cells: [] });
    await expect(cloudArtifactText(artifact('document'))).rejects.toThrow();
  });
});

describe('to a space', () => {
  it('takes decks, spreadsheets and boards', () => {
    expect(COPIED_TO_A_SPACE).toEqual(['deck', 'spreadsheet', 'board']);
  });

  it('creates a spreadsheet from the file’s workbook', async () => {
    spaceFiles.create.mockResolvedValue({ uid: 's9' });
    await copyTextToSpace('{"sheets":[]}', 'spreadsheet', 'sp', 'budget');
    expect(spaceFiles.create).toHaveBeenCalledWith({
      kind: 'spreadsheet',
      spaceUid: 'sp',
      name: 'budget',
      description: '',
      workbook: '{"sheets":[]}',
    });
    expect(spaceFiles.save).not.toHaveBeenCalled();
  });

  it('creates a deck, then saves the file’s YAML in it', async () => {
    spaceFiles.create.mockResolvedValue({ uid: 'd9' });
    await copyTextToSpace('deck: {}\n', 'deck', 'sp', 'q4');
    expect(spaceFiles.create).toHaveBeenCalledWith({
      kind: 'deck',
      spaceUid: 'sp',
      name: 'q4',
      description: '',
    });
    expect(spaceFiles.save).toHaveBeenCalledWith({
      kind: 'deck',
      uid: 'd9',
      text: 'deck: {}\n',
    });
  });

  it('creates a board, then saves the file’s YAML in it', async () => {
    spaceFiles.create.mockResolvedValue({ uid: 'b9' });
    await copyTextToSpace('board: {title: Plan}\n', 'board', 'sp', 'plan');
    expect(spaceFiles.create).toHaveBeenCalledWith({
      kind: 'board',
      spaceUid: 'sp',
      name: 'plan',
      description: '',
    });
    expect(spaceFiles.save).toHaveBeenCalledWith({
      kind: 'board',
      uid: 'b9',
      text: 'board: {title: Plan}\n',
    });
  });

  it('refuses a notebook and a document file: nothing is created', async () => {
    await expect(
      copyTextToSpace('{}', 'notebook', 'sp', 'analysis')
    ).rejects.toThrow('A notebook file is not copied to a space.');
    await expect(
      copyTextToSpace('{}', 'document', 'sp', 'notes')
    ).rejects.toThrow('A document file is not copied to a space.');
    expect(spaceFiles.create).not.toHaveBeenCalled();
  });
});
