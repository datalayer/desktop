/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The Share panel of an artifact or a space: `@datalayer/core`'s
 * `ShareAccessComponent`, the one of the web application — who has access
 * and at what level, people, teams and organizations added by name,
 * somebody without an account invited by email, a view-only link.
 *
 * Spacer says who may change the sharing: anybody else who may open the
 * item sees the same panel read-only. The panel is drawn once core's
 * stores are ready for it (`services/sharingSession`); a refusal is said
 * in its place.
 *
 * Loaded on the first press of a Share button: core's panel and its
 * stores are not part of the app's start.
 *
 * @module renderer/components/sharing/ShareDialog
 */

import { useEffect, useState } from 'react';
import { Dialog, Spinner, Text } from '@primer/react';
import { Box, Notice } from '@datalayer/primer-addons';
import { ShareAccessComponent } from '@datalayer/core/lib/components/sharing/ShareAccessComponent';
import {
  SHARED_LABELS,
  type ShareExposure,
  type ShareTarget,
  SHARING_WORDS,
  sharingUrlOf,
} from '../../../shared/sharing';
import { openSharingSession } from '../../services/sharingSession';

/** A space is shared with people, teams and organizations. */
const SPACE_PRINCIPAL_KINDS = ['personal', 'team', 'organization'] as const;

/** Props for {@link ShareDialog}. */
export interface ShareDialogProps {
  target: ShareTarget;
  /** How far it is shared, each time the panel reads or changes it. */
  onExposureChange: (exposure: ShareExposure) => void;
  onClose: () => void;
}

type Session =
  | { state: 'opening' }
  | { state: 'open'; requestUrl: string }
  | { state: 'refused'; why: string };

const ShareDialog = ({
  target,
  onExposureChange,
  onClose,
}: ShareDialogProps) => {
  const [session, setSession] = useState<Session>({ state: 'opening' });
  const { kind, uid } = target;
  useEffect(() => {
    let alive = true;
    setSession({ state: 'opening' });
    openSharingSession({ kind, uid }).then(
      services => {
        if (alive) {
          setSession({
            state: 'open',
            requestUrl: sharingUrlOf(services.spacerUrl, kind, uid),
          });
        }
      },
      error => {
        if (alive) {
          setSession({
            state: 'refused',
            why: error instanceof Error ? error.message : String(error),
          });
        }
      }
    );
    return () => {
      alive = false;
      // The sharing of this item is signed no longer.
      void window.desktopAPI.sharing.closed({ kind, uid });
    };
  }, [kind, uid]);

  if (session.state === 'open') {
    return (
      <ShareAccessComponent
        isOpen
        requestUrl={session.requestUrl}
        resourceLabel={SHARED_LABELS[kind]}
        resourceName={target.name}
        defaultAccessLevel="view"
        {...(kind === 'space' ? { principalKinds: SPACE_PRINCIPAL_KINDS } : {})}
        onExposureChange={onExposureChange}
        // Beyond accounts: an email invitation for someone without one,
        // and view-only links anyone may open.
        allowInvites
        allowLinks
        onClose={onClose}
      />
    );
  }
  return (
    <Dialog
      title={`${SHARING_WORDS.share} ${target.name}`}
      onClose={onClose}
      width="medium"
    >
      {session.state === 'refused' ? (
        <Notice tone="danger" data-testid="share-not-opened">
          {SHARING_WORDS.notOpened(session.why)}
        </Notice>
      ) : (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, p: 2 }}>
          <Spinner size="small" />
          <Text sx={{ color: 'fg.muted' }}>{SHARING_WORDS.opening}</Text>
        </Box>
      )}
    </Dialog>
  );
};

export default ShareDialog;
