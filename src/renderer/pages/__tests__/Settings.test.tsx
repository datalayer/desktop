/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The Settings page over a stand-in for the main process: its sections
 * under their headings; the colour mode and the theme change the app's
 * theme store and are kept in the window's storage; each switch says its
 * new state, is sent to the main process and goes back when refused; the
 * path of `agent` is saved and `agent` judged again; a running runtime is
 * stopped; the app's folder is shown; the version and the releases; the
 * account's pages on the web, signed in only.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Settings from '../Settings';
import { useThemeStore } from '../../theme/themeStore';
import type { DesktopSettings } from '../../../shared/account';

const READ: DesktopSettings = {
  approvalNotifications: true,
  attentionSound: false,
  agentPath: '',
  agent: { ok: true, path: '/usr/bin/agent', version: '1.13.50', sentence: '' },
  folders: ['/home/ada/project', '/home/ada/site'],
  userData: '/home/ada/.config/Datalayer Desktop',
  settingsFile: '/home/ada/.config/Datalayer Desktop/settings.json',
  services: {
    iam: 'https://iam.example',
    runtimes: 'https://runtimes.example',
    spacer: '',
    aiAgents: 'https://agents.example',
    web: 'https://datalayer.ai',
  },
  version: '0.1.7',
};

const RUNTIME = {
  folder: '/home/ada/project',
  folderName: 'project',
  url: 'http://127.0.0.1:4100',
  port: 4100,
  version: '1.13.50',
  credentials: {},
};

const settings = {
  read: vi.fn(),
  setSwitch: vi.fn(),
  setAgentPath: vi.fn(),
};
const localRuntime = {
  list: vi.fn(),
  stop: vi.fn(),
  onChanged: vi.fn(),
};
const shell = { reveal: vi.fn() };

/** What the theme store keeps in the window's storage. */
const stored = (): { colorMode?: string; theme?: string } =>
  JSON.parse(localStorage.getItem('datalayer-desktop-theme') ?? '{}').state ??
  {};

const section = (id: string) =>
  within(
    document.querySelector(`[data-settings-section="${id}"]`) as HTMLElement
  );

beforeEach(() => {
  [settings, localRuntime, shell].forEach(group =>
    Object.values(group).forEach(mock => mock.mockReset())
  );
  settings.read.mockResolvedValue(READ);
  settings.setSwitch.mockResolvedValue(undefined);
  localRuntime.list.mockResolvedValue([]);
  localRuntime.stop.mockResolvedValue(undefined);
  localRuntime.onChanged.mockReturnValue(() => undefined);
  shell.reveal.mockResolvedValue(undefined);
  (window as unknown as { desktopAPI: unknown }).desktopAPI = {
    settings,
    localRuntime,
    shell,
  };
  useThemeStore.setState({ colorMode: 'light', theme: 'agent' });
  // Primer's switch announces its state through a `live-region` element the
  // test DOM does not upgrade: its one method stands in.
  (
    HTMLElement.prototype as unknown as { announceFromElement: () => unknown }
  ).announceFromElement = () =>
    Object.assign(Promise.resolve(), { cancel: () => undefined });
});

const shown = async () => {
  render(<Settings isAuthenticated active />);
  await screen.findByRole('heading', { name: 'Notifications' });
};

