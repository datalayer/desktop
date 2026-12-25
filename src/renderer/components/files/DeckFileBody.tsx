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
    useImperativeHandle(
      ref,
      () => ({
        save: async () => {
          if (!editor.current) {
            return false;
          }
          try {
            return await editor.current.save();
          } catch {
            // The editor said why in its bar.
            return false;
          }
        },
      }),
      []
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
        savedValue={read.spec}
        specText={YAML_SPEC_TEXT}
        toolbar={toolbar}
        deckKey={fileKey}
        hideSave
        editText
        onSave={spec => write(deckSpecToYaml(spec))}
        onStateChange={state => onDirty(state.dirty)}
      />
    );
  }
);
DeckFileBody.displayName = 'DeckFileBody';

export default DeckFileBody;
