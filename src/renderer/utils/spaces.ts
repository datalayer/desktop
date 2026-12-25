/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Utility functions for document library operations and formatting.
 *
 * @module renderer/utils/library
 */

import { FileIcon, BookIcon } from '@primer/octicons-react';
import { DocumentItem, GroupedDocuments } from '../../shared/types';
import { FILE_KIND_FACTS } from '../../shared/files';
import {
  SPACE_FILE_FACTS,
  type SpaceFile,
  spaceFileKindOf,
} from '../../shared/spaceFiles';
import { FILE_ICONS } from '../navigation/icons';

/**
 * A deck or a spreadsheet of a space as an item of the space's lists: its
 * type is its kind, its extension the one of the file of its kind.
 * @param file - The deck or the spreadsheet
 * @returns The item
 */
export const spaceFileItemOf = (file: SpaceFile): DocumentItem =>
  ({
    id: file.uid,
    uid: file.uid,
    name: file.name,
    description: file.description,
    type: file.kind,
    extension: FILE_KIND_FACTS[SPACE_FILE_FACTS[file.kind].editor].extension,
  }) as DocumentItem;

/**
 * Format date as relative time string.
 * @param dateString - ISO date string
 * @returns Formatted relative time
 */
export const formatDate = (dateString: string): string => {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));

  if (diffHours < 1) {
    const diffMinutes = Math.floor(diffMs / (1000 * 60));
    return `${diffMinutes} minutes ago`;
  } else if (diffHours < 24) {
    return `${diffHours} hours ago`;
  } else if (diffHours < 168) {
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays} days ago`;
  } else {
    return date.toLocaleDateString();
  }
};

/**
 * Get icon component for document type.
 * @param document - Document item
 * @returns Icon component
 */
export const getDocumentIcon = (
  document: DocumentItem
): React.ComponentType<{ size?: number }> => {
  if (document.type?.toLowerCase() === 'notebook') {
    return BookIcon as unknown as React.ComponentType<{ size?: number }>;
  }
  const kind = spaceFileKindOf(document.type);
  if (kind) {
    return FILE_ICONS[
      SPACE_FILE_FACTS[kind].editor
    ] as unknown as React.ComponentType<{ size?: number }>;
  }
  return FileIcon as unknown as React.ComponentType<{ size?: number }>;
};

/**
 * Create hash string from document data for change detection.
 * @param data - Array of document items
 * @returns JSON hash string
 */
export const createDataHash = (data: DocumentItem[]): string => {
  return JSON.stringify(
    data.map(item => ({
      id: item.uid || item.id,
      name: item.name,
      modified: (item as { updatedAt?: string }).updatedAt,
    }))
  );
};

/**
 * Sort documents by name (alphabetical).
 * @param a - First document
 * @param b - Second document
 * @returns Sort comparison result
 */
export const sortByModifiedDate = (
  a: DocumentItem,
  b: DocumentItem
): number => {
  // Note: updatedAt and createdAt were removed from NotebookJSON interface
  // Sorting by name instead
  return a.name.localeCompare(b.name);
};

/**
 * Group the items of a space by kind: notebooks, decks, spreadsheets, and
 * documents for everything else.
 * @param documentItems - Array of document items
 * @returns Object with one array a kind
 */
export const groupDocumentsByType = (
  documentItems: DocumentItem[]
): GroupedDocuments => {
  const grouped: GroupedDocuments = {
    notebooks: [],
    documents: [],
    decks: [],
    spreadsheets: [],
  };
  for (const item of documentItems) {
    const kind = spaceFileKindOf(item.type);
    if (item.type?.toLowerCase() === 'notebook') {
      grouped.notebooks.push(item);
    } else if (kind === 'deck') {
      grouped.decks.push(item);
    } else if (kind === 'spreadsheet') {
      grouped.spreadsheets.push(item);
    } else {
      grouped.documents.push(item);
    }
  }
  grouped.notebooks.sort(sortByModifiedDate);
  grouped.documents.sort(sortByModifiedDate);
  grouped.decks.sort(sortByModifiedDate);
  grouped.spreadsheets.sort(sortByModifiedDate);
  return grouped;
};
