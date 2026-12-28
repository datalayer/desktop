/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Spaces' cloud side: the spaces of the signed-in account, the one picked,
 * and its documents, notebooks, decks and spreadsheets in the artifacts
 * manager (`ArtifactsManager`). An artifact is created under a name,
 * opened in the editor of its kind (a place of Spaces), renamed, deleted
 * from the space once the person confirms (its editor closed), and copied
 * to this machine as a file of its kind. **Share**, beside the space
 * picked, opens who that space is shared with.
 *
 * Mounted only while somebody is signed in: it reads the account.
 *
 * @module renderer/components/artifacts/CloudArtifacts
 */

import React, { useState } from 'react';
import { Dialog, FormControl, Select, Text } from '@primer/react';
import { Box } from '@datalayer/primer-addons';
import { DesktopDownloadIcon } from '@primer/octicons-react';
import {
  type Artifact,
  ARTIFACT_FACTS,
  type ArtifactKind,
  ARTIFACTS_WORDS,
  spaceFileKindOfArtifact,
} from '../../../shared/artifacts';
import type { FileKind } from '../../../shared/files';
import { CLOUD_SPACES_PLACE, sectionAt } from '../../../shared/navigation';
import type { SpaceFile } from '../../../shared/spaceFiles';
import { cloudArtifactText } from '../../files/artifactCopies';
import { useCloudSpaces } from '../../hooks/useCloudSpaces';
import { saidOf } from '../../utils/spaces';
import AskTextDialog from '../sessions/AskTextDialog';
import ShareControl from '../sharing/ShareControl';
import ArtifactsManager from './ArtifactsManager';

/** A notebook or a document of a space, as its editor is given it. */
export type CloudArtifactOpened = {
  id: string;
  name: string;
  path: string;
  description?: string;
};

/** Props for {@link CloudArtifacts}. */
export interface CloudArtifactsProps {
  /** Whether the section is in front: the space is read again each time. */
  active: boolean;
  onNotebook: (notebook: CloudArtifactOpened) => void;
  onDocument: (document: CloudArtifactOpened) => void;
  /** A deck or a spreadsheet opened in its editor. */
  onSpaceFile: (file: SpaceFile) => void;
  /** Writes a new file of this machine with a text: the person chooses where. */
  onCopyToMachine: (
    kind: FileKind,
    name: string,
    text: string
  ) => Promise<void>;
  /** An artifact was deleted from its space, by its uid: its editor is closed. */
  onGone: (uid: string) => void;
  /** An artifact was renamed in its space, by its uid: its open editor takes the name. */
  onRenamed: (uid: string, name: string) => void;
}

