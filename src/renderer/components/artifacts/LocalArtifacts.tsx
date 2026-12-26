/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Spaces' local side: the documents, notebooks, decks and spreadsheets that
 * are files of this machine — the ones the app opened or saved, as it
 * remembers them — in the artifacts manager (`ArtifactsManager`). A file
 * is created from a title, picked on disk (*Open a file…*), opened in the
 * editor of its kind, renamed in its folder, moved to the trash, shown in
 * its folder or removed from the list; signed in, a deck or a spreadsheet
 * is copied to a cloud space.
 *
 * The files are the machine's: the list needs no account. What is asked
 * about a file (its title, its new name, the trash) is the app's
 * (`hooks/useLocalFiles`, `components/files/LocalFilesDialogs`).
 *
 * @module renderer/components/artifacts/LocalArtifacts
 */

import React, { useMemo, useState } from 'react';
import { Button } from '@primer/react';
import {
  FileDirectoryIcon,
  FileDirectoryOpenFillIcon,
  UploadIcon,
  XIcon,
} from '@primer/octicons-react';
import {
  type Artifact,
  ARTIFACT_FACTS,
  artifactKindOfFile,
  ARTIFACTS_WORDS,
} from '../../../shared/artifacts';
import { fileFolderOf, fileStemOf, FILES_WORDS } from '../../../shared/files';
import { LOCAL_FILES_PLACE, sectionAt } from '../../../shared/navigation';
import type { SpaceInfo } from '../../../shared/types';
import { COPIED_TO_A_SPACE, copyTextToSpace } from '../../files/artifactCopies';
import type { LocalFilesState } from '../../hooks/useLocalFiles';
import { useRecentFiles } from '../../hooks/useRecentFiles';
import { saidOf } from '../../utils/spaces';
import ArtifactsManager, { type ArtifactAction } from './ArtifactsManager';
import CopyToSpaceDialog from './CopyToSpaceDialog';

/** Props for {@link LocalArtifacts}. */
export interface LocalArtifactsProps {
  /** Whether the section is in front: the list is read again each time. */
  active: boolean;
  /** Whether somebody is signed in: a copy to a space needs the account. */
  signedIn: boolean;
  /** The open files of the app and what it does with a file. */
  files: Pick<
    LocalFilesState,
    'files' | 'said' | 'ask' | 'pick' | 'openPath' | 'askRename' | 'askTrash'
  >;
}

const LocalArtifacts: React.FC<LocalArtifactsProps> = ({
  active,
  signedIn,
  files,
}) => {
  const { recent, refused, refresh, forget } = useRecentFiles(active);
  const [copying, setCopying] = useState<Artifact | null>(null);
  const [copy, setCopy] = useState({ done: '', refused: '' });
  const section = sectionAt(LOCAL_FILES_PLACE);

  const artifacts = useMemo<Artifact[] | null>(
    () =>
      recent === null
        ? null
        : recent.map(file => ({
            id: file.path,
            kind: artifactKindOfFile(file.kind),
            name: file.name,
            where: fileFolderOf(file.path),
            ...(file.changedAt ? { changedAt: file.changedAt } : {}),
          })),
    [recent]
  );

  const copyTo = async (
    artifact: Artifact,
    space: SpaceInfo
  ): Promise<void> => {
    setCopy({ done: '', refused: '' });
    const api = window.desktopAPI.files;
    try {
      // What the file holds on disk. A file not open in the app is not
      // watched once read.
      const read = await api.open(artifact.id);
      if (!files.files.some(one => one.file.path === artifact.id)) {
        void api.close(artifact.id);
      }
      await copyTextToSpace(
        read.text,
        artifact.kind,
        space.uid ?? space.id,
        fileStemOf(artifact.name)
      );
      setCopy({
        done: ARTIFACTS_WORDS.local.copied(artifact.name, space.name),
        refused: '',
      });
    } catch (error) {
      setCopy({
        done: '',
        refused: ARTIFACTS_WORDS.local.notCopied(artifact.name, saidOf(error)),
      });
    }
  };

  const more: ArtifactAction[] = [
    {
      key: 'reveal',
      label: FILES_WORDS.reveal,
      icon: FileDirectoryIcon,
      run: artifact => void window.desktopAPI.shell.reveal(artifact.id),
    },
    ...(signedIn
      ? [
          {
            key: 'copy-to-space',
            label: ARTIFACTS_WORDS.copyToSpace,
            icon: UploadIcon,
            offered: (artifact: Artifact) =>
              COPIED_TO_A_SPACE.includes(artifact.kind),
            run: setCopying,
          },
        ]
      : []),
    {
      key: 'forget',
      label: FILES_WORDS.forget,
      icon: XIcon,
      run: artifact => void forget(artifact.id),
    },
  ];

  return (
    <>
      <ArtifactsManager
        side="local"
        title={section?.label ?? ''}
        says={ARTIFACTS_WORDS.local.says}
        artifacts={artifacts}
        problem={files.said || refused || copy.refused}
        done={copy.done}
        tools={
          <Button
            size="small"
            leadingVisual={FileDirectoryOpenFillIcon}
            onClick={() => void files.pick()}
          >
            {FILES_WORDS.open}
          </Button>
        }
        onNew={kind => files.ask(ARTIFACT_FACTS[kind].file)}
        onOpen={artifact => void files.openPath(artifact.id)}
        onRename={artifact => files.askRename(artifact.id)}
        deleteLabel={FILES_WORDS.trash}
        onDelete={artifact => files.askTrash(artifact.id)}
        onRefresh={() => void refresh()}
        more={more}
      />
      {copying && signedIn ? (
        <CopyToSpaceDialog
          key={copying.id}
          name={copying.name}
          onAnswer={space => {
            const artifact = copying;
            setCopying(null);
            if (space) {
              void copyTo(artifact, space);
            }
          }}
        />
      ) : null}
    </>
  );
};

export default LocalArtifacts;
