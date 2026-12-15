/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The tray (the menu-bar item on macOS): one icon, its menu in two parts —
 * the sessions waiting for the person (`attention.ts`) and the products
 * (`product-attention.ts`: the calls waiting for an approval, the last
 * score). Each part is set by its owner; the menu is built again from
 * both, a separator between them.
 *
 * `trayMenuOf` and `trayTooltipOf` are pure; the Electron `Tray` is made
 * on the first part set, and a machine without a tray logs it once.
 *
 * @module main/services/tray
 */

import { join } from 'path';
import { Menu, type MenuItemConstructorOptions, Tray } from 'electron';
import log from 'electron-log/main';

/** One entry of the tray's menu. */
export interface TrayItem {
  label: string;
  /** What a click does; an entry without one is a line of text. */
  onClick?: () => void;
  /** A checkbox, checked or not. */
  checked?: boolean;
}

/** One part of the tray: its line of the tooltip and its entries. */
export interface TrayPart {
  tooltip: string;
  items: TrayItem[];
}

/** The parts, in the menu's order. */
export const TRAY_PARTS = ['sessions', 'products'] as const;

/** One of the parts. */
export type TrayPartName = (typeof TRAY_PARTS)[number];

/** What the tray shows now. */
export type TrayParts = Partial<Record<TrayPartName, TrayPart | null>>;

/**
 * The tray's menu from its parts, a separator between two that have entries.
 *
 * @param parts - The parts set.
 *
 * @returns Electron's template.
 */
export function trayMenuOf(parts: TrayParts): MenuItemConstructorOptions[] {
  const menu: MenuItemConstructorOptions[] = [];
  for (const name of TRAY_PARTS) {
    const items = parts[name]?.items ?? [];
    if (items.length === 0) {
      continue;
    }
    if (menu.length > 0) {
      menu.push({ type: 'separator' });
    }
    for (const item of items) {
      menu.push(
        item.checked === undefined
          ? item.onClick
            ? { label: item.label, click: item.onClick }
            : { label: item.label, enabled: false }
          : {
              label: item.label,
              type: 'checkbox',
              checked: item.checked,
              click: item.onClick,
            }
      );
    }
  }
  return menu;
}

/** The tray's tooltip: each part's line, or the app's name when none says anything. */
export function trayTooltipOf(parts: TrayParts): string {
  const lines = TRAY_PARTS.map(name => parts[name]?.tooltip ?? '').filter(
    Boolean
  );
  return lines.length > 0 ? lines.join(' · ') : 'Datalayer';
}

let tray: Tray | null = null;
let refused = false;
const shown: TrayParts = {};

/**
 * Sets one part of the tray and draws it again.
 *
 * @param name - The part.
 * @param part - Its tooltip and entries; null takes it away.
 */
export function setTrayPart(name: TrayPartName, part: TrayPart | null): void {
  shown[name] = part;
  if (refused) {
    return;
  }
  if (!tray) {
    try {
      tray = new Tray(join(__dirname, '../../resources/icon.png'));
    } catch (error) {
      refused = true;
      log.warn(
        `[Tray] No tray: ${error instanceof Error ? error.message : String(error)}`
      );
      return;
    }
  }
  tray.setToolTip(trayTooltipOf(shown));
  tray.setContextMenu(Menu.buildFromTemplate(trayMenuOf(shown)));
}
