/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The app menu: it says what the app can do. *File → Work
 * in a folder…*, *New session on Datalayer…*, *Import a session…*, *Save*,
 * *Save as…*, *Rename…* and *Move to the trash* while a file of this
 * machine is in front, *Stop the local runtime*; *View → Home*, *Command
 * palette…* and the developer tools; then one menu per product, as the
 * header's switch has them — *Agent Ready* (open it, *Audit a website…*,
 * its sections), *Agent Studio* (open it, its sections, *New agent on
 * datalayer.ai*), *Agent Server* (open it, *Open approvals*, *Add a
 * website…*, its sections — the running agents and Sessions among them —
 * *Resume the last session*, *Export the session…*, *Show the session's
 * agent*) and *Spaces* (open it, *Cloud spaces*, *This machine*, a new
 * document, notebook, deck or spreadsheet on this machine, *Open a
 * file…*, *Open recent*) — each ending with what it keeps *On
 * datalayer.ai*; *Help → Datalayer docs*, *Report a problem*; *Sign out*.
 *
 * One shortcut per product (⌘1 Home, ⌘2 Agent Ready, ⌘3 Agent Studio, ⌘4
 * Agent Server, ⌘5 Spaces) and one for the palette (⌘K): a section is
 * reached through its menu or the palette. The products' entries are the
 * commands of `shared/commands.ts` — the same list the palette shows —
 * each sent to the renderer as `command:<id>`.
 *
 * `menuTemplate` is pure: the entries from the state, each with its
 * `when` applied (signed out: no session on Datalayer and no sign-out; no
 * local runtime: no stop; no session in front: no export, no agent shown
 * for it). File, Edit, View, the four products (and Window on macOS),
 * Help; on macOS the app's own menu stays first, as the OS puts it. Signed
 * out, File and Spaces keep what they do with the files of this machine
 * (and Quit), and every other menu but Help is disabled (see
 * `signedOutTemplate`).
 * `createMenu` and `refreshMenu` build Electron's menu from it; an entry
 * with an `action` sends it to the renderer as `menu-action`, which
 * already listens.
 *
 * @module main/app/menu-manager
 */

import { app, Menu, shell } from 'electron';
import { shouldEnableDevTools } from './environment';
import { createAboutDialog } from '../dialogs/about/about-dialog';
import { getMainWindow } from './window-manager';
import { EXTERNAL_URLS } from '../config/constants';
import { anyLocalRuntime, localRuntimes } from '../services/local-runtime';
import { askOpenFile, localFiles } from '../services/local-files';
import { ARTIFACT_FACTS, ARTIFACT_KINDS } from '../../shared/artifacts';
import type { MenuActionId } from '../../shared/types/shell.types';
import {
  commandAction,
  commandOf,
  commandOfAction,
  PALETTE_ACCELERATOR,
  runsSignedOut,
} from '../../shared/commands';
import {
  type ProductKey,
  productOf,
  SECTIONS,
  WEB_LINKS,
} from '../../shared/navigation';

/** What the menu is built from. */
export interface MenuState {
  /** `process.platform`. */
  platform: NodeJS.Platform;
  /** The app's name, for the macOS app menu. */
  appName: string;
  /** The person is signed in to Datalayer. */
  signedIn: boolean;
  /** A local runtime (`agent run local:`) of the app is running. */
  localRuntimeRunning: boolean;
  /** A session is open in the chat. */
  sessionInFront: boolean;
  /** A deck, a spreadsheet or a document of this machine is in front. */
  fileInFront: boolean;
  /** The files opened or saved lately, the newest first: path and name. */
  recentFiles: readonly { path: string; name: string }[];
  /** The developer tools are allowed. */
  devTools: boolean;
}

/** What the menu does when an entry is clicked, beside an `action` or a `role`. */
export type MenuClick =
  'about' | 'quit' | 'docs' | 'report' | 'github' | 'learn-more';

