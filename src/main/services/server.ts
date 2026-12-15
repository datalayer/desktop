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
  addSite,
  checkSite,
  listApprovals,
  listTools,
  readPermissions,
  readServerTraffic,
  readSites,
  resolveApproval,
  type ServerClientOptions,
  ServerRefused,
  type ServerTraffic,
  setPermission,
  type ShieldHold,
  type ShieldToolInventory,
  type ShieldToolPermissionChange,
  type ShieldToolPermissions,
  type Site,
} from '@datalayer/agent-server/client';
import {
  type HoldResolution,
  type PermissionChange,
  TRAFFIC_DAYS,
} from '../../shared/server';
import { servicesOf } from './app-chat';
import { sdkBridge } from './datalayer-sdk-bridge';
import type { SignedDeps } from './signed-fetch';

/** The sentence when nobody is signed in. */
export const SERVER_SIGNED_OUT =
  'Sign in to Datalayer to see what reaches your agents.';

/** What Agent Server's calls need of the world. */
export interface ServerDeps extends SignedDeps {
  /** The ai-agents base URL. */
  aiAgentsUrl: () => string;
}

/**
 * Agent Server's calls, over the given world.
 *
 * @param deps - The token, the service, `fetch`.
 *
 * @returns The calls.
 */
export function serverCalls(deps: ServerDeps) {
  const client: ServerClientOptions = {
    get baseUrl() {
      return deps.aiAgentsUrl();
    },
    getToken: () => deps.token() ?? undefined,
    fetch: deps.fetch,
  };
  /** Asks Agent Server's client, signed in; its refusal said after what could not be done. */
  const asked = async <T>(
    what: string,
    ask: (client: ServerClientOptions) => Promise<T>
  ): Promise<T> => {
    if (!deps.token()) {
      throw new Error(SERVER_SIGNED_OUT);
    }
    try {
      return await ask(client);
    } catch (error) {
      if (error instanceof ServerRefused) {
        throw new Error(`${what}: ${error.message}`);
      }
      throw error;
    }
  };
  return {
    /** What reached the person's published agents. */
    traffic: (): Promise<ServerTraffic> =>
      asked('The traffic of your agents could not be read', at =>
        readServerTraffic(at, TRAFFIC_DAYS)
      ),
    /** The person's websites. */
    sites: (): Promise<Site[]> =>
      asked(
        'Your websites could not be read',
        async at => (await readSites(at)).sites
      ),
    /** A website added, with the record that proves its domain. */
    addSite: (origin: string): Promise<Site> =>
      asked('The website could not be added', at => addSite(at, origin)),
    /** A website's domain, checked now. */
    checkSite: (uid: string): Promise<Site> =>
      asked('The domain could not be checked', at => checkSite(at, uid)),
    /** The actions an agent reaches, with the Shield's decision of each. */
    actions: (): Promise<ShieldToolInventory> =>
      asked('The actions could not be read', at => listTools(at)),
    /** The person's own permissions. */
    permissions: (): Promise<ShieldToolPermissions> =>
      asked('Your permissions could not be read', at =>
        readPermissions(at, 'personal')
      ),
    /** One action allowed, asked about or denied at one level. */
    setPermission: (
      change: PermissionChange
    ): Promise<ShieldToolPermissionChange> =>
      asked('The permission could not be changed', at =>
        setPermission(at, change)
      ),
    /** The calls that wait for a person, newest first. */
    approvals: (): Promise<ShieldHold[]> =>
      asked(
        'The approvals could not be read',
        async at => (await listApprovals(at, { status: 'pending' })).items
      ),
    /** A waiting call allowed or denied. */
    async resolve(resolution: HoldResolution): Promise<void> {
      await asked(
        resolution.outcome === 'allow'
          ? 'The call could not be allowed'
          : 'The call could not be denied',
        at =>
          resolveApproval(
            at,
            resolution.id,
            resolution.outcome,
            resolution.note ?? ''
          )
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

/**
 * Registers the `server:*` handlers.
 *
 * @param observers - Told the calls waiting each time the page reads them,
 * with the sign-in they were asked under (taken before the read, so an
 * answer that outlives its sign-in is dropped), and asked to read them
 * again once one is settled (the tray, the sidebar's count).
 */
export function registerServerIpc(observers: {
  signIn: () => number;
  holds: (holds: readonly ShieldHold[], asked: number) => void;
  settled: () => void;
}): void {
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
    logged('approvals', async () => {
      const asked = observers.signIn();
      const holds = await server.approvals();
      observers.holds(holds, asked);
      return holds;
    })
  );
  ipcMain.handle(IPC.serverResolve, (_event, argument: unknown) => {
    const resolution = readHoldResolution(argument);
    return logged(`approval ${resolution.outcome}`, async () => {
      await server.resolve(resolution);
      observers.settled();
    });
  });
}
