/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The Share button of an artifact or a space, and the panel it opens: the
 * same in every editor and on Cloud spaces — one icon, one word, the last
 * of its row.
 *
 * The button says how far the thing is shared once the panel has read it
 * (private, shared with a number of people, anyone with the link, public),
 * and reads **Shared** for somebody who can open it but not change who has
 * access. The panel tells it (`onExposureChange`): the button asks the
 * services nothing, and the panel is loaded on its first press, so an
 * editor opens no slower for having it.
 *
 * @module renderer/components/sharing/ShareControl
 */

import { lazy, Suspense, useCallback, useState } from 'react';
import { Button, VisuallyHidden } from '@primer/react';
import {
  GlobeIcon,
  type Icon,
  LockIcon,
  PeopleIcon,
  ShareAndroidIcon,
} from '@primer/octicons-react';
import {
  type ShareExposure,
  type ShareTarget,
  exposureWords,
  SHARING_WORDS,
} from '../../../shared/sharing';

const ShareDialog = lazy(() => import('./ShareDialog'));

/** The mark of an exposure: a lock, people, or the globe. */
export function exposureIcon(exposure: ShareExposure | undefined): Icon {
  if (!exposure) {
    return ShareAndroidIcon;
  }
  if (exposure.public || exposure.link) {
    return GlobeIcon;
  }
  if (!exposure.canManage || exposure.shares > 0 || exposure.inherited) {
    return PeopleIcon;
  }
  return LockIcon;
}

/** Props for {@link ShareControl}. */
export interface ShareControlProps {
  /** What is shared; none (no space picked yet) disables the button. */
  target: ShareTarget | undefined;
}

const ShareControl = ({ target }: ShareControlProps) => {
  const [open, setOpen] = useState(false);
  // What the panel last said, forgotten when the button is another item's.
  const [said, setSaid] = useState<{ uid: string; exposure: ShareExposure }>();
  const uid = target?.uid;
  const say = useCallback(
    (exposure: ShareExposure) => {
      if (uid) {
        setSaid({ uid, exposure });
      }
    },
    [uid]
  );
  const close = useCallback(() => setOpen(false), []);
  const exposure = said && said.uid === uid ? said.exposure : undefined;
  const words = exposure ? exposureWords(exposure) : undefined;
  const counted =
    exposure &&
    exposure.canManage &&
    exposure.shares > 0 &&
    !exposure.link &&
    !exposure.public;
  return (
    <>
      <Button
        size="small"
        leadingVisual={exposureIcon(exposure)}
        count={counted ? exposure.shares : undefined}
        disabled={!target}
        onClick={() => setOpen(true)}
        title={words}
        data-testid="share-button"
        data-share-kind={target?.kind}
        data-share-exposure={words}
      >
        {exposure && !exposure.canManage
          ? SHARING_WORDS.shared
          : SHARING_WORDS.share}
        {words ? (
          <VisuallyHidden>, {words.toLowerCase()}</VisuallyHidden>
        ) : null}
      </Button>
      {open && target ? (
        <Suspense fallback={null}>
          <ShareDialog
            key={`${target.kind}-${target.uid}`}
            target={target}
            onExposureChange={say}
            onClose={close}
          />
        </Suspense>
      ) : null}
    </>
  );
};

export default ShareControl;
