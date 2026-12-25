/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The editor of a `.deck` file: Datalayer Decks' own `DeckEditor` over the
 * deck the file's YAML holds, saved back as YAML (`deckSpecToYaml`, what
 * the decks server and *Export* write).
 *
 * The buttons above the deck and the components its slides may name are
 * read from the app's Reactor (`useDeckToolbarItems`,
 * `useContributedDeckComponents`): the decks' toolbar plugin is installed
 * there before this editor loads (`installDeckPlugins`), and another plugin
 * of that Reactor contributes a button or a component the same way.
 *
 * What "unsaved" is measured against is the editor's: the deck it started
 * from, then each deck it saved. The deck's changes are counted here
 * (`onChange`), so a save answers at once whether one came while the file
 * was being written.
 *
 * @module renderer/components/files/DeckFileBody
 */

import { forwardRef, useImperativeHandle, useMemo, useRef } from 'react';
import { Notice } from '@datalayer/primer-addons';
import { AlertIcon } from '@primer/octicons-react';
import {
  DeckEditor,
  type DeckEditorHandle,
  type DeckSpec,
  deckSpecToYaml,
  YAML_SPEC_TEXT,
} from '@datalayer/decks';
import {
  useContributedDeckComponents,
  useDeckToolbarItems,
} from '@datalayer/decks/plugin';
import type { FileBodyHandle, FileBodyProps } from './types';

/** The deck a `.deck` file's text holds, or why it is none. */
export function deckOfText(
  text: string
): { spec: DeckSpec } | { refusal: string } {
  const read = YAML_SPEC_TEXT.parse(text);
  if (read.issue) {
    return { refusal: `This is not a deck file: ${read.issue.message}` };
  }
  const value = read.value as { slides?: unknown } | null;
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    !Array.isArray(value.slides)
  ) {
    return {
      refusal:
        'This is not a deck file: its YAML should be a deck’s spec, with `deck` and a list of `slides`.',
    };
  }
  return { spec: value as DeckSpec };
}

const DeckFileBody = forwardRef<FileBodyHandle, FileBodyProps>(
  ({ text, fileKey, write, onDirty }, ref) => {
    const read = useMemo(() => deckOfText(text), [text]);
    const editor = useRef<DeckEditorHandle>(null);
    const toolbar = useDeckToolbarItems();
    useContributedDeckComponents();
    // The changes of the deck, counted, and the count the last write took.
    const changes = useRef(0);
    const written = useRef(0);
    useImperativeHandle(
      ref,
      () => ({
        save: async () => {
          if (!editor.current) {
            return false;
          }
          try {
            if (!(await editor.current.save())) {
              return false;
            }
          } catch {
            // The editor said why in its bar.
            return false;
          }
          onDirty(changes.current !== written.current);
          return true;
        },
      }),
      [onDirty]
    );
    if ('refusal' in read) {
      return (
        <Notice tone="danger" icon={AlertIcon} sx={{ m: 3 }}>
          {read.refusal}
        </Notice>
      );
    }
    return (
      <DeckEditor
        ref={editor}
        defaultValue={read.spec}
        specText={YAML_SPEC_TEXT}
        toolbar={toolbar}
        deckKey={fileKey}
        hideSave
        editText
        onChange={() => {
          changes.current += 1;
        }}
        onSave={spec => {
          written.current = changes.current;
          return write(deckSpecToYaml(spec));
        }}
        onStateChange={state => onDirty(state.dirty)}
      />
    );
  }
);
DeckFileBody.displayName = 'DeckFileBody';

export default DeckFileBody;
