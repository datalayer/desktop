/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The bar above an artifact open in its editor: *Back* to the section of
 * Spaces it belongs to — Cloud spaces for a notebook or a document of a
 * space, This machine for a file. The artifact stays open, listed in the
 * sidebar.
 *
 * @module renderer/components/artifacts/BackBar
 */

import React from 'react';
import { Button } from '@primer/react';
import { Box } from '@datalayer/primer-addons';
import { ArrowLeftIcon } from '@primer/octicons-react';
import { ARTIFACTS_WORDS } from '../../../shared/artifacts';
import {
  type PlaceId,
  sectionAt,
  sectionOfArtifact,
} from '../../../shared/navigation';

/** Props for {@link BackBar}. */
export interface BackBarProps {
  /** The open artifact's place. */
  place: PlaceId;
  onPlace: (place: PlaceId) => void;
}

const BackBar: React.FC<BackBarProps> = ({ place, onPlace }) => {
  const back = sectionOfArtifact(place);
  if (!back) {
    throw new Error(`${place} is no open artifact of Spaces.`);
  }
  return (
    <Box
      as="nav"
      aria-label="Back"
      data-testid="artifact-back"
      sx={{
        display: 'flex',
        alignItems: 'center',
        px: 2,
        py: 1,
        flexShrink: 0,
        borderBottom: '1px solid',
        borderColor: 'border.muted',
      }}
    >
      <Button
        size="small"
        variant="invisible"
        leadingVisual={ArrowLeftIcon}
        data-back-to={back}
        onClick={() => onPlace(back)}
      >
        {ARTIFACTS_WORDS.back(sectionAt(back)?.label ?? '')}
      </Button>
    </Box>
  );
};

export default BackBar;
