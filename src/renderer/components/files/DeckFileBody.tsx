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
 * A deck of a space is given its room (`collaboration`): the editor joins
 * it (the CRDT is loaded then, not with this module), the deck is the
 * room's, the people on it are in the editor's header, and a room that may
 * only be viewed makes it read only. The editor has nothing to save there;
 * the save asked here validates the deck on screen and writes the copy the
 * space keeps, and "unsaved" counts the person's own changes since.
 *
 * @module renderer/components/files/DeckFileBody
 */

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import { Notice } from '@datalayer/primer-addons';
import { AlertIcon } from '@primer/octicons-react';
import {
  DeckEditor,
  type DeckEditorHandle,
  DecksHostProvider,
  type DeckSpec,
  type DecksTheme,
  deckSpecToYaml,
  useDeckThemeOverride,
  validateDeckSpec,
  YAML_SPEC_TEXT,
} from '@datalayer/decks';
import {
  useContributedDeckComponents,
  useDeckToolbarItems,
} from '@datalayer/decks/plugin';
import type { FileBodyHandle, FileBodyProps } from './types';
import { useThemeStore } from '../../theme/themeStore';

/**
 * The theme a deck is drawn in here: the app's own theme and colour mode
 * (the deck's *Follow the host*), with what the deck asks for itself laid
 * over. Without it the deck would wear the decks package's default theme,
 * not the one the app around it wears.
 */
export function useDesktopDeckTheme(): DecksTheme {
  const theme = useThemeStore(state => state.theme);
  const colorMode = useThemeStore(state => state.colorMode);
  const asked = useDeckThemeOverride();
  return {
    theme: asked.variant ?? theme,
    colorMode: asked.colorMode ?? colorMode,
  };
}

const DECKS_HOST = { useTheme: useDesktopDeckTheme };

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
  ({ text, fileKey, write, onDirty, collaboration, onViewOnly }, ref) => {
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
          if (collaboration) {
            // In a room the editor saves nothing: the copy is written here.
            const checked = validateDeckSpec(editor.current.spec());
            if (!checked.valid || !checked.spec) {
              return false;
            }
            const taken = changes.current;
            await write(deckSpecToYaml(checked.spec));
            written.current = taken;
            onDirty(changes.current !== written.current);
            return true;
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
      [onDirty, collaboration, write]
    );
    // What the door said: the room's own word makes the editor read only.
    const viewOnly = collaboration?.readOnly;
    useEffect(() => {
      if (viewOnly !== undefined) {
        onViewOnly?.(viewOnly);
      }
    }, [viewOnly, onViewOnly]);
    if ('refusal' in read) {
      return (
        <Notice tone="danger" icon={AlertIcon} sx={{ m: 3 }}>
          {read.refusal}
        </Notice>
      );
    }
    return (
      <DecksHostProvider host={DECKS_HOST}>
        <DeckEditor
          ref={editor}
          defaultValue={read.spec}
          {...(collaboration ? { collaboration } : {})}
          specText={YAML_SPEC_TEXT}
          toolbar={toolbar}
          deckKey={fileKey}
          hideSave
          // The slide takes the width (no thumbnails until asked for) and
          // the buttons show their mark alone, each named by its tooltip.
          thumbnailsOpen={false}
          markControls
          editText
          onChange={() => {
            changes.current += 1;
            if (collaboration) {
              onDirty(true);
            }
          }}
          onSave={spec => {
            written.current = changes.current;
            return write(deckSpecToYaml(spec));
          }}
          // In a room the editor is never "unsaved": the changes are counted above.
          onStateChange={state => {
            if (!collaboration) {
              onDirty(state.dirty);
            }
          }}
        />
      </DecksHostProvider>
    );
  }
);
DeckFileBody.displayName = 'DeckFileBody';

export default DeckFileBody;