/** One entry of the template: pure, with no Electron in it. */
export type MenuEntry =
  | { type: 'separator' }
  | {
      label: string;
      /** Sent to the renderer as `menu-action`. */
      action?: MenuActionId;
      /** Electron's own behaviour. */
      role?: string;
      /** What the main process does itself. */
      click?: MenuClick;
      /** A file of this machine the main process asks the page to open, by its path. */
      openFile?: string;
      accelerator?: string;
      /** False greys the entry out (and, on a top-level menu, all of it). */
      enabled?: boolean;
      submenu?: MenuEntry[];
    };

/** Where the Help entries go. */
export const HELP_URLS = {
  docs: 'https://datalayer.ai/docs',
  report: 'https://github.com/datalayer/desktop/issues/new',
} as const;

function fileMenu(state: MenuState): MenuEntry {
  const entries: MenuEntry[] = [
    {
      label: 'Work in a folder…',
      action: 'work-in-folder',
      accelerator: 'CmdOrCtrl+O',
    },
  ];
  if (state.signedIn) {
    entries.push({
      label: 'New session on Datalayer…',
      action: 'new-datalayer-session',
      accelerator: 'CmdOrCtrl+N',
    });
  }
  entries.push({ label: 'Import a session…', action: 'import-session' });
  if (state.fileInFront) {
    entries.push(
      { type: 'separator' },
      commandEntry('save-file'),
      commandEntry('save-file-as'),
      commandEntry('rename-file'),
      commandEntry('trash-file')
    );
  }
  if (state.localRuntimeRunning) {
    entries.push(
      { type: 'separator' },
      { label: 'Stop the local runtime', action: 'stop-local-runtime' }
    );
  }
  if (state.platform !== 'darwin') {
    entries.push({ type: 'separator' });
    if (state.signedIn) {
      entries.push({ label: 'Sign out', action: 'sign-out' });
    }
    entries.push({ label: 'Quit', click: 'quit', accelerator: 'Ctrl+Q' });
  }
  return { label: 'File', submenu: entries };
}

function editMenu(state: MenuState): MenuEntry {
  const entries: MenuEntry[] = [
    { label: 'Undo', role: 'undo' },
    { label: 'Redo', role: 'redo' },
    { type: 'separator' },
    { label: 'Cut', role: 'cut' },
    { label: 'Copy', role: 'copy' },
    { label: 'Paste', role: 'paste' },
  ];
  if (state.platform === 'darwin') {
    entries.push(
      { label: 'Paste and Match Style', role: 'pasteAndMatchStyle' },
      { label: 'Delete', role: 'delete' },
      { label: 'Select All', role: 'selectAll' },
      { type: 'separator' },
      {
        label: 'Speech',
        submenu: [
          { label: 'Start Speaking', role: 'startSpeaking' },
          { label: 'Stop Speaking', role: 'stopSpeaking' },
        ],
      }
    );
  } else {
    entries.push(
      { label: 'Delete', role: 'delete' },
      { label: 'Select All', role: 'selectAll' }
    );
  }
  return { label: 'Edit', submenu: entries };
}

/** The entry of the menu bar for a command: its title, its shortcut, `command:<id>` sent. */
function commandEntry(id: string, label?: string): MenuEntry {
  const command = commandOf(id);
  if (!command) {
    throw new Error(`The menu names a command the app has not: ${id}.`);
  }
  return {
    label: label ?? command.title,
    action: commandAction(id),
    ...(command.accelerator ? { accelerator: command.accelerator } : {}),
  };
}

/** A product's sections, each a command that goes to it. */
function sectionEntries(product: ProductKey, skip: string[] = []): MenuEntry[] {
  return SECTIONS[product]
    .filter(section => !skip.includes(section.place))
    .map(section =>
      commandEntry(`go-${section.place.replace('/', '-')}`, section.label)
    );
}

/** What a product keeps on the web, under one entry. */
function webEntry(product: ProductKey, skip: string[] = []): MenuEntry[] {
  const links = WEB_LINKS[product].filter(link => !skip.includes(link.key));
  return links.length === 0
    ? []
    : [
        { type: 'separator' },
        {
          label: 'On datalayer.ai',
          submenu: links.map(link =>
            commandEntry(`web-${product}-${link.key}`, link.label)
          ),
        },
      ];
}

