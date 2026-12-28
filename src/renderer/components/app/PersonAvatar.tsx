/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * A person's avatar, the same in the header, the person's menu and the
 * Profile page: the avatar they chose, drawn by core's `UserAvatar` as the
 * web app draws it, else their picture, else their initial.
 *
 * @module renderer/components/app/PersonAvatar
 */

import React from 'react';
import { UserAvatar } from '@datalayer/core/lib/components/avatars/UserAvatar';
import { EntityAvatar } from '@datalayer/primer-addons';
import { useRingPalette } from '../../navigation/ring';
import { type AvatarUser, avatarShownOf } from './userAvatar';

/** Props for {@link PersonAvatar}. */
export interface PersonAvatarProps {
  person: AvatarUser;
  /** The avatar's edge, in pixels. */
  size: number;
}

const PersonAvatar: React.FC<PersonAvatarProps> = ({ person, size }) => {
  // The app's own theme colours a chosen icon: core reads another store.
  const ink = useRingPalette().primary;
  const shown = avatarShownOf(person);
  if (shown.kind === 'chosen') {
    return (
      <UserAvatar
        avatar={shown.avatar}
        size={size}
        square={false}
        fallbackForeground={ink}
      />
    );
  }
  return (
    <EntityAvatar
      src={shown.kind === 'picture' ? shown.src : undefined}
      alt=""
      size={size}
      shape="circle"
      ground="emphasis"
      sx={{ flexShrink: 0 }}
    >
      {shown.initial}
    </EntityAvatar>
  );
};

export default PersonAvatar;
