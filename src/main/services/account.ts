/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The person's account, from the main process: who is signed in, read at
 * IAM with the token this process holds (no renderer holds it), their
 * name changed there, and what the app keeps on this machine — the
 * switches and the path of `settings.json`, the folders worked in, the
 * services it talks to, its version.
 *
 * `accountCalls` takes the token, IAM's address, `fetch`, the settings
 * file and the machine's facts, so the tests run without Electron or a
 * network.
 *
 * @module main/services/account
 */

import { app, ipcMain } from 'electron';
import log from 'electron-log/main';
import { DEFAULT_PLANE_URLS } from '@datalayer/core/lib/config/planes';
import { join } from 'path';
import {
  type AgentFound,
  type DesktopSettings,
  groupsOf,
  identityOf,
  namesAsked,
  type Profile,
  type ProfileNames,
  profileOf,
  type ServiceUrls,
  type SettingSwitch,
} from '../../shared/account';
import { DESKTOP_SETTINGS_FILE } from '../../shared/appChat';
import { landingOrigin } from '../../shared/apps';
import {
  IPC,
  readAgentPath,
  readProfileNames,
  readSettingSwitch,
} from '../../shared/types/ipc.types';
import { isDevelopment } from '../app/environment';
import { servicesOf } from './app-chat';
import { sdkBridge } from './datalayer-sdk-bridge';
import {
  type SettingsFile,
  settingOn,
  settingText,
  writeSetting,
} from './desktop-settings';
import { localRuntimes } from './local-runtime';
import { refusal, type SignedDeps } from './signed-fetch';

/** The sentence when a profile is asked for signed out. */
export const ACCOUNT_SIGNED_OUT = 'Sign in to Datalayer to see your profile.';

/** IAM's routes, under its address. */
const IAM_PATH = '/api/iam/v1';

/** What the account's calls need of the world. */
export interface AccountDeps extends SignedDeps {
  /** IAM's base URL. */
  iamUrl: () => string;
  /** Where `settings.json` is. */
  settings: SettingsFile;
  /** `agent` as the app finds it now. */
  agent: () => Promise<AgentFound>;
  /** The folders worked in, the last one first. */
  folders: () => string[];
  services: () => ServiceUrls;
  version: () => string;
  /** A switch was turned: who else shows it (the tray) is told. */
  switched: (name: SettingSwitch, on: boolean) => void;
  /** The names were changed at IAM: the app's own copy of the person is read again. */
  renamed: () => Promise<void>;
}

/**
 * The account's calls, over the given world.
 *
 * @param deps - The token, IAM, `fetch`, the settings file, the machine.
 *
 * @returns The calls.
 */
export function accountCalls(deps: AccountDeps) {
  const iam = (path: string): string =>
    `${deps.iamUrl().replace(/\/+$/, '')}${IAM_PATH}${path}`;

  const signed = (): Record<string, string> => {
    const token = deps.token();
    if (!token) {
      throw new Error(ACCOUNT_SIGNED_OUT);
    }
    return { Authorization: `Bearer ${token}` };
  };

  const profile = async (): Promise<Profile> => {
    const headers = signed();
    const answered = await deps.fetch(iam('/whoami'), { headers });
    if (!answered.ok) {
      throw new Error(
        await refusal(answered, 'Your profile could not be read')
      );
    }
    const person = profileOf(await answered.json());
    // The organizations and the teams on their own: a refusal leaves the
    // person read, and the page says that part could not be.
    try {
      const listed = await deps.fetch(iam('/principals/shareable'), {
        headers,
      });
      if (listed.ok) {
        return { ...person, ...groupsOf(await listed.json()) };
      }
    } catch {
      // Said by the page: the two lists stay unread.
    }
    return person;
  };

  return {
    /** Who is signed in, with their organizations and teams. */
    profile,
    /** The first and last name changed at IAM, then the person read again. */
    async rename(names: ProfileNames): Promise<Profile> {
      const asked = namesAsked(names);
      if (!asked.ok) {
        throw new Error(asked.sentence);
      }
      const answered = await deps.fetch(iam('/me'), {
        method: 'PUT',
        headers: { ...signed(), 'Content-Type': 'application/json' },
        body: JSON.stringify(asked.names),
      });
      if (!answered.ok) {
        throw new Error(
          await refusal(answered, 'Your name could not be saved')
        );
      }
      await deps.renamed();
      return profile();
    },
    /** What the app keeps on this machine. */
    async settings(): Promise<DesktopSettings> {
      const userData = deps.settings.userData();
      return {
        approvalNotifications: settingOn(
          deps.settings,
          'approvalNotifications'
        ),
        // Opt-in: on only when the file says `true`.
        attentionSound: settingOn(deps.settings, 'attentionSound', false),
        agentPath: settingText(deps.settings, 'agentPath') ?? '',
        agent: await deps.agent(),
        folders: deps.folders(),
        userData,
        settingsFile: join(userData, DESKTOP_SETTINGS_FILE),
        services: deps.services(),
        version: deps.version(),
      };
    },
    /** One switch turned, kept in `settings.json`. */
    setSwitch(name: SettingSwitch, on: boolean): void {
      writeSetting(deps.settings, name, on);
      deps.switched(name, on);
    },
    /** The path of `agent` kept in `settings.json` (empty: found by the app), then `agent` judged again. */
    async setAgentPath(path: string): Promise<AgentFound> {
      writeSetting(deps.settings, 'agentPath', path.trim());
      return deps.agent();
    },
  };
}

