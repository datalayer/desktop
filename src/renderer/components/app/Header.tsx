/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Application header component with navigation and user menu.
 *
 * @module renderer/components/app/Header
 */

import React, { useState } from 'react';
import { Button, Header, Text } from '@primer/react';
import { SearchIcon } from '@primer/octicons-react';
import {
  AppearanceMenuWithStore,
  DatalayerLogoText,
  useSystemColorMode,
} from '@datalayer/primer-addons';
import { PALETTE_ACCELERATOR, shortcutSaid } from '../../../shared/commands';
import type { ProductKey } from '../../../shared/navigation';
import { useThemeStore } from '../../theme/themeStore';
import ProductSwitch from './ProductSwitch';
import UserMenu from './UserMenu';
import { User } from '../../../shared/types';

/** How many theme swatches the appearance menu lays on a line, at most. */
export const THEMES_PER_LINE = 6;

export interface AppHeaderProps {
  /** The product in front. */
  product: ProductKey;
  onProduct: (product: ProductKey) => void;
  /** Opens the command palette. */
  onPalette: () => void;
  /** Whether the shortcuts are written the Mac's way. */
  mac: boolean;
  isAuthenticated: boolean;
  user: User | null;
  /** The avatar's *Profile*. */
  onProfile: () => void;
  /** The avatar's *Settings*. */
  onSettings: () => void;
  onLogout: () => void;
}

/**
 * The app's header, the same on every page: the logo, the switch between
 * Home, Agent Ready, Agent Studio and Agent Server, then, at the right,
 * the button of the command palette (its shortcut written on it), the
 * appearance menu and the person's menu (*Profile*, *Settings*, *Sign out*).
 */
const AppHeader: React.FC<AppHeaderProps> = ({
  product,
  onProduct,
  onPalette,
  mac,
  isAuthenticated,
  user,
  onProfile,
  onSettings,
  onLogout,
}) => {
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const colorMode = useThemeStore(state => state.colorMode);
  const themeVariant = useThemeStore(state => state.theme);
  const systemColorMode = useSystemColorMode();
  const resolvedColorMode = colorMode === 'auto' ? systemColorMode : colorMode;

  return (
    <Header
      sx={{
        backgroundColor: 'canvas.default',
        color: 'fg.default',
        borderBottom: '1px solid',
        borderColor: 'border.default',
        // The appearance menu's overlay is drawn inside the header (not in a
        // portal): Primer's Header clips its overflow (overflow: auto), which
        // hid the overlay below the header's edge, and the header must stack
        // above the page it opens over.
        overflow: 'visible',
        position: 'relative',
        zIndex: 100,
      }}
    >
      <Header.Item sx={{ mr: 3 }}>
        <DatalayerLogoText
          size={24}
          colorMode={resolvedColorMode}
          variant={themeVariant}
          inverse
          aria-label="Datalayer"
        />
      </Header.Item>

      <Header.Item>
        <ProductSwitch product={product} onProduct={onProduct} mac={mac} />
      </Header.Item>

      <Header.Item full />

      <Header.Item sx={{ mr: 2 }}>
        <Button
          size="small"
          leadingVisual={SearchIcon}
          aria-label="Open the command palette"
          aria-keyshortcuts={mac ? 'Meta+K' : 'Control+K'}
          onClick={onPalette}
          data-testid="palette-button"
          sx={{ color: 'fg.muted', fontWeight: 'normal' }}
          trailingVisual={() => (
            <Text
              as="kbd"
              sx={{ fontFamily: 'inherit', fontSize: 0, color: 'fg.subtle' }}
            >
              {shortcutSaid(PALETTE_ACCELERATOR, mac)}
            </Text>
          )}
        >
          Search actions
        </Button>
      </Header.Item>

      <Header.Item sx={{ mr: 2 }}>
        <AppearanceMenuWithStore
          useStore={useThemeStore}
          themesPerLine={THEMES_PER_LINE}
        />
      </Header.Item>

      {isAuthenticated && user && (
        <UserMenu
          user={user}
          isOpen={isUserMenuOpen}
          onOpenChange={setIsUserMenuOpen}
          onProfile={onProfile}
          onSettings={onSettings}
          onLogout={onLogout}
        />
      )}
    </Header>
  );
};

export default AppHeader;
