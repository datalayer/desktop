/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The editor of a `.docs` file: Datalayer Docs' own `DocEditor` over the
 * document the file holds (`parseDocsFile`: `{title?, content}`, or an
 * editor state alone), saved back as `datalayer docs` writes it
 * (`serializeDocsFile`), its title kept.
 *
 * The editor tells its content a moment after typing stops
 * (`CHANGE_DELAY_MS`): what is saved is the content last told. The code
 * cells do not run here: a file of this machine has no runtime.
 *
 * @module renderer/components/files/DocsFileBody
 */

import { forwardRef, useImperativeHandle, useMemo, useRef } from 'react';
import { Box, Notice } from '@datalayer/primer-addons';
import { AlertIcon } from '@primer/octicons-react';
import {
  DocEditor,
  type DocsFile,
  parseDocsFile,
  serializeDocsFile,
} from '@datalayer/docs/lib/embed';
import '@datalayer/docs/style/index.css';
import type { FileBodyHandle, FileBodyProps } from './types';

/** How long typing pauses before the editor tells its content, in ms. */
export const CHANGE_DELAY_MS = 250;

/** The document a `.docs` file's text holds, or why it is none. */
export function documentOfText(
  text: string
): { file: DocsFile } | { refusal: string } {
  try {
    return { file: parseDocsFile(text) };
  } catch (error) {
    return { refusal: error instanceof Error ? error.message : String(error) };
  }
}

const DocsFileBody = forwardRef<FileBodyHandle, FileBodyProps>(
  ({ text, fileKey, write, onDirty }, ref) => {
    const read = useMemo(() => documentOfText(text), [text]);
    const file = 'file' in read ? read.file : null;
    // The content last told by the editor, and the one last saved, as text.
    const latest = useRef<DocsFile['content'] | null>(null);
    const saved = useRef<string>('');
    const held = useRef<DocsFile | null | undefined>(undefined);
    if (held.current !== file) {
      held.current = file;
      latest.current = file ? file.content : null;
      saved.current = file ? JSON.stringify(file.content) : '';
    }
    useImperativeHandle(
      ref,
      () => ({
        save: async () => {
          const content = latest.current;
          if (!file || !content) {
            return false;
          }
          try {
            await write(
              serializeDocsFile(
                file.title === undefined
                  ? { content }
                  : { title: file.title, content }
              )
            );
          } catch {
            // The page said why.
            return false;
          }
          saved.current = JSON.stringify(content);
          onDirty(JSON.stringify(latest.current) !== saved.current);
          return true;
        },
      }),
      [file, write, onDirty]
    );
    if (!file) {
      return (
        <Notice tone="danger" icon={AlertIcon} sx={{ m: 3 }}>
          {'refusal' in read ? read.refusal : ''}
        </Notice>
      );
    }
    return (
      <Box sx={{ height: '100%', overflow: 'auto' }}>
        <DocEditor
          content={file.content}
          documentKey={fileKey}
          changeDelay={CHANGE_DELAY_MS}
          onChange={content => {
            latest.current = content;
            onDirty(JSON.stringify(content) !== saved.current);
          }}
        />
      </Box>
    );
  }
);
DocsFileBody.displayName = 'DocsFileBody';

export default DocsFileBody;
