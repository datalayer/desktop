/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * A session's chat title bar: its sharing read once when the session is
 * shown, its members drawn from that read, its Share opening the dialog
 * without asking again, a change saved drawn from what was saved (no read
 * again), a refused change read once more, read only for somebody it is
 * shared with, nothing for a new conversation.
 */

import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '@primer/react';
import {
  type SessionSharing,
  type SessionSharingRead,
  sessionSharingOf,
} from '../../../../shared/sessionSharing';
import {
  type SessionSharingApi,
  useSessionChatHeader,
} from '../sessionChatHeader';

const ADDRESS = '01JAGENT000000000000000000:01JSESSION0000000000000000';

const READ: SessionSharingRead = {
  ok: true,
  sharing: sessionSharingOf({
    access: { view: { userUids: ['u-reader'] }, execute: {} },
  }),
  opener: 'u-opener',
  collaborators: [
    { kind: 'user', uid: 'u-reader', level: 'execute' },
    { kind: 'user', uid: 'u-other', level: 'execute' },
  ],
  everyone: false,
  mayShare: true,
  names: { 'u-opener': 'Ada', 'u-reader': 'Reader', 'u-other': 'Other' },
};

function Harness({
  api,
  address,
}: {
  api: SessionSharingApi;
  address: string;
}): React.JSX.Element {
  const { header, dialog } = useSessionChatHeader(api, address, 'A session');
  return (
    <ThemeProvider>
      <div data-testid="header">
        {header === null
          ? 'none'
          : header.loading
            ? 'loading'
            : header.members.map(m => `${m.name}:${m.role}`).join('|')}
      </div>
      {header?.actions}
      {dialog}
    </ThemeProvider>
  );
}

function apiOf(
  read: SessionSharingRead,
  save: (sharing: SessionSharing) => Promise<void> = async () => undefined
) {
  const api = {
    read: vi.fn(async (_address: string) => read),
    save: vi.fn(async (_address: string, sharing: SessionSharing) =>
      save(sharing)
    ),
  };
  return api;
}

describe('a session’s chat title bar', () => {
  it('reads once, and draws its person then whom it is shared with', async () => {
    const api = apiOf(READ);
    render(<Harness api={api} address={ADDRESS} />);
    await waitFor(() =>
      expect(screen.getByTestId('header').textContent).toBe(
        'Ada:Opened it|Reader:Read'
      )
    );
    expect(api.read).toHaveBeenCalledTimes(1);
    expect(api.read).toHaveBeenCalledWith(ADDRESS);
  });

  it('draws nothing and asks nothing for a new conversation', () => {
    const api = apiOf(READ);
    render(<Harness api={api} address="" />);
    expect(screen.getByTestId('header').textContent).toBe('none');
    expect(api.read).not.toHaveBeenCalled();
  });

  it('opens Share on that read, and draws a change saved without reading again', async () => {
    const user = userEvent.setup();
    const api = apiOf(READ);
    render(<Harness api={api} address={ADDRESS} />);
    await waitFor(() =>
      expect(screen.getByTestId('header').textContent).not.toBe('loading')
    );
    await user.click(screen.getByRole('button', { name: /share/i }));
    const select = await screen.findByLabelText('What Other does in it');
    await user.selectOptions(select, 'execute');
    await waitFor(() =>
      expect(screen.getByTestId('header').textContent).toBe(
        'Ada:Opened it|Other:Read and write|Reader:Read'
      )
    );
    expect(api.save).toHaveBeenCalledTimes(1);
    expect(api.save.mock.calls[0][1].access.execute.userUids).toEqual([
      'u-other',
    ]);
    expect(api.read).toHaveBeenCalledTimes(1);
  });

  it('says a refused change, and reads once more', async () => {
    const user = userEvent.setup();
    const api = apiOf(READ, async () => {
      throw new Error('Beyond the agent’s sharing.');
    });
    render(<Harness api={api} address={ADDRESS} />);
    await waitFor(() =>
      expect(screen.getByTestId('header').textContent).not.toBe('loading')
    );
    await user.click(screen.getByRole('button', { name: /share/i }));
    await user.selectOptions(
      await screen.findByLabelText('What Other does in it'),
      'view'
    );
    expect(await screen.findByText('Beyond the agent’s sharing.')).toBeTruthy();
    expect(api.read).toHaveBeenCalledTimes(2);
  });

  it('is read only for somebody it is shared with', async () => {
    const user = userEvent.setup();
    const api = apiOf({ ...READ, mayShare: false });
    render(<Harness api={api} address={ADDRESS} />);
    await waitFor(() =>
      expect(screen.getByTestId('header').textContent).not.toBe('loading')
    );
    await user.click(screen.getByRole('button', { name: /share/i }));
    await screen.findByText('Reader');
    expect(screen.queryByRole('combobox')).toBeNull();
  });
});
