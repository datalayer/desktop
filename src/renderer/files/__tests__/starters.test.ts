/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * What a new board file holds: Datalayer Boards' three columns under the
 * title the person gave, as the YAML the board editor reads back.
 */

import { describe, expect, it } from 'vitest';
import { parseBoardYaml } from '@datalayer/boards';
import { starterTextOf } from '../starters';

describe('a new board', () => {
  it('is three columns and no card, under its title', async () => {
    const board = parseBoardYaml(await starterTextOf('board', 'Q4 plan'));
    expect(board.board.title).toBe('Q4 plan');
    expect(board.columns.map(column => column.name)).toEqual([
      'To do',
      'In progress',
      'Done',
    ]);
    expect(board.cards).toEqual([]);
  });
});
