/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * A notebook file: read as nbformat 4 or refused in a sentence, written as
 * Jupyter lays a notebook out, and the same notebook whatever the editor
 * wrote by opening it.
 */

import { describe, expect, it } from 'vitest';
import {
  type NotebookFile,
  notebookHeld,
  parseNotebookFile,
  sameNotebook,
  serializeNotebookFile,
  starterNotebook,
} from '../notebookFile';

const onDisk = (): NotebookFile => ({
  cells: [
    {
      cell_type: 'markdown',
      id: 'a',
      metadata: {},
      source: ['# Title\n', 'Some text'],
    },
    {
      cell_type: 'code',
      execution_count: 1,
      id: 'b',
      metadata: { tags: ['x'] },
      outputs: [
        { name: 'stdout', output_type: 'stream', text: ['one\n', 'two\n'] },
        {
          data: { 'text/plain': ['3'], 'image/png': 'iVBOR' },
          execution_count: 1,
          metadata: {},
          output_type: 'execute_result',
        },
      ],
      source: ['print("one")\n', '1 + 2'],
    },
  ],
  metadata: { title: 'kept' },
  nbformat: 4,
  nbformat_minor: 5,
});

/** The notebook as the editor gives it back just after opening it. */
const asOpened = (): NotebookFile => ({
  nbformat_minor: 5,
  nbformat: 4,
  metadata: {
    title: 'kept',
    kernelspec: { name: 'python3', display_name: 'Python 3' },
    language_info: { name: 'python' },
  },
  cells: [
    {
      cell_type: 'markdown',
      id: 'a',
      metadata: { editable: true },
      source: '# Title\nSome text',
    },
    {
      cell_type: 'code',
      execution_count: 1,
      id: 'b',
      metadata: { tags: ['x'], editable: true },
      outputs: [
        { name: 'stdout', output_type: 'stream', text: 'one\ntwo\n' },
        {
          data: { 'text/plain': '3', 'image/png': 'iVBOR' },
          execution_count: 1,
          metadata: {},
          output_type: 'execute_result',
        },
      ],
      source: 'print("one")\n1 + 2',
    },
  ],
});

describe('reading', () => {
  it('takes an nbformat 4 notebook, its metadata and minor format filled in', () => {
    const read = parseNotebookFile('{"nbformat": 4, "cells": []}');
    expect(read).toEqual({
      notebook: { cells: [], metadata: {}, nbformat: 4, nbformat_minor: 5 },
    });
  });

  it('refuses what is not a notebook, in a sentence', () => {
    const refusal = (text: string) => {
      const read = parseNotebookFile(text);
      return 'refusal' in read ? read.refusal : '';
    };
    expect(refusal('not json')).toContain('it is not JSON');
    expect(refusal('[]')).toContain('it holds no object');
    expect(refusal('{"nbformat": 3, "worksheets": []}')).toContain(
      'the app opens nbformat 4'
    );
    expect(refusal('{"nbformat": 4}')).toContain('no list of cells');
    expect(refusal('{"nbformat": 4, "cells": [], "metadata": 3}')).toContain(
      'metadata is not an object'
    );
  });

  it('starts a new notebook on one empty code cell', () => {
    const read = parseNotebookFile(serializeNotebookFile(starterNotebook()));
    expect('notebook' in read && read.notebook.cells).toHaveLength(1);
  });
});

describe('writing', () => {
  it('lays the notebook out as Jupyter does: sorted keys, lines, one space, a last newline', () => {
    const text = serializeNotebookFile(asOpened());
    expect(text.endsWith('}\n')).toBe(true);
    expect(text.startsWith('{\n "cells": [')).toBe(true);
    const written = JSON.parse(text);
    expect(written.cells[0].source).toEqual(['# Title\n', 'Some text']);
    expect(written.cells[1].source).toEqual(['print("one")\n', '1 + 2']);
    expect(written.cells[1].outputs[0].text).toEqual(['one\n', 'two\n']);
    expect(written.cells[1].outputs[1].data).toEqual({
      'text/plain': ['3'],
      // Not a text: left as it is.
      'image/png': 'iVBOR',
    });
    expect(Object.keys(written)).toEqual([
      'cells',
      'metadata',
      'nbformat',
      'nbformat_minor',
    ]);
  });

  it('reads back what it wrote', () => {
    const read = parseNotebookFile(serializeNotebookFile(onDisk()));
    expect('notebook' in read && read.notebook).toEqual(onDisk());
  });

  it('leaves out the empty kernel the editor names before one is picked', () => {
    const written = JSON.parse(
      serializeNotebookFile({
        ...starterNotebook(),
        metadata: {
          kernelspec: { name: '', display_name: '' },
          language_info: { name: '' },
          title: 'kept',
        },
      })
    );
    expect(written.metadata).toEqual({ title: 'kept' });
    // A kernel that names itself is written.
    expect(
      JSON.parse(serializeNotebookFile(asOpened())).metadata.kernelspec
    ).toEqual({ name: 'python3', display_name: 'Python 3' });
  });
});

describe('sameness', () => {
  it('is the same notebook once opened: the kernel named, cells editable, sources joined', () => {
    expect(sameNotebook(onDisk(), asOpened())).toBe(true);
    expect(
      sameNotebook(
        { ...onDisk(), metadata: { title: 'kept', orig_nbformat: 4 } },
        asOpened()
      )
    ).toBe(true);
  });

  it('is another once a source, an output, a count or a cell differs', () => {
    const edited = asOpened();
    edited.cells[1].source = 'print("one")\n1 + 3';
    expect(sameNotebook(onDisk(), edited)).toBe(false);

    const ran = asOpened();
    ran.cells[1].execution_count = 2;
    expect(sameNotebook(onDisk(), ran)).toBe(false);

    const cleared = asOpened();
    cleared.cells[1].outputs = [];
    expect(sameNotebook(onDisk(), cleared)).toBe(false);

    const added = asOpened();
    added.cells.push({ cell_type: 'code', metadata: {}, source: '' });
    expect(sameNotebook(onDisk(), added)).toBe(false);

    const locked = asOpened();
    locked.cells[0].metadata = { editable: false };
    expect(sameNotebook(onDisk(), locked)).toBe(false);

    const retitled = asOpened();
    retitled.metadata.title = 'other';
    expect(sameNotebook(onDisk(), retitled)).toBe(false);
  });

  it('holds the same text whatever the order of the keys', () => {
    expect(notebookHeld(onDisk())).toBe(notebookHeld(asOpened()));
  });
});
