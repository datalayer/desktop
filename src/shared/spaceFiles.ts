/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The decks, the spreadsheets and the boards of a Datalayer space: items of
 * the space (`deck`, `spreadsheet`, `board`) beside its notebooks and
 * documents, each edited in the editor of the file of its kind (a deck's
 * YAML in the deck editor, a workbook's JSON in the spreadsheet editor, a
 * board's YAML in the board editor) and saved to the platform.
 *
 * The routes are `@datalayer/core`'s (`api/spacer/spaceFiles`), called by
 * the main process with the token it holds. Here: the kinds and how each
 * is said, the editor of each, and the words of the page.
 *
 * Pure: no Electron, no React, nothing of core at run time.
 *
 * @module shared/spaceFiles
 */

import type {
  SpaceFile,
  SpaceFileKind,
} from '@datalayer/core/lib/api/spacer/spaceFiles';
import type { FileKind } from './files';

export type { SpaceFile, SpaceFileKind };

/** How a kind of space file is named and said. */
export interface SpaceFileFacts {
  kind: SpaceFileKind;
  /** The kind of file whose editor edits it. */
  editor: FileKind;
  /** *Deck*, *Spreadsheet*, *Board*. */
  label: string;
  /** *deck*, *spreadsheet*: inside a sentence. */
  noun: string;
  /** The title of its section in a space. */
  section: string;
  /** What creates one. */
  create: string;
  /** What its section says when the space holds none. */
  none: string;
}

/** The kinds. */
export const SPACE_FILE_FACTS: Record<SpaceFileKind, SpaceFileFacts> = {
  deck: {
    kind: 'deck',
    editor: 'deck',
    label: 'Deck',
    noun: 'deck',
    section: 'Decks',
    create: 'New deck',
    none: 'No decks yet',
  },
  spreadsheet: {
    kind: 'spreadsheet',
    editor: 'cells',
    label: 'Spreadsheet',
    noun: 'spreadsheet',
    section: 'Spreadsheets',
    create: 'New spreadsheet',
    none: 'No spreadsheets yet',
  },
  board: {
    kind: 'board',
    editor: 'board',
    label: 'Board',
    noun: 'board',
    section: 'Boards',
    create: 'New board',
    none: 'No boards yet',
  },
};

/** The kinds, in the order a space lists them: the order of every list of kinds. */
export const SPACE_FILE_KINDS: readonly SpaceFileKind[] = [
  'spreadsheet',
  'deck',
  'board',
];

/**
 * The kind of space file an item's type is.
 *
 * @param type - An item's type, as the platform or the client says it.
 *
 * @returns The kind; null for a notebook, a document or any other item.
 */
export function spaceFileKindOf(type: unknown): SpaceFileKind | null {
  const said = typeof type === 'string' ? type.toLowerCase() : '';
  return SPACE_FILE_KINDS.find(kind => kind === said) ?? null;
}

/** A change of a space file's content, asked by the page. */
export interface SpaceFileSave {
  kind: SpaceFileKind;
  uid: string;
  /** The deck's or the board's YAML, or the workbook's JSON. */
  text: string;
}

/** A new name for a space file. */
export interface SpaceFileRename {
  kind: SpaceFileKind;
  uid: string;
  name: string;
  description: string;
}

/** A space file to create. */
export interface SpaceFileCreate {
  kind: SpaceFileKind;
  spaceUid: string;
  name: string;
  description: string;
  /** A spreadsheet's first workbook, as JSON; a deck and a board start from the platform's starter. */
  workbook?: string;
}

/** What the page of a space file says. */
export const SPACE_FILES_WORDS = {
  signedOut:
    'Sign in to Datalayer to work on a space’s decks, spreadsheets and boards.',
  back: 'Back to Cloud spaces',
  save: 'Save',
  unsaved: 'Not saved',
  onDatalayer:
    'Edited with whoever has it open, and kept as it is typed. Save updates the copy readers see.',
  reading: (name: string): string => `Reading ${name}…`,
  saved: (name: string): string => `${name} saved on Datalayer.`,
  notRead: (name: string, why: string): string =>
    `${name} was not read: ${why}`,
  notSaved: (name: string, why: string): string =>
    `${name} was not saved: ${why}`,
  leaveTitle: (name: string): string => `Leave ${name}?`,
  leaveSays: (name: string): string =>
    `${name} has changes that are not saved on Datalayer.`,
  leaveDiscard: 'Leave without saving',
  leaveSave: 'Save and leave',
} as const;
