/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Shared theme store for the desktop app.
 *
 * Wraps `createThemeStore` from `@datalayer/primer-addons` so that color
 * mode and theme variant are persisted to localStorage and can be driven
 * from the appearance menu in the header while being consumed by the
 * `ThemedProvider` that wraps the whole application.
 *
 * @module renderer/theme/themeStore
 */

import { createThemeStore } from '@datalayer/primer-addons';

/**
 * Persisted theme store instance for the desktop app.
 */
export const useThemeStore: ReturnType<typeof createThemeStore> =
  createThemeStore('datalayer-desktop-theme', {
    colorMode: 'light',
    theme: 'agent',
  });

export default useThemeStore;

/**
 * The desktop's theme, as `<Chat>` takes it: a chat follows the theme the
 * person chose for the desktop, never another store's.
 *
 * @returns The theme variant and color mode chosen in the desktop.
 */
export function useChatTheme(): {
  themeVariant: string;
  colorMode: 'light' | 'dark' | 'auto';
} {
  const themeVariant = useThemeStore(state => state.theme);
  const colorMode = useThemeStore(state => state.colorMode);
  return { themeVariant, colorMode };
}
