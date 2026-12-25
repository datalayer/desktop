/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

// @vitest-environment node

/**
 * The decks and the spreadsheets of a space in the main process: each call
 * made through core's routes with the token this process holds and
 * Spacer's address, none made signed out, a refusal said as the platform
 * says it.
 */

import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ ipcMain: { handle: vi.fn() } }));
vi.mock('electron-log/main', () => ({
  default: { warn: vi.fn(), info: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));
vi.mock('../datalayer-sdk-bridge', () => ({
  sdkBridge: { isAuthenticated: () => false, getConfig: () => ({}) },
}));
vi.mock('@datalayer/core/lib/api/spacer/spaceFiles', () => ({
  createSpaceFile: vi.fn(),
  listSpaceFiles: vi.fn(),
  readSpaceFile: vi.fn(),
  renameSpaceFile: vi.fn(),
  saveSpaceFile: vi.fn(),
}));

import { SPACE_FILES_WORDS } from '../../../shared/spaceFiles';
import { spaceFileCalls, type SpaceFileRoutes } from '../space-files';

const AT = { baseUrl: 'https://spacer.example', token: 'tok' };

function world(token: string | null = 'tok') {
  const routes = {
    list: vi.fn(async () => [
      { uid: 'd1', kind: 'deck', name: 'Roadmap', description: '' },
    ]),
    create: vi.fn(async () => ({
      uid: 's1',
      kind: 'spreadsheet',
      name: 'Budget',
      description: '',
    })),
    read: vi.fn(async () => 'slides: []\n'),
    save: vi.fn(async () => undefined),
    rename: vi.fn(async () => undefined),
  };
  return {
    routes,
    calls: spaceFileCalls({
      token: () => token,
      spacerUrl: () => 'https://spacer.example',
      routes: routes as unknown as SpaceFileRoutes,
    }),
  };
}

describe('the decks and the spreadsheets of a space', () => {
  it('lists, creates, reads, saves and renames with the token and Spacer’s address', async () => {
    const { calls, routes } = world();

    expect(await calls.list('sp')).toEqual([
      { uid: 'd1', kind: 'deck', name: 'Roadmap', description: '' },
    ]);
    expect(routes.list).toHaveBeenCalledWith(AT, 'sp');

    const creation = {
      kind: 'spreadsheet' as const,
      spaceUid: 'sp',
      name: 'Budget',
      description: '',
      workbook: '{}',
    };
    expect((await calls.create(creation)).uid).toBe('s1');
    expect(routes.create).toHaveBeenCalledWith(AT, creation);

    expect(await calls.read('deck', 'd1')).toBe('slides: []\n');
    expect(routes.read).toHaveBeenCalledWith(AT, 'deck', 'd1');

    await calls.save({ kind: 'deck', uid: 'd1', text: 'slides: []\n' });
    expect(routes.save).toHaveBeenCalledWith(AT, 'deck', 'd1', 'slides: []\n');

    await calls.rename({
      kind: 'spreadsheet',
      uid: 's1',
      name: 'Costs',
      description: 'Q2',
    });
    expect(routes.rename).toHaveBeenCalledWith(
      AT,
      'spreadsheet',
      's1',
      'Costs',
      'Q2'
    );
  });

  it('asks nothing signed out', async () => {
    const { calls, routes } = world(null);
    await expect(calls.list('sp')).rejects.toThrow(SPACE_FILES_WORDS.signedOut);
    await expect(
      calls.save({ kind: 'deck', uid: 'd1', text: 'x' })
    ).rejects.toThrow(SPACE_FILES_WORDS.signedOut);
    expect(routes.list).not.toHaveBeenCalled();
    expect(routes.save).not.toHaveBeenCalled();
  });

  it('says a refused save as the platform says it', async () => {
    const { calls, routes } = world();
    routes.save.mockRejectedValueOnce(new Error('The deck has no slides.'));
    await expect(
      calls.save({ kind: 'deck', uid: 'd1', text: 'x' })
    ).rejects.toThrow('The deck has no slides.');
  });
});
