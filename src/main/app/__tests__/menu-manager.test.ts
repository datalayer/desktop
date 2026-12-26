/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

// @vitest-environment node

/**
 * The menu: the template built from one pure function, asserted entry by
 * entry with the `when` of each — signed out: no session on Datalayer and
 * no sign-out; no local runtime: no stop; no session in front: no export
 * and no agent of the session; the developer tools only when allowed;
 * macOS and the others; File, Edit and View, then a menu a product (Agent
 * Ready, Agent Studio, Agent Server) whose entries are the palette's own
 * commands; signed out, File left with the files of this machine and
 * every other menu but Help disabled — and the wiring: an entry's action
 * sent to the renderer as `menu-action`, the menu rebuilt on sign-in.
 */

import { describe, expect, it, vi } from 'vitest';

const electron = vi.hoisted(() => ({
  send: vi.fn(),
  setApplicationMenu: vi.fn(),
  built: [] as unknown[],
  openExternal: vi.fn(),
  runtimeRunning: false,
  runtimeListeners: [] as Array<() => void>,
  recent: [] as Array<{ path: string; name: string }>,
  recentListeners: [] as Array<() => void>,
  askedFiles: [] as string[],
}));

vi.mock('electron', () => ({
  app: { getName: () => 'Datalayer Desktop', quit: vi.fn() },
  Menu: {
    buildFromTemplate: vi.fn((template: unknown[]) => {
      electron.built = template;
      return { template };
    }),
    setApplicationMenu: electron.setApplicationMenu,
  },
  shell: { openExternal: electron.openExternal },
}));
vi.mock('../environment', () => ({ shouldEnableDevTools: () => true }));
vi.mock('../../dialogs/about/about-dialog', () => ({
  createAboutDialog: vi.fn(),
}));
vi.mock('../../services/local-runtime', () => ({
  anyLocalRuntime: () => electron.runtimeRunning,
  localRuntimes: {
    onChange: (listener: () => void) => {
      electron.runtimeListeners.push(listener);
      return () => undefined;
    },
  },
}));
vi.mock('../../services/local-files', () => ({
  askOpenFile: (path: string) => electron.askedFiles.push(path),
  localFiles: {
    recent: () => electron.recent,
    onRecentChanged: (listener: () => void) => {
      electron.recentListeners.push(listener);
      return () => undefined;
    },
  },
}));
vi.mock('../window-manager', () => ({
  getMainWindow: () => ({
    isDestroyed: () => false,
    webContents: { send: electron.send },
  }),
}));

import { commandOfAction } from '../../../shared/commands';
import {
  HELP_URLS,
  actionsOf,
  createMenu,
  menuTemplate,
  refreshMenu,
  type MenuEntry,
  type MenuState,
} from '../menu-manager';

const base: MenuState = {
  platform: 'linux',
  appName: 'Datalayer Desktop',
  signedIn: false,
  localRuntimeRunning: false,
  sessionInFront: false,
  fileInFront: false,
  recentFiles: [],
  devTools: false,
};

const labels = (entries: MenuEntry[]): string[] =>
  entries.map(e => ('type' in e ? '—' : e.label));
/** The wiring builds for the host's OS. */
const onMac = process.platform === 'darwin';

/** The labels of the top-level menus Electron would show enabled. */
const enabledLabels = (
  built: Array<{ label?: string; enabled?: boolean }>
): Array<string | undefined> =>
  built.filter(m => m.enabled !== false).map(m => m.label);

/** Each top-level menu's label and whether it is enabled. */
const enabledOf = (template: MenuEntry[]): Record<string, boolean> =>
  Object.fromEntries(
    template.flatMap(e =>
      'type' in e ? [] : [[e.label, e.enabled !== false] as const]
    )
  );
const menu = (template: MenuEntry[], label: string): MenuEntry[] => {
  const found = template.find(e => !('type' in e) && e.label === label);
  return found && !('type' in found) ? found.submenu || [] : [];
};

