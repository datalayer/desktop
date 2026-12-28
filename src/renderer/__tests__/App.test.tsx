/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Where the app takes the person, over stand-ins for its pages and for the
 * main process: Spaces picked in the switch, its two sections and the one
 * it was left on; a notebook, a deck of a space and a file of this machine
 * opened on places of Spaces, each with its way back to its section; Home's
 * *All files*; and, with nobody signed in, Spaces shown in place of the
 * Login page on the files of this machine — nothing else of the app. A
 * deck of a space closed from the sidebar while another page is in front
 * leaves that page in front; an artifact renamed in its space takes the
 * name in the sidebar and in its editor, which stays the one it is.
 */

import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const auth = vi.hoisted(() => ({
  signedIn: true,
  changed: (_change: unknown) => undefined as void,
}));
const mounted = vi.hoisted(() => ({ spaceFileEditors: 0 }));

vi.mock('../utils/logger', () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock('../utils/app', () => ({
  setupConsoleFiltering: () => () => undefined,
}));
vi.mock('../hooks/usePreload', () => ({
  useParallelPreload: () => ({
    preloadStates: {},
    startAllPreloads: async () => undefined,
    isAllPreloaded: true,
  }),
}));
vi.mock('../contexts/ServiceContext', () => {
  const authService = {
    initialize: async () => undefined,
    onAuthStateChanged: (listener: (change: unknown) => void) => {
      auth.changed = listener;
      return () => undefined;
    },
    getAuthState: async () => ({
      isAuthenticated: auth.signedIn,
      user: auth.signedIn ? { uid: 'u-ada', handle: 'ada' } : null,
    }),
    isAuthenticated: () => auth.signedIn,
    logout: async () => undefined,
  };
  return { useService: () => authService };
});
vi.mock('../files/starters', () => ({
  starterTextOf: vi.fn(async () => 'starter'),
}));

vi.mock('../components/app/Layout', async () => {
  const { ThemeProvider } = await import('@primer/react');
  return {
    default: ({ children }: { children: React.ReactNode }) => (
      <ThemeProvider>{children}</ThemeProvider>
    ),
  };
});
vi.mock('../components/app/Header', async () => {
  const { PRODUCTS } = await import('../../shared/navigation');
  return {
    default: (props: { product: string; onProduct: (key: string) => void }) => (
      <header data-testid="header" data-product={props.product}>
        {PRODUCTS.map(one => (
          <button
            key={one.key}
            type="button"
            onClick={() => props.onProduct(one.key)}
          >
            {one.label}
          </button>
        ))}
      </header>
    ),
  };
});
vi.mock('../components/app/CommandPalette', () => ({ default: () => null }));
vi.mock('../components/files/LocalFilesDialogs', () => ({
  default: () => null,
}));
vi.mock('../pages/Login', () => ({
  default: () => <div data-testid="login" />,
}));
vi.mock('../pages/Home', () => ({
  default: (props: { files: React.ReactNode }) => (
    <div data-testid="home">{props.files}</div>
  ),
}));
vi.mock('../pages/Environments', () => ({ default: () => null }));
vi.mock('../pages/Runtimes', () => ({ default: () => null }));
vi.mock('../pages/Sessions', () => ({
  default: () => null,
  MENU_ACTION_EVENT: 'menu-action',
}));
vi.mock('../pages/Apps', () => ({ default: () => null }));
vi.mock('../pages/AgentReady', () => ({ default: () => null }));
vi.mock('../pages/AgentServer', () => ({ default: () => null }));
vi.mock('../pages/Profile', () => ({ default: () => null }));
vi.mock('../pages/Settings', () => ({ default: () => null }));
vi.mock('../pages/NotebookEditor', () => ({
  default: (props: { notebookId: string }) => (
    <div data-testid="notebook-editor" data-id={props.notebookId} />
  ),
}));
vi.mock('../pages/DocumentEditor', () => ({
  default: (props: { selectedDocument: { id: string } }) => (
    <div data-testid="document-editor" data-id={props.selectedDocument.id} />
  ),
}));
vi.mock('../pages/FileEditor', async () => {
  const { forwardRef } = await import('react');
  return {
    default: forwardRef<unknown, { file: { name: string } }>((props, _ref) => (
      <div data-testid="file-editor" data-name={props.file.name} />
    )),
  };
});
vi.mock('../pages/SpaceFileEditor', async () => {
  const { forwardRef, useEffect, useImperativeHandle } = await import('react');
  return {
    default: forwardRef<
      { leave: () => void },
      { file: { uid: string; name: string }; onClose: () => void }
    >((props, ref) => {
      // Nothing unsaved: left at once, as the page does.
      useImperativeHandle(ref, () => ({ leave: props.onClose }));
      useEffect(() => {
        mounted.spaceFileEditors += 1;
      }, []);
      return (
        <button
          type="button"
          data-testid="space-file-editor"
          data-uid={props.file.uid}
          data-name={props.file.name}
          onClick={props.onClose}
        >
          leave the deck
        </button>
      );
    }),
  };
});
vi.mock('../pages/Spaces', () => ({
  default: (props: {
    section: string;
    active: boolean;
    isAuthenticated: boolean;
    onNotebook: (notebook: unknown) => void;
    onDocument: (document: unknown) => void;
    onSpaceFile: (file: unknown) => void;
    onGone: (uid: string) => void;
    onRenamed: (uid: string, name: string) => void;
    onSignIn: () => void;
  }) => (
    <div
      data-testid="spaces"
      data-section={props.section}
      data-active={String(props.active)}
      data-signed-in={String(props.isAuthenticated)}
    >
      <button
        type="button"
        onClick={() =>
          props.onNotebook({ id: 'nb1', name: 'Analysis', path: '/Analysis' })
        }
      >
        open the notebook
      </button>
      <button
        type="button"
        onClick={() =>
          props.onDocument({ id: 'l1', name: 'Notes', path: '/Notes' })
        }
      >
        open the document
      </button>
      <button
        type="button"
        onClick={() =>
          props.onSpaceFile({
            uid: 'k1',
            kind: 'deck',
            name: 'Roadmap',
            description: '',
          })
        }
      >
        open the deck
      </button>
      <button type="button" onClick={() => props.onGone('nb1')}>
        delete the notebook
      </button>
      <button type="button" onClick={() => props.onRenamed('nb1', 'Q1')}>
        rename the notebook
      </button>
      <button type="button" onClick={() => props.onRenamed('k1', 'Plan')}>
        rename the deck
      </button>
      <button type="button" onClick={props.onSignIn}>
        sign in from Spaces
      </button>
    </div>
  ),
}));

import App from '../App';

const DECK = '/home/ada/q4.deck';
let menuAction: (action: string) => void = () => undefined;
const asked = vi.fn();
const profile = vi.fn();

beforeEach(() => {
  auth.signedIn = true;
  mounted.spaceFileEditors = 0;
  asked.mockReset().mockResolvedValue([]);
  profile.mockReset().mockResolvedValue({ avatarIcon: 'space-invader' });
  const page = window as unknown as {
    desktopAPI: unknown;
    electronAPI: unknown;
    menuAPI: unknown;
  };
  page.menuAPI = { setState: async () => undefined };
  page.electronAPI = {
    onMenuAction: (listener: (action: string) => void) => {
      menuAction = listener;
    },
    removeMenuActionListener: () => undefined,
    openExternal: vi.fn(),
  };
  page.desktopAPI = {
    shell: {
      landing: async () => 'https://datalayer.ai',
      onOpen: () => () => undefined,
    },
    attention: { onFocus: () => () => undefined },
    account: { profile },
    server: {
      approvals: async () => [],
      onApprovalsChanged: () => () => undefined,
    },
    files: {
      open: async (path: string) => ({
        path,
        name: path.slice(path.lastIndexOf('/') + 1),
        kind: 'deck',
        text: '',
        mtimeMs: 1,
      }),
      close: async () => undefined,
      unsaved: async () => undefined,
      asked,
      savedAll: async () => undefined,
      recent: async () => [],
      onRecentChanged: () => () => undefined,
      onOpenAsked: () => () => undefined,
      onSaveAll: () => () => undefined,
    },
  };
});

/** The app once it knows whether somebody is signed in. */
const started = async () => {
  render(<App />);
  await screen.findByTestId(auth.signedIn ? 'header' : 'login');
  await waitFor(() => expect(asked).toHaveBeenCalled());
};

const spaces = (): DOMStringMap => screen.getByTestId('spaces').dataset;

/** The place the sidebar marks as the one in front. */
const front = (): string | null | undefined =>
  document
    .querySelector('[data-place][aria-current="page"]')
    ?.getAttribute('data-place');

const inSidebar = (): HTMLElement => screen.getByTestId('product-sidebar');

describe('Spaces in the app', () => {
  it('is picked in the switch, opens on Cloud spaces, and is found again on the section it was left on', async () => {
    const user = userEvent.setup();
    await started();
    await user.click(screen.getByRole('button', { name: 'Spaces' }));
    await waitFor(() => expect(spaces().section).toBe('cloud'));
    expect(spaces().active).toBe('true');
    expect(front()).toBe('spaces/cloud');
    expect(screen.getByRole('main', { name: 'Spaces' })).toBeInTheDocument();

    await user.click(
      within(inSidebar()).getByRole('link', { name: 'This machine' })
    );
    expect(spaces().section).toBe('local');
    expect(front()).toBe('spaces/local');

    await user.click(screen.getByRole('button', { name: 'Home' }));
    expect(spaces().active).toBe('false');
    await user.click(screen.getByRole('button', { name: 'Spaces' }));
    expect(spaces().section).toBe('local');
    expect(spaces().active).toBe('true');
  });

  it('opens a notebook of a space on its own place, listed as open, and leads back to Cloud spaces', async () => {
    const user = userEvent.setup();
    await started();
    await user.click(screen.getByRole('button', { name: 'Spaces' }));
    await user.click(
      await screen.findByRole('button', { name: 'open the notebook' })
    );
    expect(front()).toBe('spaces/notebook-nb1');
    expect((await screen.findByTestId('notebook-editor')).dataset.id).toBe(
      'nb1'
    );
    expect(spaces().active).toBe('false');
    expect(screen.getByTestId('header').dataset.product).toBe('spaces');

    await user.click(
      screen.getByRole('button', { name: 'Back to Cloud spaces' })
    );
    expect(front()).toBe('spaces/cloud');
    // Still open: its row is there, and brings it forward again.
    await user.click(
      within(inSidebar()).getByRole('link', { name: 'Analysis' })
    );
    expect(front()).toBe('spaces/notebook-nb1');
    // Deleted from its space: its editor is closed.
    await user.click(
      screen.getByRole('button', { name: 'Back to Cloud spaces' })
    );
    await user.click(
      screen.getByRole('button', { name: 'delete the notebook' })
    );
    expect(screen.queryByTestId('notebook-editor')).toBeNull();
    expect(
      within(inSidebar()).queryByRole('link', { name: 'Analysis' })
    ).toBeNull();
    expect(front()).toBe('spaces/cloud');
  });

  it('opens a document and a deck of a space on places of Spaces; a deck left goes back to Cloud spaces', async () => {
    const user = userEvent.setup();
    await started();
    await user.click(screen.getByRole('button', { name: 'Spaces' }));
    await user.click(
      await screen.findByRole('button', { name: 'open the document' })
    );
    expect(front()).toBe('spaces/document-l1');
    expect((await screen.findByTestId('document-editor')).dataset.id).toBe(
      'l1'
    );
    await user.click(
      screen.getByRole('button', { name: 'Back to Cloud spaces' })
    );
    await user.click(screen.getByRole('button', { name: 'open the deck' }));
    expect(front()).toBe('spaces/deck-k1');
    const deck = await screen.findByTestId('space-file-editor');
    expect(deck.dataset.uid).toBe('k1');
    await user.click(deck);
    expect(screen.queryByTestId('space-file-editor')).toBeNull();
    expect(front()).toBe('spaces/cloud');
  });

  it('closes a deck of a space from the sidebar while another page is in front, and stays on that page', async () => {
    const user = userEvent.setup();
    await started();
    await user.click(screen.getByRole('button', { name: 'Spaces' }));
    await user.click(
      await screen.findByRole('button', { name: 'open the deck' })
    );
    await screen.findByTestId('space-file-editor');
    await user.click(
      within(inSidebar()).getByRole('link', { name: 'This machine' })
    );
    expect(front()).toBe('spaces/local');

    await user.click(
      within(inSidebar()).getByRole('button', { name: 'Close Roadmap' })
    );

    await waitFor(() =>
      expect(screen.queryByTestId('space-file-editor')).toBeNull()
    );
    // A page is in front: the cloud spaces the deck belongs to.
    expect(front()).toBe('spaces/cloud');
    expect(spaces().active).toBe('true');
    expect(screen.getByTestId('spaces')).toBeVisible();
  });

  it('gives an open artifact the name it was renamed to, in the sidebar and in its editor, which is not built again', async () => {
    const user = userEvent.setup();
    await started();
    await user.click(screen.getByRole('button', { name: 'Spaces' }));
    await user.click(
      await screen.findByRole('button', { name: 'open the notebook' })
    );
    await user.click(
      screen.getByRole('button', { name: 'Back to Cloud spaces' })
    );
    await user.click(screen.getByRole('button', { name: 'open the deck' }));
    const deck = await screen.findByTestId('space-file-editor');
    expect(deck.dataset.name).toBe('Roadmap');
    await user.click(
      within(inSidebar()).getByRole('link', { name: 'Cloud spaces' })
    );

    await user.click(
      screen.getByRole('button', { name: 'rename the notebook' })
    );
    await user.click(screen.getByRole('button', { name: 'rename the deck' }));

    expect(
      within(inSidebar()).getByRole('link', { name: 'Q1' })
    ).toBeInTheDocument();
    expect(
      within(inSidebar()).queryByRole('link', { name: 'Analysis' })
    ).toBeNull();
    expect(
      within(inSidebar()).getByRole('link', { name: 'Plan' })
    ).toBeInTheDocument();
    expect(screen.getByTestId('space-file-editor')).toBe(deck);
    expect(deck.dataset.name).toBe('Plan');
    expect(mounted.spaceFileEditors).toBe(1);
    expect(front()).toBe('spaces/cloud');
  });

  it('opens a file of this machine on a place of Spaces, and leads back to This machine', async () => {
    const user = userEvent.setup();
    asked.mockResolvedValue([DECK]);
    await started();
    expect((await screen.findByTestId('file-editor')).dataset.name).toBe(
      'q4.deck'
    );
    expect(front()).toMatch(/^spaces\/file-/);
    expect(screen.getByTestId('header').dataset.product).toBe('spaces');
    await user.click(
      screen.getByRole('button', { name: 'Back to This machine' })
    );
    expect(front()).toBe('spaces/local');
    expect(spaces().section).toBe('local');
  });

  it('leads from Home’s recent files to all of them, under This machine', async () => {
    const user = userEvent.setup();
    await started();
    await user.click(
      within(screen.getByTestId('home')).getByRole('button', {
        name: 'All files',
      })
    );
    await waitFor(() => expect(front()).toBe('spaces/local'));
    expect(spaces().section).toBe('local');
  });
});

describe('The chosen avatar', () => {
  it('is read once for the person signed in, without opening Profile', async () => {
    await started();
    await waitFor(() => expect(profile).toHaveBeenCalledTimes(1));
  });

  it('is not read with nobody signed in', async () => {
    auth.signedIn = false;
    await started();
    expect(profile).not.toHaveBeenCalled();
  });
});

describe('Spaces with nobody signed in', () => {
  beforeEach(() => {
    auth.signedIn = false;
  });

  it('opens on This machine in place of the Login page, with no header and no sidebar of the account', async () => {
    await started();
    expect(screen.getByTestId('login')).toBeVisible();
    expect(screen.getByTestId('signed-out-files')).not.toBeVisible();
    act(() => menuAction('command:open-spaces'));
    await waitFor(() => expect(spaces().section).toBe('local'));
    expect(spaces().active).toBe('true');
    expect(spaces().signedIn).toBe('false');
    expect(screen.getByTestId('spaces')).toBeVisible();
    expect(screen.getByTestId('signed-out-files')).toBeVisible();
    expect(screen.getByTestId('login')).not.toBeVisible();
    expect(screen.queryByTestId('header')).toBeNull();
    expect(screen.queryByTestId('product-sidebar')).toBeNull();
  });

  it('does not go to Cloud spaces, signed out: they are the account’s', async () => {
    await started();
    act(() => menuAction('command:go-spaces-cloud'));
    expect(screen.getByTestId('login')).toBeVisible();
    expect(screen.getByTestId('signed-out-files')).not.toBeVisible();
    expect(spaces().active).toBe('false');
  });

  it('goes nowhere else: a command of another product waits for the sign-in', async () => {
    await started();
    act(() => menuAction('command:open-server'));
    act(() => menuAction('command:go-studio-agents'));
    expect(screen.getByTestId('login')).toBeVisible();
    expect(screen.getByTestId('signed-out-files')).not.toBeVisible();
  });
});