const CloudArtifacts: React.FC<CloudArtifactsProps> = ({
  active,
  onNotebook,
  onDocument,
  onSpaceFile,
  onCopyToMachine,
  onGone,
  onRenamed,
}) => {
  const cloud = useCloudSpaces(active);
  const [creating, setCreating] = useState<ArtifactKind | null>(null);
  const [renaming, setRenaming] = useState<Artifact | null>(null);
  const [deleting, setDeleting] = useState<Artifact | null>(null);
  const section = sectionAt(CLOUD_SPACES_PLACE);
  const spaceName = cloud.space?.name ?? '';

  const open = (artifact: Artifact): void => {
    const fileKind = spaceFileKindOfArtifact(artifact.kind);
    if (fileKind) {
      onSpaceFile({
        uid: artifact.id,
        kind: fileKind,
        name: artifact.name,
        description: artifact.description ?? '',
      });
      return;
    }
    const opened: CloudArtifactOpened = {
      id: artifact.id,
      name: artifact.name,
      path: `/${artifact.name}`,
      description: artifact.description,
    };
    if (artifact.kind === 'notebook') {
      onNotebook(opened);
    } else {
      onDocument(opened);
    }
  };

  const copy = async (artifact: Artifact): Promise<void> => {
    cloud.refuse('');
    try {
      await onCopyToMachine(
        ARTIFACT_FACTS[artifact.kind].file,
        artifact.name,
        await cloudArtifactText(artifact)
      );
    } catch (error) {
      cloud.refuse(
        ARTIFACTS_WORDS.cloud.notCopied(artifact.name, saidOf(error))
      );
    }
  };

  const noSpace = cloud.spaces !== null && cloud.spaces.length === 0;

  return (
    <>
      <ArtifactsManager
        side="cloud"
        title={section?.label ?? ''}
        says={section?.purpose}
        artifacts={cloud.artifacts}
        refreshing={cloud.refreshing}
        problem={
          cloud.problem || (noSpace ? ARTIFACTS_WORDS.cloud.noSpace : '')
        }
        canCreate={cloud.space !== null}
        tools={
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 2,
              minWidth: 200,
            }}
          >
            <FormControl disabled={!cloud.spaces || cloud.spaces.length === 0}>
              <FormControl.Label visuallyHidden>
                {ARTIFACTS_WORDS.cloud.space}
              </FormControl.Label>
              <Select
                size="small"
                value={cloud.space?.uid ?? ''}
                onChange={event => cloud.pick(event.target.value)}
              >
                {(cloud.spaces ?? []).map(space => (
                  <Select.Option key={space.uid} value={space.uid}>
                    {space.name}
                  </Select.Option>
                ))}
              </Select>
            </FormControl>
            {/* Who the space picked is shared with */}
            <ShareControl
              target={
                cloud.space?.uid
                  ? {
                      kind: 'space',
                      uid: cloud.space.uid,
                      name: cloud.space.name ?? '',
                    }
                  : undefined
              }
            />
          </Box>
        }
        onNew={setCreating}
        onOpen={open}
        onRename={setRenaming}
        deleteLabel={ARTIFACTS_WORDS.delete}
        onDelete={setDeleting}
        onRefresh={() => void cloud.refresh()}
        more={[
          {
            key: 'copy-to-machine',
            label: ARTIFACTS_WORDS.copyToMachine,
            icon: DesktopDownloadIcon,
            run: artifact => void copy(artifact),
          },
        ]}
      />

      {creating ? (
        <AskTextDialog
          key={creating}
          question={{
            title: ARTIFACTS_WORDS.newTitle(creating),
            label: ARTIFACTS_WORDS.newLabel(creating),
            says: ARTIFACTS_WORDS.cloud.newSays(creating, spaceName),
            value: '',
            confirm: ARTIFACTS_WORDS.create,
          }}
          onAnswer={name => {
            const kind = creating;
            setCreating(null);
            const named = name?.trim();
            if (named) {
              void cloud.create(kind, named);
            }
          }}
        />
      ) : null}

      {renaming ? (
        <AskTextDialog
          key={renaming.id}
          question={{
            title: ARTIFACTS_WORDS.renameTitle(renaming.name),
            label: ARTIFACTS_WORDS.renameLabel,
            value: renaming.name,
            confirm: ARTIFACTS_WORDS.rename,
          }}
          onAnswer={name => {
            const artifact = renaming;
            setRenaming(null);
            const named = name?.trim();
            if (named && named !== artifact.name) {
              void cloud.rename(artifact, named).then(renamed => {
                if (renamed) {
                  onRenamed(artifact.id, named);
                }
              });
            }
          }}
        />
      ) : null}

      {deleting ? (
        <Dialog
          title={ARTIFACTS_WORDS.cloud.deleteTitle(deleting.name)}
          role="alertdialog"
          onClose={() => setDeleting(null)}
          footerButtons={[
            { content: 'Cancel', onClick: () => setDeleting(null) },
            {
              content: ARTIFACTS_WORDS.delete,
              buttonType: 'danger',
              onClick: () => {
                const artifact = deleting;
                setDeleting(null);
                void cloud.remove(artifact).then(removed => {
                  if (removed) {
                    onGone(artifact.id);
                  }
                });
              },
            },
          ]}
        >
          <Text as="p" sx={{ m: 0 }} data-testid="artifact-delete-confirm">
            {ARTIFACTS_WORDS.cloud.deleteSays(deleting.name, spaceName)}
          </Text>
        </Dialog>
      ) : null}
    </>
  );
};

export default CloudArtifacts;
