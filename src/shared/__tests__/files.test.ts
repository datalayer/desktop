/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The files the app edits: four kinds, one extension each; a retired
 * extension refused in a sentence naming the new one; a file's name from a
 * title; the recent files, the newest first; what the window's close asks.
 */

import { describe, expect, it } from 'vitest';
import {
  FILE_EXTENSIONS,
  FILE_KIND_FACTS,
  FILE_KINDS,
  fileFolderOf,
  fileIdOf,
  fileKindOf,
  fileNameFromTitle,
  fileNameOf,
  fileRefusalOf,
  fileStemOf,
  RECENT_FILES,
  recentFilesOf,
  UNSAVED_CHOICES,
  unsavedQuestionOf,
  withRecentFile,
} from '../files';

describe('the kinds', () => {
  it('are a deck, a spreadsheet, a board, a document and a notebook, one extension each', () => {
    expect(FILE_KINDS.map(kind => FILE_KIND_FACTS[kind].extension)).toEqual([
      '.deck',
      '.cells',
      '.board',
      '.docs',
      '.ipynb',
    ]);
    expect(FILE_EXTENSIONS).toEqual([
      'deck',
      'cells',
      'board',
      'docs',
      'ipynb',
    ]);
    expect(fileKindOf('/home/ada/Plan.BOARD')).toBe('board');
    expect(fileNameFromTitle('Q4 plan', 'board')).toBe('Q4 plan.board');
    expect(fileKindOf('/home/ada/Analysis.ipynb')).toBe('ipynb');
    expect(fileNameFromTitle('Q4 analysis', 'ipynb')).toBe('Q4 analysis.ipynb');
  });

  it('reads a kind from a name or a path, whatever its case', () => {
    expect(fileKindOf('/home/ada/talk.deck')).toBe('deck');
    expect(fileKindOf('C:\\Users\\ada\\Budget.CELLS')).toBe('cells');
    expect(fileKindOf('notes.docs')).toBe('docs');
    expect(fileKindOf('notes.docs.bak')).toBeNull();
    expect(fileKindOf('.deck')).toBeNull();
    expect(fileKindOf('/home/ada.deck/readme')).toBeNull();
  });

  it('opens no retired extension: .dlex and .lexical are named .docs', () => {
    for (const name of ['notes.dlex', 'notes.lexical']) {
      expect(fileKindOf(name)).toBeNull();
      expect(fileRefusalOf(`/home/ada/${name}`)).toContain(
        'a document file is .docs now'
      );
      expect(fileRefusalOf(name)).toContain('Rename it notes.docs.');
    }
    expect(fileKindOf('talk.yaml')).toBeNull();
    expect(fileRefusalOf('talk.yaml')).toBe(
      'talk.yaml is not a file the app edits: it opens .deck (decks), .cells (spreadsheets), .board (boards), .docs (documents), .ipynb (notebooks).'
    );
  });
});

