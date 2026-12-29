/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * @module components/lexical/editorExtension
 * The root extension of the desktop's document editor.
 *
 * The document is `@datalayer/docs`' `JupyterLexicalExtension`, as in the
 * docs' own editor and the web app: every block the toolbar's *Insert* and
 * the `/` menu offer (drawings, spreadsheets, decks, videos, columns…) comes
 * with its node and the handler of its insert command. A list of nodes and
 * plug-ins kept here drifted from the bundle: the menus offered blocks the
 * editor could not insert.
 */

import { AutoFocusExtension } from '@lexical/extension';
import { HistoryExtension } from '@lexical/history';
import { configExtension, defineExtension } from 'lexical';
import { commentTheme, JupyterLexicalExtension } from '@datalayer/docs';

/**
 * The editor's root extension. A document in a room is filled by the room
 * and undone through it: it starts empty and keeps no history of its own.
 * Keep the result stable: the composer rebuilds the editor when it changes.
 */
export function createDesktopEditorExtension(collaborative: boolean) {
  return defineExtension({
    name: '@datalayer/desktop/LexicalEditor',
    namespace: 'Datalayer Desktop',
    theme: commentTheme,
    dependencies: [
      JupyterLexicalExtension,
      AutoFocusExtension,
      configExtension(HistoryExtension, { disabled: collaborative }),
    ],
    $initialEditorState: collaborative ? null : undefined,
  });
}