/** The account's calls, as a type. */
export type AccountCalls = ReturnType<typeof accountCalls>;

const settingsFile: SettingsFile = { userData: () => app.getPath('userData') };

/**
 * The app's calls: the SDK bridge's token and IAM, the app's own folder,
 * the machine's `agent`.
 *
 * @param switched - Told a switch was turned (the tray shows the approvals' one).
 *
 * @returns The calls.
 */
export function appAccount(
  switched: (name: SettingSwitch, on: boolean) => void
): AccountCalls {
  return accountCalls({
    token: () =>
      sdkBridge.isAuthenticated() ? sdkBridge.getConfig().token || null : null,
    fetch: (...args) => fetch(...args),
    iamUrl: () => sdkBridge.getConfig().iamUrl || DEFAULT_PLANE_URLS.iamUrl,
    settings: settingsFile,
    agent: async () => {
      const found = await localRuntimes.detect();
      return found.ok
        ? { ok: true, path: found.path, version: found.version, sentence: '' }
        : { ok: false, path: '', version: '', sentence: found.sentence };
    },
    folders: () => localRuntimes.folders().folders,
    services: () => {
      const config = sdkBridge.getConfig();
      const services = servicesOf();
      return {
        iam: config.iamUrl || DEFAULT_PLANE_URLS.iamUrl,
        runtimes: services.runtimesUrl,
        spacer: config.spacerUrl || '',
        aiAgents: services.aiAgentsUrl,
        web: landingOrigin(process.env, isDevelopment()),
      };
    },
    version: () => app.getVersion(),
    switched,
    renamed: async () => {
      await sdkBridge.call('whoami');
    },
  });
}

/**
 * Registers the `account:*` handlers.
 *
 * @param account - The calls.
 */
export function registerAccountIpc(account: AccountCalls): void {
  const logged = <T>(what: string, work: () => Promise<T>): Promise<T> =>
    work().catch(error => {
      log.warn(`[Account] ${what}:`, {
        message: error instanceof Error ? error.message : String(error),
      });
      throw error;
    });
  // Who is signed in, from the session held here: the token stays here.
  ipcMain.handle(IPC.accountIdentity, async () => {
    // A stored token kept while IAM did not answer is checked again first.
    await sdkBridge.retryRestore();
    return identityOf(sdkBridge.getAuthState());
  });
  ipcMain.handle(IPC.accountProfile, () =>
    logged('profile', () => account.profile())
  );
  ipcMain.handle(IPC.accountRename, (_event, argument: unknown) => {
    const names = readProfileNames(argument);
    return logged('name saved', () => account.rename(names));
  });
  ipcMain.handle(IPC.settingsRead, () =>
    logged('settings', () => account.settings())
  );
  ipcMain.handle(IPC.settingsSetSwitch, (_event, argument: unknown) => {
    const { name, on } = readSettingSwitch(argument);
    account.setSwitch(name, on);
  });
  ipcMain.handle(IPC.settingsSetAgentPath, (_event, argument: unknown) => {
    const path = readAgentPath(argument);
    return logged('agent path saved', () => account.setAgentPath(path));
  });
}
