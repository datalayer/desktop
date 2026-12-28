/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { themeConfigs, themeVariants } from '@datalayer/primer-addons';
import AppHeader, { THEMES_PER_LINE } from '../Header';
import { useThemeStore } from '../../../theme/themeStore';

const props = {
  product: 'home' as const,
  onProduct: vi.fn(),
  onPalette: vi.fn(),
  mac: false,
  isAuthenticated: false,
  user: null,
  onProfile: vi.fn(),
  onSettings: vi.fn(),
  onLogout: vi.fn(),
};

describe('AppHeader navigation', () => {
  it('switches between Home, the three products and Spaces, the one in front marked', async () => {
    const onProduct = vi.fn();
    const user = userEvent.setup();
    render(<AppHeader {...props} product="server" onProduct={onProduct} />);

    const group = screen.getByRole('list', { name: 'Product' });
    const names = within(group)
      .getAllByRole('button')
      .map(button => button.textContent);
    expect(names).toEqual([
      'Home',
      'Agent Ready',
      'Agent Studio',
      'Agent Server',
      'Spaces',
    ]);
    expect(
      within(group).getByRole('button', { name: 'Agent Server' })
    ).toHaveAttribute('aria-current', 'true');

    await user.click(
      within(group).getByRole('button', { name: 'Agent Ready' })
    );
    expect(onProduct).toHaveBeenCalledWith('ready');
  });

  it('opens the command palette from its button, the shortcut written on it', async () => {
    const onPalette = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(<AppHeader {...props} onPalette={onPalette} />);

    const button = screen.getByRole('button', {
      name: 'Open the command palette',
    });
    expect(button).toHaveTextContent('Ctrl+K');
    await user.click(button);
    expect(onPalette).toHaveBeenCalledTimes(1);

    rerender(<AppHeader {...props} mac onPalette={onPalette} />);
    expect(
      screen.getByRole('button', { name: 'Open the command palette' })
    ).toHaveTextContent('⌘K');
  });
});

describe('AppHeader appearance', () => {
  it('shows the appearance menu, its trigger naming the stored colour mode', () => {
    useThemeStore.setState({ colorMode: 'dark', theme: 'matrix' });
    render(<AppHeader {...props} />);

    expect(
      screen.getByRole('button', { name: /^Color mode: Dark\./ })
    ).toBeInTheDocument();
  });

  it("writes the menu's choice to the desktop's theme store", async () => {
    useThemeStore.setState({ colorMode: 'light', theme: 'matrix' });
    const user = userEvent.setup();
    render(<AppHeader {...props} />);

    await user.hover(
      screen.getByRole('button', { name: /^Color mode: Light\./ })
    );
    await user.click(screen.getByRole('button', { name: 'Dark' }));

    expect(useThemeStore.getState().colorMode).toBe('dark');
    expect(useThemeStore.getState().theme).toBe('matrix');
  });

  it('lays six theme swatches on a line, at most', async () => {
    useThemeStore.setState({ colorMode: 'light', theme: 'matrix' });
    const user = userEvent.setup();
    render(<AppHeader {...props} />);
    await user.hover(
      screen.getByRole('button', { name: /^Color mode: Light\./ })
    );

    expect(THEMES_PER_LINE).toBe(6);
    const labels = new Set(themeVariants.map(one => themeConfigs[one].label));
    const swatches = screen
      .getAllByRole('button')
      .filter(button => labels.has(button.getAttribute('aria-label') ?? ''));
    expect(swatches).toHaveLength(themeVariants.length);

    // A line is the nearest box holding more than one swatch.
    const lineOf = (swatch: HTMLElement): HTMLElement => {
      let box = swatch.parentElement!;
      while (swatches.filter(one => box.contains(one)).length < 2) {
        box = box.parentElement!;
      }
      return box;
    };
    const first = lineOf(swatches[0]);
    expect(swatches.filter(one => first.contains(one))).toHaveLength(
      Math.min(THEMES_PER_LINE, themeVariants.length)
    );
  });
});
