/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The editor of a `.board` file over a stand-in for Datalayer Boards'
 * editor, with the package's own YAML: a board nobody touched is not
 * unsaved, a change is, a change undone is not; a save writes the board on
 * screen as YAML; a change made while the file is written keeps it
 * unsaved; a text that is no board is refused in a sentence; a board of a
 * space is given its room, the person's name and the room's word on
 * viewing only.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { createRef } from 'react';

const seen = vi.hoisted(() => ({
  board: null as null | Record<string, unknown>,
}));

vi.mock('@datalayer/boards', async () => {
  const actual =
    await vi.importActual<typeof import('@datalayer/boards')>(
      '@datalayer/boards'
    );
  return {
    boardToYaml: actual.boardToYaml,
    parseBoardYaml: actual.parseBoardYaml,
    BoardEditor: (props: Record<string, unknown>) => {
      seen.board = props;
      return <div data-testid="board" />;
    },
  };
});

import BoardFileBody, { boardOfText } from '../BoardFileBody';
import type { FileBodyHandle } from '../types';

const TEXT = [
  'board:',
  '  title: Plan',
  'columns:',
  '  - id: todo',
  '    name: To do',
  '  - id: done',
  '    name: Done',
  'cards:',
  '  - id: c1',
  '    column: todo',
  '    title: Write',
  '',
].join('\n');

const onDirty = vi.fn();

beforeEach(() => {
  onDirty.mockReset();
  seen.board = null;
});

const specOf = (text: string) => {
  const read = boardOfText(text);
  if ('refusal' in read) {
    throw new Error(read.refusal);
  }
  return read.spec;
};

const shown = (
  write: (text: string) => Promise<void>,
  more: Record<string, unknown> = {}
) => {
  const ref = createRef<FileBodyHandle>();
  render(
    <BoardFileBody
      ref={ref}
      text={TEXT}
      fileKey="b1"
      stem="plan"
      write={write}
      onDirty={onDirty}
      {...more}
    />
  );
  return ref;
};

const change = (spec: unknown) =>
  act(() => (seen.board?.onChange as (board: unknown) => void)(spec));

/** The board with its card moved to Done. */
const moved = () => {
  const spec = specOf(TEXT);
  return {
    ...spec,
    cards: spec.cards.map(card => ({ ...card, column: 'done' })),
  };
};

describe('a board', () => {
  it('reads its file, alone', () => {
    shown(vi.fn());
    expect(seen.board?.defaultValue).toEqual(specOf(TEXT));
    expect(seen.board).not.toHaveProperty('collaboration');
    expect(onDirty).not.toHaveBeenCalled();
  });

  it('is unsaved once changed, and not once the change is undone', () => {
    shown(vi.fn());
    change(moved());
    expect(onDirty).toHaveBeenLastCalledWith(true);
    change(specOf(TEXT));
    expect(onDirty).toHaveBeenLastCalledWith(false);
  });

  it('saves the board on screen as YAML', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    const ref = shown(write);
    change(moved());
    await act(async () => {
      expect(await ref.current?.save()).toBe(true);
    });
    expect(specOf(write.mock.calls[0][0]).cards[0].column).toBe('done');
    expect(onDirty).toHaveBeenLastCalledWith(false);
  });

  it('stays unsaved for a change made while it is written', async () => {
    let end: () => void = () => undefined;
    const write = vi.fn(
      () =>
        new Promise<void>(resolve => {
          end = resolve;
        })
    );
    const ref = shown(write);
    change(moved());
    let saving: Promise<boolean> | undefined;
    act(() => {
      saving = ref.current?.save();
    });
    change(specOf(TEXT));
    await act(async () => {
      end();
      expect(await saving).toBe(true);
    });
    expect(onDirty).toHaveBeenLastCalledWith(true);
  });

  it('refuses a text that is no board, and saves nothing', async () => {
    const write = vi.fn();
    const ref = createRef<FileBodyHandle>();
    render(
      <BoardFileBody
        ref={ref}
        text="slides: []"
        fileKey="b2"
        stem="talk"
        write={write}
        onDirty={onDirty}
      />
    );
    expect(screen.getByText(/^This is not a board file: /)).toBeTruthy();
    expect(seen.board).toBeNull();
    expect(await ref.current?.save()).toBe(false);
    expect(write).not.toHaveBeenCalled();
  });

  it('joins the room of a board of a space, under the person’s name', () => {
    const room = {
      url: 'wss://spacer.example/api/spacer/v1/sync',
      id: 'b9',
      user: { id: 'u1', name: 'Ada', color: '#8250df' },
      readOnly: true,
      token: async () => 'room-token',
    };
    const onViewOnly = vi.fn();
    shown(vi.fn(), { collaboration: room, onViewOnly });
    expect(seen.board?.collaboration).toBe(room);
    expect(seen.board?.author).toBe('Ada');
    expect(seen.board?.readOnly).toBe(true);
    expect(onViewOnly).toHaveBeenCalledWith(true);
  });
});