function agentReadyMenu(): MenuEntry {
  return {
    label: productOf('ready').label,
    submenu: [
      commandEntry('open-ready'),
      { type: 'separator' },
      commandEntry('audit-website'),
      ...sectionEntries('ready', ['ready/audit']),
      ...webEntry('ready'),
    ],
  };
}

function agentStudioMenu(): MenuEntry {
  const entries: MenuEntry[] = [
    commandEntry('open-studio'),
    { type: 'separator' },
    ...sectionEntries('studio'),
    { type: 'separator' },
    commandEntry('new-agent'),
  ];
  return { label: productOf('studio').label, submenu: entries };
}

function agentServerMenu(state: MenuState): MenuEntry {
  const entries: MenuEntry[] = [
    commandEntry('open-server'),
    { type: 'separator' },
    commandEntry('open-approvals'),
    commandEntry('add-website'),
    { type: 'separator' },
    ...sectionEntries('server', ['server/approvals']),
    { type: 'separator' },
    {
      label: 'Resume the last session',
      action: 'resume-last-session',
      accelerator: 'CmdOrCtrl+Shift+L',
    },
  ];
  if (state.sessionInFront) {
    entries.push({
      label: 'Export the session…',
      action: 'export-session',
      accelerator: 'CmdOrCtrl+Shift+E',
    });
    if (state.signedIn) {
      entries.push({
        label: 'Show the session’s agent',
        action: 'open-in-apps',
      });
    }
  }
  entries.push(...webEntry('server'));
  return { label: productOf('server').label, submenu: entries };
}

function spacesMenu(state: MenuState): MenuEntry {
  const entries: MenuEntry[] = [
    commandEntry('open-spaces'),
    { type: 'separator' },
    ...sectionEntries('spaces'),
    { type: 'separator' },
    // A new file of this machine, of each kind Spaces lists.
    ...ARTIFACT_KINDS.map(kind =>
      commandEntry(`new-${ARTIFACT_FACTS[kind].file}-file`)
    ),
    commandEntry('open-file'),
  ];
  if (state.recentFiles.length > 0) {
    entries.push({
      label: 'Open recent',
      submenu: state.recentFiles.map(file => ({
        label: file.name,
        openFile: file.path,
      })),
    });
  }
  return { label: productOf('spaces').label, submenu: entries };
}

function viewMenu(state: MenuState): MenuEntry {
  const entries: MenuEntry[] = [
    commandEntry('open-home', 'Home'),
    commandEntry('go-home-profile', 'Profile'),
    commandEntry('go-home-settings', 'Settings…'),
    {
      label: 'Command palette…',
      action: 'command-palette',
      accelerator: PALETTE_ACCELERATOR,
    },
    { type: 'separator' },
    { label: 'Reload', role: 'reload' },
    { label: 'Force Reload', role: 'forceReload' },
  ];
  if (state.devTools) {
    entries.push({ label: 'Toggle Developer Tools', role: 'toggleDevTools' });
  }
  entries.push(
    { type: 'separator' },
    { label: 'Actual Size', role: 'resetZoom' },
    { label: 'Zoom In', role: 'zoomIn' },
    { label: 'Zoom Out', role: 'zoomOut' },
    { type: 'separator' },
    { label: 'Toggle Fullscreen', role: 'togglefullscreen' }
  );
  return { label: 'View', submenu: entries };
}

function windowMenu(): MenuEntry {
  return {
    label: 'Window',
    submenu: [
      { label: 'Minimize', role: 'minimize' },
      { label: 'Close', role: 'close' },
      { type: 'separator' },
      { label: 'Bring All to Front', role: 'front' },
    ],
  };
}

