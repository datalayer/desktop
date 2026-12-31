/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The files the app edits on this machine: a deck (`.deck`, the YAML of its
 * spec), a spreadsheet (`.cells`, a workbook's JSON), a board (`.board`,
 * the YAML of its columns and cards), a document
 * (`.docs`, `{title?, content}` with the Lexical state as content) and a
 * notebook (`.ipynb`, Jupyter's nbformat 4). One
 * extension a kind and nothing else: `.dlex` and `.lexical` are not
 * documents any more, `.yaml` is not a deck, and a file of another name is
 * refused in a sentence saying what to rename it.
 *
 * Here: the kinds and how each is said, a kind read from a file's name, a
 * file's name made from a title, the recent files, what the window's close
 * says of unsaved files, and the words of the pages. The formats themselves
 * are their packages' (`@datalayer/decks`, `@datalayer/cells`,
 * `@datalayer/boards`, `@datalayer/docs`): the renderer reads and writes a file's text with
 * their own helpers.
 *
 * Pure: no Electron, no React, no file system. Read by the main process
 * (the dialogs, the menu, the OS's file associations) and the renderer.
 *
 * @module shared/files
 */

/** The kinds of file, in the order the app lists them. */
export const FILE_KINDS = ['deck', 'cells', 'board', 'docs', 'ipynb'] as const;

/** One of the kinds. */
export type FileKind = (typeof FILE_KINDS)[number];

/** How a kind is named and said. */
export interface FileKindFacts {
  kind: FileKind;
  /** Its one extension, with its dot. */
  extension: string;
  /** *Deck*, *Spreadsheet*, *Board*, *Document*, *Notebook*. */
  label: string;
  /** *deck*, *spreadsheet*, *document*: inside a sentence. */
  noun: string;
  /** What the dialogs' filter is called. */
  filter: string;
  /** What creates one, in the menu and the palette. */
  create: string;
  /** What the new file's title is asked with. */
  titlePrompt: string;
  /** One line: what the file holds. */
  says: string;
}

/** The kinds. */
export const FILE_KIND_FACTS: Record<FileKind, FileKindFacts> = {
  deck: {
    kind: 'deck',
    extension: '.deck',
    label: 'Deck',
    noun: 'deck',
    filter: 'Datalayer decks',
    create: 'New deck…',
    titlePrompt: 'The new deck’s title',
    says: 'Slides described as data: the YAML of the deck’s spec.',
  },
  cells: {
    kind: 'cells',
    extension: '.cells',
    label: 'Spreadsheet',
    noun: 'spreadsheet',
    filter: 'Datalayer spreadsheets',
    create: 'New spreadsheet…',
    titlePrompt: 'The new spreadsheet’s name',
    says: 'A workbook: sheets, formulas and charts.',
  },
  board: {
    kind: 'board',
    extension: '.board',
    label: 'Board',
    noun: 'board',
    filter: 'Datalayer boards',
    create: 'New board…',
    titlePrompt: 'The new board’s title',
    says: 'Columns of cards: the YAML of the board’s spec.',
  },
  docs: {
    kind: 'docs',
    extension: '.docs',
    label: 'Document',
    noun: 'document',
    filter: 'Datalayer documents',
    create: 'New document…',
    titlePrompt: 'The new document’s title',
    says: 'Rich text with code cells.',
  },
  ipynb: {
    kind: 'ipynb',
    extension: '.ipynb',
    label: 'Notebook',
    noun: 'notebook',
    filter: 'Jupyter notebooks',
    create: 'New notebook…',
    titlePrompt: 'The new notebook’s name',
    says: 'Code cells and their outputs, run in the app, on this machine or on a cloud runtime.',
  },
};

/** Every extension the app opens, without its dot: what a dialog's filter takes. */
export const FILE_EXTENSIONS: readonly string[] = FILE_KINDS.map(kind =>
  FILE_KIND_FACTS[kind].extension.slice(1)
);

/** The extensions a file had before, by the extension it has now. */
const RETIRED_EXTENSIONS: Record<string, string> = {
  '.dlex': '.docs',
  '.lexical': '.docs',
};

/** A file's name from its path, whichever separator the OS writes. */
export function fileNameOf(path: string): string {
  const cut = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
  return path.slice(cut + 1);
}

/**
 * The folder a file is in, from its path; empty for a bare name. A root
 * keeps its separator (`/`, `C:\`): `C:` alone is the drive's current
 * folder, not its root.
 */
export function fileFolderOf(path: string): string {
  const cut = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
  const folder = path.slice(0, cut);
  return cut <= 0 || /^[A-Za-z]:$/.test(folder)
    ? path.slice(0, cut + 1)
    : folder;
}

const extensionOf = (name: string): string => {
  const dot = name.lastIndexOf('.');
  return dot <= 0 ? '' : name.slice(dot).toLowerCase();
};

/**
 * The kind a file is, by its name.
 *
 * @param name - The file's name or path.
 *
 * @returns The kind; null when the name ends in none of the extensions.
 */
export function fileKindOf(name: string): FileKind | null {
  const extension = extensionOf(fileNameOf(name));
  return (
    FILE_KINDS.find(kind => FILE_KIND_FACTS[kind].extension === extension) ??
    null
  );
}

/**
 * Why a file is not opened, by its name: an extension retired for another,
 * or one the app does not edit.
 *
 * @param name - The file's name or path.
 *
 * @returns The sentence.
 */
export function fileRefusalOf(name: string): string {
  const base = fileNameOf(name);
  const extension = extensionOf(base);
  const now = RETIRED_EXTENSIONS[extension];
  if (now) {
    const stem = base.slice(0, base.length - extension.length);
    return `${base} is not opened: a document file is ${now} now, and ${extension} is not read any more. Rename it ${stem}${now}.`;
  }
  return `${base} is not a file the app edits: it opens ${FILE_KINDS.map(
    kind =>
      `${FILE_KIND_FACTS[kind].extension} (${FILE_KIND_FACTS[kind].noun}s)`
  ).join(', ')}.`;
}

/** A file's name without its extension: what its tab and its downloads are called. */
export function fileStemOf(name: string): string {
  const base = fileNameOf(name);
  const kind = fileKindOf(base);
  return kind
    ? base.slice(0, base.length - FILE_KIND_FACTS[kind].extension.length)
    : base;
}

/**
 * The name of a new file, from its title: the title with what a file name
 * cannot hold replaced, then the kind's extension. A deck's name is also
 * what the decks server names the deck by, so it is the title in lower case
 * with dashes: a new deck opens with the deck agent as it is.
 *
 * @param title - What the person typed.
 * @param kind - The kind of file.
 *
 * @returns `<title>.<extension>`; `untitled.<extension>` when the title holds nothing a name can.
 */
export function fileNameFromTitle(title: string, kind: FileKind): string {
  const stem =
    kind === 'deck'
      ? title
          .normalize('NFKD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 64)
          .replace(/-+$/, '')
      : title
          // eslint-disable-next-line no-control-regex
          .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-')
          .replace(/\s+/g, ' ')
          .replace(/^[\s.-]+|[\s.-]+$/g, '')
          .slice(0, 96);
  return `${stem || 'untitled'}${FILE_KIND_FACTS[kind].extension}`;
}

/**
 * A short id for a file, from its path: what its place in the app is named
 * with (`spaces/file-<id>`). The same path gives the same id.
 *
 * @param path - The file's path.
 *
 * @returns Letters and digits.
 */
export function fileIdOf(path: string): string {
  let hash = 5381;
  for (let index = 0; index < path.length; index += 1) {
    hash = ((hash << 5) + hash + path.charCodeAt(index)) >>> 0;
  }
  return `${hash.toString(36)}${path.length.toString(36)}`;
}

// ---------------------------------------------------------------------------
// The recent files
// ---------------------------------------------------------------------------

/** How many recent files are remembered. */
export const RECENT_FILES = 12;

/** A file opened or saved lately. */
export interface RecentFile {
  path: string;
  name: string;
  kind: FileKind;
  /** When it was last opened or saved, ISO 8601. */
  openedAt: string;
  /** When it was last written, as the file system says it now, ISO 8601; absent when it is not read or not there. */
  changedAt?: string;
}

/**
 * The recent files a stored value holds: each entry with a path of one of
 * the kinds, the newest first, at most {@link RECENT_FILES}. An entry
 * of another shape, or of a retired extension, is left out.
 *
 * @param stored - What the app's file held, parsed.
 *
 * @returns The recent files.
 */
export function recentFilesOf(stored: unknown): RecentFile[] {
  const list =
    stored && typeof stored === 'object'
      ? (stored as Record<string, unknown>).files
      : undefined;
  if (!Array.isArray(list)) {
    return [];
  }
  const kept: RecentFile[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const { path, openedAt } = item as Record<string, unknown>;
    if (typeof path !== 'string' || !path) {
      continue;
    }
    const kind = fileKindOf(path);
    if (!kind || kept.some(one => one.path === path)) {
      continue;
    }
    kept.push({
      path,
      name: fileNameOf(path),
      kind,
      openedAt: typeof openedAt === 'string' ? openedAt : '',
    });
  }
  return kept.slice(0, RECENT_FILES);
}

/**
 * The recent files once one was opened or saved: it first, the others
 * after, the oldest dropped past {@link RECENT_FILES}.
 *
 * @param recent - The recent files.
 * @param path - The file.
 * @param now - The moment, ISO 8601.
 *
 * @returns The new list; unchanged when the path is of no kind.
 */
export function withRecentFile(
  recent: readonly RecentFile[],
  path: string,
  now: string
): RecentFile[] {
  const kind = fileKindOf(path);
  if (!kind) {
    return [...recent];
  }
  return [
    { path, name: fileNameOf(path), kind, openedAt: now },
    ...recent.filter(one => one.path !== path),
  ].slice(0, RECENT_FILES);
}

// ---------------------------------------------------------------------------
// The window's close
// ---------------------------------------------------------------------------

/** What the person answers when the window closes over unsaved files. */
export type UnsavedChoice = 'save' | 'discard' | 'cancel';

/** The answers, in the order of the dialog's buttons. */
export const UNSAVED_CHOICES: readonly UnsavedChoice[] = [
  'save',
  'discard',
  'cancel',
];

/** The dialog asked before a window closes over unsaved files. */
export interface UnsavedQuestion {
  message: string;
  detail: string;
  /** One button an answer of {@link UNSAVED_CHOICES}. */
  buttons: string[];
}

/**
 * What is asked before the window closes: nothing when every file is saved.
 *
 * @param names - The names of the files with unsaved changes.
 *
 * @returns The question; null when there is nothing to ask.
 */
export function unsavedQuestionOf(
  names: readonly string[]
): UnsavedQuestion | null {
  if (names.length === 0) {
    return null;
  }
  const one = names.length === 1;
  return {
    message: one
      ? `${names[0]} has changes that are not saved.`
      : `${names.length} files have changes that are not saved.`,
    detail: one
      ? 'Save it before the window closes, or its changes are lost.'
      : `${names.join(', ')}. Save them before the window closes, or their changes are lost.`,
    buttons: [one ? 'Save' : 'Save all', 'Don’t save', 'Cancel'],
  };
}

// ---------------------------------------------------------------------------
// Saving
// ---------------------------------------------------------------------------

/** Why a save was not written: the file changed on disk since it was read, or is not there any more. */
export type SaveRefusal = 'changed' | 'gone';

/** What the pages say of the files. */
export const FILES_WORDS = {
  title: 'Recent files',
  says: 'The files of this machine opened or saved last.',
  allFiles: 'All files',
  openBar: 'Open files',
  open: 'Open a file…',
  none: 'No file opened yet: create or open one in Spaces, under This machine.',
  reveal: 'Show in folder',
  forget: 'Remove from the list',
  save: 'Save',
  saveAs: 'Save as…',
  saved: (name: string): string => `${name} saved.`,
  unsaved: 'Not saved',
  loading: (name: string): string => `Reading ${name}…`,
  reload: 'Reload from disk',
  keepMine: 'Keep my changes',
  reloaded: (name: string): string =>
    `${name} changed on disk: it was read again.`,
  changed: (name: string): string =>
    `${name} changed on disk while you have changes that are not saved. Reload it and lose yours, or keep yours: the next save replaces what is on disk.`,
  gone: (name: string): string =>
    `${name} was moved or deleted. Save writes it again where it was; Save as… puts it elsewhere.`,
  refused: (name: string, why: SaveRefusal): string =>
    why === 'gone'
      ? `${name} was not saved: it is not on disk any more. Save again to write it where it was.`
      : `${name} was not saved: it changed on disk since it was read. Reload it, or keep your changes and save again.`,
  renamedMeanwhile: (name: string): string =>
    `${name} was not saved: the file was renamed while it was being saved. Save again to write it under its new name.`,
  openElsewhere: (name: string): string =>
    `${name} is open in the app: nothing was written over it. Close it first, or save under another name.`,
  signedOutSays: 'The files of this machine need no account.',
  signIn: 'Sign in',
  openFiles: (count: number): string =>
    count === 1
      ? 'One file of this machine is open.'
      : `${count} files of this machine are open.`,
  backToFiles: 'Back to your files',
  closeTitle: (name: string): string => `Close ${name}?`,
  closeSays: (name: string): string =>
    `${name} has changes that are not saved.`,
  closeDiscard: 'Close without saving',
  closeSave: 'Save and close',
  withAgent: 'Open with the deck agent',
  withAgentSays:
    'The decks server runs in this file’s folder and opens the deck in its own window, with its agent and its file tools. Save your changes first.',
  missing: (name: string): string =>
    `${name} is not there any more: it was moved or deleted.`,
  rename: 'Rename…',
  renameTitle: (name: string): string => `Rename ${name}`,
  renameLabel: 'Its new name',
  renameSays: (extension: string): string =>
    `The file stays in its folder and keeps its ${extension} extension.`,
  renamed: (before: string, name: string): string =>
    `${before} is ${name} now.`,
  nameTaken: (name: string): string =>
    `There is already a file named ${name} in this folder: nothing was renamed.`,
  trash: 'Move to the trash',
  trashTitle: (name: string): string => `Move ${name} to the trash?`,
  trashSays: (name: string): string =>
    `${name} leaves its folder for your computer's trash, where it can be put back.`,
  trashUnsaved: 'Its changes that are not saved are lost.',
  noFileInFront:
    'No file of this machine is in front: open one, then rename it or move it to the trash.',
} as const;
