/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * What a new file holds, by its kind, as its own package starts one: a
 * deck from Datalayer Decks' starter tour (`newDeckSpec`, written as YAML),
 * a spreadsheet from an empty workbook, a board from Datalayer Boards'
 * three columns (`starterBoard`, written as YAML), a document from Datalayer Docs'
 * starter (`starterContent`) with its title, a notebook from one empty
 * code cell. Each package is fetched when
 * a file of its kind is first created, not with the app.
 *
 * @module renderer/files/starters
 */

import type { FileKind } from '../../shared/files';

const STARTERS: Record<FileKind, (title: string) => Promise<string>> = {
  deck: async title => {
    const [{ newDeckSpec }, { deckSpecToYaml }] = await Promise.all([
      import('@datalayer/decks/plugin'),
      import('@datalayer/decks'),
    ]);
    return deckSpecToYaml(await newDeckSpec({ title }));
  },
  cells: async () => {
    const { createCellsModel, serializeCellsFile } =
      await import('@datalayer/cells/core');
    return serializeCellsFile(createCellsModel({}).toJSON());
  },
  board: async title => {
    const { boardToYaml, starterBoard } = await import('@datalayer/boards');
    return boardToYaml(starterBoard(title));
  },
  docs: async title => {
    const [{ starterContent }, { serializeDocsFile }] = await Promise.all([
      import('@datalayer/docs/lib/plugin/store'),
      import('@datalayer/docs/lib/embed/docsFile'),
    ]);
    return serializeDocsFile({ title, content: starterContent(title) });
  },
  ipynb: async () => {
    const { serializeNotebookFile, starterNotebook } =
      await import('../../shared/notebookFile');
    return serializeNotebookFile(starterNotebook());
  },
};

/**
 * The text of a new file.
 *
 * @param kind - The kind of file.
 * @param title - The title the person gave.
 *
 * @returns The text to write.
 */
export function starterTextOf(kind: FileKind, title: string): Promise<string> {
  return STARTERS[kind](title);
}