describe('a file’s name', () => {
  it('is cut from its path, with its folder and its stem', () => {
    expect(fileNameOf('/home/ada/talks/q4.deck')).toBe('q4.deck');
    expect(fileNameOf('C:\\talks\\q4.deck')).toBe('q4.deck');
    expect(fileFolderOf('/home/ada/talks/q4.deck')).toBe('/home/ada/talks');
    expect(fileFolderOf('/q4.deck')).toBe('/');
    expect(fileFolderOf('q4.deck')).toBe('');
    expect(fileFolderOf('C:\\talks\\q4.deck')).toBe('C:\\talks');
    // A file at a drive's root: the root, not the drive's current folder.
    expect(fileFolderOf('C:\\analysis.ipynb')).toBe('C:\\');
    expect(fileFolderOf('d:/analysis.ipynb')).toBe('d:/');
    expect(fileFolderOf('\\\\server\\share\\q4.deck')).toBe(
      '\\\\server\\share'
    );
    expect(fileStemOf('/home/ada/talks/q4.review.deck')).toBe('q4.review');
    expect(fileStemOf('readme.txt')).toBe('readme.txt');
  });

  it('is made from a title, without what a file name cannot hold', () => {
    expect(fileNameFromTitle('Q4 review', 'docs')).toBe('Q4 review.docs');
    expect(fileNameFromTitle('  a/b: c?  ', 'docs')).toBe('a-b- c.docs');
    expect(fileNameFromTitle('../..', 'cells')).toBe('untitled.cells');
    expect(fileNameFromTitle('x'.repeat(200), 'docs')).toHaveLength(101);
  });

  it('names a new deck as the decks server names decks', () => {
    expect(fileNameFromTitle('Q4 review', 'deck')).toBe('q4-review.deck');
    expect(fileNameFromTitle(' Été: bilan & suite! ', 'deck')).toBe(
      'ete-bilan-suite.deck'
    );
    expect(fileNameFromTitle('???', 'deck')).toBe('untitled.deck');
    expect(fileNameFromTitle('x'.repeat(200), 'deck')).toHaveLength(69);
  });

  it('gives the same id for the same path, another for another', () => {
    expect(fileIdOf('/a/talk.deck')).toBe(fileIdOf('/a/talk.deck'));
    expect(fileIdOf('/a/talk.deck')).not.toBe(fileIdOf('/b/talk.deck'));
    expect(fileIdOf('/a/talk.deck')).toMatch(/^[a-z0-9]+$/);
  });
});

describe('the recent files', () => {
  it('are read from what was stored: files of the three kinds, once each', () => {
    expect(recentFilesOf(undefined)).toEqual([]);
    expect(recentFilesOf({ files: 'x' })).toEqual([]);
    expect(
      recentFilesOf({
        files: [
          { path: '/a/talk.deck', openedAt: '2026-01-02T00:00:00Z' },
          { path: '/a/notes.dlex' },
          { path: '/a/talk.deck' },
          { path: 3 },
          null,
          { path: '/a/budget.cells' },
        ],
      })
    ).toEqual([
      {
        path: '/a/talk.deck',
        name: 'talk.deck',
        kind: 'deck',
        openedAt: '2026-01-02T00:00:00Z',
      },
      {
        path: '/a/budget.cells',
        name: 'budget.cells',
        kind: 'cells',
        openedAt: '',
      },
    ]);
  });

  it('put the file just opened first, and keep the newest twelve', () => {
    let recent = recentFilesOf(undefined);
    for (let index = 0; index < RECENT_FILES + 3; index += 1) {
      recent = withRecentFile(recent, `/a/${index}.docs`, `t${index}`);
    }
    expect(recent).toHaveLength(RECENT_FILES);
    expect(recent[0].path).toBe(`/a/${RECENT_FILES + 2}.docs`);
    recent = withRecentFile(recent, '/a/5.docs', 'again');
    expect(recent[0]).toMatchObject({ path: '/a/5.docs', openedAt: 'again' });
    expect(recent.filter(one => one.path === '/a/5.docs')).toHaveLength(1);
    expect(withRecentFile(recent, '/a/x.txt', 'now')).toEqual(recent);
  });
});

describe('the window’s close', () => {
  it('asks nothing when every file is saved', () => {
    expect(unsavedQuestionOf([])).toBeNull();
  });

  it('names the file, or counts them, with save, don’t save, cancel', () => {
    expect(unsavedQuestionOf(['talk.deck'])).toEqual({
      message: 'talk.deck has changes that are not saved.',
      detail: 'Save it before the window closes, or its changes are lost.',
      buttons: ['Save', 'Don’t save', 'Cancel'],
    });
    const two = unsavedQuestionOf(['talk.deck', 'notes.docs']);
    expect(two?.message).toBe('2 files have changes that are not saved.');
    expect(two?.detail).toContain('talk.deck, notes.docs');
    expect(two?.buttons).toHaveLength(UNSAVED_CHOICES.length);
    expect(two?.buttons[0]).toBe('Save all');
  });
});
