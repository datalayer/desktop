/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The app's `settings.json` under its user data folder, read and changed
 * one key at a time: the other keys a person wrote by hand (`agentPath`,
 * `attentionSound`) are left as they are.
 *
 * @module main/services/desktop-settings
 */

import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { DESKTOP_SETTINGS_FILE } from '../../shared/appChat';

/** The setting that turns the notification of a new approval off (`false`); on when absent. */
export const APPROVAL_NOTIFICATIONS_SETTING = 'approvalNotifications';

/** Where the settings are. */
export interface SettingsFile {
  /** The app's user data folder. */
  userData: () => string;
}

const read = (file: SettingsFile): Record<string, unknown> => {
  try {
    const parsed: unknown = JSON.parse(
      readFileSync(join(file.userData(), DESKTOP_SETTINGS_FILE), 'utf8')
    );
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
};

/**
 * A switch of the settings: what the file says, else what it is when the
 * file says nothing — on for one the person turns off
 * (`approvalNotifications`), off for one the person turns on
 * (`attentionSound`).
 *
 * @param file - Where the settings are.
 * @param name - The setting.
 * @param absent - What it is when the file does not say.
 *
 * @returns Whether it is on.
 */
export function settingOn(
  file: SettingsFile,
  name: string,
  absent = true
): boolean {
  const value = read(file)[name];
  return typeof value === 'boolean' ? value : absent;
}

/**
 * A text of the settings (`agentPath`).
 *
 * @param file - Where the settings are.
 * @param name - The setting.
 *
 * @returns Its value; null when the file has none.
 */
export function settingText(file: SettingsFile, name: string): string | null {
  const value = read(file)[name];
  return typeof value === 'string' ? value : null;
}

/**
 * Writes one setting, the others kept as they are.
 *
 * @param file - Where the settings are.
 * @param name - The setting.
 * @param value - Its new value.
 */
export function writeSetting(
  file: SettingsFile,
  name: string,
  value: boolean | string
): void {
  const path = join(file.userData(), DESKTOP_SETTINGS_FILE);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(
    path,
    JSON.stringify({ ...read(file), [name]: value }, null, 2)
  );
}
