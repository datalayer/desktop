/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Every action of the app by name — the command palette's list and the
 * product menus', from one place: each product opened, its actions, its
 * sections, what stays on the web, signing out; found by what is typed;
 * named by the menu as `command:<id>`.
 */

import { describe, expect, it } from 'vitest';
import {
  allCommands,
  commandAction,
  commandOf,
  commandOfAction,
  commandRank,
  matchCommands,
  PALETTE_ACCELERATOR,
  runsSignedOut,
  shortcutSaid,
} from '../commands';

const titles = (query: string): string[] =>
  matchCommands(allCommands(), query).map(command => command.title);

describe('the commands', () => {
  it('are every product, action, section and web page, then sign out', () => {
    expect(allCommands().map(command => command.title)).toEqual([
      'Go to Home',
      'Profile',
      'Settings',
      'Open Agent Ready',
      'Audit a website…',
      'Agent Ready: Audit',
      'Agent Ready: Past audits',
      'Agent Ready: Files on datalayer.ai',
      'Agent Ready: Journeys on datalayer.ai',
      'Agent Ready: Evaluations on datalayer.ai',
      'Agent Ready: Compare on datalayer.ai',
      'Agent Ready: Monitoring on datalayer.ai',
      'Open Agent Studio',
      'New agent on datalayer.ai',
      'Agent Studio: Your agents',
      'Agent Studio: Environments',
      'Open Agent Server',
      'Work in a folder…',
      'New session on Datalayer…',
      'Import a session…',
      'Open the last session',
      'Add a website…',
      'Open approvals',
      'Agent Server: Traffic',
      'Agent Server: Running agents',
      'Agent Server: Sessions',
      'Agent Server: Websites',
      'Agent Server: Actions',
      'Agent Server: Permissions',
      'Agent Server: Approvals',
      'Agent Server: Pages on datalayer.ai',
      'Agent Server: Activity on datalayer.ai',
      'Agent Server: Playground on datalayer.ai',
      'Agent Server: Sources on datalayer.ai',
      'Agent Server: API on datalayer.ai',
      'Agent Server: Connect on datalayer.ai',
      'Open Spaces',
      'New document…',
      'New notebook…',
      'New spreadsheet…',
      'New deck…',
      'New board…',
      'Open a file…',
      'Save the file',
      'Save the file as…',
      'Rename the file…',
      'Move the file to the trash',
      'Spaces: Cloud spaces',
      'Spaces: This machine',
      'Sign out',
    ]);
  });

  it('reach the person’s account by name: Profile, and Settings with its shortcut', () => {
    expect(commandOf('go-home-profile')?.run).toEqual({
      kind: 'go',
      place: 'home/profile',
    });
    const settings = commandOf('go-home-settings');
    expect(settings?.run).toEqual({ kind: 'go', place: 'home/settings' });
    expect(settings?.accelerator).toBe('CmdOrCtrl+,');
    expect(shortcutSaid('CmdOrCtrl+,', true)).toBe('⌘,');
    expect(titles('settings')[0]).toBe('Settings');
    expect(titles('profile')[0]).toBe('Profile');
    expect(titles('preferences')).toContain('Settings');
  });

  it('create, open and save the files of this machine', () => {
    expect(commandOf('new-deck-file')?.run).toEqual({
      kind: 'files',
      action: { act: 'new', file: 'deck' },
    });
    expect(commandOf('new-cells-file')?.run).toEqual({
      kind: 'files',
      action: { act: 'new', file: 'cells' },
    });
    expect(commandOf('new-docs-file')?.run).toEqual({
      kind: 'files',
      action: { act: 'new', file: 'docs' },
    });
    expect(commandOf('open-file')).toMatchObject({
      accelerator: 'CmdOrCtrl+Shift+O',
      run: { kind: 'files', action: { act: 'open' } },
    });
    expect(commandOf('save-file')).toMatchObject({
      accelerator: 'CmdOrCtrl+S',
      run: { kind: 'files', action: { act: 'save' } },
    });
    expect(commandOf('save-file-as')?.run).toEqual({
      kind: 'files',
      action: { act: 'save-as' },
    });
    expect(commandOf('rename-file')?.run).toEqual({
      kind: 'files',
      action: { act: 'rename' },
    });
    expect(commandOf('trash-file')?.run).toEqual({
      kind: 'files',
      action: { act: 'trash' },
    });
    expect(titles('delete')).toContain('Move the file to the trash');
    expect(titles('spreadsheet')[0]).toBe('New spreadsheet…');
    expect(titles('deck')).toContain('New deck…');
  });

  it('have one id each, and no shortcut given twice', () => {
    const commands = allCommands();
    expect(new Set(commands.map(command => command.id)).size).toBe(
      commands.length
    );
    const shortcuts = commands.flatMap(command =>
      command.accelerator ? [command.accelerator] : []
    );
    expect(new Set(shortcuts).size).toBe(shortcuts.length);
    expect(shortcuts).not.toContain(PALETTE_ACCELERATOR);
  });

  it('say what running each does', () => {
    expect(commandOf('audit-website')?.run).toEqual({
      kind: 'go',
      place: 'ready/audit',
      intent: 'audit-website',
    });
    expect(commandOf('add-website')?.run).toEqual({
      kind: 'go',
      place: 'server/websites',
      intent: 'add-website',
    });
    expect(commandOf('open-approvals')?.run).toEqual({
      kind: 'go',
      place: 'server/approvals',
    });
    expect(commandOf('open-server')?.run).toEqual({
      kind: 'product',
      product: 'server',
    });
    expect(commandOf('new-agent')?.run).toEqual({
      kind: 'web',
      path: '/studio',
    });
    expect(commandOf('work-in-folder')?.run).toEqual({
      kind: 'sessions',
      action: 'work-in-folder',
    });
    expect(commandOf('sign-out')?.run).toEqual({ kind: 'sign-out' });
    expect(commandOf('show-sessions')).toBeUndefined();
  });

  it('keep every session and running-agent command, under Agent Server and no longer Agent Studio', () => {
    for (const id of [
      'work-in-folder',
      'new-datalayer-session',
      'import-session',
      'resume-last-session',
      'go-server-sessions',
      'go-server-runtimes',
    ]) {
      expect(commandOf(id)?.product).toBe('server');
    }
    expect(commandOf('go-server-sessions')?.run).toEqual({
      kind: 'go',
      place: 'server/sessions',
    });
    expect(commandOf('go-server-runtimes')?.run).toEqual({
      kind: 'go',
      place: 'server/runtimes',
    });
    // The shortcuts stay the ones they were.
    expect(commandOf('work-in-folder')?.accelerator).toBe('CmdOrCtrl+O');
    expect(commandOf('new-datalayer-session')?.accelerator).toBe('CmdOrCtrl+N');
    expect(commandOf('resume-last-session')?.accelerator).toBe(
      'CmdOrCtrl+Shift+L'
    );
    // No way in from the old place.
    expect(commandOf('go-studio-sessions')).toBeUndefined();
    expect(commandOf('go-studio-runtimes')).toBeUndefined();
  });

  it('are what the menu bar sends, by id', () => {
    expect(commandAction('open-approvals')).toBe('command:open-approvals');
    expect(commandOfAction('command:open-approvals')?.title).toBe(
      'Open approvals'
    );
    expect(commandOfAction('command:nothing')).toBeUndefined();
  });

  it('are what the File and Agent Server menus send bare, so the Sessions page is brought forward', () => {
    for (const action of [
      'work-in-folder',
      'new-datalayer-session',
      'import-session',
      'resume-last-session',
    ]) {
      expect(commandOfAction(action)?.run).toEqual({
        kind: 'sessions',
        action,
      });
    }
    // The entries that act on the session in front stay the page's own.
    for (const action of [
      'export-session',
      'open-in-apps',
      'stop-local-runtime',
      'command-palette',
    ]) {
      expect(commandOfAction(action)).toBeUndefined();
    }
  });
});

