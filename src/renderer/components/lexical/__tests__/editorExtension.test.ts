/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The desktop's document editor can insert every block its menus offer.
 *
 * The toolbar's *Insert* and the `/` menu are `@datalayer/docs`' and list
 * the blocks of its bundle. An editor composed of its own list of nodes
 * and plug-ins offered drawings and spreadsheets it could not insert:
 * *Insert* answered with nothing. Built headless, without React: the
 * blocks' insert commands that need no dialog are answered by the editor
 * itself; the React provider the composer brings stands in for it.
 */

import { describe, expect, it, vi } from 'vitest';
import { buildEditorFromExtensions } from '@lexical/extension';
import { ReactProviderExtension } from '@lexical/react/ReactProviderExtension';
import {
  $getRoot,
  $nodesOfType,
  defineExtension,
  type LexicalEditor,
} from 'lexical';

// The notebook stack is reached only when a cell renders, which nothing here does.
vi.mock('@datalayer/jupyter-react', () => ({}));

import {
  DeckNode,
  DesignSvgNode,
  ExcalidrawNode,
  INSERT_DECK_COMMAND,
  INSERT_SPREADSHEET_COMMAND,
  INSERT_VIDEO_COMMAND,
  SpreadsheetNode,
  VideoNode,
} from '@datalayer/docs';
import { createDesktopEditorExtension } from '../editorExtension';

const build = (collaborative: boolean): LexicalEditor =>
  buildEditorFromExtensions(
    defineExtension({
      name: '[test]',
      dependencies: [
        ReactProviderExtension,
        createDesktopEditorExtension(collaborative),
      ],
    })
  );

describe('the desktop document editor', () => {
  it.each([false, true])(
    'registers the nodes of the blocks it offers (collaborative: %s)',
    collaborative => {
      const editor = build(collaborative);
      expect(
        editor.hasNodes([
          ExcalidrawNode,
          SpreadsheetNode,
          DeckNode,
          VideoNode,
          DesignSvgNode,
        ])
      ).toBe(true);
    }
  );

  it.each([
    ['a spreadsheet', INSERT_SPREADSHEET_COMMAND, SpreadsheetNode],
    ['a deck', INSERT_DECK_COMMAND, DeckNode],
    ['a video', INSERT_VIDEO_COMMAND, VideoNode],
  ] as const)('inserts %s', (_, command, Node) => {
    const editor = build(false);
    editor.update(
      () => {
        $getRoot().selectEnd();
        expect(editor.dispatchCommand(command, undefined)).toBe(true);
      },
      { discrete: true }
    );
    expect(editor.getEditorState().read(() => $nodesOfType(Node).length)).toBe(
      1
    );
  });
});
