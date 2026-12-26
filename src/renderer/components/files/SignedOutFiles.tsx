/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The files of this machine with nobody signed in: they are the machine's,
 * not the account's, so a deck, a spreadsheet or a document is opened,
 * edited and saved without one.
 *
 * - {@link SignedOutFilesBar} stands where the header and the sidebar are
 *   once signed in: the open files (the one in front marked, one with
 *   unsaved changes too, each closed from its tab), *Open a file…*, the
 *   way to the sign-in, and why a file was not opened.
 * - {@link SignedOutFilesNotice} is shown over the Login page: why a file
 *   was not opened, and the way back to the files still open.
 *
 * @module renderer/components/files/SignedOutFiles
 */

import React from 'react';
import { Button, IconButton, Text } from '@primer/react';
import { Box, Notice } from '@datalayer/primer-addons';
import {
  AlertIcon,
  FileDirectoryOpenFillIcon,
  SignInIcon,
  XIcon,
} from '@primer/octicons-react';
import { FILES_WORDS } from '../../../shared/files';
import { FILE_ICONS } from '../../navigation/icons';
import type { OpenFileRow } from '../app/ProductSidebar';

/** Props for {@link SignedOutFilesBar}. */
export interface SignedOutFilesBarProps {
  files: readonly OpenFileRow[];
  /** The file in front. */
  frontId: string | null;
  /** Why the last open or creation was refused; `''` for nothing. */
  said: string;
  onFront: (id: string) => void;
  onClose: (id: string) => void;
  /** The OS dialog, on the three kinds. */
  onPick: () => void;
  /** Shows the Login page; the files stay open. */
  onSignIn: () => void;
}

export const SignedOutFilesBar: React.FC<SignedOutFilesBarProps> = ({
  files,
  frontId,
  said,
  onFront,
  onClose,
  onPick,
  onSignIn,
}) => (
  <>
    <Box
      as="nav"
      aria-label={FILES_WORDS.openBar}
      data-testid="signed-out-files"
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 2,
        px: 3,
        py: 2,
        borderBottom: '1px solid',
        borderColor: 'border.default',
        bg: 'canvas.inset',
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          flex: 1,
          minWidth: 0,
          overflowX: 'auto',
        }}
      >
        {files.map(one => {
          const KindIcon = FILE_ICONS[one.kind];
          return (
            <Box
              key={one.id}
              sx={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}
            >
              <Button
                size="small"
                variant={one.id === frontId ? 'default' : 'invisible'}
                leadingVisual={KindIcon}
                aria-current={one.id === frontId ? 'page' : undefined}
                title={one.description}
                data-file={one.id}
                onClick={() => onFront(one.id)}
              >
                {one.unsaved ? `${one.name} •` : one.name}
              </Button>
              <IconButton
                icon={XIcon}
                aria-label={`Close ${one.name}`}
                size="small"
                variant="invisible"
                onClick={() => onClose(one.id)}
              />
            </Box>
          );
        })}
      </Box>
      <Text sx={{ fontSize: 0, color: 'fg.muted', flexShrink: 0 }}>
        {FILES_WORDS.signedOutSays}
      </Text>
      <Button
        size="small"
        leadingVisual={FileDirectoryOpenFillIcon}
        onClick={onPick}
      >
        {FILES_WORDS.open}
      </Button>
      <Button
        size="small"
        variant="primary"
        leadingVisual={SignInIcon}
        onClick={onSignIn}
      >
        {FILES_WORDS.signIn}
      </Button>
    </Box>
    {said ? (
      <Notice
        tone="danger"
        icon={AlertIcon}
        data-testid="files-said"
        sx={{ m: 2 }}
      >
        {said}
      </Notice>
    ) : null}
  </>
);

/** Props for {@link SignedOutFilesNotice}. */
export interface SignedOutFilesNoticeProps {
  /** How many files are open. */
  open: number;
  /** Why the last open or creation was refused; `''` for nothing. */
  said: string;
  /** Shows the files again. */
  onBack: () => void;
}

export const SignedOutFilesNotice: React.FC<SignedOutFilesNoticeProps> = ({
  open,
  said,
  onBack,
}) =>
  open === 0 && !said ? null : (
    <Box
      sx={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 1,
        display: 'flex',
        flexDirection: 'column',
        gap: 2,
        p: 2,
      }}
    >
      {said ? (
        <Notice tone="danger" icon={AlertIcon} data-testid="files-said">
          {said}
        </Notice>
      ) : null}
      {open > 0 ? (
        <Notice
          tone="accent"
          data-testid="files-open"
          actions={
            <Button size="small" onClick={onBack}>
              {FILES_WORDS.backToFiles}
            </Button>
          }
        >
          {FILES_WORDS.openFiles(open)}
        </Notice>
      ) : null}
    </Box>
  );
