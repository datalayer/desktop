/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The room of the deck, the spreadsheet or the notebook a page shows: the
 * door asked once for an artifact, the same `collaboration` handed over at
 * every render, another artifact asked for its own, a refusal said, and an
 * access taken away later taking the room away.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

const world = vi.hoisted(() => ({ open: vi.fn() }));

vi.mock('../../services/documentRoom', () => ({ openItemRoom: world.open }));

import { useItemRoom } from '../useItemRoom';

type Later = { onRefused?: (refusal: Error) => void };

const optionsOf = (uid: string) => ({
  url: 'wss://spacer.example/api/spacer/v1/sync',
  id: uid,
  user: { id: 'u1', name: 'Ada', color: '#8250df' },
  readOnly: false,
  token: async () => 'room-token',
});

beforeEach(() => {
  world.open
    .mockReset()
    .mockImplementation(async (_kind: string, uid: string) => optionsOf(uid));
});

describe('useItemRoom', () => {
  it('asks nothing without an artifact', () => {
    const { result } = renderHook(() => useItemRoom('deck', undefined));

    expect(result.current).toEqual({ state: 'off' });
    expect(world.open).not.toHaveBeenCalled();
  });

  it('asks the door once, and hands the same collaboration at every render', async () => {
    const { result, rerender } = renderHook(() => useItemRoom('deck', 'k1'));
    expect(result.current).toEqual({ state: 'joining' });

    await waitFor(() => expect(result.current.state).toBe('room'));
    const first = result.current;
    rerender();
    rerender();

    expect(world.open).toHaveBeenCalledTimes(1);
    expect(world.open).toHaveBeenCalledWith('deck', 'k1', expect.anything());
    expect(result.current).toBe(first);
    expect(first).toMatchObject({ collaboration: { id: 'k1' } });
  });

  it('asks the door of another artifact, and never shows the first one’s room for it', async () => {
    const { result, rerender } = renderHook(
      ({ uid }: { uid: string }) => useItemRoom('spreadsheet', uid),
      { initialProps: { uid: 's1' } }
    );
    await waitFor(() => expect(result.current.state).toBe('room'));

    rerender({ uid: 's2' });
    expect(result.current).toEqual({ state: 'joining' });

    await waitFor(() =>
      expect(result.current).toMatchObject({ collaboration: { id: 's2' } })
    );
    expect(world.open).toHaveBeenCalledTimes(2);
  });

  it('says what the door said when it refused', async () => {
    world.open.mockRejectedValue(
      new Error('You do not have access to this notebook.')
    );
    const { result } = renderHook(() => useItemRoom('notebook', 'n1'));

    await waitFor(() =>
      expect(result.current).toEqual({
        state: 'refused',
        error: 'You do not have access to this notebook.',
      })
    );
    expect(world.open).toHaveBeenCalledTimes(1);
  });

  it('takes the room away when the access is taken away later', async () => {
    let later: Later = {};
    world.open.mockImplementation(
      async (_kind: string, uid: string, options: Later) => {
        later = options;
        return optionsOf(uid);
      }
    );
    const { result } = renderHook(() => useItemRoom('deck', 'k1'));
    await waitFor(() => expect(result.current.state).toBe('room'));

    act(() => later.onRefused?.(new Error('No access any more.')));

    expect(result.current).toEqual({
      state: 'refused',
      error: 'No access any more.',
    });
  });
});
