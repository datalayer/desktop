/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Home's recent files: the few files of this machine opened or saved last,
 * the newest first, each opened in the app's own editor by its name, and
 * *All files*, which leads to Spaces' *This machine* — where a file is
 * created, renamed, moved to the trash or picked on disk.
 *
 * The list is the main process's (`files:recent`), read when Home comes to
 * the front and when it changes.
 *
 * @module renderer/components/home/RecentFiles
 */

import React from 'react';
import { Heading, Link, Text } from '@primer/react';
import { Box, Card, Notice } from '@datalayer/primer-addons';
import { AlertIcon, ArrowRightIcon } from '@primer/octicons-react';
import {
  FILE_KIND_FACTS,
  fileFolderOf,
  FILES_WORDS,
} from '../../../shared/files';
import { useRecentFiles } from '../../hooks/useRecentFiles';
import { FILE_ICONS } from '../../navigation/icons';

/** How many files Home lists. */
export const HOME_RECENT_FILES = 5;

/** Props for {@link RecentFiles}. */
export interface RecentFilesProps {
  /** Whether Home is in front: the list is read again each time. */
  active: boolean;
  /** Why the last open was refused; `''` for nothing. */
  said: string;
  onOpen: (path: string) => void;
  /** Goes to every file: Spaces' *This machine*. */
  onAll: () => void;
}

const groupTitle = { fontSize: 1, m: 0, color: 'fg.muted', fontWeight: 600 };

const RecentFiles: React.FC<RecentFilesProps> = ({
  active,
  said,
  onOpen,
  onAll,
}) => {
  const { recent, refused } = useRecentFiles(active);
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
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Heading as="h3" sx={groupTitle}>
            {FILES_WORDS.title}
          </Heading>
          <Text sx={{ fontSize: 0, color: 'fg.muted' }}>
            {FILES_WORDS.says}
          </Text>
        </Box>
        <Link
          as="button"
          type="button"
          data-testid="home-all-files"
          onClick={onAll}
          sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}
        >
          {FILES_WORDS.allFiles}
          <ArrowRightIcon size={16} />
        </Link>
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
          {recent.slice(0, HOME_RECENT_FILES).map(file => {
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
              </Box>
            );
          })}
        </Box>
      )}
    </Card>
  );
};

export default RecentFiles;
