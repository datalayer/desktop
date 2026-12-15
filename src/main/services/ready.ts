/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Agent Ready — the main process's side. The *Agent Ready* tab is the
 * app's own React page; what it reads of Datalayer is read here, with the
 * token this process holds, and handed over IPC: the person's websites, a
 * website added, an audit started, a website's past audits, one audit in
 * full (ai-agents, `/api/ai-agents/v1/ready/…`).
 *
 * What the desktop adds to the web: **an audit on this machine**. The same
 * engine runs as `agent ready audit <url> --json` with the `agent` the
 * local runtime uses (found the same way), asks Datalayer nothing, and reads a
 * website from where the person sits. Its report is read into the same
 * shape as Datalayer's; it is held by the page, not stored.
 *
 * The shapes and the routes are `shared/ready.ts`'s; `ReadyDeps` takes the
 * token, the service, `fetch`, the `agent` found and the command runner so
 * the tests run without Electron, a network or a process.
 *
 * @module main/services/ready
 */

import { execFile } from 'child_process';
import { ipcMain } from 'electron';
import log from 'electron-log/main';
import type { AgentDetection } from '@datalayer/agent-runtimes/lib/portable/localRuntime';
import {
  IPC,
  readAuditAddress,
  readProductUid,
} from '../../shared/types/ipc.types';
import {
  addSite,
  INSTALL_COMMAND,
  listAudits,
  listSites,
  readAudit,
  type ReadyAudit,
  type ReadyAuditSummary,
  type ReadyClientOptions,
  ReadyRefused,
  type ReadySite,
  startAudit,
} from '@datalayer/agent-ready/client';
import {
  LOCAL_AUDIT_PREFIX,
  localAuditArguments,
  localAuditOf,
} from '../../shared/ready';
import { servicesOf } from './app-chat';
import { sdkBridge } from './datalayer-sdk-bridge';
import { localRuntimes } from './local-runtime';
import type { SignedDeps } from './signed-fetch';

/** The sentence when nobody is signed in. */
export const READY_SIGNED_OUT =
  'Sign in to Datalayer to audit on Datalayer and save your audits.';

/** How long an audit on this machine has. */
export const LOCAL_AUDIT_TIMEOUT_MS = 180_000;

/** What a command came to: its two outputs apart, so the report is read from the first alone. */
export interface CommandAnswer {
  ok: boolean;
  stdout: string;
  stderr: string;
}

/** What Agent Ready's calls need of the world. */
export interface ReadyDeps extends SignedDeps {
  /** The ai-agents base URL. */
  aiAgentsUrl: () => string;
  /** Finds `agent` on this machine and judges it. */
  agent: () => Promise<AgentDetection>;
  /** Runs a command to completion, with no shell. */
  run: (command: string, args: string[]) => Promise<CommandAnswer>;
  now: () => Date;
}

/**
 * Why an audit on this machine did not run, in a sentence.
 *
 * @param answer - What the command came to.
 *
 * @returns The sentence.
 */
export function localAuditRefusal(answer: CommandAnswer): string {
  const said = `${answer.stderr}\n${answer.stdout}`;
  if (/no such command/i.test(said)) {
    return `Agent Ready’s engine is not installed beside \`agent\` on this machine: install it in the same environment with \`${INSTALL_COMMAND}\`.`;
  }
  const last = answer.stderr
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .pop();
  return last
    ? `The audit on this machine could not run: ${last}`
    : 'The audit on this machine could not run: its output is in the app’s log.';
}

/**
 * Agent Ready's calls, over the given world.
 *
 * @param deps - The token, the service, `fetch`, `agent`, the runner.
 *
 * @returns The calls.
 */
