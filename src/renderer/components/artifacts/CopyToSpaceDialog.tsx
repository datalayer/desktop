/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * *Copy to a space…*: the account's spaces are read, the person picks one,
 * and a copy of a deck or a spreadsheet file of this machine is created
 * there. Shown only while somebody is signed in.
 *
 * @module renderer/components/artifacts/CopyToSpaceDialog
 */

import React, { useEffect, useState } from 'react';
import { Dialog, FormControl, Select, Spinner, Text } from '@primer/react';
import { Box, Notice } from '@datalayer/primer-addons';
import { AlertIcon } from '@primer/octicons-react';
import { ARTIFACTS_WORDS } from '../../../shared/artifacts';
import type { SpaceInfo } from '../../../shared/types';
import { defaultSpaceOf, readSpaces, saidOf } from '../../utils/spaces';

/** Props for {@link CopyToSpaceDialog}. */
export interface CopyToSpaceDialogProps {
  /** The file's name. */
  name: string;
  /** The space picked, or undefined when declined. */
  onAnswer: (space: SpaceInfo | undefined) => void;
}

const CopyToSpaceDialog: React.FC<CopyToSpaceDialogProps> = ({
  name,
  onAnswer,
}) => {
  const [spaces, setSpaces] = useState<SpaceInfo[] | null>(null);
  const [uid, setUid] = useState('');
  const [refused, setRefused] = useState('');

  useEffect(() => {
    let alive = true;
    readSpaces().then(
      read => {
        if (alive) {
          setSpaces(read);
          setUid(defaultSpaceOf(read)?.uid ?? '');
        }
      },
      error => {
        if (alive) {
          setSpaces([]);
          setRefused(ARTIFACTS_WORDS.cloud.spacesNotRead(saidOf(error)));
        }
      }
    );
    return () => {
      alive = false;
    };
  }, []);

  const picked = spaces?.find(space => space.uid === uid);
  const none = spaces !== null && spaces.length === 0 && !refused;

  return (
    <Dialog
      title={ARTIFACTS_WORDS.local.copyTitle(name)}
      onClose={() => onAnswer(undefined)}
      footerButtons={[
        { content: 'Cancel', onClick: () => onAnswer(undefined) },
        {
          content: ARTIFACTS_WORDS.local.copy,
          buttonType: 'primary',
          disabled: !picked,
          onClick: () => onAnswer(picked),
        },
      ]}
    >
      <Box
        data-testid="copy-to-space"
        sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}
      >
        <Text as="p" sx={{ m: 0, color: 'fg.muted' }}>
          {ARTIFACTS_WORDS.local.copySays(name)}
        </Text>
        {refused || none ? (
          <Notice tone="danger" icon={AlertIcon}>
            {refused || ARTIFACTS_WORDS.cloud.noSpace}
          </Notice>
        ) : null}
        {spaces === null ? (
          <Spinner size="small" />
        ) : spaces.length > 0 ? (
          <FormControl>
            <FormControl.Label>{ARTIFACTS_WORDS.cloud.space}</FormControl.Label>
            <Select value={uid} onChange={event => setUid(event.target.value)}>
              {spaces.map(space => (
                <Select.Option key={space.uid} value={space.uid ?? ''}>
                  {space.name}
                </Select.Option>
              ))}
            </Select>
          </FormControl>
        ) : null}
      </Box>
    </Dialog>
  );
};

export default CopyToSpaceDialog;