describe('menuTemplate', () => {
  it('signed out, no runtime, nothing in front: the folder, the import, the products, the help', () => {
    const template = menuTemplate(base);
    expect(labels(template)).toEqual([
      'File',
      'Edit',
      'View',
      'Agent Ready',
      'Agent Studio',
      'Agent Server',
      'Spaces',
      'Help',
    ]);
    expect(labels(menu(template, 'File'))).toEqual([
      'Work in a folder…',
      'Import a session…',
      '—',
      'Quit',
    ]);
    expect(labels(menu(template, 'Spaces'))).toEqual([
      'Open Spaces',
      '—',
      'Cloud spaces',
      'This machine',
      '—',
      'New document…',
      'New notebook…',
      'New deck…',
      'New spreadsheet…',
      'Open a file…',
    ]);
    expect(labels(menu(template, 'View'))).toEqual([
      'Home',
      'Profile',
      'Settings…',
      'Command palette…',
      '—',
      'Reload',
      'Force Reload',
      '—',
      'Actual Size',
      'Zoom In',
      'Zoom Out',
      '—',
      'Toggle Fullscreen',
    ]);
    expect(labels(menu(template, 'Agent Ready'))).toEqual([
      'Open Agent Ready',
      '—',
      'Audit a website…',
      'Past audits',
      '—',
      'On datalayer.ai',
    ]);
    expect(
      labels(menu(menu(template, 'Agent Ready'), 'On datalayer.ai'))
    ).toEqual(['Files', 'Journeys', 'Evaluations', 'Compare', 'Monitoring']);
    expect(labels(menu(template, 'Agent Studio'))).toEqual([
      'Open Agent Studio',
      '—',
      'Your agents',
      'Environments',
      '—',
      'New agent on datalayer.ai',
    ]);
    expect(labels(menu(template, 'Agent Server'))).toEqual([
      'Open Agent Server',
      '—',
      'Open approvals',
      'Add a website…',
      '—',
      'Traffic',
      'Running agents',
      'Sessions',
      'Websites',
      'Actions',
      'Permissions',
      '—',
      'Resume the last session',
      '—',
      'On datalayer.ai',
    ]);
    expect(
      labels(menu(menu(template, 'Agent Server'), 'On datalayer.ai'))
    ).toEqual(['Pages', 'Activity', 'Playground', 'Sources', 'API', 'Connect']);
    expect(labels(menu(template, 'Help'))).toEqual([
      'Datalayer docs',
      'Report a problem',
      'GitHub',
      '—',
      'About Datalayer Desktop',
    ]);
    expect(actionsOf(template)).toEqual([
      'work-in-folder',
      'import-session',
      'command:open-home',
      'command:go-home-profile',
      'command:go-home-settings',
      'command-palette',
      'command:open-ready',
      'command:audit-website',
      'command:go-ready-past',
      'command:web-ready-files',
      'command:web-ready-journeys',
      'command:web-ready-evaluations',
      'command:web-ready-compare',
      'command:web-ready-monitoring',
      'command:open-studio',
      'command:go-studio-agents',
      'command:go-studio-environments',
      'command:new-agent',
      'command:open-server',
      'command:open-approvals',
      'command:add-website',
      'command:go-server-traffic',
      'command:go-server-runtimes',
      'command:go-server-sessions',
      'command:go-server-websites',
      'command:go-server-actions',
      'command:go-server-permissions',
      'resume-last-session',
      'command:web-server-pages',
      'command:web-server-activity',
      'command:web-server-playground',
      'command:web-server-sources',
      'command:web-server-api',
      'command:web-server-connect',
      'command:open-spaces',
      'command:go-spaces-cloud',
      'command:go-spaces-local',
      'command:new-docs-file',
      'command:new-ipynb-file',
      'command:new-deck-file',
      'command:new-cells-file',
      'command:open-file',
    ]);
  });

  it('every command the menu sends is one the app has', () => {
    const sent = actionsOf(
      menuTemplate({ ...base, signedIn: true, sessionInFront: true })
    ).filter(action => action.startsWith('command:'));
    expect(sent.length).toBeGreaterThan(20);
    expect(sent.every(action => commandOfAction(action))).toBe(true);
  });

  it('signed in: a session on Datalayer and sign out; a runtime running: its stop; a session in front: its export and its agent', () => {
    const template = menuTemplate({
      ...base,
      signedIn: true,
      localRuntimeRunning: true,
      sessionInFront: true,
    });
    expect(labels(menu(template, 'File'))).toEqual([
      'Work in a folder…',
      'New session on Datalayer…',
      'Import a session…',
      '—',
      'Stop the local runtime',
      '—',
      'Sign out',
      'Quit',
    ]);
    expect(labels(menu(template, 'Agent Server')).slice(12)).toEqual([
      'Resume the last session',
      'Export the session…',
      'Show the session’s agent',
      '—',
      'On datalayer.ai',
    ]);
    // Agent Studio builds: nothing of a session is under it.
    expect(labels(menu(template, 'Agent Studio'))).toEqual([
      'Open Agent Studio',
      '—',
      'Your agents',
      'Environments',
      '—',
      'New agent on datalayer.ai',
    ]);
    expect(actionsOf(template)).toContain('new-datalayer-session');
    expect(actionsOf(template)).toContain('stop-local-runtime');
    expect(actionsOf(template)).toContain('sign-out');
    expect(actionsOf(template)).toContain('export-session');
    expect(actionsOf(template)).toContain('open-in-apps');
  });

  it('a session in front while signed out: export, but no agent for it', () => {
    const template = menuTemplate({ ...base, sessionInFront: true });
    expect(labels(menu(template, 'Agent Server')).slice(12, 14)).toEqual([
      'Resume the last session',
      'Export the session…',
    ]);
    expect(actionsOf(template)).not.toContain('open-in-apps');
  });

  it('the developer tools only when allowed', () => {
    expect(
      labels(menu(menuTemplate({ ...base, devTools: true }), 'View'))
    ).toContain('Toggle Developer Tools');
    expect(labels(menu(menuTemplate(base), 'View'))).not.toContain(
      'Toggle Developer Tools'
    );
  });

  it('on macOS the app menu carries About, Sign out and Quit, and File carries no Quit', () => {
    const template = menuTemplate({
      ...base,
      platform: 'darwin',
      signedIn: true,
    });
    expect(labels(template)).toEqual([
      'Datalayer Desktop',
      'File',
      'Edit',
      'View',
      'Agent Ready',
      'Agent Studio',
      'Agent Server',
      'Spaces',
      'Window',
      'Help',
    ]);
    expect(labels(menu(template, 'Datalayer Desktop'))).toEqual([
      'About Datalayer Desktop',
      '—',
      'Sign out',
      '—',
      'Services',
      '—',
      'Hide Datalayer Desktop',
      'Hide Others',
      'Show All',
      '—',
      'Quit',
    ]);
    expect(labels(menu(template, 'File'))).toEqual([
      'Work in a folder…',
      'New session on Datalayer…',
      'Import a session…',
    ]);
    expect(labels(menu(template, 'Help'))).toEqual([
      'Datalayer docs',
      'Report a problem',
      'GitHub',
    ]);
    const signedOut = menuTemplate({ ...base, platform: 'darwin' });
    expect(labels(menu(signedOut, 'Datalayer Desktop'))).not.toContain(
      'Sign out'
    );
  });

  it('signed out, File and Spaces keep the files of this machine and Quit, and every other menu but Help is disabled', () => {
    const template = menuTemplate({
      ...base,
      fileInFront: true,
      localRuntimeRunning: true,
      recentFiles: [{ path: '/home/ada/talk.deck', name: 'talk.deck' }],
    });
    const usable = (entries: MenuEntry[]): string[] =>
      entries.flatMap(e =>
        'type' in e || e.enabled === false ? [] : [e.label]
      );
    // Spaces is listed, created in and opened from with no account.
    expect(usable(menu(template, 'Spaces'))).toEqual([
      'Open Spaces',
      'Cloud spaces',
      'This machine',
      'New document…',
      'New notebook…',
      'New deck…',
      'New spreadsheet…',
      'Open a file…',
      'Open recent',
    ]);
    expect(usable(menu(template, 'File'))).toEqual([
      'Save the file',
      'Save the file as…',
      'Rename the file…',
      'Move the file to the trash',
      'Quit',
    ]);
    // What needs the account is listed, and waits for it.
    expect(
      menu(template, 'File').flatMap(e =>
        !('type' in e) && e.enabled === false ? [e.label] : []
      )
    ).toEqual([
      'Work in a folder…',
      'Import a session…',
      'Stop the local runtime',
    ]);
    expect(enabledOf(template)).toEqual({
      File: true,
      Edit: false,
      View: false,
      'Agent Ready': false,
      'Agent Studio': false,
      'Agent Server': false,
      Spaces: true,
      Help: true,
    });
    // Help's entries are all usable.
    expect(
      menu(template, 'Help').every(e => 'type' in e || e.enabled !== false)
    ).toBe(true);
  });

  it('signed in, every menu is enabled', () => {
    const template = menuTemplate({ ...base, signedIn: true });
    expect(Object.values(enabledOf(template)).every(Boolean)).toBe(true);
    const mac = menuTemplate({ ...base, platform: 'darwin', signedIn: true });
    expect(Object.values(enabledOf(mac)).every(Boolean)).toBe(true);
    expect(
      menu(mac, 'Datalayer Desktop').every(
        e => 'type' in e || e.enabled !== false
      )
    ).toBe(true);
  });

  it('signed out on macOS, the app menu keeps About and Quit, Edit keeps paste, File and Spaces their files, the rest but Help is disabled', () => {
    const template = menuTemplate({ ...base, platform: 'darwin' });
    expect(enabledOf(template)).toEqual({
      'Datalayer Desktop': true,
      File: true,
      Edit: true,
      View: false,
      'Agent Ready': false,
      'Agent Studio': false,
      'Agent Server': false,
      Spaces: true,
      Window: false,
      Help: true,
    });
    const usable = menu(template, 'Datalayer Desktop')
      .filter(e => !('type' in e) && e.enabled !== false)
      .map(e => ('type' in e ? '—' : e.label));
    expect(usable).toEqual(['About Datalayer Desktop', 'Quit']);
  });

  it('the shortcuts are in the menu', () => {
    const file = menu(
      menuTemplate({ ...base, signedIn: true }),
      'File'
    ) as Array<{ label?: string; accelerator?: string }>;
    expect(file.find(e => e.label === 'Work in a folder…')?.accelerator).toBe(
      'CmdOrCtrl+O'
    );
    expect(
      file.find(e => e.label === 'New session on Datalayer…')?.accelerator
    ).toBe('CmdOrCtrl+N');
    const template = menuTemplate({ ...base, sessionInFront: true });
    const shortcut = (of: string, label: string): string | undefined =>
      (
        menu(template, of) as Array<{ label?: string; accelerator?: string }>
      ).find(e => e.label === label)?.accelerator;
    // One shortcut a product; the sections go through the palette.
    expect(shortcut('View', 'Home')).toBe('CmdOrCtrl+1');
    expect(shortcut('Agent Ready', 'Open Agent Ready')).toBe('CmdOrCtrl+2');
    expect(shortcut('Agent Studio', 'Open Agent Studio')).toBe('CmdOrCtrl+3');
    expect(shortcut('Agent Server', 'Open Agent Server')).toBe('CmdOrCtrl+4');
    expect(shortcut('Spaces', 'Open Spaces')).toBe('CmdOrCtrl+5');
    expect(shortcut('Spaces', 'Open a file…')).toBe('CmdOrCtrl+Shift+O');
    expect(shortcut('Spaces', 'This machine')).toBeUndefined();
    expect(shortcut('View', 'Command palette…')).toBe('CmdOrCtrl+K');
    expect(shortcut('View', 'Settings…')).toBe('CmdOrCtrl+,');
    expect(shortcut('View', 'Profile')).toBeUndefined();
    expect(shortcut('Agent Server', 'Resume the last session')).toBe(
      'CmdOrCtrl+Shift+L'
    );
    expect(shortcut('Agent Server', 'Export the session…')).toBe(
      'CmdOrCtrl+Shift+E'
    );
    expect(shortcut('Agent Server', 'Traffic')).toBeUndefined();
  });

  it('no shortcut is given twice', () => {
    const given: string[] = [];
    const walk = (entries: MenuEntry[]): void => {
      for (const entry of entries) {
        if ('type' in entry) {
          continue;
        }
        if (entry.accelerator) {
          given.push(entry.accelerator);
        }
        walk(entry.submenu || []);
      }
    };
    walk(
      menuTemplate({
        ...base,
        signedIn: true,
        sessionInFront: true,
        localRuntimeRunning: true,
      })
    );
    expect(new Set(given).size).toBe(given.length);
  });
});