describe('with nobody signed in', () => {
  it('runs, signed out, the commands on the files of this machine, the one that opens Spaces and the one that goes to This machine, and no other', () => {
    expect(
      allCommands()
        .filter(runsSignedOut)
        .map(command => command.id)
    ).toEqual([
      'open-spaces',
      'new-docs-file',
      'new-ipynb-file',
      'new-cells-file',
      'new-deck-file',
      'new-board-file',
      'open-file',
      'save-file',
      'save-file-as',
      'rename-file',
      'trash-file',
      'go-spaces-local',
    ]);
  });

  it('says of every command whether it runs with nobody signed in', () => {
    // `on`: runs signed out. `off`: waits for the sign-in.
    expect(
      allCommands().map(
        command => `${runsSignedOut(command) ? 'on ' : 'off'} ${command.id}`
      )
    ).toEqual([
      'off open-home',
      'off go-home-profile',
      'off go-home-settings',
      'off open-ready',
      'off audit-website',
      'off go-ready-audit',
      'off go-ready-past',
      'off web-ready-files',
      'off web-ready-journeys',
      'off web-ready-evaluations',
      'off web-ready-compare',
      'off web-ready-monitoring',
      'off open-studio',
      'off new-agent',
      'off go-studio-agents',
      'off go-studio-environments',
      'off open-server',
      'off work-in-folder',
      'off new-datalayer-session',
      'off import-session',
      'off resume-last-session',
      'off add-website',
      'off open-approvals',
      'off go-server-traffic',
      'off go-server-runtimes',
      'off go-server-sessions',
      'off go-server-websites',
      'off go-server-actions',
      'off go-server-permissions',
      'off go-server-approvals',
      'off web-server-pages',
      'off web-server-activity',
      'off web-server-playground',
      'off web-server-sources',
      'off web-server-api',
      'off web-server-connect',
      'on  open-spaces',
      'on  new-docs-file',
      'on  new-ipynb-file',
      'on  new-cells-file',
      'on  new-deck-file',
      'on  new-board-file',
      'on  open-file',
      'on  save-file',
      'on  save-file-as',
      'on  rename-file',
      'on  trash-file',
      'off go-spaces-cloud',
      'on  go-spaces-local',
      'off sign-out',
    ]);
  });
});

