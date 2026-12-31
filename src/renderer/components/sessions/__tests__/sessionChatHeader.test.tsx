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
import type {
  SessionInfo,
  SessionMode,
} from '@datalayer/agent-runtimes/lib/portable/sessionInfo';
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
  me: 'u-opener',
};

function Harness({
  api,
  address,
  mode = 'team',
}: {
  api: SessionSharingApi;
  address: string;
  mode?: SessionMode | null;
}): React.JSX.Element {
  const { header, dialog } = useSessionChatHeader(
    api,
    address,
    'A session',
    mode
  );
  return (
    <ThemeProvider>
      <div data-testid="header">
        {header === null
          ? 'none'
          : header.loading
            ? 'loading'
            : header.members.map(m => `${m.name}:${m.role}`).join('|')}
      </div>
      <div data-testid="name">{header?.name}</div>
      <div data-testid="mode">{header?.mode ?? 'unsaid'}</div>
      {header?.rename ? (
        <button type="button" onClick={() => void header.rename?.(' New ')}>
          rename
        </button>
      ) : null}
      {header ? (
        <button type="button" onClick={() => void header.loadInfo()}>
          info
        </button>
      ) : null}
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
    info: vi.fn(
      async (_address: string) => ({ turns: 2 }) as unknown as SessionInfo
    ),
    rename: vi.fn(async (_address: string, name: string) => name.trim()),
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

  it('draws its name, renamed in place by its person alone', async () => {
    const user = userEvent.setup();
    const api = apiOf(READ);
    render(<Harness api={api} address={ADDRESS} />);
    expect(screen.getByTestId('name').textContent).toBe('A session');
    await user.click(await screen.findByRole('button', { name: 'rename' }));
    await waitFor(() =>
      expect(screen.getByTestId('name').textContent).toBe('New')
    );
    expect(api.rename).toHaveBeenCalledWith(ADDRESS, ' New ');
    expect(api.read).toHaveBeenCalledTimes(1);
  });

  it('offers no rename to anybody else', async () => {
    const api = apiOf({ ...READ, me: 'u-reader' });
    render(<Harness api={api} address={ADDRESS} />);
    await waitFor(() =>
      expect(screen.getByTestId('header').textContent).not.toBe('loading')
    );
    expect(screen.queryByRole('button', { name: 'rename' })).toBeNull();
  });

  it('reads its information only when it is opened', async () => {
    const user = userEvent.setup();
    const api = apiOf(READ);
    render(<Harness api={api} address={ADDRESS} />);
    await waitFor(() =>
      expect(screen.getByTestId('header').textContent).not.toBe('loading')
    );
    expect(api.info).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'info' }));
    expect(api.info).toHaveBeenCalledTimes(1);
    expect(api.info).toHaveBeenCalledWith(ADDRESS);
  });

  it('lists the invites once as Share opens for whoever may share, and never for a reader', async () => {
    const user = userEvent.setup();
    const invites = {
      list: vi.fn(async (_address: string) => []),
      invite: vi.fn(),
      revoke: vi.fn(),
    };
    const api = { ...apiOf(READ), invites };
    const { unmount } = render(
      <Harness api={api} address={ADDRESS} mode="session" />
    );
    await waitFor(() =>
      expect(screen.getByTestId('header').textContent).not.toBe('loading')
    );
    expect(invites.list).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Share' }));
    await waitFor(() =>
      expect(document.querySelector('[data-session-invites]')).not.toBeNull()
    );
    expect(invites.list).toHaveBeenCalledTimes(1);
    expect(invites.list).toHaveBeenCalledWith(ADDRESS);
    // What an invited agent reads is said by the session's mode.
    expect(
      document.querySelector('[data-session-invites-reads="session"]')
    ).not.toBeNull();
    unmount();

    const reader = { ...apiOf({ ...READ, mayShare: false }), invites };
    render(<Harness api={reader} address={ADDRESS} />);
    await waitFor(() =>
      expect(screen.getByTestId('header').textContent).not.toBe('loading')
    );
    await user.click(screen.getByRole('button', { name: 'Share' }));
    expect(document.querySelector('[data-session-invites]')).toBeNull();
    expect(invites.list).toHaveBeenCalledTimes(1);
  });

  it('says the session’s mode on the bar, and neither a mode nor an invite while none was said', async () => {
    const user = userEvent.setup();
    const invites = {
      list: vi.fn(async (_address: string) => []),
      invite: vi.fn(),
      revoke: vi.fn(),
    };
    const api = { ...apiOf(READ), invites };
    const { unmount } = render(
      <Harness api={api} address={ADDRESS} mode="session" />
    );
    await waitFor(() =>
      expect(screen.getByTestId('header').textContent).not.toBe('loading')
    );
    expect(screen.getByTestId('mode').textContent).toBe('session');
    unmount();

    render(<Harness api={api} address={ADDRESS} mode={null} />);
    await waitFor(() =>
      expect(screen.getByTestId('header').textContent).not.toBe('loading')
    );
    expect(screen.getByTestId('mode').textContent).toBe('unsaid');
    await user.click(screen.getByRole('button', { name: 'Share' }));
    expect(document.querySelector('[data-session-invites]')).toBeNull();
    expect(invites.list).not.toHaveBeenCalled();
  });
});