describe('the wiring', () => {
  it('builds the menu, sends an entry’s action to the renderer, and rebuilds on a change', () => {
    createMenu();
    expect(electron.setApplicationMenu).toHaveBeenCalledTimes(1);
    type Built = {
      label?: string;
      enabled?: boolean;
      submenu?: Built[];
      click?: () => void;
    };
    const file = (electron.built as Built[]).find(m => m.label === 'File')!;
    // Signed out: File first (after the app menu on macOS), then Edit;
    // the disabled menus are the ones the template says (the host's OS).
    const builtLabels = (electron.built as Built[]).map(m => m.label);
    expect(builtLabels.slice(onMac ? 1 : 0, onMac ? 3 : 2)).toEqual([
      'File',
      'Edit',
    ]);
    expect(enabledLabels(electron.built as Built[])).toEqual(
      onMac
        ? ['Datalayer Desktop', 'File', 'Edit', 'Spaces', 'Help']
        : ['File', 'Spaces', 'Help']
    );
    file.submenu!.find(e => e.label === 'Work in a folder…')!.click!();
    expect(electron.send).toHaveBeenCalledWith('menu-action', 'work-in-folder');
    // A product's entry sends its command, the palette's own.
    const server = (electron.built as Built[]).find(
      m => m.label === 'Agent Server'
    )!;
    server.submenu!.find(e => e.label === 'Open approvals')!.click!();
    expect(electron.send).toHaveBeenCalledWith(
      'menu-action',
      'command:open-approvals'
    );
    expect(file.submenu!.map(e => e.label)).not.toContain(
      'Stop the local runtime'
    );
    refreshMenu({ signedIn: true });
    expect(electron.setApplicationMenu).toHaveBeenCalledTimes(2);
    const again = (electron.built as Built[]).find(m => m.label === 'File')!;
    // Signed in: the menu is rebuilt, everything enabled.
    expect((electron.built as Built[]).every(m => m.enabled !== false)).toBe(
      true
    );
    expect(again.submenu!.map(e => e.label)).toContain('Sign out');
    expect(again.submenu!.map(e => e.label)).not.toContain(
      'Stop the local runtime'
    );
    // A local runtime started: the runtimes say so, the menu follows.
    electron.runtimeRunning = true;
    expect(electron.runtimeListeners).toHaveLength(1);
    electron.runtimeListeners[0]();
    expect(electron.setApplicationMenu).toHaveBeenCalledTimes(3);
    const running = (electron.built as Built[]).find(m => m.label === 'File')!;
    expect(running.submenu!.map(e => e.label)).toContain(
      'Stop the local runtime'
    );
    const help = (electron.built as Built[]).find(m => m.label === 'Help')!;
    help.submenu!.find(e => e.label === 'Report a problem')!.click!();
    expect(electron.openExternal).toHaveBeenCalledWith(HELP_URLS.report);
  });
});

