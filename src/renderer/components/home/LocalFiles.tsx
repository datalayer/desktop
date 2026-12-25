/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Home's files: the decks, spreadsheets and documents of this machine
 * opened or saved lately, the newest first, each opened in the app's own
 * editor, shown in its folder, renamed, moved to the trash or removed from
 * the list; and a new file of
 * each kind, or one picked on disk.
 *
 * The list is the main process's (`files:recent`), read when Home comes to
 * the front and when it changes.
 *
 * @module renderer/components/home/LocalFiles
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Button, Heading, IconButton, Link, Text } from '@primer/react';
import { Box, Card, Notice } from '@datalayer/primer-addons';
import {
  AlertIcon,
  FileDirectoryIcon,
  FileDirectoryOpenFillIcon,
  PencilIcon,
  PlusIcon,
  TrashIcon,
  XIcon,
} from '@primer/octicons-react';
import {
  FILE_KIND_FACTS,
  FILE_KINDS,
  type FileKind,
  fileFolderOf,
  FILES_WORDS,
  type RecentFile,
} from '../../../shared/files';
import { FILE_ICONS } from '../../navigation/icons';

/** Props for {@link LocalFiles}. */
export interface LocalFilesProps {
  /** Whether Home is in front: the list is read again each time. */
  active: boolean;
  /** Why the last open or creation was refused; `''` for nothing. */
  said: string;
  /** Asks the title of a new file of a kind. */
  onNew: (kind: FileKind) => void;
  /** The OS dialog, on the three kinds. */
  onPick: () => void;
  onOpen: (path: string) => void;
  /** Asks a file's new name. */
  onRename: (path: string) => void;
  /** Asks before a file is moved to the trash. */
  onTrash: (path: string) => void;
}

const groupTitle = { fontSize: 1, m: 0, color: 'fg.muted', fontWeight: 600 };

const LocalFiles: React.FC<LocalFilesProps> = ({
  active,
  said,
  onNew,
  onPick,
  onOpen,
  onRename,
  onTrash,
}) => {
  const [recent, setRecent] = useState<RecentFile[] | null>(null);
  const [refused, setRefused] = useState('');

  const refresh = useCallback(async () => {
    try {
      setRecent(await window.desktopAPI.files.recent());
      setRefused('');
    } catch (error) {
      setRefused(error instanceof Error ? error.message : String(error));
    }
  }, []);

  useEffect(() => {
    if (active) {
      void refresh();
    }
  }, [active, refresh]);

  useEffect(
    () => window.desktopAPI.files.onRecentChanged(() => void refresh()),
    [refresh]
  );

  const forget = async (path: string) => {
    try {
      setRecent(await window.desktopAPI.files.forgetRecent(path));
    } catch (error) {
      setRefused(error instanceof Error ? error.message : String(error));
    }
  };

  const problem = said || refused;

  return (
    <Card
      as="section"
      border
      shadow="none"
      aria-label={FILES_WORDS.title}
      data-testid="home-files"
      sx={{ p: 4, gap: 3 }}
    >
      <Box
        sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}
      >
        <Box sx={{ flex: 1, minWidth: 180 }}>
          <Heading as="h3" sx={groupTitle}>
            {FILES_WORDS.title}
          </Heading>
          <Text sx={{ fontSize: 0, color: 'fg.muted' }}>
            {FILES_WORDS.says}
          </Text>
        </Box>
        {FILE_KINDS.map(kind => (
          <Button
            key={kind}
            size="small"
            leadingVisual={PlusIcon}
            data-new-file={kind}
            onClick={() => onNew(kind)}
          >
            {FILE_KIND_FACTS[kind].create}
          </Button>
        ))}
        <Button
          size="small"
          leadingVisual={FileDirectoryOpenFillIcon}
          onClick={onPick}
        >
          {FILES_WORDS.open}
        </Button>
      </Box>

      {problem ? (
        <Notice tone="danger" icon={AlertIcon} data-testid="home-files-said">
          {problem}
        </Notice>
      ) : null}

      {recent === null ? null : recent.length === 0 ? (
        <Text sx={{ fontSize: 1, color: 'fg.muted' }}>{FILES_WORDS.none}</Text>
      ) : (
        <Box as="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {recent.map(file => {
            const KindIcon = FILE_ICONS[file.kind];
            return (
              <Box
                as="li"
                key={file.path}
                data-recent-file={file.path}
                data-file-kind={file.kind}
                sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 1 }}
              >
                <Box sx={{ color: 'fg.muted', display: 'flex' }}>
                  <KindIcon
                    size={16}
                    aria-label={FILE_KIND_FACTS[file.kind].label}
                  />
                </Box>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Link
                    as="button"
                    type="button"
                    onClick={() => onOpen(file.path)}
                    sx={{ fontWeight: 'semibold', color: 'fg.default' }}
                  >
                    {file.name}
                  </Link>
                  <Text
                    title={file.path}
                    sx={{
                      display: 'block',
                      fontSize: 0,
                      color: 'fg.muted',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {fileFolderOf(file.path)}
                  </Text>
                </Box>
                <IconButton
                  icon={FileDirectoryIcon}
                  aria-label={`${FILES_WORDS.reveal}: ${file.name}`}
                  title={FILES_WORDS.reveal}
                  size="small"
                  variant="invisible"
                  onClick={() => void window.desktopAPI.shell.reveal(file.path)}
                />
                <IconButton
                  icon={PencilIcon}
                  aria-label={`${FILES_WORDS.rename}: ${file.name}`}
                  title={FILES_WORDS.rename}
                  size="small"
                  variant="invisible"
                  onClick={() => onRename(file.path)}
                />
                <IconButton
                  icon={TrashIcon}
                  aria-label={`${FILES_WORDS.trash}: ${file.name}`}
                  title={FILES_WORDS.trash}
                  size="small"
                  variant="invisible"
                  onClick={() => onTrash(file.path)}
                />
                <IconButton
                  icon={XIcon}
                  aria-label={`${FILES_WORDS.forget}: ${file.name}`}
                  title={FILES_WORDS.forget}
                  size="small"
                  variant="invisible"
                  onClick={() => void forget(file.path)}
                />
              </Box>
            );
          })}
        </Box>
      )}
    </Card>
  );
};

export default LocalFiles;
