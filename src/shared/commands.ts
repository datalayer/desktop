/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Every action of the app by name: what the command palette (⌘K / Ctrl+K)
 * lists and what the product menus of the menu bar offer, from one list —
 * a section to go to, a product action (*Audit a website*, *Add a
 * website*, *Open approvals*, *New agent*), a session started, a file of
 * this machine created, opened or saved (Spaces' commands), a page that
 * stays on the web. An entry of the menu bar sends `command:<id>`; the
 * palette runs the same command.
 *
 * Pure: no Electron, no React. What a command does is one of a few things
 * ({@link CommandRun}); the renderer does it.
 *
 * @module shared/commands
 */

import {
  ACCOUNT_PLACES,
  LOCAL_FILES_PLACE,
  type PlaceId,
  PRODUCT_KEYS,
  type ProductKey,
  productOf,
  SECTIONS,
  SETTINGS_PLACE,
  WEB_LINKS,
} from './navigation';
import { ARTIFACT_FACTS, ARTIFACT_KINDS } from './artifacts';
import { FILE_KIND_FACTS, type FileKind, FILES_WORDS } from './files';

/** What a page is asked to do once it shows: put the caret where the person types. */
export type Intent = 'audit-website' | 'add-website';

/** What running a command does. */
export type CommandRun =
  | { kind: 'go'; place: PlaceId; intent?: Intent }
  /** Opens a product where the person left it. */
  | { kind: 'product'; product: ProductKey }
  /** One of the Sessions page's own actions, as the menu sends them. */
  | { kind: 'sessions'; action: SessionsAction }
  /** A file of this machine: created, opened, saved, renamed, deleted. */
  | { kind: 'files'; action: FilesAction }
  /** A page of datalayer.ai, by its path. */
  | { kind: 'web'; path: string }
  | { kind: 'sign-out' };

/** The Sessions page's actions a command starts. */
export type SessionsAction =
  | 'work-in-folder'
  | 'new-datalayer-session'
  | 'import-session'
  | 'resume-last-session';

/** What a command does with the files of this machine. */
export type FilesAction =
  | { act: 'new'; file: FileKind }
  | { act: 'open' }
  | { act: 'save' }
  | { act: 'save-as' }
  /** The file in front, renamed in its folder. */
  | { act: 'rename' }
  /** The file in front, moved to the trash. */
  | { act: 'trash' };

/** One command. */
export interface Command {
  id: string;
  /** What the palette and the menu call it. */
  title: string;
  /** The product it belongs to, for the palette's groups and the menu it is in. */
  product: ProductKey;
  /** More words it is found by. */
  keywords: string;
  /** Its shortcut, when it has one. */
  accelerator?: string;
  run: CommandRun;
}

const ACTIONS: readonly Command[] = [
  {
    id: 'audit-website',
    title: 'Audit a website…',
    product: 'ready',
    keywords: 'measure score check site url new audit',
    run: { kind: 'go', place: 'ready/audit', intent: 'audit-website' },
  },
  {
    id: 'new-agent',
    title: 'New agent on datalayer.ai',
    product: 'studio',
    keywords: 'create build make spec',
    run: { kind: 'web', path: '/studio' },
  },
  // A new file of this machine, in the order Spaces lists the kinds.
  ...ARTIFACT_KINDS.map((artifact): Command => {
    const kind = ARTIFACT_FACTS[artifact].file;
    return {
      id: `new-${kind}-file`,
      title: FILE_KIND_FACTS[kind].create,
      product: 'spaces',
      keywords: `create ${FILE_KIND_FACTS[kind].noun} ${FILE_KIND_FACTS[kind].extension} file local machine`,
      run: { kind: 'files', action: { act: 'new', file: kind } },
    };
  }),
  {
    id: 'open-file',
    title: FILES_WORDS.open,
    product: 'spaces',
    keywords:
      'deck spreadsheet board document notebook cells docs ipynb jupyter local machine edit',
    accelerator: 'CmdOrCtrl+Shift+O',
    run: { kind: 'files', action: { act: 'open' } },
  },
  {
    id: 'save-file',
    title: 'Save the file',
    product: 'spaces',
    keywords: 'write deck spreadsheet board document notebook',
    accelerator: 'CmdOrCtrl+S',
    run: { kind: 'files', action: { act: 'save' } },
  },
  {
    id: 'save-file-as',
    title: 'Save the file as…',
    product: 'spaces',
    keywords:
      'copy write deck spreadsheet board document notebook another place',
    accelerator: 'CmdOrCtrl+Shift+S',
    run: { kind: 'files', action: { act: 'save-as' } },
  },
  {
    id: 'rename-file',
    title: 'Rename the file…',
    product: 'spaces',
    keywords: 'name deck spreadsheet board document notebook local machine',
    run: { kind: 'files', action: { act: 'rename' } },
  },
  {
    id: 'trash-file',
    title: 'Move the file to the trash',
    product: 'spaces',
    keywords:
      'delete remove deck spreadsheet board document notebook local machine',
    run: { kind: 'files', action: { act: 'trash' } },
  },
  {
    id: 'work-in-folder',
    title: 'Work in a folder…',
    product: 'server',
    keywords: 'native agent coding local session open directory',
    accelerator: 'CmdOrCtrl+O',
    run: { kind: 'sessions', action: 'work-in-folder' },
  },
  {
    id: 'new-datalayer-session',
    title: 'New session on Datalayer…',
    product: 'server',
    keywords: 'talk chat always-on agent start',
    accelerator: 'CmdOrCtrl+N',
    run: { kind: 'sessions', action: 'new-datalayer-session' },
  },
  {
    id: 'import-session',
    title: 'Import a session…',
    product: 'server',
    keywords: 'file jsonl open',
    run: { kind: 'sessions', action: 'import-session' },
  },
  {
    id: 'resume-last-session',
    title: 'Open the last session',
    product: 'server',
    keywords: 'continue chat back resume',
    accelerator: 'CmdOrCtrl+Shift+L',
    run: { kind: 'sessions', action: 'resume-last-session' },
  },
  {
    id: 'add-website',
    title: 'Add a website…',
    product: 'server',
    keywords: 'connect domain site dns record prove',
    run: { kind: 'go', place: 'server/websites', intent: 'add-website' },
  },
  {
    id: 'open-approvals',
    title: 'Open approvals',
    product: 'server',
    keywords: 'waiting allow deny hold pending calls',
    run: { kind: 'go', place: 'server/approvals' },
  },
];

const goId = (place: PlaceId): string => `go-${place.replace('/', '-')}`;

/** The shortcut of Settings, the one every desktop app gives it. */
export const SETTINGS_ACCELERATOR = 'CmdOrCtrl+,';

/**
 * Every command: each product opened, each section gone to, the product
 * actions, what stays on the web, and signing out.
 *
 * @returns The commands, grouped by product in the switch's order.
 */
export function allCommands(): Command[] {
  const commands: Command[] = [];
  for (const key of PRODUCT_KEYS) {
    const product = productOf(key);
    commands.push({
      id: `open-${key}`,
      title: key === 'home' ? 'Go to Home' : `Open ${product.label}`,
      product: key,
      keywords: product.says,
      accelerator: product.accelerator,
      run: { kind: 'product', product: key },
    });
    commands.push(...ACTIONS.filter(action => action.product === key));
    if (key === 'home') {
      // The person's account, by its own name: *Profile*, *Settings*.
      for (const section of SECTIONS.home) {
        if (ACCOUNT_PLACES.includes(section.place)) {
          commands.push({
            id: goId(section.place),
            title: section.label,
            product: key,
            keywords: `${section.purpose} account preferences`,
            ...(section.place === SETTINGS_PLACE
              ? { accelerator: SETTINGS_ACCELERATOR }
              : {}),
            run: { kind: 'go', place: section.place },
          });
        }
      }
    }
    if (key !== 'home') {
      for (const section of SECTIONS[key]) {
        commands.push({
          id: goId(section.place),
          title: `${product.label}: ${section.label}`,
          product: key,
          keywords: section.purpose,
          run: { kind: 'go', place: section.place },
        });
      }
    }
    for (const link of WEB_LINKS[key]) {
      if (key === 'studio' && link.key === 'new-agent') {
        continue;
      }
      commands.push({
        id: `web-${key}-${link.key}`,
        title: `${product.label}: ${link.label} on datalayer.ai`,
        product: key,
        keywords: 'web browser open',
        run: { kind: 'web', path: link.path },
      });
    }
  }
  commands.push({
    id: 'sign-out',
    title: 'Sign out',
    product: 'home',
    keywords: 'log out leave account',
    run: { kind: 'sign-out' },
  });
  return commands;
}

/** A command by its id. */
export function commandOf(id: string): Command | undefined {
  return allCommands().find(command => command.id === id);
}

/** What the menu bar sends for a command. */
export const commandAction = (id: string): `command:${string}` =>
  `command:${id}`;

/**
 * Whether a command runs with nobody signed in: the files of this machine
 * are the machine's, not the account's — created, opened and saved without
 * one — and Spaces lists them under *This machine*, so Spaces is opened
 * and that section gone to as well. Every other command waits for the
 * sign-in, the cloud spaces among them: they are the account's. The menu
 * bar greys out what this refuses, and the page runs nothing it refuses.
 *
 * @param command - The command.
 *
 * @returns True for a command on the files, for the one that opens Spaces
 *   and for the one that goes to the files of this machine.
 */
export function runsSignedOut(command: Command): boolean {
  const run = command.run;
  return (
    run.kind === 'files' ||
    (run.kind === 'product' && run.product === 'spaces') ||
    (run.kind === 'go' && run.place === LOCAL_FILES_PLACE)
  );
}

/**
 * The command a menu action names: `command:<id>`, or a command's own id
 * sent bare (*Work in a folder…*, *Import a session…* of the File menu),
 * so an entry of the menu bar does what the palette's does, the page it
 * acts on brought forward. None for another action.
 */
export function commandOfAction(action: string): Command | undefined {
  return commandOf(
    action.startsWith('command:') ? action.slice('command:'.length) : action
  );
}

const words = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/**
 * How well a command answers what was typed: every typed word must begin a
 * word of its title or its keywords; a title that begins with what was
 * typed comes first, then words of the title, then keywords alone.
 *
 * @param command - The command.
 * @param query - What was typed.
 *
 * @returns A rank, lower first; null when the command does not answer.
 */
export function commandRank(command: Command, query: string): number | null {
  const typed = words(query);
  if (typed.length === 0) {
    return 0;
  }
  const title = words(command.title);
  const more = words(command.keywords);
  let rank = command.title.toLowerCase().startsWith(query.trim().toLowerCase())
    ? 0
    : 1;
  for (const word of typed) {
    if (title.some(one => one.startsWith(word))) {
      continue;
    }
    if (more.some(one => one.startsWith(word))) {
      rank += 2;
      continue;
    }
    return null;
  }
  return rank;
}

/**
 * The commands that answer what was typed, the best first; all of them, in
 * their own order, when nothing is typed.
 *
 * @param commands - The commands offered.
 * @param query - What was typed.
 *
 * @returns The commands to list.
 */
export function matchCommands(
  commands: readonly Command[],
  query: string
): Command[] {
  return commands
    .map((command, index) => ({
      command,
      index,
      rank: commandRank(command, query),
    }))
    .filter(
      (one): one is { command: Command; index: number; rank: number } =>
        one.rank !== null
    )
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(one => one.command);
}

/** A shortcut as the palette and a tooltip write it: ⌘K on a Mac, Ctrl+K elsewhere. */
export function shortcutSaid(accelerator: string, mac: boolean): string {
  return accelerator
    .split('+')
    .map(part =>
      part === 'CmdOrCtrl'
        ? mac
          ? '⌘'
          : 'Ctrl'
        : part === 'Shift'
          ? mac
            ? '⇧'
            : 'Shift'
          : part
    )
    .join(mac ? '' : '+');
}

/** The palette's own shortcut. */
export const PALETTE_ACCELERATOR = 'CmdOrCtrl+K';
