/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

// @vitest-environment node

/**
 * The app's switches in `settings.json`: on unless the file says `false`
 * (absent, unreadable or another value is on), and written one at a time,
 * the other settings left as they are.
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DESKTOP_SETTINGS_FILE } from '../../../shared/appChat';
import {
  APPROVAL_NOTIFICATIONS_SETTING,
  settingOn,
  settingText,
  writeSetting,
} from '../desktop-settings';

let folder = '';
const file = { userData: () => folder };
const path = () => join(folder, DESKTOP_SETTINGS_FILE);

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'desktop-settings-'));
});
afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

describe('a switch of the settings', () => {
  it('is on with no file, with a file that does not say, and with one that cannot be read', () => {
    expect(settingOn(file, APPROVAL_NOTIFICATIONS_SETTING)).toBe(true);
    writeFileSync(path(), JSON.stringify({ other: 1 }));
    expect(settingOn(file, APPROVAL_NOTIFICATIONS_SETTING)).toBe(true);
    writeFileSync(path(), 'not json');
    expect(settingOn(file, APPROVAL_NOTIFICATIONS_SETTING)).toBe(true);
  });

  it('is off only when the file says false', () => {
    writeFileSync(path(), JSON.stringify({ approvalNotifications: false }));
    expect(settingOn(file, APPROVAL_NOTIFICATIONS_SETTING)).toBe(false);
  });

  it('is written with the other settings left as they are', () => {
    writeFileSync(path(), JSON.stringify({ other: 'stays' }));
    writeSetting(file, APPROVAL_NOTIFICATIONS_SETTING, false);
    expect(JSON.parse(readFileSync(path(), 'utf8'))).toEqual({
      other: 'stays',
      approvalNotifications: false,
    });
    writeSetting(file, APPROVAL_NOTIFICATIONS_SETTING, true);
    expect(settingOn(file, APPROVAL_NOTIFICATIONS_SETTING)).toBe(true);
  });

  it('is off when the file does not say, for one the person turns on', () => {
    expect(settingOn(file, 'attentionSound', false)).toBe(false);
    writeSetting(file, 'attentionSound', true);
    expect(settingOn(file, 'attentionSound', false)).toBe(true);
    writeSetting(file, 'attentionSound', false);
    expect(settingOn(file, 'attentionSound', false)).toBe(false);
  });

  it('keeps a text beside the switches, and reads none when there is none', () => {
    expect(settingText(file, 'agentPath')).toBeNull();
    writeSetting(file, APPROVAL_NOTIFICATIONS_SETTING, false);
    writeSetting(file, 'agentPath', '/opt/bin/agent');
    expect(settingText(file, 'agentPath')).toBe('/opt/bin/agent');
    expect(settingOn(file, APPROVAL_NOTIFICATIONS_SETTING)).toBe(false);
    // A switch is not a text.
    expect(settingText(file, APPROVAL_NOTIFICATIONS_SETTING)).toBeNull();
  });

  it('is written where no folder was yet', () => {
    folder = join(folder, 'new');
    writeSetting(file, APPROVAL_NOTIFICATIONS_SETTING, false);
    expect(settingOn(file, APPROVAL_NOTIFICATIONS_SETTING)).toBe(false);
  });
});