function helpMenu(state: MenuState): MenuEntry {
  const entries: MenuEntry[] = [
    { label: 'Datalayer docs', click: 'docs' },
    { label: 'Report a problem', click: 'report' },
    { label: 'GitHub', click: 'github' },
  ];
  if (state.platform !== 'darwin') {
    entries.push(
      { type: 'separator' },
      { label: `About ${state.appName}`, click: 'about' }
    );
  }
  return { label: 'Help', submenu: entries };
}

function appMenu(state: MenuState): MenuEntry {
  const entries: MenuEntry[] = [
    { label: `About ${state.appName}`, click: 'about' },
    { type: 'separator' },
  ];
  if (state.signedIn) {
    entries.push(
      { label: 'Sign out', action: 'sign-out' },
      { type: 'separator' }
    );
  }
  entries.push(
    { label: 'Services', role: 'services', submenu: [] },
    { type: 'separator' },
    { label: `Hide ${state.appName}`, role: 'hide' },
    { label: 'Hide Others', role: 'hideOthers' },
    { label: 'Show All', role: 'unhide' },
    { type: 'separator' },
    { label: 'Quit', click: 'quit', accelerator: 'Command+Q' }
  );
  return { label: state.appName, submenu: entries };
}

/**
 * The menu's template from the state: pure.
 *
 * @param state - What the app is showing and can do.
 *
 * @returns The top-level menus with their entries.
 */
export function menuTemplate(state: MenuState): MenuEntry[] {
  const template =
    state.platform === 'darwin'
      ? [
          appMenu(state),
          fileMenu(state),
          editMenu(state),
          viewMenu(state),
          agentReadyMenu(),
          agentStudioMenu(),
          agentServerMenu(state),
          spacesMenu(state),
          windowMenu(),
          helpMenu(state),
        ]
      : [
          fileMenu(state),
          editMenu(state),
          viewMenu(state),
          agentReadyMenu(),
          agentStudioMenu(),
          agentServerMenu(state),
          spacesMenu(state),
          helpMenu(state),
        ];
  return state.signedIn ? template : signedOutTemplate(template, state);
}

/** The app menu's entries that stay enabled when signed out on macOS. */
const SIGNED_OUT_APP_CLICKS: ReadonlySet<MenuClick> = new Set([
  'about',
  'quit',
]);

/**
 * Whether an entry of File or of Spaces is usable signed out: a command on
 * the files of this machine or one that opens Spaces, the recent files,
 * Quit.
 */
function usableSignedOut(item: MenuEntry): boolean {
  if ('type' in item) {
    return true;
  }
  if (item.submenu) {
    return item.submenu.every(usableSignedOut);
  }
  if (item.openFile || item.click === 'quit') {
    return true;
  }
  const command = item.action ? commandOfAction(item.action) : undefined;
  return command !== undefined && runsSignedOut(command);
}

/**
 * Signed out, Help is enabled, and File and Spaces for what needs no
 * account: the files of this machine are listed, created, opened and saved
 * (their other entries are disabled one by one). The app does nothing else
 * for the person
 * before they sign in. Two exceptions the OS asks for on macOS: the app
 * menu keeps About and Quit (the OS needs Quit there, and Command+Q only
 * works through it), and Edit stays enabled, because macOS routes
 * Command+C / Command+V through the Edit menu, and the Login page's fields
 * need paste.
 */
function signedOutTemplate(
  template: MenuEntry[],
  state: MenuState
): MenuEntry[] {
  const darwin = state.platform === 'darwin';
  return template.map(entry => {
    if ('type' in entry || entry.label === 'Help') {
      return entry;
    }
    if (darwin && entry.label === state.appName) {
      return {
        ...entry,
        submenu: (entry.submenu || []).map(item =>
          'type' in item ||
          (item.click && SIGNED_OUT_APP_CLICKS.has(item.click))
            ? item
            : { ...item, enabled: false }
        ),
      };
    }
    if (darwin && entry.label === 'Edit') {
      return entry;
    }
    if (entry.label === 'File' || entry.label === productOf('spaces').label) {
      return {
        ...entry,
        submenu: (entry.submenu || []).map(item =>
          usableSignedOut(item) ? item : { ...item, enabled: false }
        ),
      };
    }
    return { ...entry, enabled: false };
  });
}

