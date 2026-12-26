/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The editor of a space's document over stand-ins for the editor and the
 * collaboration service: the collaboration is set up once for a document,
 * and not again when the document is renamed; another document is set up
 * on its own.
 */

import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

const collaboration = vi.hoisted(() => ({ setup: vi.fn(), editors: 0 }));

vi.mock('../../utils/logger', () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock('../../components/lexical/LexicalEditor', async () => {
  const { useEffect } = await import('react');
  return {
    LexicalEditor: (props: { collaboration?: { room: string } }) => {
      useEffect(() => {
        collaboration.editors += 1;
      }, []);
      return (
        <div
          data-testid="lexical-editor"
          data-room={props.collaboration?.room}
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
vi.mock('../../services/lexicalCollaboration', () => ({
  LexicalCollaborationService: {
    getInstance: () => ({ setupCollaboration: collaboration.setup }),
  },
}));

import DocumentEditor from '../DocumentEditor';

const NOTES = { id: 'l1', uid: 'l1', name: 'Notes', path: '/Notes' };

beforeEach(() => {
  collaboration.editors = 0;
  collaboration.setup
    .mockReset()
    .mockImplementation(async (document: { id: string }) => ({
      room: `room-${document.id}`,
    }));
});

const room = (): string | undefined =>
  screen.getByTestId('lexical-editor').dataset.room;

describe('DocumentEditor', () => {
  it('sets the collaboration up once, and not again when the document is renamed', async () => {
    const { rerender } = render(
      <DocumentEditor selectedDocument={NOTES} onClose={() => undefined} />
    );
    await waitFor(() => expect(room()).toBe('room-l1'));

    rerender(
      <DocumentEditor
        selectedDocument={{ ...NOTES, name: 'Minutes' }}
        onClose={() => undefined}
      />
    );
    await Promise.resolve();

    expect(collaboration.setup).toHaveBeenCalledTimes(1);
    expect(collaboration.editors).toBe(1);
  });

  it('sets up another document on its own', async () => {
    const { rerender } = render(
      <DocumentEditor selectedDocument={NOTES} onClose={() => undefined} />
    );
    await waitFor(() => expect(room()).toBe('room-l1'));

    rerender(
      <DocumentEditor
        selectedDocument={{ ...NOTES, id: 'l2', uid: 'l2' }}
        onClose={() => undefined}
      />
    );

    await waitFor(() => expect(room()).toBe('room-l2'));
    expect(collaboration.setup).toHaveBeenCalledTimes(2);
  });
});
