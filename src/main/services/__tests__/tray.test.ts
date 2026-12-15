/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

// @vitest-environment node

/**
 * The tray's menu from its parts — the sessions waiting, then the
 * products' — each under the other with a line between, an entry that
 * goes somewhere clicked, one that does not greyed, the switch a
 * checkbox; and its tooltip, each part's line or the app's name.
 */

import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ Menu: {}, Tray: vi.fn() }));
vi.mock('electron-log/main', () => ({ default: { warn: vi.fn() } }));

import { trayMenuOf, trayTooltipOf } from '../tray';

describe('the tray', () => {
  it('has no entry and the app’s name with no part', () => {
    expect(trayMenuOf({})).toEqual([]);
    expect(trayTooltipOf({})).toBe('Datalayer');
    expect(trayMenuOf({ sessions: null, products: null })).toEqual([]);
  });

  it('lists the sessions’ part, then the products’, a line between', () => {
    const open = vi.fn();
    const toggle = vi.fn();
    const menu = trayMenuOf({
      products: {
        tooltip: '2 calls wait for your approval',
        items: [
          { label: '2 calls wait for your approval', onClick: open },
          { label: 'example.com: 61 · C' },
          { label: 'Notify me', checked: true, onClick: toggle },
        ],
      },
      sessions: {
        tooltip: '1 session waits for you',
        items: [{ label: 'A session', onClick: vi.fn() }],
      },
    });
    expect(menu.map(entry => entry.label ?? entry.type)).toEqual([
      'A session',
      'separator',
      '2 calls wait for your approval',
      'example.com: 61 · C',
      'Notify me',
    ]);
    // An entry that goes somewhere is clicked; one that does not is a line of text.
    expect(menu[2].click).toBe(open);
    expect(menu[3]).toEqual({ label: 'example.com: 61 · C', enabled: false });
    // The switch is a checkbox.
    expect(menu[4]).toEqual({
      label: 'Notify me',
      type: 'checkbox',
      checked: true,
      click: toggle,
    });
  });

  it('says each part’s line in its tooltip', () => {
    expect(
      trayTooltipOf({
        sessions: { tooltip: '1 session waits for you', items: [] },
        products: { tooltip: '2 calls wait for your approval', items: [] },
      })
    ).toBe('1 session waits for you · 2 calls wait for your approval');
    expect(
      trayTooltipOf({ products: { tooltip: '', items: [{ label: 'x' }] } })
    ).toBe('Datalayer');
  });
});
