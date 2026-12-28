/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * What a person's avatar shows, as on the web: the avatar they chose (an
 * icon of the set or an emoji, IAM's `avatar_icon_s`), else the profile's
 * picture when IAM gives a usable one, else the person's initial.
 *
 * IAM's `avatar_url_s` can name a picture that no longer loads: a signed
 * link taken from the identity provider at sign-in expires, and the image
 * host then answers 403. The avatar falls back to the initial when the
 * image fails, so a dead link never draws a broken image.
 *
 * @module renderer/components/app/userAvatar
 */

import { principalAvatarOf } from '@datalayer/core/lib/components/principal/PrincipalAppearance';

/** The fields of a user the avatar reads. */
export interface AvatarUser {
  /** The chosen avatar, as IAM keeps it (`@datalayer/icons-react:…`, `emoji:…`). */
  avatarIcon?: string;
  avatarUrl?: string;
  displayName?: string;
  handle?: string;
}

/** Gravatar's default image: a placeholder, not the person's picture. */
const GRAVATAR_DEFAULT_PREFIX = 'https://www.gravatar.com/avatar';

/**
 * The picture to load, or `undefined` for none: only an absolute `https:`
 * URL (what the renderer's policy allows), and not Gravatar's placeholder.
 */
export function avatarSourceOf(url: string | undefined): string | undefined {
  const value = url?.trim();
  if (!value) {
    return undefined;
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return undefined;
  }
  if (parsed.protocol !== 'https:') {
    return undefined;
  }
  if (value.startsWith(GRAVATAR_DEFAULT_PREFIX)) {
    return undefined;
  }
  return value;
}

/** The letter drawn when there is no picture: the handle's, else the name's. */
export function avatarInitialOf(user: AvatarUser): string {
  const source = user.handle?.trim() || user.displayName?.trim() || '';
  const letter = Array.from(source)[0];
  return letter ? letter.toUpperCase() : '?';
}

/** What an avatar draws: the chosen avatar, a picture, or a letter. */
export type AvatarShown =
  | { kind: 'chosen'; avatar: string }
  | { kind: 'picture'; src: string; initial: string }
  | { kind: 'initial'; initial: string };

/**
 * What the avatar of a person draws: the avatar they chose when it is one
 * of the set (core's own check), else their picture, else their initial.
 * A picture keeps the initial beside it: a dead link falls back to it.
 */
export function avatarShownOf(user: AvatarUser): AvatarShown {
  const avatar = user.avatarIcon?.trim();
  if (avatar && principalAvatarOf(avatar)) {
    return { kind: 'chosen', avatar };
  }
  const initial = avatarInitialOf(user);
  const src = avatarSourceOf(user.avatarUrl);
  return src ? { kind: 'picture', src, initial } : { kind: 'initial', initial };
}
