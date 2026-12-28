/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The editor of a space's notebook over stand-ins for the notebook, its
 * provider and the door: the notebook joins the room its door answered
 * through one Loro provider, made once for a room and left with the page;
 * nothing is drawn of a notebook without its room; a door that refuses is
 * said; a room that may only be viewed makes the notebook read only; why a
 * room is not joined is said until it is synced again.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';

type Slot = (sender: unknown, value: never) => void;

const world = vi.hoisted(() => {
  const signal = () => {
    const slots = new Set<(sender: unknown, value: never) => void>();
    return {
      connect: (slot: (sender: unknown, value: never) => void) =>
        slots.add(slot),
      disconnect: (slot: (sender: unknown, value: never) => void) =>
        slots.delete(slot),
      emit: (value: unknown) =>
        [...slots].forEach(slot => slot(null, value as never)),
      size: () => slots.size,
    };
  };
  return {
    signal,
    room: vi.fn(),
    create: vi.fn(),
    notebook: vi.fn(),
    providers: [] as {
      readOnly: boolean;
      disconnect: ReturnType<typeof vi.fn>;
      events: Record<string, ReturnType<typeof signal>>;
    }[],
  };
});

vi.mock('@datalayer/jupyter-react', async () => {
  const { createElement } = await import('react');
  return {
    Notebook: (props: Record<string, unknown>) => {
      world.notebook(props);
      return createElement('div', {
        'data-testid': 'notebook',
        'data-readonly': String(props.readonly),
      });
    },
    CellSidebarExtension: class {},
    CellSidebarButton: () => null,
    createCollaborationProvider: world.create,
  };
});
vi.mock('../../hooks/useItemRoom', () => ({ useItemRoom: world.room }));
vi.mock('../../hooks/useKernelSource', () => ({
  useSpaceKernelSource: () => ({
    manager: {},
    ready: true,
    key: 'pyodide',
    source: null,
    pick: () => undefined,
  }),
}));
vi.mock('../../hooks/useNotebookHeight', () => ({
  useNotebookHeight: () => undefined,
}));
vi.mock('../../components/runtime/RuntimeToolbar', () => ({
  RuntimeToolbar: () => null,
}));
vi.mock('../../components/runtime/KernelSourceNotice', () => ({
  KernelSourceNotice: () => null,
}));
vi.mock('../../components/notebook/NotebookControls', () => ({
  NotebookControls: () => null,
}));

import NotebookEditor, { notebookRoomProblem } from '../NotebookEditor';

const roomOf = (id: string, readOnly = false) => ({
  url: 'wss://spacer.example/api/spacer/v1/sync',
  id,
  user: { id: 'u1', name: 'Ada', color: '#8250df' },
  readOnly,
  token: async () => 'room-token',
});

const N1 = roomOf('n1');

beforeEach(() => {
  world.providers = [];
  world.notebook.mockReset();
  world.room.mockReset().mockReturnValue({ state: 'room', collaboration: N1 });
  world.create.mockReset().mockImplementation(() => {
    const provider = {
      readOnly: false,
      disconnect: vi.fn(),
      events: {
        statusChanged: world.signal(),
        readOnlyChanged: world.signal(),
        syncStateChanged: world.signal(),
        errorOccurred: world.signal(),
      },
    };
    world.providers.push(provider);
    return provider;
  });
});

