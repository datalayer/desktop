/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The artifacts Spaces manages: documents, notebooks, decks,
 * spreadsheets and boards, the same five kinds whether one is held by a cloud space
 * of the account or is a file of this machine. Both sides are listed by
 * one manager (`renderer/components/artifacts/ArtifactsManager`), with the
 * same actions under the same words.
 *
 * Here: the kinds and how each is said, the kind of a space's item and of
 * a file, an artifact as the list shows it, the list grouped by kind, when
 * one last changed in the reader's terms, and the words of the manager.
 *
 * Pure: no Electron, no React.
 *
 * @module shared/artifacts
 */

import type { FileKind } from './files';
import type { SpaceFileKind } from './spaceFiles';

/**
 * The kinds of artifact, in the one order they are listed everywhere (the
 * manager, the *New* button, the menu, the commands): the order of the
 * Spaces sidebar of the web application.
 */
export const ARTIFACT_KINDS = [
  'document',
  'notebook',
  'spreadsheet',
  'deck',
  'board',
] as const;

/** One of the kinds. */
export type ArtifactKind = (typeof ARTIFACT_KINDS)[number];

/** How a kind is named and said. */
export interface ArtifactFacts {
  kind: ArtifactKind;
  /** *Document*, *Notebook*, *Deck*, *Spreadsheet*, *Board*. */
  label: string;
  /** The title of its group in the list. */
  plural: string;
  /** *document*, *notebook*: inside a sentence. */
  noun: string;
  /** What creates one, on either side. */
  create: string;
  /** The kind of file one is on this machine; its editor also edits a space's. */
  file: FileKind;
}

/** The kinds. */
export const ARTIFACT_FACTS: Record<ArtifactKind, ArtifactFacts> = {
  document: {
    kind: 'document',
    label: 'Document',
    plural: 'Documents',
    noun: 'document',
    create: 'New document',
    file: 'docs',
  },
  notebook: {
    kind: 'notebook',
    label: 'Notebook',
    plural: 'Notebooks',
    noun: 'notebook',
    create: 'New notebook',
    file: 'ipynb',
  },
  deck: {
    kind: 'deck',
    label: 'Deck',
    plural: 'Decks',
    noun: 'deck',
    create: 'New deck',
    file: 'deck',
  },
  spreadsheet: {
    kind: 'spreadsheet',
    label: 'Spreadsheet',
    plural: 'Spreadsheets',
    noun: 'spreadsheet',
    create: 'New spreadsheet',
    file: 'cells',
  },
  board: {
    kind: 'board',
    label: 'Board',
    plural: 'Boards',
    noun: 'board',
    create: 'New board',
    file: 'board',
  },
};

/** The kind of artifact a file of this machine is. */
export function artifactKindOfFile(kind: FileKind): ArtifactKind {
  const found = ARTIFACT_KINDS.find(one => ARTIFACT_FACTS[one].file === kind);
  if (!found) {
    throw new Error(`No kind of artifact for the file kind ${kind}.`);
  }
  return found;
}

/**
 * The kind of artifact an item of a space is, by its type: a notebook, a
 * deck, a spreadsheet, a board, and a document for a Lexical document.
 *
 * @param type - The item's type, as the platform or the client says it.
 *
 * @returns The kind; null for an item the app does not edit.
 */
export function artifactKindOfItem(type: unknown): ArtifactKind | null {
  const said = typeof type === 'string' ? type.toLowerCase() : '';
  if (said === 'lexical' || said === 'document') {
    return 'document';
  }
  return (
    ARTIFACT_KINDS.find(kind => kind !== 'document' && kind === said) ?? null
  );
}

/** The kind of space file a deck, a spreadsheet or a board is; null for a document or a notebook. */
export function spaceFileKindOfArtifact(
  kind: ArtifactKind
): SpaceFileKind | null {
  return kind === 'deck' || kind === 'spreadsheet' || kind === 'board'
    ? kind
    : null;
}

/** An artifact as the manager lists it. */
export interface Artifact {
  /** What names it on its side: a space item's uid, a file's path. */
  id: string;
  kind: ArtifactKind;
  name: string;
  /** Where it is: its space's name, its folder. */
  where: string;
  /** When it last changed, as a date `Date` reads; absent when not known. */
  changedAt?: string;
  /** A space item's description. */
  description?: string;
}

/** What the manager's filter shows: every kind, or one. */
export type ArtifactFilter = 'all' | ArtifactKind;

