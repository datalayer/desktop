/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The person's menu, under the avatar at the right of the header: who is
 * signed in (the name, the handle, the email) at its top, then *Profile*,
 * *Settings* and, after a divider, *Sign out*.
 *
 * It is Primer's ActionMenu: a click, Enter or Space on the avatar opens
 * it, the arrows move through its entries, Escape closes it and gives the
 * focus back to the avatar. It also opens when the pointer comes over the
 * avatar, as the appearance menu beside it does, and closes a moment after
 * the pointer left both.
 *
 * @module renderer/components/app/UserMenu
 */

import React, { useEffect, useRef } from 'react';
import { ActionList, ActionMenu, Header, Text } from '@primer/react';
import { Box, EntityAvatar } from '@datalayer/primer-addons';
import { GearIcon, PersonIcon, SignOutIcon } from '@primer/octicons-react';
import { UserMenuProps } from '../../../shared/types';
import { avatarInitialOf, avatarSourceOf } from './userAvatar';

/** The words of the menu. */
export const USER_MENU_WORDS = {
  profile: 'Profile',
  settings: 'Settings',
  signOut: 'Sign out',
} as const;

/**
 * User menu dropdown component for the application header.
 */
const UserMenu: React.FC<UserMenuProps> = ({
  user,
  isOpen,
  onOpenChange,
  onProfile,
  onSettings,
  onLogout,
}) => {
  // The picture when it loads, the initial when there is none or it fails.
  const avatar = (size: number) => (
    <EntityAvatar
      src={avatarSourceOf(user.avatarUrl)}
      alt=""
      size={size}
      shape="circle"
      ground="emphasis"
      sx={{ flexShrink: 0 }}
    >
      {avatarInitialOf(user)}
    </EntityAvatar>
  );

  // Opens on hover like the appearance menu; closes a moment after the
  // pointer leaves both the avatar and the menu, so it can be crossed.
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelClose = () => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };
  const openOnHover = () => {
    cancelClose();
    if (!isOpen) {
      onOpenChange(true);
    }
  };
  const closeAfterLeave = () => {
    cancelClose();
    closeTimer.current = setTimeout(() => onOpenChange(false), 200);
  };
  useEffect(() => cancelClose, []);

  // A click on the avatar opens the menu and never closes what the hover
  // just opened: closing is leaving it, Escape, or a choice in it.
  const pressed = useRef(false);

  const name = user.displayName || user.handle;

  return (
    <Header.Item onMouseEnter={openOnHover} onMouseLeave={closeAfterLeave}>
      <ActionMenu
        open={isOpen}
        onOpenChange={open => {
          cancelClose();
          if (!open && pressed.current) {
            return;
          }
          onOpenChange(open);
        }}
      >
        <ActionMenu.Anchor>
          <Box
            as="button"
            type="button"
            aria-label={`User menu for ${name}`}
            data-testid="user-menu-button"
            onMouseDown={() => {
              pressed.current = true;
            }}
            onMouseUp={() => {
              setTimeout(() => {
                pressed.current = false;
              }, 0);
            }}
            onMouseLeave={() => {
              pressed.current = false;
            }}
            sx={{
              p: 0,
              border: 'none',
              bg: 'transparent',
              display: 'flex',
              alignItems: 'center',
              borderRadius: '50%',
              cursor: 'pointer',
              '&:hover': { opacity: 0.8 },
              '&:focus-visible': {
                outline: '2px solid',
                outlineColor: 'accent.fg',
                outlineOffset: '2px',
              },
            }}
          >
            {avatar(32)}
          </Box>
        </ActionMenu.Anchor>
        <ActionMenu.Overlay width="medium" align="end">
          <Box
            onMouseEnter={cancelClose}
            onMouseLeave={closeAfterLeave}
            data-testid="user-menu"
          >
            <Box
              data-testid="user-menu-identity"
              sx={{
                px: 3,
                py: 3,
                borderBottom: '1px solid',
                borderColor: 'border.default',
                display: 'flex',
                alignItems: 'center',
                gap: 2,
              }}
            >
              {avatar(40)}
              <Box sx={{ minWidth: 0 }}>
                <Text
                  sx={{
                    fontWeight: 'semibold',
                    display: 'block',
                    color: 'fg.default',
                  }}
                >
                  {name}
                </Text>
                {user.handle ? (
                  <Text
                    sx={{ fontSize: 0, color: 'fg.muted', display: 'block' }}
                  >
                    @{user.handle}
                  </Text>
                ) : null}
                {user.email ? (
                  <Text
                    sx={{
                      fontSize: 0,
                      color: 'fg.muted',
                      display: 'block',
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {user.email}
                  </Text>
                ) : null}
              </Box>
            </Box>
            <ActionList>
              <ActionList.Item onSelect={onProfile}>
                <ActionList.LeadingVisual>
                  <PersonIcon />
                </ActionList.LeadingVisual>
                {USER_MENU_WORDS.profile}
              </ActionList.Item>
              <ActionList.Item onSelect={onSettings}>
                <ActionList.LeadingVisual>
                  <GearIcon />
                </ActionList.LeadingVisual>
                {USER_MENU_WORDS.settings}
              </ActionList.Item>
              <ActionList.Divider />
              <ActionList.Item variant="danger" onSelect={onLogout}>
                <ActionList.LeadingVisual>
                  <SignOutIcon />
                </ActionList.LeadingVisual>
                {USER_MENU_WORDS.signOut}
              </ActionList.Item>
            </ActionList>
          </Box>
        </ActionMenu.Overlay>
      </ActionMenu>
    </Header.Item>
  );
};

export default UserMenu;
