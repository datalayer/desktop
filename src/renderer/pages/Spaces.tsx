/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Spaces: the person's documents, notebooks, decks and spreadsheets, in
 * two sections that list them the same way (`components/artifacts`):
 *
 * - **Cloud spaces**, the spaces of the signed-in account and what the one
 *   picked holds. With nobody signed in the section says so, with a
 *   *Sign in* button and nothing else: nothing of the account is mounted.
 * - **This machine**, the files of this machine the app opened or saved.
 *   They need no account.
 *
 * Both sections stay mounted while the other shows: the space picked and
 * the filter are found again. An artifact opens in the editor of its kind,
 * on a place of its own (`App`).
 *
 * @module renderer/pages/Spaces
 */

import React from 'react';
import { Button } from '@primer/react';
import { Box, Notice } from '@datalayer/primer-addons';
import { SignInIcon } from '@primer/octicons-react';
import { ARTIFACTS_WORDS } from '../../shared/artifacts';
import { CLOUD_SPACES_PLACE, sectionAt } from '../../shared/navigation';
import CloudArtifacts, {
  type CloudArtifactsProps,
} from '../components/artifacts/CloudArtifacts';
import LocalArtifacts, {
  type LocalArtifactsProps,
} from '../components/artifacts/LocalArtifacts';

/** The sections of Spaces. */
export type SpacesSection = 'cloud' | 'local';

/** Props for {@link Spaces}. */
export interface SpacesProps
  extends
    Omit<CloudArtifactsProps, 'active'>,
    Pick<LocalArtifactsProps, 'files'> {
  /** The section shown. */
  section: SpacesSection;
  /** Whether a section of Spaces is in front. */
  active: boolean;
  isAuthenticated: boolean;
  /** Shows the Login page. */
  onSignIn: () => void;
}

const shown = (visible: boolean) => ({
  display: visible ? 'block' : 'none',
  height: '100%',
  overflow: 'hidden',
});

const Spaces: React.FC<SpacesProps> = ({
  section,
  active,
  isAuthenticated,
  files,
  onNotebook,
  onDocument,
  onSpaceFile,
  onCopyToMachine,
  onGone,
  onRenamed,
  onSignIn,
}) => (
  <>
    <Box
      sx={shown(section === 'cloud')}
      data-spaces-section="cloud"
      data-shown={section === 'cloud'}
    >
      {isAuthenticated ? (
        <CloudArtifacts
          active={active && section === 'cloud'}
          onNotebook={onNotebook}
          onDocument={onDocument}
          onSpaceFile={onSpaceFile}
          onCopyToMachine={onCopyToMachine}
          onGone={onGone}
          onRenamed={onRenamed}
        />
      ) : (
        <Box
          as="section"
          aria-label={sectionAt(CLOUD_SPACES_PLACE)?.label}
          data-testid="cloud-signed-out"
          sx={{ p: 3 }}
        >
          <Notice
            tone="accent"
            actions={
              <Button
                size="small"
                variant="primary"
                leadingVisual={SignInIcon}
                onClick={onSignIn}
              >
                {ARTIFACTS_WORDS.cloud.signIn}
              </Button>
            }
          >
            {ARTIFACTS_WORDS.cloud.signedOut}
          </Notice>
        </Box>
      )}
    </Box>
    <Box
      sx={shown(section === 'local')}
      data-spaces-section="local"
      data-shown={section === 'local'}
    >
      <LocalArtifacts
        active={active && section === 'local'}
        signedIn={isAuthenticated}
        files={files}
      />
    </Box>
  </>
);

export default Spaces;
