/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * A notebook file (`.ipynb`) of this machine: its text read as a notebook,
 * a notebook written as its file, and whether two notebooks hold the same.
 *
 * - **Reading** takes nbformat 4 and nothing else: a file that is not
 *   JSON, not an object, of another major format or without a list of
 *   cells is refused in a sentence.
 * - **Writing** lays the notebook out as Jupyter does, so a save changes
 *   only what was edited: keys sorted, one space of indent, a cell's source
 *   and an output's text as the list of their lines, a newline at the end;
 *   the empty kernel the editor names before one is picked is left out.
 * - **Sameness.** Opening a notebook is not an edit, yet the editor
 *   rewrites it on the way: the kernel names itself in the metadata
 *   (`kernelspec`, `language_info`), `orig_nbformat` is dropped, every cell
 *   is marked `editable`, and a source or an output's text comes back as
 *   one string. Two notebooks that differ only by those are the same: the
 *   file is not unsaved.
 *
 * Pure: no Electron, no React, no Jupyter package.
 *
 * @module shared/notebookFile
 */

/** A notebook as its file holds it: nbformat 4. */
export interface NotebookFile {
  cells: Array<Record<string, unknown>>;
  metadata: Record<string, unknown>;
  nbformat: number;
  nbformat_minor: number;
  [key: string]: unknown;
}

/** The major format read and written. */
export const NBFORMAT = 4;

/** What the editor writes in a notebook's metadata by opening it. */
const WRITTEN_ON_OPEN = ['kernelspec', 'language_info', 'orig_nbformat'];

/** The MIME types, other than `text/*`, whose value is lines of text. */
const TEXT_MIMES = ['application/javascript', 'image/svg+xml'];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * The notebook a file's text holds, or why it is none.
 *
 * @param text - The file's text.
 *
 * @returns The notebook, or the sentence that refuses the file.
 */
export function parseNotebookFile(
  text: string
): { notebook: NotebookFile } | { refusal: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return {
      refusal: `This file is not a notebook: it is not JSON (${
        error instanceof Error ? error.message : String(error)
      }).`,
    };
  }
  if (!isRecord(parsed)) {
    return { refusal: 'This file is not a notebook: it holds no object.' };
  }
  if (parsed.nbformat !== NBFORMAT) {
    return {
      refusal: `This notebook is nbformat ${JSON.stringify(parsed.nbformat)}: the app opens nbformat ${NBFORMAT}. Convert it with \`jupyter nbconvert --to notebook --inplace\`.`,
    };
  }
  if (!Array.isArray(parsed.cells) || !parsed.cells.every(isRecord)) {
    return { refusal: 'This file is not a notebook: it has no list of cells.' };
  }
  if (parsed.metadata !== undefined && !isRecord(parsed.metadata)) {
    return {
      refusal: 'This file is not a notebook: its metadata is not an object.',
    };
  }
  return {
    notebook: {
      ...parsed,
      cells: parsed.cells as Array<Record<string, unknown>>,
      metadata: (parsed.metadata as Record<string, unknown>) ?? {},
      nbformat: NBFORMAT,
      nbformat_minor:
        typeof parsed.nbformat_minor === 'number' ? parsed.nbformat_minor : 5,
    },
  };
}

/** A new notebook: one empty code cell. */
export function starterNotebook(): NotebookFile {
  return {
    cells: [
      {
        cell_type: 'code',
        execution_count: null,
        metadata: {},
        outputs: [],
        source: '',
      },
    ],
    metadata: {},
    nbformat: NBFORMAT,
    nbformat_minor: 4,
  };
}

/** A value with every object's keys in one order. */
function ordered(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(ordered);
  }
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map(key => [key, ordered(value[key])])
    );
  }
  return value;
}

/** A text as the list of its lines, each with its line end. */
const linesOf = (text: string): string[] =>
  text.match(/[^\n]*\n|[^\n]+/g) ?? [];

const joined = (value: unknown): unknown =>
  Array.isArray(value) && value.every(line => typeof line === 'string')
    ? value.join('')
    : value;

const split = (value: unknown): unknown =>
  typeof value === 'string' ? linesOf(value) : value;

const isTextMime = (mime: string): boolean =>
  mime.startsWith('text/') || TEXT_MIMES.includes(mime);

/** A MIME bundle with its texts written one way: joined, or as lines. */
function bundleWith(
  bundle: unknown,
  write: (value: unknown) => unknown
): unknown {
  if (!isRecord(bundle)) {
    return bundle;
  }
  return Object.fromEntries(
    Object.entries(bundle).map(([mime, value]) => [
      mime,
      isTextMime(mime) ? write(value) : value,
    ])
  );
}

/** A cell with its source and its outputs' texts written one way. */
function cellWith(
  cell: Record<string, unknown>,
  write: (value: unknown) => unknown
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...cell };
  if ('source' in cell) {
    next.source = write(cell.source);
  }
  if (isRecord(cell.attachments)) {
    next.attachments = Object.fromEntries(
      Object.entries(cell.attachments).map(([name, bundle]) => [
        name,
        bundleWith(bundle, write),
      ])
    );
  }
  if (Array.isArray(cell.outputs)) {
    next.outputs = cell.outputs.map(output => {
      if (!isRecord(output)) {
        return output;
      }
      if (output.output_type === 'stream') {
        return { ...output, text: write(output.text) };
      }
      if (
        output.output_type === 'execute_result' ||
        output.output_type === 'display_data'
      ) {
        return { ...output, data: bundleWith(output.data, write) };
      }
      return output;
    });
  }
  return next;
}

/**
 * A notebook as the text of its file, laid out as Jupyter writes it.
 *
 * @param notebook - The notebook the editor holds.
 *
 * @returns The file's text.
 */
export function serializeNotebookFile(notebook: NotebookFile): string {
  // With no kernel yet the editor names an empty one: not written.
  const metadata = { ...notebook.metadata };
  for (const key of ['kernelspec', 'language_info']) {
    const named = metadata[key];
    if (isRecord(named) && !named.name) {
      delete metadata[key];
    }
  }
  const written = {
    ...notebook,
    metadata,
    cells: notebook.cells.map(cell => cellWith(cell, split)),
  };
  return `${JSON.stringify(ordered(written), null, 1)}\n`;
}

/**
 * What a notebook holds, without what the editor writes by opening it.
 *
 * @param notebook - The notebook.
 *
 * @returns The text two same notebooks share.
 */
export function notebookHeld(notebook: NotebookFile): string {
  const { metadata, cells, ...rest } = notebook;
  const kept = { ...(metadata ?? {}) };
  for (const key of WRITTEN_ON_OPEN) {
    delete kept[key];
  }
  const cellsKept = (cells ?? []).map(cell => {
    const next = cellWith(cell, joined);
    const cellMetadata = {
      ...(isRecord(cell.metadata) ? cell.metadata : {}),
    };
    if (cellMetadata.editable === true) {
      delete cellMetadata.editable;
    }
    return { ...next, metadata: cellMetadata };
  });
  return JSON.stringify(ordered({ ...rest, metadata: kept, cells: cellsKept }));
}

/**
 * Whether two notebooks hold the same, whatever the editor wrote by opening one.
 *
 * @param before - The notebook the editor was given.
 * @param after - The notebook it holds now.
 *
 * @returns True when nothing written or run differs.
 */
export function sameNotebook(
  before: NotebookFile,
  after: NotebookFile
): boolean {
  return notebookHeld(before) === notebookHeld(after);
}
