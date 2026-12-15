/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Agent Server — the main process's side. The *Agent Server* tab is the
 * app's own React page; what it reads of Datalayer is read here, with the
 * token this process holds, and handed over IPC: the traffic of the
 * person's published agents, their websites, the actions with the Shield's
 * decision of each, the person's own permissions, the calls that wait for
 * a person — and the changes: a website added, its domain checked, one
 * action allowed, asked about or denied, a waiting call allowed or denied
 * (ai-agents, `/api/ai-agents/v1/server/…`). No renderer holds the token.
 *
 * The shapes and the routes are `shared/server.ts`'s; `ServerDeps` takes
 * the token, the service and `fetch` so the tests run without Electron.
 *
 * @module main/services/server
 */

import { ipcMain } from 'electron';
import log from 'electron-log/main';
import {
  IPC,
  readHoldResolution,
  readPermissionChange,
  readProductUid,
  readSiteOrigin,
} from '../../shared/types/ipc.types';
import {
  type HoldResolution,
  type PermissionChange,
  type PermissionChanged,
  permissionChangedOf,
  SERVER_PATHS,
  type ServerActions,
  serverActionsOf,
  type ServerHold,
  serverHoldsOf,
  type ServerPermissions,
  serverPermissionsOf,
  type ServerSite,
  serverSiteOf,
  serverSitesOf,
  type ServerTraffic,
  serverTrafficOf,
  serverUrl,
} from '../../shared/server';
import { servicesOf } from './app-chat';
import { sdkBridge } from './datalayer-sdk-bridge';
import { signedCall, type SignedDeps } from './signed-fetch';

/** The sentence when nobody is signed in. */
export const SERVER_SIGNED_OUT =
  'Sign in to Datalayer to see what reaches your agents.';

/** What Agent Server's calls need of the world. */
export interface ServerDeps extends SignedDeps {
  /** The ai-agents base URL. */
  aiAgentsUrl: () => string;
}

const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object'
    ? (value as Record<string, unknown>)
    : {};

/**
 * Agent Server's calls, over the given world.
 *
 * @param deps - The token, the service, `fetch`.
 *
 * @returns The calls.
 */
export function serverCalls(deps: ServerDeps) {
  const call = signedCall(deps, SERVER_SIGNED_OUT);
  const at = (path: string): string => serverUrl(deps.aiAgentsUrl(), path);
  return {
    /** What reached the person's published agents. */
    async traffic(): Promise<ServerTraffic> {
      return serverTrafficOf(
        await call(
          at(SERVER_PATHS.traffic),
          'The traffic of your agents could not be read'
        )
      );
    },
    /** The person's websites. */
    async sites(): Promise<ServerSite[]> {
      return serverSitesOf(
        await call(at(SERVER_PATHS.sites), 'Your websites could not be read')
      );
    },
    /** A website added, with the record that proves its domain. */
    async addSite(origin: string): Promise<ServerSite> {
      const body = await call(
        at(SERVER_PATHS.sites),
        'The website could not be added',
        { method: 'POST', body: { origin } }
      );
      return serverSiteOf(record(body).site);
    },
    /** A website's domain, checked now. */
    async checkSite(uid: string): Promise<ServerSite> {
      const body = await call(
        at(SERVER_PATHS.siteCheck(uid)),
        'The domain could not be checked',
        { method: 'POST' }
      );
      return serverSiteOf(record(body).site);
    },
    /** The actions an agent reaches, with the Shield's decision of each. */
    async actions(): Promise<ServerActions> {
      return serverActionsOf(
        await call(at(SERVER_PATHS.tools), 'The actions could not be read')
      );
    },
    /** The person's own permissions. */
    async permissions(): Promise<ServerPermissions> {
      return serverPermissionsOf(
        await call(
          at(SERVER_PATHS.permissions),
          'Your permissions could not be read'
        )
      );
    },
    /** One action allowed, asked about or denied at one level. */
    async setPermission(change: PermissionChange): Promise<PermissionChanged> {
      const body = await call(
        at(SERVER_PATHS.permission(change)),
        'The permission could not be changed',
        { method: 'PUT', body: { decision: change.decision } }
      );
      return permissionChangedOf(body, change);
    },
    /** The calls that wait for a person, newest first. */
    async approvals(): Promise<ServerHold[]> {
      return serverHoldsOf(
        await call(
          at(SERVER_PATHS.approvals),
          'The approvals could not be read'
        )
      );
    },
    /** A waiting call allowed or denied. */
    async resolve(resolution: HoldResolution): Promise<void> {
      await call(
        at(SERVER_PATHS.resolve(resolution.id)),
        resolution.outcome === 'allow'
          ? 'The call could not be allowed'
          : 'The call could not be denied',
        {
          method: 'POST',
          body: { outcome: resolution.outcome, note: resolution.note ?? '' },
        }
      );
    },
  };
}

/** The app's calls: the SDK bridge's token, the configured service. */
export const server = serverCalls({
  token: () =>
    sdkBridge.isAuthenticated() ? sdkBridge.getConfig().token || null : null,
  aiAgentsUrl: () => servicesOf().aiAgentsUrl,
  fetch: (...args) => fetch(...args),
});

/** Registers the `server:*` handlers. */
export function registerServerIpc(): void {
  const logged = <T>(what: string, work: () => Promise<T>): Promise<T> =>
    work().catch(error => {
      log.warn(`[Agent Server] ${what}:`, {
        message: error instanceof Error ? error.message : String(error),
      });
      throw error;
    });
  ipcMain.handle(IPC.serverTraffic, () =>
    logged('traffic', () => server.traffic())
  );
  ipcMain.handle(IPC.serverSites, () =>
    logged('websites', () => server.sites())
  );
  ipcMain.handle(IPC.serverAddSite, (_event, argument: unknown) => {
    const origin = readSiteOrigin(argument);
    return logged('website added', () => server.addSite(origin));
  });
  ipcMain.handle(IPC.serverCheckSite, (_event, argument: unknown) => {
    const uid = readProductUid(argument, IPC.serverCheckSite);
    return logged('domain checked', () => server.checkSite(uid));
  });
  ipcMain.handle(IPC.serverActions, () =>
    logged('actions', () => server.actions())
  );
  ipcMain.handle(IPC.serverPermissions, () =>
    logged('permissions', () => server.permissions())
  );
  ipcMain.handle(IPC.serverSetPermission, (_event, argument: unknown) => {
    const change = readPermissionChange(argument);
    return logged(`permission ${change.tool} ${change.decision}`, () =>
      server.setPermission(change)
    );
  });
  ipcMain.handle(IPC.serverApprovals, () =>
    logged('approvals', () => server.approvals())
  );
  ipcMain.handle(IPC.serverResolve, (_event, argument: unknown) => {
    const resolution = readHoldResolution(argument);
    return logged(`approval ${resolution.outcome}`, () =>
      server.resolve(resolution)
    );
  });
}
