/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

import { describe, it, expect, vi } from 'vitest';
import { avatarInitialOf, avatarShownOf, avatarSourceOf } from '../userAvatar';

describe('avatarSourceOf', () => {
  it('keeps an https picture', () => {
    const url = 'https://media.example.com/photo.jpg?e=1&t=abc';
    expect(avatarSourceOf(url)).toBe(url);
  });

  it('refuses no URL, an empty one, a relative one or http', () => {
    expect(avatarSourceOf(undefined)).toBeUndefined();
    expect(avatarSourceOf('   ')).toBeUndefined();
    expect(avatarSourceOf('/api/iam/v1/avatar')).toBeUndefined();
    expect(avatarSourceOf('http://example.com/a.png')).toBeUndefined();
  });

  it("refuses Gravatar's placeholder", () => {
    expect(
      avatarSourceOf('https://www.gravatar.com/avatar/abc?d=identicon')
    ).toBeUndefined();
  });
});

describe('avatarInitialOf', () => {
  it("draws the handle's initial, upper-cased", () => {
    expect(avatarInitialOf({ handle: 'echarles', displayName: 'Eric' })).toBe(
      'E'
    );
    expect(avatarInitialOf({ handle: 'zoe' })).toBe('Z');
  });

  it('falls back to the display name, then to a question mark', () => {
    expect(avatarInitialOf({ handle: ' ', displayName: 'ada lovelace' })).toBe(
      'A'
    );
    expect(avatarInitialOf({})).toBe('?');
  });
});

describe('avatarShownOf', () => {
  const picture = 'https://media.example.com/photo.jpg';
  const invader = '@datalayer/icons-react:SpaceInvadersAlien1Icon';

  it('draws the chosen avatar before the picture and the initial', () => {
    expect(
      avatarShownOf({ avatarIcon: invader, avatarUrl: picture, handle: 'ada' })
    ).toEqual({ kind: 'chosen', avatar: invader });
    expect(avatarShownOf({ avatarIcon: 'emoji:👾', handle: 'ada' })).toEqual({
      kind: 'chosen',
      avatar: 'emoji:👾',
    });
  });

  it('draws the picture with no chosen avatar, the initial kept for a dead link', () => {
    expect(avatarShownOf({ avatarUrl: picture, handle: 'ada' })).toEqual({
      kind: 'picture',
      src: picture,
      initial: 'A',
    });
    expect(
      avatarShownOf({ avatarIcon: '  ', avatarUrl: picture, handle: 'ada' })
    ).toEqual({ kind: 'picture', src: picture, initial: 'A' });
  });

  it('draws the initial with neither, or with an avatar outside the set', () => {
    expect(avatarShownOf({ handle: 'ada' })).toEqual({
      kind: 'initial',
      initial: 'A',
    });
    const said = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(
      avatarShownOf({
        avatarIcon: '@datalayer/icons-react:NoSuchIcon',
        handle: 'ada',
      })
    ).toEqual({ kind: 'initial', initial: 'A' });
    said.mockRestore();
  });
});