describe('NotebookEditor', () => {
  it('joins the room of the notebook through one Loro provider, made once', () => {
    const { rerender } = render(<NotebookEditor notebookId="n1" />);
    rerender(<NotebookEditor notebookId="n1" />);

    expect(world.room).toHaveBeenCalledWith('notebook', 'n1');
    expect(world.create).toHaveBeenCalledTimes(1);
    const options = world.create.mock.calls[0][0] as {
      backend: string;
      user: unknown;
      room: (request: { documentId: string }) => unknown;
    };
    expect(options.backend).toBe('loro');
    expect(options.user).toBe(N1.user);
    // What the provider is told: where the room is, and the room's own token.
    expect(options.room({ documentId: 'n1' })).toEqual({
      url: N1.url,
      id: 'n1',
      token: N1.token,
      readOnly: false,
    });
    // A room is one notebook's.
    expect(() => options.room({ documentId: 'n2' })).toThrow(
      'The room of the notebook n1 was asked for the notebook n2.'
    );
    expect(world.notebook).toHaveBeenLastCalledWith(
      expect.objectContaining({
        id: 'n1',
        collaborationProvider: world.providers[0],
        readonly: false,
      })
    );
  });

  it('leaves the room with the page', () => {
    const { unmount } = render(<NotebookEditor notebookId="n1" />);
    const [provider] = world.providers;
    expect(provider.disconnect).not.toHaveBeenCalled();

    unmount();

    expect(provider.disconnect).toHaveBeenCalledTimes(1);
    expect(provider.events.errorOccurred.size()).toBe(0);
    expect(provider.events.syncStateChanged.size()).toBe(0);
    expect(provider.events.readOnlyChanged.size()).toBe(0);
  });

  it('draws nothing of a notebook while its door is asked', () => {
    world.room.mockReturnValue({ state: 'joining' });
    render(<NotebookEditor notebookId="n1" />);

    expect(screen.getByText('Joining the notebook…')).toBeInTheDocument();
    expect(screen.queryByTestId('notebook')).toBeNull();
    expect(world.create).not.toHaveBeenCalled();
  });

  it('says a door that refused in place of the notebook', () => {
    world.room.mockReturnValue({
      state: 'refused',
      error: 'You do not have access to this notebook.',
    });
    render(<NotebookEditor notebookId="n1" />);

    expect(screen.getByTestId('notebook-room-refused').textContent).toBe(
      'This notebook cannot be opened: You do not have access to this notebook.'
    );
    expect(screen.queryByTestId('notebook')).toBeNull();
    expect(world.create).not.toHaveBeenCalled();
  });

  it('is read only where the door lets the person view only', () => {
    world.room.mockReturnValue({
      state: 'room',
      collaboration: roomOf('n1', true),
    });
    render(<NotebookEditor notebookId="n1" />);

    expect(screen.getByTestId('notebook').dataset.readonly).toBe('true');
    expect(screen.getByTestId('notebook-view-only').textContent).toBe(
      'View only'
    );
  });

  it('turns read only when the room says so, and back', () => {
    render(<NotebookEditor notebookId="n1" />);
    const [provider] = world.providers;
    expect(screen.queryByTestId('notebook-view-only')).toBeNull();

    act(() => provider.events.readOnlyChanged.emit(true));
    expect(screen.getByTestId('notebook').dataset.readonly).toBe('true');
    expect(screen.getByTestId('notebook-view-only')).toBeInTheDocument();

    act(() => provider.events.readOnlyChanged.emit(false));
    expect(screen.getByTestId('notebook').dataset.readonly).toBe('false');
  });

  it('follows the room once it has spoken: the door’s view only ends when the room gives the edit', () => {
    world.room.mockReturnValue({
      state: 'room',
      collaboration: roomOf('n1', true),
    });
    render(<NotebookEditor notebookId="n1" />);
    const [provider] = world.providers;

    // An error is no word on the access: the door's holds.
    act(() => provider.events.errorOccurred.emit(new Error('x: cut off')));
    expect(screen.getByTestId('notebook').dataset.readonly).toBe('true');

    // Synced, the room lets the person edit.
    act(() => provider.events.syncStateChanged.emit(true));
    expect(screen.getByTestId('notebook').dataset.readonly).toBe('false');
    expect(screen.queryByTestId('notebook-view-only')).toBeNull();

    act(() => provider.events.readOnlyChanged.emit(true));
    expect(screen.getByTestId('notebook-view-only')).toBeInTheDocument();
    act(() => provider.events.readOnlyChanged.emit(false));
    expect(screen.getByTestId('notebook').dataset.readonly).toBe('false');
    expect(screen.queryByTestId('notebook-view-only')).toBeNull();
  });

  it('says why the room is not joined, until it is synced again', () => {
    render(<NotebookEditor notebookId="n1" />);
    const [provider] = world.providers;

    act(() =>
      provider.events.errorOccurred.emit(
        new Error('open_elsewhere: the notebook is open with Yjs')
      )
    );
    expect(screen.getByTestId('notebook-room-problem').textContent).toContain(
      'It opens here as soon as it is closed there.'
    );
    // The notebook stays: the room joins by itself.
    expect(screen.getByTestId('notebook')).toBeInTheDocument();

    act(() => provider.events.syncStateChanged.emit(true));
    expect(screen.queryByTestId('notebook-room-problem')).toBeNull();
  });
});

describe('what a room’s error says', () => {
  it('is its sentence, without its code', () => {
    expect(notebookRoomProblem(new Error('forbidden: No access.'))).toBe(
      'No access.'
    );
    expect(notebookRoomProblem(new Error('Offline.'))).toBe('Offline.');
    expect(notebookRoomProblem(new Error(''))).toBe(
      'The room of this notebook cannot be joined.'
    );
  });
});