/**
 * The actions a template carries, in order (for the tests: what the
 * renderer may be sent).
 *
 * @param entries - A template.
 *
 * @returns The action ids.
 */
export function actionsOf(entries: MenuEntry[]): MenuActionId[] {
  const found: MenuActionId[] = [];
  for (const entry of entries) {
    if ('type' in entry) {
      continue;
    }
    if (entry.action) {
      found.push(entry.action);
    }
    if (entry.submenu) {
      found.push(...actionsOf(entry.submenu));
    }
  }
  return found;
}

// --- the wiring ------------------------------------------------------------

/** The state the menu was last built from. */
let state: MenuState | null = null;

/** Whether the menu follows the local runtimes yet. */
let followingRuntimes = false;

/**
 * The state now: what was last said of sign-in and the session in front,
 * and whether a local runtime runs, asked each time
 * (`anyLocalRuntime`).
 */
function currentState(): MenuState {
  if (!state) {
    state = {
      platform: process.platform,
      appName: app.getName(),
      signedIn: false,
      localRuntimeRunning: false,
      sessionInFront: false,
      fileInFront: false,
      recentFiles: [],
      devTools: shouldEnableDevTools(),
    };
  }
  state = {
    ...state,
    localRuntimeRunning: anyLocalRuntime(),
    recentFiles: localFiles
      .recent()
      .map(file => ({ path: file.path, name: file.name })),
  };
  return state;
}

function clicked(click: MenuClick): void {
  switch (click) {
    case 'about':
      createAboutDialog();
      return;
    case 'quit':
      app.quit();
      return;
    case 'docs':
      shell.openExternal(HELP_URLS.docs);
      return;
    case 'report':
      shell.openExternal(HELP_URLS.report);
      return;
    case 'github':
      shell.openExternal(EXTERNAL_URLS.GITHUB);
      return;
    case 'learn-more':
      shell.openExternal(EXTERNAL_URLS.LEARN_MORE);
      return;
  }
}

function sendAction(action: MenuActionId): void {
  const mainWindow = getMainWindow();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('menu-action', action);
  }
}

function electronEntry(entry: MenuEntry): Electron.MenuItemConstructorOptions {
  if ('type' in entry) {
    return { type: 'separator' };
  }
  const built: Electron.MenuItemConstructorOptions = { label: entry.label };
  if (entry.role) {
    built.role = entry.role as Electron.MenuItemConstructorOptions['role'];
  }
  if (entry.accelerator) {
    built.accelerator = entry.accelerator;
  }
  if (entry.enabled === false) {
    built.enabled = false;
  }
  if (entry.action) {
    const action = entry.action;
    built.click = () => sendAction(action);
  } else if (entry.click) {
    const click = entry.click;
    built.click = () => clicked(click);
  } else if (entry.openFile) {
    const path = entry.openFile;
    built.click = () => askOpenFile(path);
  }
  if (entry.submenu) {
    built.submenu = entry.submenu.map(electronEntry);
  }
  return built;
}

/**
 * Builds the application menu from the current state.
 */
export function createMenu(): void {
  if (!followingRuntimes) {
    // A runtime started or stopped shows or hides its stop.
    followingRuntimes = true;
    localRuntimes.onChange(() => createMenu());
    // A file opened or saved is listed under Open recent.
    localFiles.onRecentChanged(() => createMenu());
  }
  const menu = Menu.buildFromTemplate(
    menuTemplate(currentState()).map(electronEntry)
  );
  Menu.setApplicationMenu(menu);
}

/**
 * Rebuilds the menu with part of the state changed: sign-in and sign-out,
 * a session or a file in front; a local runtime started or stopped
 * is read from the runtimes themselves, the recent files from their store.
 *
 * @param changed - The part that changed.
 */
export function refreshMenu(
  changed: Partial<
    Pick<MenuState, 'signedIn' | 'sessionInFront' | 'fileInFront'>
  >
): void {
  state = { ...currentState(), ...changed };
  createMenu();
}