export function readyCalls(deps: ReadyDeps) {
  const client: ReadyClientOptions = {
    get baseUrl() {
      return deps.aiAgentsUrl();
    },
    getToken: () => deps.token() ?? undefined,
    fetch: deps.fetch,
  };
  /** Asks Agent Ready's client, signed in; its refusal said after what could not be done. */
  const asked = async <T>(
    what: string,
    ask: (client: ReadyClientOptions) => Promise<T>
  ): Promise<T> => {
    if (!deps.token()) {
      throw new Error(READY_SIGNED_OUT);
    }
    try {
      return await ask(client);
    } catch (error) {
      if (error instanceof ReadyRefused) {
        throw new Error(`${what}: ${error.message}`);
      }
      throw error;
    }
  };
  let made = 0;
  return {
    /** The person's websites, each with its newest audit. */
    sites: (): Promise<ReadySite[]> =>
      asked('Your websites could not be listed', listSites),
    /** A website added to the person's own. */
    addSite: (url: string): Promise<ReadySite> =>
      asked('The website could not be added', at => addSite(at, url)),
    /** An audit of a website started on Datalayer. */
    startAudit: (siteUid: string): Promise<ReadyAuditSummary> =>
      asked('The audit could not be started', at => startAudit(at, siteUid)),
    /** A website's audits, newest first. */
    audits: (siteUid: string): Promise<ReadyAuditSummary[]> =>
      asked('The audits could not be listed', at => listAudits(at, siteUid)),
    /** One audit in full. */
    audit: (uid: string): Promise<ReadyAudit> =>
      asked('The audit could not be read', at => readAudit(at, uid)),
    /** An audit run on this machine by `agent ready audit`: nothing asked of Datalayer. */
    async localAudit(address: string): Promise<ReadyAudit> {
      const agent = await deps.agent();
      if (!agent.ok) {
        throw new Error(agent.sentence);
      }
      const started = deps.now();
      const answer = await deps.run(agent.path, localAuditArguments(address));
      if (!answer.ok) {
        throw new Error(localAuditRefusal(answer));
      }
      made += 1;
      return localAuditOf(
        answer.stdout,
        `${LOCAL_AUDIT_PREFIX}${started.getTime()}-${made}`,
        started.toISOString()
      );
    },
  };
}

/**
 * Runs a command to completion with no shell, its two outputs apart.
 *
 * @param command - The executable.
 * @param args - Its arguments.
 *
 * @returns Whether it exited 0, and what it wrote.
 */
export function runApart(
  command: string,
  args: string[]
): Promise<CommandAnswer> {
  return new Promise(resolve => {
    execFile(
      command,
      args,
      {
        timeout: LOCAL_AUDIT_TIMEOUT_MS,
        env: { ...process.env, NO_COLOR: '1' },
        maxBuffer: 16 * 1024 * 1024,
      },
      (error, stdout, stderr) => {
        resolve({
          ok: !error,
          stdout,
          stderr: error && !stderr.trim() ? error.message : stderr,
        });
      }
    );
  });
}

/** The app's calls: the SDK bridge's token, the configured service, the machine's `agent`. */
export const ready = readyCalls({
  token: () =>
    sdkBridge.isAuthenticated() ? sdkBridge.getConfig().token || null : null,
  aiAgentsUrl: () => servicesOf().aiAgentsUrl,
  fetch: (...args) => fetch(...args),
  agent: () => localRuntimes.detect(),
  run: runApart,
  now: () => new Date(),
});

/**
 * Registers the `ready:*` handlers.
 *
 * @param observers - Told the websites each time the page reads them (the
 * tray's last score), with the sign-in they were asked under, taken before
 * the read: an answer that outlives its sign-in is dropped.
 */
export function registerReadyIpc(observers: {
  signIn: () => number;
  sites: (sites: readonly ReadySite[], asked: number) => void;
}): void {
  const logged = <T>(what: string, work: () => Promise<T>): Promise<T> =>
    work().catch(error => {
      log.warn(`[Agent Ready] ${what}:`, {
        message: error instanceof Error ? error.message : String(error),
      });
      throw error;
    });
  ipcMain.handle(IPC.readySites, () =>
    logged('websites', async () => {
      const asked = observers.signIn();
      const sites = await ready.sites();
      observers.sites(sites, asked);
      return sites;
    })
  );
  ipcMain.handle(IPC.readyAddSite, (_event, argument: unknown) => {
    const url = readAuditAddress(argument, IPC.readyAddSite);
    return logged('website added', () => ready.addSite(url));
  });
  ipcMain.handle(IPC.readyStartAudit, (_event, argument: unknown) => {
    const siteUid = readProductUid(argument, IPC.readyStartAudit, 'siteUid');
    return logged('audit started', () => ready.startAudit(siteUid));
  });
  ipcMain.handle(IPC.readyAudits, (_event, argument: unknown) => {
    const siteUid = readProductUid(argument, IPC.readyAudits, 'siteUid');
    return logged('audits', () => ready.audits(siteUid));
  });
  ipcMain.handle(IPC.readyAudit, (_event, argument: unknown) => {
    const uid = readProductUid(argument, IPC.readyAudit);
    return logged('audit', () => ready.audit(uid));
  });
  ipcMain.handle(IPC.readyLocalAudit, (_event, argument: unknown) => {
    const url = readAuditAddress(argument, IPC.readyLocalAudit);
    return logged('audit on this machine', () => ready.localAudit(url));
  });
}