describe('Settings', () => {
  it('groups what the app keeps under its headings, each with its line', async () => {
    await shown();
    expect(
      screen.getAllByRole('heading', { level: 3 }).map(one => one.textContent)
    ).toEqual([
      'Appearance',
      'Notifications',
      'Local runtime',
      'On this machine',
      'Services',
      'About',
      'Your account on the web',
    ]);
    expect(
      screen.getByText('How the app looks on this machine.')
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Settings', level: 2 })
    ).toBeInTheDocument();
  });

  it('reads nothing out of sight', () => {
    render(<Settings isAuthenticated active={false} />);
    expect(settings.read).not.toHaveBeenCalled();
  });

  it('changes the colour mode, and keeps it for the next launch', async () => {
    const user = userEvent.setup();
    await shown();
    const modes = section('appearance');
    expect(modes.getByRole('button', { name: 'Light' })).toHaveAttribute(
      'aria-current',
      'true'
    );
    await user.click(modes.getByRole('button', { name: 'Dark' }));
    expect(useThemeStore.getState().colorMode).toBe('dark');
    expect(modes.getByRole('button', { name: 'Dark' })).toHaveAttribute(
      'aria-current',
      'true'
    );
    expect(stored().colorMode).toBe('dark');
    await user.click(modes.getByRole('button', { name: 'System' }));
    expect(useThemeStore.getState().colorMode).toBe('auto');
    expect(stored().colorMode).toBe('auto');
  });

  it('changes the theme, and keeps it for the next launch', async () => {
    const user = userEvent.setup();
    await shown();
    const theme = screen.getByRole('combobox', { name: 'Theme' });
    expect(theme).toHaveValue('agent');
    await user.selectOptions(theme, 'matrix');
    expect(useThemeStore.getState().theme).toBe('matrix');
    expect(theme).toHaveValue('matrix');
    expect(stored().theme).toBe('matrix');
    // The colour mode the person chose stays.
    expect(useThemeStore.getState().colorMode).toBe('light');
  });

  it('turns the notification of a waiting call off, and says so', async () => {
    const user = userEvent.setup();
    await shown();
    const toggle = screen.getByRole('button', {
      name: 'Notify me when a call waits for approval',
    });
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await user.click(toggle);
    expect(settings.setSwitch).toHaveBeenCalledWith(
      'approvalNotifications',
      false
    );
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
  });

  it('turns the sound of a session on, and back off when that is refused', async () => {
    const user = userEvent.setup();
    await shown();
    const toggle = screen.getByRole('button', {
      name: 'Play a sound when a session needs me',
    });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await user.click(toggle);
    expect(settings.setSwitch).toHaveBeenCalledWith('attentionSound', true);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');

    settings.setSwitch.mockRejectedValueOnce(
      new Error('The file is read-only.')
    );
    await user.click(toggle);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The file is read-only.'
    );
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows the switches as the file has them after a restart', async () => {
    settings.read.mockResolvedValue({
      ...READ,
      approvalNotifications: false,
      attentionSound: true,
      agentPath: '/opt/agent',
    });
    await shown();
    expect(
      screen.getByRole('button', {
        name: 'Notify me when a call waits for approval',
      })
    ).toHaveAttribute('aria-pressed', 'false');
    expect(
      screen.getByRole('button', {
        name: 'Play a sound when a session needs me',
      })
    ).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('textbox', { name: 'Path to agent' })).toHaveValue(
      '/opt/agent'
    );
  });

  it('saves the path of agent, and says what the app finds there', async () => {
    const refused = {
      ok: false,
      path: '',
      version: '',
      sentence: '`agent` was not found at /opt/agent.',
    };
    settings.setAgentPath.mockResolvedValueOnce(refused);
    const user = userEvent.setup();
    await shown();
    expect(screen.getByTestId('settings-agent-found')).toHaveTextContent(
      'Found: /usr/bin/agent (agent-runtimes 1.13.50).'
    );
    const save = section('runtime').getByRole('button', { name: 'Save' });
    expect(save).toBeDisabled();
    await user.type(
      screen.getByRole('textbox', { name: 'Path to agent' }),
      ' /opt/agent'
    );
    await user.click(save);
    expect(settings.setAgentPath).toHaveBeenCalledWith('/opt/agent');
    expect(await screen.findByRole('status')).toHaveTextContent(
      'The path is saved.'
    );
    expect(screen.getByTestId('settings-agent-found')).toHaveTextContent(
      '`agent` was not found at /opt/agent.'
    );

    // Emptied: the app looks for it itself again.
    settings.setAgentPath.mockResolvedValueOnce(READ.agent);
    await user.clear(screen.getByRole('textbox', { name: 'Path to agent' }));
    await user.click(save);
    expect(settings.setAgentPath).toHaveBeenLastCalledWith('');
    expect(await screen.findByRole('status')).toHaveTextContent(
      'The app looks for agent itself again.'
    );
  });

  it('lists the runtimes running and stops one; lists the folders worked in', async () => {
    localRuntime.list.mockResolvedValueOnce([RUNTIME]).mockResolvedValue([]);
    const user = userEvent.setup();
    await shown();
    const runtime = section('runtime');
    expect(runtime.getByText('http://127.0.0.1:4100')).toBeInTheDocument();
    expect(runtime.getByText('/home/ada/site')).toBeInTheDocument();
    await user.click(runtime.getByRole('button', { name: 'Stop project' }));
    expect(localRuntime.stop).toHaveBeenCalledWith('/home/ada/project');
    expect(await screen.findByRole('status')).toHaveTextContent(
      'The runtime of project is stopped.'
    );
    expect(
      await runtime.findByText('No local runtime is running.')
    ).toBeInTheDocument();
  });

  it('shows the app’s folder in the file browser, and names its settings file', async () => {
    const user = userEvent.setup();
    await shown();
    const storage = section('storage');
    expect(storage.getByText(READ.settingsFile)).toBeInTheDocument();
    await user.click(storage.getByRole('button', { name: /Show in folder/ }));
    expect(shell.reveal).toHaveBeenCalledWith(READ.userData);
  });

  it('says the services it talks to, the ones it has', async () => {
    await shown();
    const services = section('services');
    expect(services.getByText('https://iam.example')).toBeInTheDocument();
    expect(services.getByText('https://agents.example')).toBeInTheDocument();
    expect(services.queryByText('Spaces')).toBeNull();
  });

  it('says its version and leads to the releases', async () => {
    await shown();
    expect(screen.getByTestId('settings-version-value')).toHaveTextContent(
      '0.1.7'
    );
    expect(
      section('about').getByRole('button', { name: 'See the releases' })
    ).toHaveAttribute(
      'data-web-url',
      'https://github.com/datalayer/desktop/releases'
    );
  });

  it('links the account’s pages on the web, signed in only', async () => {
    const { rerender } = render(<Settings isAuthenticated active />);
    await screen.findByRole('heading', { name: 'Your account on the web' });
    const urls = Array.from(
      document.querySelectorAll(
        '[data-settings-section="account"] [data-web-url]'
      )
    ).map(one => one.getAttribute('data-web-url'));
    expect(urls).toEqual([
      'https://datalayer.ai/settings/identity-providers',
      'https://datalayer.ai/settings/api-keys',
      'https://datalayer.ai/settings/secrets',
      'https://datalayer.ai/settings/organizations',
      'https://datalayer.ai/settings/plans',
    ]);
    rerender(<Settings isAuthenticated={false} active />);
    expect(
      screen.queryByRole('heading', { name: 'Your account on the web' })
    ).toBeNull();
    // What the app keeps on this machine stays shown signed out.
    expect(
      screen.getByRole('heading', { name: 'Notifications' })
    ).toBeInTheDocument();
  });

  it('says why the settings could not be read, the appearance still offered', async () => {
    settings.read.mockRejectedValue(
      new Error('The settings file is unreadable.')
    );
    render(<Settings isAuthenticated active />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The settings file is unreadable.'
    );
    expect(
      screen.getByRole('heading', { name: 'Appearance' })
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'Notifications' })
      ).toBeNull()
    );
  });
});