describe('signing out rebuilds the menu disabled', () => {
  it('refreshMenu with signedIn false greys all but File, Spaces and Help again', () => {
    refreshMenu({ signedIn: true });
    refreshMenu({ signedIn: false });
    type Built = { label?: string; enabled?: boolean };
    expect(enabledLabels(electron.built as Built[])).toEqual(
      onMac
        ? ['Datalayer Desktop', 'File', 'Edit', 'Spaces', 'Help']
        : ['File', 'Spaces', 'Help']
    );
  });
});

describe('the files of this machine in the File and Spaces menus', () => {
  it('offers Save and Save as… only while a file is in front', () => {
    const none = labels(
      menu(menuTemplate({ ...base, signedIn: true }), 'File')
    );
    expect(none).not.toContain('Save the file');
    const front = menu(
      menuTemplate({ ...base, signedIn: true, fileInFront: true }),
      'File'
    );
    expect(labels(front)).toEqual(
      expect.arrayContaining([
        'Save the file',
        'Save the file as…',
        'Rename the file…',
        'Move the file to the trash',
      ])
    );
    expect(none).not.toContain('Rename the file…');
    expect(none).not.toContain('Move the file to the trash');
    const save = front.find(e => !('type' in e) && e.label === 'Save the file');
    expect(save).toMatchObject({
      action: 'command:save-file',
      accelerator: 'CmdOrCtrl+S',
    });
    expect(commandOfAction('command:save-file')?.run).toEqual({
      kind: 'files',
      action: { act: 'save' },
    });
  });

  it('lists the recent files under Open recent, each opened by its path', () => {
    expect(
      labels(menu(menuTemplate({ ...base, signedIn: true }), 'Spaces'))
    ).not.toContain('Open recent');
    const file = menu(
      menuTemplate({
        ...base,
        signedIn: true,
        recentFiles: [
          { path: '/home/ada/talk.deck', name: 'talk.deck' },
          { path: '/home/ada/notes.docs', name: 'notes.docs' },
        ],
      }),
      'Spaces'
    );
    expect(menu(file, 'Open recent')).toEqual([
      { label: 'talk.deck', openFile: '/home/ada/talk.deck' },
      { label: 'notes.docs', openFile: '/home/ada/notes.docs' },
    ]);
  });

  it('asks the page to open a recent file when its entry is clicked, and follows the list', () => {
    electron.recent = [{ path: '/home/ada/talk.deck', name: 'talk.deck' }];
    refreshMenu({ signedIn: true });
    const built = electron.built as Array<{
      label?: string;
      submenu?: Array<{
        label?: string;
        submenu?: Array<{ label?: string; click?: () => void }>;
      }>;
    }>;
    const recent = built
      .find(m => m.label === 'Spaces')
      ?.submenu?.find(m => m.label === 'Open recent');
    recent?.submenu?.[0].click?.();
    expect(electron.askedFiles).toEqual(['/home/ada/talk.deck']);
    expect(electron.recentListeners.length).toBeGreaterThan(0);
    electron.recent = [];
    refreshMenu({ signedIn: false });
  });
});