/** The artifacts of one kind. */
export interface ArtifactGroup {
  kind: ArtifactKind;
  artifacts: Artifact[];
}

/**
 * The list grouped by kind, in the kinds' order, each group by name; one
 * group alone when a kind is filtered on. A kind with nothing keeps its
 * group, empty: it says so.
 *
 * @param artifacts - The artifacts.
 * @param filter - Every kind, or one.
 *
 * @returns The groups.
 */
export function groupArtifacts(
  artifacts: readonly Artifact[],
  filter: ArtifactFilter = 'all'
): ArtifactGroup[] {
  return ARTIFACT_KINDS.filter(kind => filter === 'all' || filter === kind).map(
    kind => ({
      kind,
      artifacts: artifacts
        .filter(one => one.kind === kind)
        .sort((a, b) => a.name.localeCompare(b.name)),
    })
  );
}

/**
 * When an artifact last changed, in the reader's terms.
 *
 * @param changedAt - The date, as `Date` reads it.
 * @param now - The moment it is read at.
 *
 * @returns *Changed today*, *Changed yesterday*, *Changed 5 days ago*, or
 * *Changed* and the day; `''` when the date is absent or not one.
 */
export function changedSaid(changedAt: string | undefined, now: Date): string {
  if (!changedAt) {
    return '';
  }
  const changed = new Date(changedAt);
  if (Number.isNaN(changed.getTime())) {
    return '';
  }
  const day = (date: Date): number =>
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const days = Math.round((day(now) - day(changed)) / 86_400_000);
  if (days <= 0) {
    return 'Changed today';
  }
  if (days === 1) {
    return 'Changed yesterday';
  }
  if (days < 30) {
    return `Changed ${days} days ago`;
  }
  return `Changed ${changed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })}`;
}

/** What the manager says, on both sides. */
export const ARTIFACTS_WORDS = {
  all: 'All',
  filter: 'Kind',
  open: 'Open',
  rename: 'Rename',
  delete: 'Delete',
  refresh: 'Refresh',
  reading: 'Reading…',
  none: (kind: ArtifactKind): string => `No ${ARTIFACT_FACTS[kind].noun} yet.`,
  newTitle: (kind: ArtifactKind): string => ARTIFACT_FACTS[kind].create,
  newLabel: (kind: ArtifactKind): string =>
    `The new ${ARTIFACT_FACTS[kind].noun}’s name`,
  create: 'Create',
  renameTitle: (name: string): string => `Rename ${name}`,
  renameLabel: 'Its new name',
  /** Where an open artifact's *Back* leads, by its section's name. */
  back: (section: string): string => `Back to ${section}`,
  copyToMachine: 'Copy to this machine',
  copyToSpace: 'Copy to a space…',
  cloud: {
    signedOut: 'Sign in to Datalayer to see your cloud spaces.',
    signIn: 'Sign in',
    space: 'Space',
    noSpace: 'Your account has no space yet.',
    spacesNotRead: (why: string): string => `Your spaces were not read: ${why}`,
    notRead: (space: string, why: string): string =>
      `The space ${space} was not read: ${why}`,
    newSays: (kind: ArtifactKind, space: string): string =>
      `The ${ARTIFACT_FACTS[kind].noun} is created in the space ${space}.`,
    notCreated: (name: string, why: string): string =>
      `${name} was not created: ${why}`,
    notRenamed: (name: string, why: string): string =>
      `${name} was not renamed: ${why}`,
    deleteTitle: (name: string): string => `Delete ${name}?`,
    deleteSays: (name: string, space: string): string =>
      `${name} is deleted from the space ${space}, for everyone it is shared with. It cannot be put back.`,
    notDeleted: (name: string, why: string): string =>
      `${name} was not deleted: ${why}`,
    notCopied: (name: string, why: string): string =>
      `${name} was not copied: ${why}`,
    notANotebook: 'what the space holds is not a notebook Jupyter reads.',
  },
  local: {
    says: 'Files of this machine the app opened or saved. They need no account.',
    copyTitle: (name: string): string => `Copy ${name} to a space`,
    copySays: (name: string): string =>
      `A copy of ${name}, as it is saved on this machine, is created in the space. The file stays where it is.`,
    copy: 'Copy',
    copied: (name: string, space: string): string =>
      `${name} was copied to the space ${space}.`,
    notCopied: (name: string, why: string): string =>
      `${name} was not copied: ${why}`,
  },
} as const;
