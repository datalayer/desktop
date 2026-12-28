/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The editor of a space's document over stand-ins for the editor, the door
 * and the room: the door is asked and the room joined once for a document,
 * and not again when the document is renamed; another document has a room
 * of its own, and the first one is left; a door that refuses is handed to
 * the editor as what it said.
 */

import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

const world = vi.hoisted(() => ({
  open: vi.fn(),
  join: vi.fn(),
  closed: [] as string[],
  editors: 0,
}));

vi.mock('../../utils/logger', () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock('../../components/lexical/LexicalEditor', async () => {
  const { useEffect } = await import('react');
  return {
    LexicalEditor: (props: {
      collaboration?: { id: string; room?: { id: string }; error?: string };
    }) => {
      useEffect(() => {
        world.editors += 1;
      }, []);
      return (
        <div
          data-testid="lexical-editor"
          data-document={props.collaboration?.id}
          data-room={props.collaboration?.room?.id}
          data-error={props.collaboration?.error}
        />
      );
    },
  };
});
vi.mock('../../components/runtime/KernelSourceNotice', () => ({
  KernelSourceNotice: () => null,
}));
vi.mock('../../hooks/useKernelSource', () => ({
  useSpaceKernelSource: () => ({
    manager: {},
    key: 'pyodide',
    source: null,
    pick: () => undefined,
  }),
}));
vi.mock('../../services/documentRoom', () => ({
  ItemRoomRefusal: class extends Error {},
  openItemRoom: world.open,
}));
vi.mock('@datalayer/loro-sync', () => ({ joinRoom: world.join }));

import DocumentEditor from '../DocumentEditor';

const NOTES = { id: 'l1', uid: 'l1', name: 'Notes', path: '/Notes' };

beforeEach(() => {
  world.editors = 0;
  world.closed = [];
  world.open
    .mockReset()
    .mockImplementation(async (_kind: string, uid: string) => ({
      url: 'wss://spacer.example/api/spacer/v1/sync',
      id: uid,
      user: { id: 'u1', name: 'Ada', color: '#8250df' },
      readOnly: false,
      token: async () => 'room-token',
    }));
  world.join
    .mockReset()
    .mockImplementation((options: { id: string; kind: string }) => ({
      id: `${options.kind}-${options.id}`,
      close: () => world.closed.push(options.id),
    }));
});

const editor = (): DOMStringMap => screen.getByTestId('lexical-editor').dataset;

describe('DocumentEditor', () => {
  it('asks the door and joins the room once, and not again when the document is renamed', async () => {
    const { rerender } = render(
      <DocumentEditor selectedDocument={NOTES} onClose={() => undefined} />
    );
    // The document is known at once; its room once the door answered.
    expect(editor().document).toBe('l1');
    await waitFor(() => expect(editor().room).toBe('document-l1'));

    rerender(
      <DocumentEditor
        selectedDocument={{ ...NOTES, name: 'Minutes' }}
        onClose={() => undefined}
      />
    );
    await Promise.resolve();

    expect(world.open).toHaveBeenCalledTimes(1);
    expect(world.join).toHaveBeenCalledTimes(1);
    expect(world.editors).toBe(1);
    expect(world.closed).toEqual([]);
  });

  it('joins the room of another document, and leaves the first', async () => {
    const { rerender, unmount } = render(
      <DocumentEditor selectedDocument={NOTES} onClose={() => undefined} />
    );
    await waitFor(() => expect(editor().room).toBe('document-l1'));

    rerender(
      <DocumentEditor
        selectedDocument={{ ...NOTES, id: 'l2', uid: 'l2' }}
        onClose={() => undefined}
      />
    );

    await waitFor(() => expect(editor().room).toBe('document-l2'));
    expect(world.open).toHaveBeenCalledTimes(2);
    expect(world.closed).toEqual(['l1']);

    unmount();
    expect(world.closed).toEqual(['l1', 'l2']);
  });

  it('hands the editor what the door said when it refused, and joins nothing', async () => {
    world.open.mockRejectedValue(
      new Error('You do not have access to this document.')
    );
    render(
      <DocumentEditor selectedDocument={NOTES} onClose={() => undefined} />
    );

    await waitFor(() =>
      expect(editor().error).toBe('You do not have access to this document.')
    );
    expect(editor().room).toBeUndefined();
    expect(world.join).not.toHaveBeenCalled();
  });

  it('leaves the room when the door refuses for good at a renewal', async () => {
    render(
      <DocumentEditor selectedDocument={NOTES} onClose={() => undefined} />
    );
    await waitFor(() => expect(editor().room).toBe('document-l1'));

    const { onRefused } = world.open.mock.calls[0][2] as {
      onRefused: (refusal: Error) => void;
    };
    React.act(() => onRefused(new Error('Your access was taken away.')));

    await waitFor(() =>
      expect(editor().error).toBe('Your access was taken away.')
    );
    expect(editor().room).toBeUndefined();
    expect(world.closed).toEqual(['l1']);
  });
});