describe('Spaces', () => {
  it('is opened on ⌘5, and each of its sections gone to', () => {
    expect(commandOf('open-spaces')).toMatchObject({
      title: 'Open Spaces',
      accelerator: 'CmdOrCtrl+5',
      run: { kind: 'product', product: 'spaces' },
    });
    expect(commandOf('go-spaces-cloud')?.run).toEqual({
      kind: 'go',
      place: 'spaces/cloud',
    });
    expect(commandOf('go-spaces-local')?.run).toEqual({
      kind: 'go',
      place: 'spaces/local',
    });
    expect(commandOf('go-studio-spaces')).toBeUndefined();
  });

  it('holds every command on the files of this machine', () => {
    expect(
      allCommands()
        .filter(command => command.run.kind === 'files')
        .map(command => command.product)
    ).toEqual(Array(10).fill('spaces'));
  });
});

describe('what is typed', () => {
  it('lists every command, in its own order, when nothing is', () => {
    expect(titles('')).toEqual(allCommands().map(command => command.title));
    expect(titles('   ')).toHaveLength(allCommands().length);
  });

  it('finds a command by the beginning of its words, the title first', () => {
    expect(titles('audit')[0]).toBe('Audit a website…');
    expect(titles('appr')).toEqual([
      'Open approvals',
      'Agent Server: Approvals',
    ]);
    expect(titles('add web')).toEqual(['Add a website…']);
    expect(titles('new agent')[0]).toBe('New agent on datalayer.ai');
  });

  it('finds a command by another word for it, after the titles', () => {
    expect(titles('waiting')).toContain('Open approvals');
    expect(titles('dns')).toEqual(['Add a website…']);
    expect(titles('log out')).toEqual(['Sign out']);
    const sessions = titles('session');
    expect(sessions.indexOf('New session on Datalayer…')).toBeLessThan(
      sessions.indexOf('Work in a folder…')
    );
  });

  it('needs every word typed, and finds nothing for none', () => {
    expect(titles('server traffic')).toEqual(['Agent Server: Traffic']);
    expect(titles('traffic nonsense')).toEqual([]);
    expect(commandRank(allCommands()[0], 'zzz')).toBeNull();
  });
});

describe('a shortcut', () => {
  it('is written the Mac’s way or the others’', () => {
    expect(shortcutSaid('CmdOrCtrl+K', true)).toBe('⌘K');
    expect(shortcutSaid('CmdOrCtrl+K', false)).toBe('Ctrl+K');
    expect(shortcutSaid('CmdOrCtrl+Shift+L', true)).toBe('⌘⇧L');
    expect(shortcutSaid('CmdOrCtrl+Shift+L', false)).toBe('Ctrl+Shift+L');
  });
});
